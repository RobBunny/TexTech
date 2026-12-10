"""Marketplace sessions are isolated from the other TexTech app's `sessions`.

Offline only: the database module is stubbed, so no .env, MongoDB or SMTP is used.
"""
import ast
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from bson import ObjectId

from marketplace_fakes import Collection, http
from sessions import cookie_name, digest
from test_signup_email_verification import load_main

DATABASE_SOURCE = Path(__file__).parents[1] / "database.py"


def bound_collection_names():
    """Map each `<name> = db["<collection>"]` binding in database.py, read as source."""
    bindings = {}
    for node in ast.parse(DATABASE_SOURCE.read_text(encoding="utf-8")).body:
        if (isinstance(node, ast.Assign) and isinstance(node.value, ast.Subscript)
                and isinstance(node.value.value, ast.Name) and node.value.value.id == "db"
                and isinstance(node.value.slice, ast.Constant)):
            for target in node.targets:
                bindings[target.id] = node.value.slice.value
    return bindings


class SessionSeparationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        environment = patch.dict("os.environ", {"APP_ENV": "development", "FRONTEND_ORIGINS": "http://localhost:5173"})
        environment.start()
        self.addCleanup(environment.stop)
        self.module = load_main()
        self.app = self.module.app
        # One fake database: the marketplace's own collection beside the other app's
        # `sessions`, which holds one of its documents and its own indexes.
        self.tasmia = Collection(unique=("token_hash",))
        self.tasmia.indexes = [("token_hash", {"unique": True}), ("expires_at", {"expireAfterSeconds": 0})]
        await self.tasmia.insert_one({"token_hash": "f" * 64, "user_id": str(ObjectId()), "account_type": "foreign_buyer",
                                      "created_at": datetime.now(timezone.utc),
                                      "expires_at": datetime.now(timezone.utc) + timedelta(hours=12)})
        self.tasmia_before = ([dict(item) for item in self.tasmia.documents], list(self.tasmia.indexes))
        self.collections = {"sessions": self.tasmia, "marketplace_sessions": Collection()}
        self.sessions = self.collections[bound_collection_names()["sessions_collection"]]
        self.app.state.sessions = self.sessions
        self.app.state.factories = Collection(unique=("owner_id", "slug"))
        self.module.users_collection = self.users = Collection(unique=("work_email",))
        self.first = await self.add_user("first@example.com")
        self.second = await self.add_user("second@example.com")

    async def add_user(self, email):
        user = {"_id": ObjectId(), "account_type": "textile_supplier", "work_email": email, "email_verified": True,
                "password_hash": self.module.password_hash.hash("offline-password"),
                "full_name": "Offline user", "organization": "Offline organization"}
        await self.users.insert_one(user)
        return user

    async def signin(self, user):
        status, _, headers = await http(self.app, "/api/auth/login", "POST", {
            "work_email": user["work_email"], "password": "offline-password", "account_type": "textile_supplier"})
        self.assertEqual(status, 200)
        return headers[b"set-cookie"].decode().split(";", 1)[0]

    async def me(self, cookie):
        return (await http(self.app, "/api/auth/me", cookie=cookie))[0]

    def assert_tasmia_untouched(self):
        self.assertEqual(([dict(item) for item in self.tasmia.documents], self.tasmia.indexes), self.tasmia_before)

    def test_database_binds_marketplace_sessions_collection(self):
        bindings = bound_collection_names()
        self.assertEqual(bindings["sessions_collection"], "marketplace_sessions")
        self.assertNotIn("sessions", bindings.values())

    async def test_marketplace_users_hold_simultaneous_sessions(self):
        first, second = await self.signin(self.first), await self.signin(self.second)
        self.assertEqual((await self.me(first), await self.me(second)), (200, 200))
        self.assertEqual(len(self.sessions.documents), 2)
        self.assertEqual({doc["user_id"] for doc in self.sessions.documents}, {self.first["_id"], self.second["_id"]})
        self.assert_tasmia_untouched()

    async def test_logout_deletes_only_the_callers_session(self):
        first, second = await self.signin(self.first), await self.signin(self.second)
        status, _, _ = await http(self.app, "/api/auth/logout", "POST", cookie=first)
        self.assertEqual(status, 200)
        self.assertEqual([doc["_id"] for doc in self.sessions.documents], [digest(second.split("=", 1)[1])])
        self.assertEqual((await self.me(first), await self.me(second)), (401, 200))
        self.assert_tasmia_untouched()

    async def test_startup_and_session_lifecycle_leave_tasmia_sessions_untouched(self):
        module = load_main()
        module.sessions_collection = self.sessions
        async with module.lifespan(module.app):
            pass
        self.assertIn(("expires_at", {"expireAfterSeconds": 0, "name": "session_expiry"}), self.sessions.indexes)
        self.assertIn(("user_id", {"name": "session_user"}), self.sessions.indexes)
        cookie = await self.signin(self.first)
        self.assertEqual(await self.me(cookie), 200)
        await http(self.app, "/api/auth/logout", "POST", cookie=cookie)
        self.assert_tasmia_untouched()

    async def test_cookie_name_is_distinct_from_the_other_apps_cookie(self):
        self.assertEqual(cookie_name(), "textech_marketplace_session")
        with patch.dict("os.environ", {"APP_ENV": "production", "FRONTEND_ORIGINS": "https://textech.example"}):
            self.assertEqual(cookie_name(), "__Host-textech_marketplace_session")
        cookie = await self.signin(self.first)
        self.assertTrue(cookie.startswith("textech_marketplace_session="))
        token = cookie.split("=", 1)[1]
        # The same valid token under the other app's cookie name is not accepted.
        self.assertEqual(await self.me("textech_session=" + token), 401)
        self.assertEqual(await self.me(cookie), 200)


if __name__ == "__main__":
    unittest.main()
