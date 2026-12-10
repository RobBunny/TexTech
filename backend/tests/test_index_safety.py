"""Safe index initialization in a shared database. Offline: no MongoDB, .env or network."""
import unittest
from unittest.mock import patch

from bson import ObjectId
from pymongo.errors import OperationFailure

import fabrics
import factories
from index_safety import IndexInitializationError, ensure_index
from marketplace_fakes import Collection
from test_signup_email_verification import load_main

MARKETPLACE_INDEXES = {
    "marketplace_sessions": {"_id_", "session_expiry", "session_user"},
    "factories": {"_id_", "one_factory_per_supplier", "unique_factory_slug", "directory_name", "directory_country",
                  "directory_city", "directory_specialties", "directory_fabric_categories",
                  "directory_product_categories"},
    "fabrics": {"_id_", "unique_fabric_reference", "supplier_fabrics", "public_factory_fabrics"},
}


def named(name, indexes=()):
    collection = Collection()
    collection.name = name
    collection.indexes = list(indexes)
    return collection


async def index_names(collection):
    return {index["name"] for index in await (await collection.list_indexes()).to_list(None)}


class FailingCreate(Collection):
    async def create_index(self, keys, **kwargs):
        raise OperationFailure("host db.private.example user:secret", code=85)


class FailingList(Collection):
    async def list_indexes(self):
        raise OperationFailure("mongodb+srv://user:secret@private", code=13)


def partial_unique_violations(documents, keys, partial_filter):
    """Which key values MongoDB's partial unique index would reject, for `$type` filters."""
    types = {"objectId": ObjectId, "string": str}
    covered = [doc for doc in documents
               if all(isinstance(doc.get(field), types[rule["$type"]]) for field, rule in partial_filter.items())]
    seen, duplicates = set(), set()
    for doc in covered:
        value = tuple(doc.get(field) for field, _ in keys)
        (duplicates if value in seen else seen).add(value)
    return duplicates


class EnsureIndexTests(unittest.IsolatedAsyncioTestCase):
    async def test_creates_missing_index_and_reuses_it_on_the_next_start(self):
        collection = named("factories")
        self.assertEqual(await ensure_index(collection, "slug", unique=True, name="unique_factory_slug"),
                         "unique_factory_slug")
        self.assertEqual(collection.indexes, [("slug", {"unique": True, "name": "unique_factory_slug"})])
        await ensure_index(collection, "slug", unique=True, name="unique_factory_slug")
        self.assertEqual(len(collection.indexes), 1)

    async def test_identical_index_under_another_name_is_reused(self):
        # Same keys and TTL as `session_expiry`, under MongoDB's default name.
        collection = named("marketplace_sessions", [("expires_at", {"expireAfterSeconds": 0})])
        used = await ensure_index(collection, "expires_at", expireAfterSeconds=0, name="session_expiry")
        self.assertEqual(used, "expires_at_1")
        self.assertEqual(collection.indexes, [("expires_at", {"expireAfterSeconds": 0})])

    async def test_incompatible_indexes_stop_without_any_change(self):
        cases = [
            ("same keys, other TTL", ("expires_at", {"expireAfterSeconds": 3600}),
             ("expires_at",), {"expireAfterSeconds": 0, "name": "session_expiry"}, "expires_at_1"),
            ("same keys, not unique", ("slug", {}), ("slug",), {"unique": True, "name": "unique_factory_slug"}, "slug_1"),
            ("same name, other keys", ("owner_id", {"name": "unique_factory_slug"}),
             ("slug",), {"unique": True, "name": "unique_factory_slug"}, "unique_factory_slug"),
            ("unique fabric index without the partial filter",
             ([("factory_id", 1), ("reference_key", 1)], {"unique": True, "name": "unique_fabric_reference"}),
             ([("factory_id", 1), ("reference_key", 1)],),
             {"unique": True, "partialFilterExpression": fabrics.FABRIC_REFERENCE_FILTER, "name": "unique_fabric_reference"},
             "unique_fabric_reference"),
        ]
        for label, existing, args, options, existing_name in cases:
            with self.subTest(label):
                collection = named("shared", [existing])
                with self.assertRaises(IndexInitializationError) as caught:
                    await ensure_index(collection, *args, **options)
                message = str(caught.exception)
                for part in ("collection `shared`", f"index `{options['name']}`", f"`{existing_name}`",
                             "never drops or changes indexes"):
                    self.assertIn(part, message)
                self.assertEqual(collection.indexes, [existing])  # Nothing dropped, created or changed.

    async def test_database_errors_name_collection_index_and_code_only(self):
        for collection, code, problem in ((FailingCreate(), 85, "could not be created"),
                                          (FailingList(), 13, "existing indexes could not be read")):
            collection.name = "fabrics"
            with self.subTest(problem):
                with self.assertRaises(IndexInitializationError) as caught:
                    await ensure_index(collection, "owner_id", name="supplier_fabrics")
                message = str(caught.exception)
                self.assertEqual(message, f"collection `fabrics`, index `supplier_fabrics`: {problem} "
                                          f"(MongoDB error code {code})")
                self.assertEqual(caught.exception.code, code)
                self.assertNotIn("secret", message)
                self.assertIsNone(caught.exception.__cause__)


class FabricReferenceIndexTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.fabrics = named("fabrics")
        await fabrics.create_indexes(self.fabrics)
        keys, options = next(item for item in self.fabrics.indexes if item[1]["name"] == "unique_fabric_reference")
        self.keys, self.options = keys, options
        self.factory, self.other_factory, self.owner = ObjectId(), ObjectId(), ObjectId()

    def supplier_fabric(self, factory, reference):
        return {"_id": ObjectId(), "owner_id": self.owner, "factory_id": factory,
                "reference": reference, "reference_key": reference.upper(), "status": "draft"}

    def violations(self, documents):
        return partial_unique_violations(documents, self.keys, self.options["partialFilterExpression"])

    def test_definition_is_unique_and_partial(self):
        self.assertEqual(self.keys, [("factory_id", 1), ("reference_key", 1)])
        self.assertEqual(self.options, {"unique": True, "name": "unique_fabric_reference", "partialFilterExpression": {
            "owner_id": {"$type": "objectId"}, "factory_id": {"$type": "objectId"},
            "reference_key": {"$type": "string"}}})

    def test_legacy_fabrics_without_catalogue_fields_never_conflict(self):
        legacy = [{"_id": ObjectId(), "name": f"Legacy {n}", "status": "approved"} for n in range(3)]
        legacy.append({"_id": ObjectId(), "name": "Legacy string id", "factory_id": "abc", "reference_key": "R1"})
        self.assertEqual(self.violations([*legacy, self.supplier_fabric(self.factory, "r1")]), set())

    def test_duplicate_reference_in_one_factory_is_rejected(self):
        documents = [self.supplier_fabric(self.factory, "ab-100"), self.supplier_fabric(self.factory, "AB-100")]
        self.assertEqual(self.violations(documents), {(self.factory, "AB-100")})

    def test_same_reference_in_different_factories_is_allowed(self):
        documents = [self.supplier_fabric(self.factory, "AB-100"), self.supplier_fabric(self.other_factory, "AB-100")]
        self.assertEqual(self.violations(documents), set())


class StartupTests(unittest.IsolatedAsyncioTestCase):
    def load(self, sessions, factory_collection, fabric_collection):
        environment = patch.dict("os.environ", {"APP_ENV": "development", "FRONTEND_ORIGINS": "http://localhost:5173"})
        environment.start()
        self.addCleanup(environment.stop)
        module = load_main()
        module.sessions_collection, module.factories_collection = sessions, factory_collection
        module.fabrics_collection = fabric_collection
        return module

    async def test_normal_startup_creates_every_index_and_restart_reuses_them(self):
        collections = [named("marketplace_sessions"), named("factories"), named("fabrics")]
        module = self.load(*collections)
        async with module.lifespan(module.app):
            pass
        for collection in collections:
            self.assertEqual(await index_names(collection), MARKETPLACE_INDEXES[collection.name])
        created = [len(collection.indexes) for collection in collections]
        async with module.lifespan(module.app):
            pass
        self.assertEqual([len(collection.indexes) for collection in collections], created)

    async def test_startup_accepts_shared_collections_with_other_apps_data(self):
        fabric_collection = named("fabrics", [([("status", 1), ("name", 1)], {})])  # The other app's index.
        sessions = named("marketplace_sessions", [("expires_at", {"expireAfterSeconds": 0})])
        module = self.load(sessions, named("factories"), fabric_collection)
        async with module.lifespan(module.app):
            pass
        self.assertIn("status_1_name_1", await index_names(fabric_collection))
        self.assertNotIn("session_expiry", await index_names(sessions))  # Reused `expires_at_1`.

    async def test_incompatible_index_aborts_startup_with_a_specific_message(self):
        fabric_collection = named("fabrics", [([("factory_id", 1), ("reference_key", 1)],
                                                {"unique": True, "name": "unique_fabric_reference"})])
        module = self.load(named("marketplace_sessions"), named("factories"), fabric_collection)
        with self.assertRaises(RuntimeError) as caught:
            async with module.lifespan(module.app):
                pass
        message = str(caught.exception)
        self.assertTrue(message.startswith("Marketplace index initialization failed: collection `fabrics`, "
                                           "index `unique_fabric_reference`: existing index"), message)
        self.assertTrue(message.endswith("; API startup aborted"))
        self.assertIsNone(caught.exception.__cause__)
        self.assertEqual(len(fabric_collection.indexes), 1)

    async def test_database_error_during_index_setup_reports_code_without_details(self):
        failing = FailingCreate()
        failing.name = "factories"
        module = self.load(named("marketplace_sessions"), failing, named("fabrics"))
        with self.assertRaises(RuntimeError) as caught:
            async with module.lifespan(module.app):
                pass
        self.assertEqual(str(caught.exception), "Marketplace index initialization failed: collection `factories`, "
                         "index `one_factory_per_supplier`: could not be created (MongoDB error code 85); "
                         "API startup aborted")


if __name__ == "__main__":
    unittest.main()
