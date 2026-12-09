import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import BackgroundTasks
from bson import ObjectId

from test_signup_email_verification import load_main


class PaymentCollection:
    def __init__(self, document):
        self.document = document

    async def find_one(self, query):
        return self.document.copy() if query.get("tran_id") == self.document["tran_id"] else None

    async def update_one(self, query, update, upsert=False):
        self.document.update(update["$set"])
        return SimpleNamespace(matched_count=1)


class OrderCollection:
    def __init__(self, document):
        self.document = document

    async def find_one(self, query):
        return self.document.copy() if query.get("_id") == self.document["_id"] else None

    async def update_one(self, query, update, upsert=False):
        if self.document["payment_status"] == "paid":
            return SimpleNamespace(matched_count=0)
        self.document.update(update["$set"])
        return SimpleNamespace(matched_count=1)


class BuyingHouseOrderCollection:
    def __init__(self, document):
        self.document = document

    async def find_one(self, query):
        if query.get("_id") != self.document["_id"]:
            return None
        transaction = query.get("payment_transaction_ids")
        if transaction is not None and transaction not in self.document.get("payment_transaction_ids", []):
            return None
        return self.document.copy()

    async def update_one(self, query, update, upsert=False):
        if query.get("payment_transaction_ids", {}).get("$ne") in self.document.get("payment_transaction_ids", []):
            return SimpleNamespace(matched_count=0)
        amount_filter = query.get("amount_paid")
        if isinstance(amount_filter, dict) and amount_filter.get("$exists") is False:
            if "amount_paid" in self.document:
                return SimpleNamespace(matched_count=0)
        elif amount_filter is not None and self.document.get("amount_paid") != amount_filter:
            return SimpleNamespace(matched_count=0)
        self.document.update(update["$set"])
        self.document.setdefault("payment_transaction_ids", []).append(
            update["$addToSet"]["payment_transaction_ids"]
        )
        return SimpleNamespace(matched_count=1)


class BuyerPaymentIpnTests(unittest.IsolatedAsyncioTestCase):
    async def test_buying_house_payment_session_uses_order_address_and_configured_gateway(self):
        app = load_main()
        order_id = ObjectId()
        app.buying_house_orders_collection = BuyingHouseOrderCollection({
            "_id": order_id,
            "buyer_id": "buyer-1",
            "estimated_amount": 100.0,
            "payment_due": 50.0,
            "payment_status": "pending",
            "currency": "USD",
            "product_type": "Jackets",
            "shipping_address": "10 Buyer Road",
        })
        app.payments_collection = SimpleNamespace(
            insert_one=AsyncMock(),
            update_one=AsyncMock(),
        )
        user = {
            "_id": "buyer-1",
            "account_type": "foreign_buyer",
            "buyer_approval_status": "approved",
            "full_name": "Test Buyer",
            "work_email": "buyer@example.com",
            "phone": "+123456789",
            "address": "",
            "country": "United States",
        }
        provider_result = {
            "status": "SUCCESS",
            "GatewayPageURL": "https://sandbox.sslcommerz.com/gw/test",
            "sessionkey": "session-1",
        }
        configuration = {
            "SSLCOMMERZ_STORE_ID": "store",
            "SSLCOMMERZ_STORE_PASSWORD": "password",
            "FRONTEND_BASE_URL": "https://buyer.example",
            "API_PUBLIC_BASE_URL": "https://api.example",
        }
        with patch.dict("os.environ", configuration, clear=False):
            with patch.object(app.asyncio, "to_thread", new=AsyncMock(return_value=provider_result)) as to_thread:
                result = await app.initiate_buying_house_payment(str(order_id), user)

        self.assertEqual(result["payment_url"], provider_result["GatewayPageURL"])
        parameters = to_thread.await_args.args[1]
        self.assertEqual(parameters["cus_add1"], "10 Buyer Road")
        self.assertEqual(parameters["ship_add1"], "10 Buyer Road")
        self.assertEqual(parameters["total_amount"], "50.00")

    async def test_replayed_valid_ipn_does_not_repeat_notifications(self):
        app = load_main()
        app.payments_collection = PaymentCollection({
            "tran_id": "txn-1",
            "order_id": "order-1",
            "buyer_id": "buyer-1",
            "amount": "10.00",
            "currency": "USD",
            "status": "pending",
        })
        app.orders_collection = OrderCollection({
            "_id": "order-1",
            "buyer_id": "buyer-1",
            "supplier_id": "supplier-1",
            "payment_status": "unpaid",
        })

        async def find_user(query):
            return {
                "buyer-1": {"work_email": "buyer@example.com"},
                "supplier-1": {"work_email": "supplier@example.com"},
            }.get(query.get("_id"))

        app.users_collection.find_one = find_user
        validation = {
            "status": "VALID",
            "tran_id": "txn-1",
            "val_id": "val-1",
            "amount": "10.00",
            "currency_type": "USD",
            "risk_level": "0",
        }

        class Request:
            async def body(self):
                return b"tran_id=txn-1&val_id=val-1"

        tasks = BackgroundTasks()
        with patch.object(app.asyncio, "to_thread", new=AsyncMock(return_value=validation)):
            first = await app.sslcommerz_ipn(Request(), tasks)
            second = await app.sslcommerz_ipn(Request(), tasks)

        self.assertEqual(first["status"], "paid")
        self.assertEqual(second["status"], "paid")
        self.assertEqual(app.orders_collection.document["payment_status"], "paid")
        self.assertEqual(len(tasks.tasks), 2)

    async def test_replayed_buying_house_ipn_does_not_double_count_partial_payment(self):
        app = load_main()
        app.payments_collection = PaymentCollection({
            "tran_id": "txn-house-1",
            "order_id": "order-house-1",
            "buyer_id": "buyer-1",
            "amount": "50.00",
            "currency": "USD",
            "status": "pending",
        })
        app.buying_house_orders_collection = BuyingHouseOrderCollection({
            "_id": "order-house-1",
            "buyer_id": "buyer-1",
            "buying_house_id": "house-1",
            "estimated_amount": 100.00,
            "amount_paid": 0.00,
            "payment_due": 50.00,
            "payment_status": "pending",
            "payment_transaction_ids": [],
        })
        app.users_collection.find_one = AsyncMock(return_value=None)
        app.notifications_collection.insert_one = AsyncMock()
        payment = app.payments_collection.document
        tasks = BackgroundTasks()

        first = await app.confirm_buying_house_payment(payment, "txn-house-1", "val-1", tasks)
        second = await app.confirm_buying_house_payment(payment, "txn-house-1", "val-1", tasks)

        self.assertEqual(first["status"], "partial")
        self.assertEqual(second["status"], "paid")
        self.assertEqual(app.buying_house_orders_collection.document["amount_paid"], 50.0)
        self.assertEqual(app.buying_house_orders_collection.document["payment_due"], 50.0)
        self.assertEqual(app.payments_collection.document["status"], "paid")
        self.assertEqual(app.notifications_collection.insert_one.await_count, 1)


if __name__ == "__main__":
    unittest.main()
