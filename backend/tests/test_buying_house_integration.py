"""Integration of the buying-house demo with the supplier marketplace. Offline only."""
import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch

import buying_house_catalog
import factory_catalog
from marketplace_fakes import Collection, http
from test_signup_email_verification import load_main


class BuyingHouseIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        environment = patch.dict("os.environ", {"APP_ENV": "development", "FRONTEND_ORIGINS": "http://localhost:5173"})
        environment.start()
        self.addCleanup(environment.stop)
        self.module = load_main()
        self.app = self.module.app
        self.app.state.sessions = Collection()
        self.app.state.factories = self.factories = Collection(unique=("owner_id", "slug"))
        self.app.state.fabrics = Collection(unique=(("factory_id", "reference_key"),))
        self.module.buying_houses_collection = self.houses = Collection(unique=("id",))
        self.module.demo_factories_collection = self.demo = Collection(unique=("id",))

    def enable_demo(self, enabled=True):
        for module in (buying_house_catalog, factory_catalog):
            patcher = patch.object(module, "DEMO_DATA_ENABLED", enabled)
            patcher.start()
            self.addCleanup(patcher.stop)

    def routes(self, routes=None):
        # FastAPI 0.143 keeps included routers nested; walk them to see every route.
        for route in self.app.routes if routes is None else routes:
            nested = getattr(route, "original_router", None)
            yield from self.routes(nested.routes) if nested is not None else (route,)

    async def test_every_method_and_path_is_registered_once(self):
        routes = list(self.routes())
        self.assertIn("/api/supplier/fabrics", [route.path for route in routes])
        seen = [(method, route.path) for route in routes for method in getattr(route, "methods", ()) or ()]
        self.assertEqual(len(seen), len(set(seen)), "duplicate route registered")
        factory_routes = [route for route in routes if route.path == "/api/factories"]
        self.assertEqual([route.endpoint.__module__ for route in factory_routes], ["factories"])

    def test_demo_seeding_is_off_when_unset(self):
        for value, expected in ((None, False), ("false", False), ("true", True)):
            environment = {} if value is None else {"DEMO_DATA_ENABLED": value}
            with patch.dict("os.environ", environment, clear=True):
                spec = importlib.util.spec_from_file_location("fresh_catalog", Path(buying_house_catalog.__file__))
                fresh = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(fresh)
            self.assertIs(fresh.DEMO_DATA_ENABLED, expected, value)

    async def test_disabled_seeding_writes_nothing(self):
        self.enable_demo(False)
        await buying_house_catalog.seed_demo_buying_houses(self.houses)
        await factory_catalog.seed_demo_factories(self.demo)
        self.assertEqual((self.houses.documents, self.demo.documents), ([], []))

    async def test_demo_factories_stay_out_of_the_real_directory(self):
        self.enable_demo()
        for _ in range(2):  # Seeding is idempotent.
            await buying_house_catalog.seed_demo_buying_houses(self.houses)
            await factory_catalog.seed_demo_factories(self.demo)
        self.assertEqual((len(self.houses.documents), len(self.demo.documents)), (5, 5))
        self.assertEqual(self.factories.documents, [])
        status, body, _ = await http(self.app, "/api/factories")
        self.assertEqual((status, body["items"], body["total"]), (200, [], 0))
        status, demo, _ = await http(self.app, "/api/demo/factories")
        self.assertEqual(status, 200)
        self.assertEqual([item["sort_order"] for item in demo], sorted(item["sort_order"] for item in demo))
        self.assertTrue(all("_id" not in item and item["is_demo"] for item in demo))
        status, houses, _ = await http(self.app, "/api/buying-houses")
        self.assertEqual((status, len(houses)), (200, 5))
        # Every partner factory a demo house names exists in the demo collection.
        ids = {item["id"] for item in demo}
        self.assertTrue(all(set(house["factories"]) <= ids for house in houses))

    async def test_lifespan_never_seeds_or_indexes_real_factories(self):
        module = load_main()
        self.enable_demo()
        async with module.lifespan(module.app):
            pass
        module.buying_houses_collection.create_index.assert_awaited_once_with("id", unique=True)
        module.demo_factories_collection.create_index.assert_awaited_once_with("id", unique=True)
        self.assertEqual(module.demo_factories_collection.update_one.await_count, 5)
        indexed = [call.args[0] for call in module.factories_collection.create_index.await_args_list]
        self.assertNotIn("id", indexed)
        # The phone index change from the buying-house branch awaits a team decision.
        user_indexes = [call.args[0] for call in module.users_collection.create_index.await_args_list]
        self.assertNotIn("phone", user_indexes)


if __name__ == "__main__":
    unittest.main()
