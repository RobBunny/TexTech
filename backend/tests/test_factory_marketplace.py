"""HTTP-level marketplace/session tests. MongoDB and SMTP are never constructed."""
import asyncio
import copy
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from pymongo.errors import OperationFailure

from marketplace_fakes import Collection, http
from test_signup_email_verification import load_main
from sessions import digest, settings

PROFILE = {"name": "Test Weaving Mill", "slug": "test-weaving", "short_description": "Woven textiles",
    "country": "Bangladesh", "city": "Dhaka", "specialties": ["Weaving"],
    "fabric_categories": ["Cotton"], "product_categories": ["Shirts"]}


class MarketplaceTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.environment = patch.dict("os.environ", {"APP_ENV": "development", "FRONTEND_ORIGINS": "http://localhost:5173"})
        self.environment.start()
        self.addCleanup(self.environment.stop)
        self.module = load_main()
        self.app = self.module.app
        self.users = Collection(unique=("work_email",))
        self.factories = Collection(unique=("owner_id", "slug"))
        self.sessions = Collection()
        self.module.users_collection = self.users
        self.app.state.sessions = self.sessions
        self.app.state.factories = self.factories
        self.supplier = await self.add_user("textile_supplier", "supplier@example.com")
        self.other = await self.add_user("textile_supplier", "other@example.com")
        self.buyer = await self.add_user("buying_house", "buyer@example.com")
        self.cookie = await self.signin(self.supplier)

    async def add_user(self, role, email):
        user = {"_id": ObjectId(), "account_type": role, "work_email": email,
            "password_hash": self.module.password_hash.hash("offline-password"),
            "full_name": "Offline user", "organization": "Offline organization", "email_verified": True,
            "phone": "private-phone", "email_verification_token_hash": "private-verification",
            "password_reset_token_hash": "private-reset"}
        await self.users.insert_one(user)
        return user

    async def signin(self, user):
        status, body, headers = await http(self.app, "/api/auth/login", "POST", {
            "work_email": user["work_email"], "password": "offline-password", "account_type": user["account_type"]})
        self.assertEqual(status, 200)
        self.assertEqual(set(body), {"user_id", "full_name", "organization", "account_type"})
        return headers[b"set-cookie"].decode().split(";", 1)[0]

    async def call(self, path="/api/supplier/factory", method="GET", body=None, cookie="default", **kwargs):
        return await http(self.app, path, method, body, self.cookie if cookie == "default" else cookie, **kwargs)

    async def create(self, profile=None, cookie="default"):
        status, body, _ = await self.call(method="POST", body=profile or PROFILE, cookie=cookie)
        self.assertEqual(status, 201, body)
        return body

    async def publish(self, cookie="default", status="published"):
        return await self.call("/api/supplier/factory/publication", "PATCH", {"status": status}, cookie=cookie)

    async def test_create_own_retrieve_update_and_duplicate(self):
        created = await self.create()
        self.assertEqual(created["status"], "draft")
        self.assertNotIn("owner_id", created)
        self.assertEqual((await self.call())[1], created)
        status, changed, _ = await self.call(method="PUT", body={**PROFILE, "name": "Updated Mill"})
        self.assertEqual((status, changed["name"]), (200, "Updated Mill"))
        self.assertEqual((await self.call(method="POST", body={**PROFILE, "slug": "second-profile"}))[0], 409)
        self.assertEqual(len(self.factories.documents), 1)

    async def test_concurrent_create_has_one_winner(self):
        results = await asyncio.gather(*(self.call(method="POST", body={**PROFILE, "slug": f"concurrent-{i}"}) for i in range(2)))
        self.assertEqual(sorted(result[0] for result in results), [201, 409])

    async def test_other_supplier_cannot_read_update_or_publish_owner_profile(self):
        original = await self.create()
        other_cookie = await self.signin(self.other)
        for method, path, body in (("GET", "/api/supplier/factory", None),
            ("PUT", "/api/supplier/factory", {**PROFILE, "name": "Hijacked"}),
            ("PATCH", "/api/supplier/factory/publication", {"status": "published"})):
            self.assertEqual((await self.call(path, method, body, other_cookie))[0], 404)
        self.assertEqual((await self.call())[1], original)
        # There is deliberately no arbitrary-id management route.
        self.assertEqual((await self.call(f"/api/supplier/factory/{original['id']}", "PUT", PROFILE, other_cookie))[0], 404)
        self.assertEqual((await self.call(method="PUT", body={**PROFILE, "owner_id": str(self.other["_id"])}))[0], 422)

    async def test_suppliers_with_profiles_cannot_change_each_other(self):
        await self.create()
        other_cookie = await self.signin(self.other)
        await self.create({**PROFILE, "slug": "other-mill"}, other_cookie)
        self.assertEqual((await self.call(method="PUT", body={**PROFILE, "slug": "other-mill"}))[0], 409)
        await self.call(method="PUT", body={**PROFILE, "name": "My change"})
        self.assertEqual((await self.call(cookie=other_cookie))[1]["name"], PROFILE["name"])

    async def test_authentication_and_buyer_roles_protect_all_management_operations(self):
        buyer_cookie = await self.signin(self.buyer)
        for cookie, expected in ((None, 401), (buyer_cookie, 403)):
            for path, method, body in (("/api/supplier/factory", "GET", None),
                ("/api/supplier/factory", "POST", PROFILE), ("/api/supplier/factory", "PUT", PROFILE),
                ("/api/supplier/factory/publication", "PATCH", {"status": "published"})):
                self.assertEqual((await self.call(path, method, body, cookie))[0], expected)

    async def test_published_directory_details_and_unpublish(self):
        created = await self.create()
        self.assertEqual((await self.call("/api/factories", cookie=None))[1]["total"], 0)
        self.assertEqual((await self.call("/api/factories/test-weaving", cookie=None))[0], 404)
        self.assertEqual((await self.publish())[0], 200)
        status, result, _ = await self.call("/api/factories", cookie=None)
        self.assertEqual((status, result["total"]), (200, 1))
        for identifier in ("test-weaving", created["id"]):
            self.assertEqual((await self.call(f"/api/factories/{identifier}", cookie=None))[0], 200)
        self.assertEqual((await self.publish(status="draft"))[0], 200)
        self.assertEqual((await self.call("/api/factories", cookie=None))[1]["total"], 0)
        self.assertEqual((await self.call("/api/factories/test-weaving", cookie=None))[0], 404)

    async def test_public_field_allowlist_ignores_private_information(self):
        await self.create()
        self.factories.documents[0].update({"private_notes": "private-notes", **{key: value for key, value in self.supplier.items() if key in ("password_hash", "phone", "work_email", "email_verification_token_hash", "password_reset_token_hash")}})
        await self.publish()
        for path in ("/api/factories", "/api/factories/test-weaving"):
            result = (await self.call(path, cookie=None))[1]
            for secret in ("owner_id", "private_notes", "work_email", "password_hash", "email_verification_token_hash", "password_reset_token_hash", "private-phone"):
                self.assertNotIn(secret, str(result))

    async def test_search_filters_literal_escaping_and_combination(self):
        await self.create(); await self.publish()
        for query, count in (("q=weav", 1), ("q=WEAV", 1), ("q=absent", 0), ("q=.*", 0),
            ("country=bangladesh", 1), ("city=dhaka", 1), ("specialty=weaving", 1),
            ("fabric_category=cotton", 1), ("product_category=shirts", 1),
            ("specialty=weav", 0), ("country=Bangladesh&fabric_category=Cotton&product_category=Shirts", 1),
            ("country=Bangladesh&city=Other", 0)):
            with self.subTest(query=query):
                self.assertEqual((await self.call("/api/factories?" + query, cookie=None))[1]["total"], count)

    async def test_pagination_stable_order_and_limits(self):
        for i in range(5):
            await self.factories.insert_one({**PROFILE, "owner_id": ObjectId(), "slug": f"mill-{i}", "name": "Same name", "status": "published"})
        first = (await self.call("/api/factories?page_size=2", cookie=None))[1]
        second = (await self.call("/api/factories?page_size=2&page=2", cookie=None))[1]
        self.assertEqual((first["total"], len(first["items"]), second["page"]), (5, 2, 2))
        self.assertTrue(set(item["id"] for item in first["items"]).isdisjoint(item["id"] for item in second["items"]))
        self.assertEqual((await self.call("/api/factories?page=99", cookie=None))[1]["items"], [])
        for query in ("page=0", "page=-1", "page=10001", "page_size=0", "page_size=49", "page=abc", "q=" + "a"*101):
            self.assertEqual((await self.call("/api/factories?" + query, cookie=None))[0], 422)

    async def test_minimal_draft_and_publication_validation(self):
        await self.create({"name": "Minimal", "slug": "minimal"})
        self.assertEqual((await self.publish())[0], 422)
        await self.call(method="PUT", body=PROFILE)
        self.assertEqual((await self.publish())[0], 200)
        await self.call(method="PUT", body={"name": "Incomplete", "slug": "minimal"})
        self.assertEqual((await self.call())[1]["status"], "draft")
        self.assertEqual((await self.call("/api/factories", cookie=None))[1]["total"], 0)

    async def test_invalid_input_rejected_and_unknown_ownership_fields_forbidden(self):
        for change in ({"name": "  "}, {"slug": "INVALID SLUG"}, {"images": ["javascript:alert(1)"]},
            {"images": ["http://example.com/image.jpg"]}, {"public_email": "bad email"},
            {"owner_id": "someone-else"}, {"status": "published"}, {"specialties": [" " ]},
            {"fabric_categories": ["x"] * 21}):
            self.assertEqual((await self.call(method="POST", body={**PROFILE, **change}))[0], 422)

    async def test_cookie_hash_storage_current_user_logout_and_replay(self):
        token = self.cookie.split("=", 1)[1]
        session = self.sessions.documents[0]
        self.assertEqual(session["_id"], digest(token))
        self.assertNotIn(token, str(session))
        status, user, headers = await self.call("/api/auth/me")
        self.assertEqual(status, 200)
        self.assertEqual(user["account_type"], "textile_supplier")
        self.assertNotIn("password", str(user))
        self.assertEqual(headers[b"cache-control"], b"no-store")
        status, _, headers = await self.call("/api/auth/logout", "POST")
        self.assertEqual(status, 200)
        self.assertIn(b"Max-Age=0", headers[b"set-cookie"])
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)
        self.assertEqual(len(self.sessions.documents), 0)

    async def test_expired_forged_and_password_changed_sessions_fail(self):
        self.assertEqual((await self.call("/api/auth/me", cookie="textech_marketplace_session=" + "A"*43))[0], 401)
        self.sessions.documents[0]["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)
        self.cookie = await self.signin(self.supplier)
        self.users.documents[0]["password_hash"] = self.module.password_hash.hash("changed-password")
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)

    async def test_deleted_or_unverified_account_cannot_keep_session(self):
        self.users.documents[0]["email_verified"] = False
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)
        self.users.documents.pop(0)
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)

    async def test_login_rotates_session_and_cookie_flags(self):
        status, _, headers = await self.call("/api/auth/login", "POST", {
            "work_email": self.supplier["work_email"], "password": "offline-password", "account_type": "textile_supplier"})
        self.assertEqual(status, 200)
        cookie = headers[b"set-cookie"].decode()
        for attribute in ("HttpOnly", "SameSite=lax", "Path=/", "Max-Age=86400"):
            self.assertIn(attribute, cookie)
        self.assertNotIn("Secure", cookie)
        self.assertEqual(len(self.sessions.documents), 1)
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)

    async def test_production_cookie_secure_and_requires_https_origins(self):
        with patch.dict("os.environ", {"APP_ENV": "production", "FRONTEND_ORIGINS": "https://textech.example"}):
            status, _, headers = await self.call("/api/auth/login", "POST", {
                "work_email": self.supplier["work_email"], "password": "offline-password", "account_type": "textile_supplier"}, origin="https://textech.example")
            self.assertEqual(status, 200)
            self.assertIn(b"__Host-textech_marketplace_session", headers[b"set-cookie"])
            self.assertIn(b"Secure", headers[b"set-cookie"])
        with patch.dict("os.environ", {"APP_ENV": "production"}):
            with self.assertRaises(RuntimeError): settings()

    async def test_cross_site_and_missing_origins_rejected(self):
        for origin in (None, "https://attacker.invalid", "null"):
            self.assertEqual((await self.call(method="POST", body=PROFILE, origin=origin))[0], 403)
            self.assertEqual((await self.call("/api/auth/logout", "POST", origin=origin))[0], 403)
            self.assertEqual((await self.call("/api/auth/login", "POST", {}, origin=origin))[0], 403)
        self.assertEqual((await self.call("/api/auth/me"))[0], 200)

    async def test_admin_self_registration_rejected_without_database_or_email(self):
        self.module.email_sender.send_verification = AsyncMock()
        before = copy.deepcopy(self.users.documents)
        status, _, _ = await self.call("/api/auth/register", "POST", {"full_name": "Admin", "work_email": "admin@example.com", "phone": "12345678", "organization": "Company", "account_type": "admin_authority", "password": "offline-password"})
        self.assertEqual(status, 422)
        self.assertEqual(self.users.documents, before)
        self.module.email_sender.send_verification.assert_not_awaited()

    async def test_existing_controlled_admin_can_still_login(self):
        admin = await self.add_user("admin_authority", "admin@example.com")
        cookie = await self.signin(admin)
        self.assertEqual((await self.call("/api/auth/me", cookie=cookie))[1]["account_type"], "admin_authority")
        self.assertEqual((await self.call(cookie=cookie))[0], 403)

    async def test_database_errors_are_sanitized(self):
        with patch.object(self.factories, "find_one", new=AsyncMock(side_effect=OperationFailure("private provider data"))):
            status, body, _ = await self.call()
        self.assertEqual(status, 503)
        self.assertNotIn("private", str(body))

    async def test_indexes_enforce_ownership_slug_and_expiry(self):
        from factories import create_indexes
        await create_indexes(self.sessions, self.factories)
        self.assertIn(("owner_id", {"unique": True, "name": "one_factory_per_supplier"}), self.factories.indexes)
        self.assertIn(("slug", {"unique": True, "name": "unique_factory_slug"}), self.factories.indexes)
        self.assertIn(("expires_at", {"expireAfterSeconds": 0, "name": "session_expiry"}), self.sessions.indexes)

    async def test_password_reset_endpoint_invalidates_existing_session(self):
        from password_reset import create_reset_token_fields
        token, fields = create_reset_token_fields()
        self.users.documents[0].update(fields)
        status, _, _ = await self.call("/api/auth/reset-password", "POST", {"token": token, "new_password": "replacement-password"}, cookie=None)
        self.assertEqual(status, 200)
        self.assertTrue(self.users.documents[0]["email_verified"])
        self.assertEqual((await self.call("/api/auth/me"))[0], 401)
        self.assertEqual((await self.call("/api/auth/login", "POST", {"work_email": self.supplier["work_email"], "password": "replacement-password", "account_type": "textile_supplier"}, cookie=None))[0], 200)

    async def test_concurrent_edit_prevents_publication_of_stale_profile(self):
        await self.create()
        original = self.factories.find_one_and_update

        async def intervening_edit(query, update, **kwargs):
            self.factories.documents[0]["revision"] += 1
            self.factories.documents[0]["country"] = ""
            return await original(query, update, **kwargs)

        with patch.object(self.factories, "find_one_and_update", side_effect=intervening_edit):
            self.assertEqual((await self.publish())[0], 409)
        self.assertEqual(self.factories.documents[0]["status"], "draft")

    async def test_invalid_authentication_inputs_are_not_echoed(self):
        status, body, _ = await self.call("/api/auth/login", "POST", {"work_email": "private-invalid-email", "password": "secret" * 100, "account_type": "bad-role"}, cookie=None)
        self.assertEqual(status, 422)
        self.assertNotIn("private-invalid-email", str(body))
        self.assertNotIn("secret", str(body))
