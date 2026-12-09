import copy
import importlib.util
import sys
import unittest
from datetime import timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError, OperationFailure
from email_verification import hash_token
from email_delivery import EmailDeliveryError, EmailSubmissionUncertain


def load_main():
    # Never import database.py: it loads .env and constructs a real client.
    database = ModuleType("database")
    database.db = None
    database.client = SimpleNamespace(admin=SimpleNamespace(command=AsyncMock()), close=AsyncMock())
    database.users_collection = SimpleNamespace(
        create_index=AsyncMock(), insert_one=AsyncMock(), find_one=AsyncMock(), find=Mock()
    )
    database.fabrics_collection = SimpleNamespace(
        create_index=AsyncMock(), find=Mock(), find_one=AsyncMock()
    )
    database.sessions_collection = SimpleNamespace(
        create_index=AsyncMock(), insert_one=AsyncMock(), find_one=AsyncMock()
    )
    for name in (
        "quotations_collection",
        "carts_collection",
        "orders_collection",
        "messages_collection",
        "shipments_collection",
        "payments_collection",
        "buying_house_orders_collection",
        "buying_houses_collection",
        "notifications_collection",
        "buying_house_reviews_collection",
        "buying_house_issues_collection",
        "buyer_saves_collection",
    ):
        setattr(database, name, SimpleNamespace(create_index=AsyncMock()))
    spec = importlib.util.spec_from_file_location("offline_signup_main", Path(__file__).parents[1] / "main.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"database": database}):
        spec.loader.exec_module(module)
    return module


class FakeSender:
    def __init__(self, fail=False):
        self.messages = []
        self.fail = fail

    async def send_verification(self, recipient, token):
        self.messages.append((recipient, token))
        if self.fail:
            raise EmailDeliveryError("sensitive SMTP reply " + token)


class StatefulCollectionFake:
    def __init__(self, documents):
        self.documents = copy.deepcopy(documents)
        self.insert_attempts = 0

    async def insert_one(self, document):
        self.insert_attempts += 1
        if any(d["work_email"] == document["work_email"] for d in self.documents):
            raise DuplicateKeyError("duplicate", details={"keyPattern": {"work_email": 1}})
        if any(d["phone"] == document["phone"] for d in self.documents):
            raise DuplicateKeyError("duplicate", details={"keyPattern": {"phone": 1}})
        self.documents.append(copy.deepcopy(document))
        return SimpleNamespace(inserted_id="new-user")

    async def find_one(self, query):
        field, value = next(iter(query.items()))
        return next((copy.deepcopy(d) for d in self.documents if d.get(field) == value), None)


class CatalogCursor:
    def __init__(self, documents):
        self.documents = documents
        self.sort_call = None
        self.limit_value = None

    def sort(self, *args):
        self.sort_call = args
        return self

    def limit(self, value):
        self.limit_value = value
        return self

    def __aiter__(self):
        async def iterate():
            for document in self.documents:
                yield document
        return iterate()


class SignupTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.app = load_main()
        self.app.email_sender = FakeSender()
        self.data_country = "United States"
        self.data_website = "https://buyer.example"
        self.data_contact_person = "Buyer Contact"
        self.data = self.app.SignupData(full_name=" Buyer ", work_email="Buyer@example.com", phone="12345678", account_type="foreign_buyer", organization=" Company ", password="long-password")
        self.data.country = self.data_country
        self.data.website = self.data_website
        self.data.contact_person = self.data_contact_person
        self.documents = []

        async def insert(document):
            self.documents.append(copy.deepcopy(document))
            return SimpleNamespace(inserted_id="new-user")
        self.app.users_collection.insert_one.side_effect = insert

    async def test_signup_persists_hash_on_new_user_and_preserves_response(self):
        response = await self.app.register(self.data)
        recipient, token = self.app.email_sender.messages[0]
        doc = self.documents[0]
        self.assertEqual(recipient, "buyer@example.com")
        self.assertEqual(doc["work_email"], recipient)
        self.assertEqual(doc["full_name"], "Buyer")
        self.assertEqual(doc["organization"], "Company")
        self.assertEqual(doc["country"], "United States")
        self.assertEqual(doc["website"], "https://buyer.example")
        self.assertEqual(doc["contact_person"], "Buyer Contact")
        self.assertEqual(doc["buyer_approval_status"], "pending")
        self.assertFalse(doc["email_verified"])
        self.assertNotIn(token, doc.values())
        self.assertEqual(doc["email_verification_token_hash"], hash_token(token))
        self.assertEqual(doc["email_verification_expires_at"] - doc["email_verification_issued_at"], timedelta(minutes=30))
        self.assertTrue(self.app.password_hash.verify(self.data.password, doc["password_hash"]))
        self.assertEqual(response["message"], "Registration successful")
        self.assertEqual(response["user_id"], "new-user")
        self.assertTrue(response["email_verification_required"])
        self.assertTrue(response["approval_required"])
        self.assertEqual(response["buyer_approval_status"], "pending")
        self.assertEqual(response["verification_email_status"], "submitted")
        self.assertNotIn(token, str(response))
        self.app.users_collection.find_one.assert_not_awaited()
        route = next(r for r in self.app.app.routes if getattr(r, "path", None) == "/api/auth/register")
        self.assertEqual(route.status_code, 201)

    async def test_buying_house_can_register_without_foreign_buyer_details(self):
        data = self.data.model_copy(update={
            "account_type": "buying_house",
            "country": "Bangladesh",
            "website": "https://house.example",
            "contact_person": "House Contact",
            "description": "Small-batch apparel sourcing and quality services.",
            "public_email": "contact@house.example",
            "public_phone": "+1 555 0100",
            "services": ["Sourcing", "Quality inspection"],
            "specialties": ["Knitwear"],
            "success_stories": ["Example case study"],
        })

        response = await self.app.register(data)

        saved_user = self.documents[0]
        self.assertEqual(saved_user["account_type"], "buying_house")
        self.assertEqual(saved_user["buyer_approval_status"], "approved")
        self.assertEqual(saved_user["country"], "Bangladesh")
        self.assertEqual(saved_user["website"], "https://house.example")
        self.assertEqual(saved_user["contact_person"], "House Contact")
        self.assertEqual(saved_user["services"], ["Sourcing", "Quality inspection"])
        self.assertEqual(saved_user["specialties"], ["Knitwear"])
        self.assertEqual(saved_user["success_stories"], ["Example case study"])
        self.assertEqual(saved_user["public_email"], "contact@house.example")
        self.assertTrue(response["email_verification_required"])
        self.assertFalse(response["approval_required"])

    async def test_public_directory_returns_verified_profiles_and_demo_samples_when_enabled(self):
        house = {
            "_id": self.app.ObjectId("507f1f77bcf86cd799439011"),
            "account_type": "buying_house",
            "organization": "Public House",
            "email_verified": True,
            "public_email": "public@house.example",
            "services": ["Sourcing"],
            "success_stories": ["A case study"],
        }
        cursor = CatalogCursor([house])
        self.app.users_collection.find = Mock(return_value=cursor)
        with patch.dict("os.environ", {"BUYING_HOUSE_DEMO_MODE": "true"}):
            response = await self.app.list_buying_houses()
        self.assertEqual(response["items"][0]["public_email"], "public@house.example")
        self.assertEqual(response["items"][0]["services"], ["Sourcing"])
        self.assertFalse(response["items"][0]["is_sample"])
        self.assertEqual(sum(item["is_sample"] for item in response["items"]), 2)

    async def test_buying_house_order_stores_full_contact_snapshot_and_pending_payment(self):
        house_id = self.app.ObjectId("507f1f77bcf86cd799439011")
        buyer_id = self.app.ObjectId("507f1f77bcf86cd799439012")
        order_id = self.app.ObjectId("507f1f77bcf86cd799439013")
        self.app.users_collection.find_one.return_value = {
            "_id": house_id,
            "account_type": "buying_house",
            "email_verified": True,
            "organization": "Public House",
            "contact_person": "House Contact",
            "public_email": "public@house.example",
            "public_phone": "+1 555 0100",
            "website": "https://house.example",
            "work_email": "login@house.example",
        }
        self.app.buying_house_orders_collection.insert_one = AsyncMock(
            return_value=SimpleNamespace(inserted_id=order_id)
        )
        self.app.notifications_collection.insert_one = AsyncMock()
        data = self.app.BuyingHouseOrderData(
            buying_house_id=str(house_id),
            product_type="T-shirts",
            quantity=100,
            specifications="Cotton jersey, navy, 180 GSM",
            estimated_amount=1000,
            payment_plan="50_percent",
        )
        buyer = {
            "_id": buyer_id,
            "account_type": "foreign_buyer",
            "buyer_approval_status": "approved",
            "full_name": "Buyer",
            "organization": "Buyer Co",
            "work_email": "buyer@example.com",
            "phone": "15550101",
        }

        response = await self.app.create_buying_house_order(
            data, self.app.BackgroundTasks(), buyer
        )

        stored = self.app.buying_house_orders_collection.insert_one.call_args.args[0]
        self.assertEqual(stored["payment_status"], "pending")
        self.assertEqual(stored["payment_due"], 500)
        self.assertEqual(stored["buyer_email"], "buyer@example.com")
        self.assertEqual(stored["buying_house_email"], "public@house.example")
        self.assertEqual(response["id"], str(order_id))
        self.assertEqual(response["amount_paid"], 0.0)
        self.assertEqual(response["status_history"][0]["status"], "submitted")
        self.app.notifications_collection.insert_one.assert_awaited_once()

    async def test_failure_retains_created_account_without_exposing_error(self):
        self.app.email_sender = FakeSender(fail=True)
        response = await self.app.register(self.data)
        self.assertEqual(len(self.documents), 1)
        self.assertFalse(self.documents[0]["email_verified"])
        self.assertEqual(response["message"], "Registration successful")
        self.assertEqual(response["verification_email_status"], "failed")
        self.assertIn("Log in to request another verification email", response["verification_email_message"])
        self.assertNotIn(self.app.email_sender.messages[0][1], str(response))
        self.assertNotIn("sensitive SMTP", str(response))

    async def test_foreign_buyer_details_are_required(self):
        incomplete = self.data.model_copy(update={"country": None})
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.register(incomplete)
        self.assertEqual(caught.exception.status_code, 422)
        self.assertEqual(self.documents, [])
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_resend_verification_rotates_token_without_disclosing_account_state(self):
        self.app.users_collection.update_one = AsyncMock(
            return_value=SimpleNamespace(matched_count=1)
        )

        response = await self.app.resend_verification(
            self.app.VerificationResendData(work_email="Buyer@example.com")
        )

        self.assertIn("If this address belongs to an unverified account", response["message"])
        self.assertIn("This does not confirm delivery", response["message"])
        self.assertEqual(self.app.email_sender.messages[0][0], "buyer@example.com")
        token = self.app.email_sender.messages[0][1]
        update = self.app.users_collection.update_one.call_args.args[1]["$set"]
        self.assertEqual(update["email_verification_token_hash"], hash_token(token))
        self.assertEqual(
            self.app.users_collection.update_one.call_args.args[0]["work_email"],
            "buyer@example.com",
        )
        self.assertEqual(
            self.app.users_collection.update_one.call_args.args[0]["email_verified"],
            {"$ne": True},
        )

    async def test_resend_verification_does_not_send_when_request_is_not_eligible(self):
        self.app.users_collection.update_one = AsyncMock(
            return_value=SimpleNamespace(matched_count=0)
        )

        response = await self.app.resend_verification(
            self.app.VerificationResendData(work_email="unknown@example.com")
        )

        self.assertIn("If this address belongs to an unverified account", response["message"])
        self.assertIn("This does not confirm delivery", response["message"])
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_public_signup_cannot_create_admin_accounts(self):
        with self.assertRaises(ValidationError):
            self.app.SignupData(
                full_name="Admin User",
                work_email="admin@example.com",
                phone="12345678",
                account_type="admin_authority",
                organization="TexTech",
                password="long-password",
            )

    async def test_duplicate_phone_is_rejected(self):
        existing = {
            "work_email": "existing@example.com",
            "phone": "15551234567",
        }
        collection = StatefulCollectionFake([existing])
        self.data.phone = "+1 (555) 123-4567"
        self.app.users_collection = collection
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.register(self.data)
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(collection.documents, [existing])
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_catalog_search_applies_every_selected_filter_and_bounds_results(self):
        cursor = CatalogCursor([{"_id": "fabric-1", "status": "approved", "name": "Cotton"}])
        self.app.fabrics_collection.find = Mock(return_value=cursor)
        result = await self.app.search_fabrics(
            keyword="cotton",
            fabric_type="knit",
            composition="95% cotton",
            min_gsm=150,
            max_gsm=220,
            colour="navy",
            min_price=1.5,
            max_price=4.25,
            min_moq=100,
            max_moq=500,
            availability="available",
            season="winter",
        )
        query = self.app.fabrics_collection.find.call_args.args[0]
        filters = query["$and"]
        self.assertEqual(len(filters), 10)
        self.assertEqual(filters[0], {"status": "approved"})
        self.assertEqual(filters[2], {"fabric_type": {"$regex": "knit", "$options": "i"}})
        self.assertEqual(filters[5], {"gsm": {"$gte": 150, "$lte": 220}})
        self.assertEqual(filters[6], {"price_usd": {"$gte": 1.5, "$lte": 4.25}})
        self.assertEqual(filters[7], {"moq": {"$gte": 100, "$lte": 500}})
        self.assertIn({"availability": "available"}, filters)
        self.assertIn({"season_suitability": {"$in": ["winter"]}}, filters)
        self.assertEqual(cursor.limit_value, 100)
        self.assertEqual(result["items"][0]["gsm"], "Unavailable")
        self.assertEqual(result["items"][0]["supplier"]["approved_certificates"], "Unavailable")

    async def test_catalog_search_filters_by_selected_supplier(self):
        supplier_id = "507f1f77bcf86cd799439011"
        self.app.fabrics_collection.find = Mock(return_value=CatalogCursor([]))

        await self.app.search_fabrics(
            keyword=None,
            fabric_type=None,
            composition=None,
            min_gsm=None,
            max_gsm=None,
            colour=None,
            min_price=None,
            max_price=None,
            min_moq=None,
            max_moq=None,
            availability=None,
            season=None,
            supplier_id=supplier_id,
        )

        filters = self.app.fabrics_collection.find.call_args.args[0]["$and"]
        self.assertIn(
            {"supplier_id": {"$in": [self.app.ObjectId(supplier_id), supplier_id]}},
            filters,
        )

    async def test_catalog_search_rejects_invalid_supplier_id(self):
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.search_fabrics(
                keyword=None,
                fabric_type=None,
                composition=None,
                min_gsm=None,
                max_gsm=None,
                colour=None,
                min_price=None,
                max_price=None,
                min_moq=None,
                max_moq=None,
                availability=None,
                season=None,
                supplier_id="not-an-id",
            )

        self.assertEqual(caught.exception.status_code, 422)

    async def test_pending_foreign_buyer_is_denied_buyer_transactions(self):
        with self.assertRaises(self.app.HTTPException) as caught:
            self.app.require_buyer({
                "account_type": "foreign_buyer",
                "buyer_approval_status": "pending",
            })
        self.assertEqual(caught.exception.status_code, 403)
        approved = {
            "account_type": "foreign_buyer",
            "buyer_approval_status": "approved",
        }
        self.assertIs(self.app.require_buyer(approved), approved)

    async def test_duplicate_email_does_not_update_existing_account_or_send(self):
        existing = {
            "_id": "original", "full_name": "Original User", "work_email": "buyer@example.com",
            "phone": "99999999", "account_type": "textile_supplier", "organization": "Old Company",
            "password_hash": "old-hash", "email_verified": True, "phone_verified": False,
            "email_verification_token_hash": "old-token-hash", "custom": {"tags": ["preserve"]},
        }
        collection = StatefulCollectionFake([existing])
        before = copy.deepcopy(collection.documents)
        self.app.users_collection = collection
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.register(self.data)
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(collection.documents, before)
        self.assertEqual(self.app.email_sender.messages, [])
        self.assertEqual(collection.insert_attempts, 1)

    async def test_duplicate_without_key_metadata_checks_existing_email(self):
        self.app.users_collection.insert_one.side_effect = DuplicateKeyError("secret")
        self.app.users_collection.find_one.return_value = {"_id": "existing"}
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.register(self.data)
        self.assertEqual(caught.exception.status_code, 409)
        self.app.users_collection.find_one.assert_awaited_once_with({"work_email": "buyer@example.com"})
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_token_collision_retries_new_token(self):
        seen = []
        async def insert(document):
            seen.append(copy.deepcopy(document))
            if len(seen) == 1:
                document["_id"] = "failed-id"
                raise DuplicateKeyError("secret", details={"keyPattern": {"email_verification_token_hash": 1}})
            return SimpleNamespace(inserted_id="new-user")
        self.app.users_collection.insert_one.side_effect = insert
        response = await self.app.register(self.data)
        self.assertEqual(response["verification_email_status"], "submitted")
        self.assertNotEqual(seen[0]["email_verification_token_hash"], seen[1]["email_verification_token_hash"])
        self.assertNotIn("_id", seen[1])
        self.assertEqual(hash_token(self.app.email_sender.messages[0][1]), seen[1]["email_verification_token_hash"])

    async def test_collision_retries_are_bounded(self):
        self.app.users_collection.insert_one.side_effect = DuplicateKeyError("secret", details={"keyPattern": {"email_verification_token_hash": 1}})
        with self.assertRaises(self.app.HTTPException) as caught:
            await self.app.register(self.data)
        self.assertEqual(caught.exception.status_code, 503)
        self.assertEqual(self.app.users_collection.insert_one.await_count, 3)
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_insert_failure_never_sends_email(self):
        self.app.users_collection.insert_one.side_effect = RuntimeError("offline DB failure")
        with self.assertRaises(RuntimeError):
            await self.app.register(self.data)
        self.assertEqual(self.app.email_sender.messages, [])

    async def test_startup_declares_partial_unique_index(self):
        async with self.app.lifespan(self.app.app):
            pass
        self.app.users_collection.create_index.assert_any_await("work_email", unique=True)
        self.app.users_collection.create_index.assert_any_await(
            "phone", unique=True,
            partialFilterExpression={"phone": {"$type": "string"}},
        )
        self.app.fabrics_collection.create_index.assert_awaited_once_with(
            [("status", 1), ("name", 1)]
        )
        self.app.users_collection.create_index.assert_any_await(
            "email_verification_token_hash", name=self.app.TOKEN_INDEX_NAME, unique=True,
            partialFilterExpression={"email_verification_token_hash": {"$type": "string"}},
        )
        self.app.client.close.assert_awaited_once()

    async def test_startup_accepts_existing_legacy_phone_unique_index(self):
        self.app.users_collection.create_index.side_effect = [
            None,
            OperationFailure("same index name with different options", 86),
            None,
            None,
        ]
        self.app.users_collection.index_information = AsyncMock(return_value={
            "_id_": {"key": [("_id", 1)]},
            "phone_1": {"key": [("phone", 1)], "unique": True},
        })

        async with self.app.lifespan(self.app.app):
            pass

        self.app.users_collection.index_information.assert_awaited_once()
        self.app.client.close.assert_awaited_once()

    async def test_index_failure_aborts_startup_safely(self):
        self.app.users_collection.create_index.side_effect = [
            None, None, RuntimeError("secret provider data")
        ]
        with self.assertRaisesRegex(RuntimeError, "uniqueness index initialization failed") as caught:
            async with self.app.lifespan(self.app.app):
                self.fail("Startup must not complete")
        self.assertNotIn("secret provider data", str(caught.exception))
        self.app.client.close.assert_awaited_once()

    async def test_uncertain_delivery_retains_unverified_account(self):
        self.app.email_sender = SimpleNamespace(send_verification=AsyncMock(side_effect=EmailSubmissionUncertain("private reply")))
        response = await self.app.register(self.data)
        self.assertEqual(response["verification_email_status"], "uncertain")
        self.assertEqual(response["message"], "Registration successful")
        self.assertTrue(response["email_verification_required"])
        self.assertFalse(self.documents[0]["email_verified"])
        self.assertIn("may still arrive", response["verification_email_message"])
        self.assertNotIn("private reply", str(response))

    async def test_unexpected_sender_error_is_not_claimed_as_confirmed_failure(self):
        self.app.email_sender = SimpleNamespace(send_verification=AsyncMock(side_effect=RuntimeError("private reply")))
        response = await self.app.register(self.data)
        self.assertEqual(response["verification_email_status"], "uncertain")
        self.assertFalse(self.documents[0]["email_verified"])
        self.assertNotIn("private reply", str(response))
