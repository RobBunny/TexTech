"""HTTP-level fabric catalogue tests on the in-memory fake. No MongoDB or SMTP."""
import unittest
from unittest.mock import patch

from bson import ObjectId

from marketplace_fakes import Collection, http
from test_signup_email_verification import load_main

PROFILE = {"name": "Test Weaving Mill", "slug": "test-weaving", "short_description": "Woven textiles",
           "country": "Bangladesh", "city": "Dhaka"}
FABRIC = {"name": "Organic Poplin", "reference": "PL-120", "category": "Poplin", "construction": "woven",
          "composition": "100% organic cotton", "gsm": 120, "width_cm": 147, "colors": ["White", "Sky"],
          "images": ["https://images.example.com/poplin.jpg"],
          "specifications": [{"label": "Shrinkage", "value": "3% max"}]}
PRIVATE = ("owner_id", "factory_id", "reference_key", "revision", "created_at", "published_at", "status")


class FabricCatalogueTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        environment = patch.dict("os.environ", {"APP_ENV": "development", "FRONTEND_ORIGINS": "http://localhost:5173"})
        environment.start()
        self.addCleanup(environment.stop)
        self.module = load_main()
        self.app = self.module.app
        self.users = Collection(unique=("work_email",))
        self.module.users_collection = self.users
        self.app.state.sessions = Collection()
        self.app.state.factories = self.factories = Collection(unique=("owner_id", "slug"))
        self.app.state.fabrics = self.fabrics = Collection(unique=(("factory_id", "reference_key"),))
        self.supplier = await self.add_user("textile_supplier", "supplier@example.com")
        self.other = await self.add_user("textile_supplier", "other@example.com")
        self.buyer = await self.add_user("buying_house", "buyer@example.com")
        self.cookie = await self.signin(self.supplier)
        self.other_cookie = await self.signin(self.other)

    async def add_user(self, role, email):
        user = {"_id": ObjectId(), "account_type": role, "work_email": email, "email_verified": True,
                "password_hash": self.module.password_hash.hash("offline-password"),
                "full_name": "Offline user", "organization": "Offline organization"}
        await self.users.insert_one(user)
        return user

    async def signin(self, user):
        status, _, headers = await http(self.app, "/api/auth/login", "POST", {
            "work_email": user["work_email"], "password": "offline-password", "account_type": user["account_type"]})
        self.assertEqual(status, 200)
        return headers[b"set-cookie"].decode().split(";", 1)[0]

    async def call(self, path, method="GET", body=None, cookie="default"):
        return await http(self.app, path, method, body, self.cookie if cookie == "default" else cookie)

    async def factory(self, cookie="default", slug="test-weaving", publish=True):
        status, body, _ = await self.call("/api/supplier/factory", "POST", {**PROFILE, "slug": slug}, cookie)
        self.assertEqual(status, 201, body)
        if publish:
            self.assertEqual((await self.call("/api/supplier/factory/publication", "PATCH", {"status": "published"}, cookie))[0], 200)
        return body

    async def fabric(self, change=None, cookie="default", publish=False):
        status, body, _ = await self.call("/api/supplier/fabrics", "POST", {**FABRIC, **(change or {})}, cookie)
        self.assertEqual(status, 201, body)
        if publish:
            body = await self.set_status(body, "published", cookie)
        return body

    async def set_status(self, fabric, status, cookie="default"):
        code, body, _ = await self.call(f"/api/supplier/fabrics/{fabric['id']}/publication", "PATCH",
                                        {"status": status, "revision": fabric["revision"]}, cookie)
        self.assertEqual(code, 200, body)
        return body

    async def public_ids(self, slug="test-weaving"):
        status, body, _ = await self.call(f"/api/factories/{slug}/fabrics", cookie=None)
        return status, [item["id"] for item in body["items"]] if status == 200 else body

    # 1. create
    async def test_supplier_creates_a_draft_fabric(self):
        await self.factory()
        created = await self.fabric()
        self.assertEqual((created["status"], created["revision"], created["name"]), ("draft", 0, "Organic Poplin"))
        self.assertEqual(created["commercial"], {"price": None, "minimum_order": None,
                                                 "lead_time_days": None, "samples_available": None})
        for field in ("owner_id", "factory_id", "reference_key"):
            self.assertNotIn(field, created)
        stored = self.fabrics.documents[0]
        self.assertEqual((stored["owner_id"], stored["factory_id"]),
                         (self.supplier["_id"], self.factories.documents[0]["_id"]))

    async def test_minimal_draft_and_structured_commercial_terms(self):
        await self.factory()
        status, draft, _ = await self.call("/api/supplier/fabrics", "POST", {"name": "Minimal", "reference": "MIN-1"})
        self.assertEqual(status, 201, draft)
        self.assertEqual((draft["category"], draft["gsm"], draft["images"]), ("", None, []))
        priced = await self.fabric({"reference": "PRICED", "commercial": {
            "price": {"amount": "4.25", "currency": "USD", "unit": "meter"},
            "minimum_order": {"quantity": 500, "unit": "meter"}, "lead_time_days": 30, "samples_available": True}})
        self.assertEqual(priced["commercial"]["price"], {"amount": "4.25", "currency": "USD", "unit": "meter"})

    # 2. list own
    async def test_supplier_lists_only_their_own_fabrics_with_search_and_status(self):
        await self.factory()
        await self.factory(self.other_cookie, "other-mill")
        first = await self.fabric()
        await self.fabric({"name": "Denim Twill", "reference": "DN-1"})
        await self.fabric({"name": "Other Supplier Fabric"}, cookie=self.other_cookie)
        await self.set_status(first, "published")
        status, result, _ = await self.call("/api/supplier/fabrics")
        self.assertEqual((status, result["total"]), (200, 2))
        self.assertNotIn("Other Supplier Fabric", str(result))
        for query, count in (("q=denim", 1), ("q=pl-1", 1), ("q=.*", 0), ("status=published", 1),
                             ("status=draft", 1), ("status=archived", 0)):
            with self.subTest(query=query):
                self.assertEqual((await self.call("/api/supplier/fabrics?" + query))[1]["total"], count)
        self.assertEqual((await self.call("/api/supplier/fabrics?status=deleted"))[0], 422)

    # 3. edit
    async def test_supplier_edits_with_current_revision(self):
        await self.factory()
        created = await self.fabric()
        status, changed, _ = await self.call(f"/api/supplier/fabrics/{created['id']}", "PUT",
                                             {**FABRIC, "name": "Renamed Poplin", "revision": 0})
        self.assertEqual((status, changed["name"], changed["revision"]), (200, "Renamed Poplin", 1))
        self.assertEqual((await self.call(f"/api/supplier/fabrics/{created['id']}"))[1], changed)

    # 12. stale revisions
    async def test_stale_revision_cannot_overwrite_newer_changes(self):
        await self.factory()
        created = await self.fabric()
        path = f"/api/supplier/fabrics/{created['id']}"
        self.assertEqual((await self.call(path, "PUT", {**FABRIC, "name": "Newer", "revision": 0}))[0], 200)
        status, body, _ = await self.call(path, "PUT", {**FABRIC, "name": "Stale", "revision": 0})
        self.assertEqual((status, body["detail"]["code"]), (409, "stale_revision"))
        self.assertEqual((await self.call(f"{path}/publication", "PATCH", {"status": "published", "revision": 0}))[0], 409)
        self.assertEqual((await self.call(f"{path}/archive", "PATCH", {"revision": 0}))[0], 409)
        self.assertEqual(self.fabrics.documents[0]["name"], "Newer")
        self.assertEqual(self.fabrics.documents[0]["status"], "draft")

    async def test_concurrent_edit_prevents_publishing_incomplete_fabric(self):
        await self.factory()
        created = await self.fabric()
        original = self.fabrics.find_one_and_update

        async def intervening_edit(query, update, **kwargs):
            self.fabrics.documents[0].update(revision=5, composition="")
            return await original(query, update, **kwargs)

        with patch.object(self.fabrics, "find_one_and_update", side_effect=intervening_edit):
            await self.call(f"/api/supplier/fabrics/{created['id']}/publication", "PATCH", {"status": "published", "revision": 0})
        self.assertEqual(self.fabrics.documents[0]["status"], "draft")

    # 4. cross-supplier access
    async def test_supplier_cannot_access_another_suppliers_fabric(self):
        await self.factory()
        await self.factory(self.other_cookie, "other-mill")
        mine = await self.fabric()
        path = f"/api/supplier/fabrics/{mine['id']}"
        for method, suffix, body in (("GET", "", None), ("PUT", "", {**FABRIC, "name": "Hijacked", "revision": 0}),
                                     ("PATCH", "/publication", {"status": "published", "revision": 0}),
                                     ("PATCH", "/archive", {"revision": 0})):
            with self.subTest(method=method, suffix=suffix):
                self.assertEqual((await self.call(path + suffix, method, body, self.other_cookie))[0], 404)
        self.assertEqual((self.fabrics.documents[0]["name"], self.fabrics.documents[0]["status"]), ("Organic Poplin", "draft"))
        # Ownership cannot be supplied by the client.
        for field in ("owner_id", "factory_id", "status", "revision"):
            body = {**FABRIC, field: str(self.other["_id"]) if field.endswith("_id") else "published"}
            self.assertEqual((await self.call("/api/supplier/fabrics", "POST", body))[0], 422)

    async def test_roles_and_authentication_protect_management(self):
        await self.factory()
        fabric_id = (await self.fabric())["id"]
        buyer_cookie = await self.signin(self.buyer)
        for cookie, expected in ((None, 401), (buyer_cookie, 403)):
            for path, method, body in (("/api/supplier/fabrics", "GET", None), ("/api/supplier/fabrics", "POST", FABRIC),
                                       (f"/api/supplier/fabrics/{fabric_id}", "GET", None),
                                       (f"/api/supplier/fabrics/{fabric_id}", "PUT", {**FABRIC, "revision": 0}),
                                       (f"/api/supplier/fabrics/{fabric_id}/archive", "PATCH", {"revision": 0})):
                with self.subTest(cookie=bool(cookie), path=path, method=method):
                    self.assertEqual((await self.call(path, method, body, cookie))[0], expected)

    # 5. no factory
    async def test_supplier_cannot_create_fabrics_without_a_factory(self):
        status, body, _ = await self.call("/api/supplier/fabrics", "POST", FABRIC)
        self.assertEqual((status, body["detail"]["code"]), (404, "factory_required"))
        self.assertEqual(self.fabrics.documents, [])

    # 6. duplicate reference
    async def test_duplicate_reference_rejected_within_factory_only(self):
        await self.factory()
        await self.factory(self.other_cookie, "other-mill")
        first = await self.fabric()
        status, body, _ = await self.call("/api/supplier/fabrics", "POST", {**FABRIC, "reference": "pl-120"})
        self.assertEqual((status, body["detail"]["code"]), (409, "duplicate_reference"))
        await self.fabric(cookie=self.other_cookie)  # Same code in another factory is fine.
        second = await self.fabric({"reference": "PL-121"})
        status, body, _ = await self.call(f"/api/supplier/fabrics/{second['id']}", "PUT",
                                          {**FABRIC, "reference": first["reference"], "revision": 0})
        self.assertEqual((status, body["detail"]["code"]), (409, "duplicate_reference"))

    async def test_publication_requirements_archive_and_restore(self):
        await self.factory()
        bare = await self.fabric({"category": "", "construction": "", "composition": ""})
        status, body, _ = await self.call(f"/api/supplier/fabrics/{bare['id']}/publication", "PATCH",
                                          {"status": "published", "revision": 0})
        self.assertEqual((status, body["detail"]["code"]), (422, "not_publishable"))
        live = await self.fabric({"reference": "LIVE"}, publish=True)
        status, edited, _ = await self.call(f"/api/supplier/fabrics/{live['id']}", "PUT",
                                            {**FABRIC, "reference": "LIVE", "composition": "", "revision": live["revision"]})
        self.assertEqual((status, edited["status"]), (200, "draft"))
        status, archived, _ = await self.call(f"/api/supplier/fabrics/{live['id']}/archive", "PATCH", {"revision": edited["revision"]})
        self.assertEqual((status, archived["status"]), (200, "archived"))
        status, body, _ = await self.call(f"/api/supplier/fabrics/{live['id']}/publication", "PATCH",
                                          {"status": "published", "revision": archived["revision"]})
        self.assertEqual((status, body["detail"]["code"]), (409, "archived"))
        restored = await self.set_status(archived, "draft")
        self.assertEqual(restored["status"], "draft")

    # 7, 8, 9. publication visibility
    async def test_draft_and_archived_fabrics_are_hidden_publicly(self):
        await self.factory()
        draft = await self.fabric({"reference": "DRAFT"})
        live = await self.fabric({"reference": "LIVE"}, publish=True)
        archived = await self.fabric({"reference": "OLD"}, publish=True)
        status, archived_body, _ = await self.call(f"/api/supplier/fabrics/{archived['id']}/archive", "PATCH", {"revision": archived["revision"]})
        self.assertEqual(status, 200)
        self.assertEqual(await self.public_ids(), (200, [live["id"]]))
        self.assertEqual((await self.call(f"/api/fabrics/{live['id']}", cookie=None))[0], 200)
        for hidden in (draft, archived_body):
            self.assertEqual((await self.call(f"/api/fabrics/{hidden['id']}", cookie=None))[0], 404)

    async def test_fabrics_of_unpublished_factory_are_hidden_everywhere(self):
        await self.factory()
        live = await self.fabric(publish=True)
        self.assertEqual(await self.public_ids(), (200, [live["id"]]))
        await self.call("/api/supplier/factory/publication", "PATCH", {"status": "draft"})
        self.assertEqual((await self.public_ids())[0], 404)
        self.assertEqual((await self.call(f"/api/factories/{self.factories.documents[0]['_id']}/fabrics", cookie=None))[0], 404)
        self.assertEqual((await self.call(f"/api/fabrics/{live['id']}", cookie=None))[0], 404)
        # The listing itself was never changed; republishing the factory restores it.
        self.assertEqual(self.fabrics.documents[0]["status"], "published")
        await self.call("/api/supplier/factory/publication", "PATCH", {"status": "published"})
        self.assertEqual((await self.call(f"/api/fabrics/{live['id']}", cookie=None))[0], 200)

    async def test_invalid_and_unknown_public_ids_return_not_found(self):
        await self.factory()
        for value in ("not-an-id", "abcdefghijkl", str(ObjectId()), "0" * 25):
            with self.subTest(value=value):
                self.assertEqual((await self.call(f"/api/fabrics/{value}", cookie=None))[0], 404)
                self.assertEqual((await self.call(f"/api/supplier/fabrics/{value}"))[0], 404)
        self.assertEqual((await self.call("/api/factories/no-such-mill/fabrics", cookie=None))[0], 404)

    # 10. public allowlist
    async def test_public_responses_expose_only_allowlisted_fields(self):
        await self.factory()
        live = await self.fabric(publish=True)
        self.fabrics.documents[0]["private_notes"] = "private-notes"
        _, listing, _ = await self.call("/api/factories/test-weaving/fabrics", cookie=None)
        _, detail, _ = await self.call(f"/api/fabrics/{live['id']}", cookie=None)
        for item in (listing["items"][0], detail):
            for field in PRIVATE:
                self.assertNotIn(field, item)
            self.assertNotIn("private-notes", str(item))
            self.assertNotIn(str(self.supplier["_id"]), str(item))
            self.assertEqual(set(item["factory"]), {"id", "name", "slug", "city", "country"})
        self.assertEqual((detail["name"], detail["factory"]["slug"]), ("Organic Poplin", "test-weaving"))

    # 11. pagination and filters
    async def test_public_pagination_and_filters(self):
        await self.factory()
        for index in range(5):
            await self.fabric({"name": f"Fabric {index}", "reference": f"F-{index}",
                               "construction": "knit" if index % 2 else "woven",
                               "category": "Jersey" if index % 2 else "Twill"}, publish=True)
        first = (await self.call("/api/factories/test-weaving/fabrics?page_size=2", cookie=None))[1]
        second = (await self.call("/api/factories/test-weaving/fabrics?page_size=2&page=2", cookie=None))[1]
        self.assertEqual((first["total"], len(first["items"]), second["page"]), (5, 2, 2))
        self.assertTrue({item["id"] for item in first["items"]}.isdisjoint(item["id"] for item in second["items"]))
        self.assertEqual([item["name"] for item in first["items"]], ["Fabric 0", "Fabric 1"])
        for query, count in (("construction=knit", 2), ("construction=woven", 3), ("category=twill", 3),
                             ("category=twi", 0), ("q=fabric+3", 1), ("q=f-4", 1), ("q=organic", 5),
                             ("q=.*", 0), ("category=jersey&construction=woven", 0)):
            with self.subTest(query=query):
                self.assertEqual((await self.call("/api/factories/test-weaving/fabrics?" + query, cookie=None))[1]["total"], count)
        for query in ("page=0", "page_size=49", "construction=velvet", "q=" + "a" * 101):
            self.assertEqual((await self.call("/api/factories/test-weaving/fabrics?" + query, cookie=None))[0], 422)
        self.assertEqual((await self.call("/api/supplier/fabrics?page_size=51"))[0], 422)

    async def test_invalid_input_rejected(self):
        await self.factory()
        for change in ({"name": " "}, {"reference": "bad code!"}, {"reference": ""},
                       {"images": ["http://example.com/a.jpg"]}, {"images": ["javascript:alert(1)"]},
                       {"images": ["https://user:pw@example.com/a.jpg"]}, {"images": ["https://e.com/a.jpg"] * 9},
                       {"gsm": 0}, {"gsm": -5}, {"width_cm": 5000}, {"construction": "velvet"}, {"colors": [""]},
                       {"specifications": [{"label": "", "value": "x"}]},
                       {"commercial": {"price": {"amount": "1.234", "currency": "USD", "unit": "meter"}}},
                       {"commercial": {"price": {"amount": "-1", "currency": "USD", "unit": "meter"}}},
                       {"commercial": {"price": {"amount": "4", "currency": "usd", "unit": "meter"}}},
                       {"commercial": {"price": {"amount": "4", "currency": "USD"}}},
                       {"commercial": {"minimum_order": {"quantity": 0, "unit": "meter"}}},
                       {"commercial": {"payment": "cash"}}):
            with self.subTest(change=change):
                self.assertEqual((await self.call("/api/supplier/fabrics", "POST", {**FABRIC, **change}))[0], 422)
        self.assertEqual(self.fabrics.documents, [])

    async def test_indexes_declared(self):
        from fabrics import create_indexes
        await create_indexes(self.fabrics)
        self.assertIn(([("factory_id", 1), ("reference_key", 1)], {
            "unique": True, "name": "unique_fabric_reference", "partialFilterExpression": {
                "owner_id": {"$type": "objectId"}, "factory_id": {"$type": "objectId"},
                "reference_key": {"$type": "string"}}}), self.fabrics.indexes)
        self.assertEqual({options["name"] for _, options in self.fabrics.indexes},
                         {"unique_fabric_reference", "supplier_fabrics", "public_factory_fabrics"})


if __name__ == "__main__":
    unittest.main()
