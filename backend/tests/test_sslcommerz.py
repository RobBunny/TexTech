import os
import unittest
from unittest.mock import patch

from sslcommerz import (
    PaymentProviderError,
    create_payment_session,
    validate_transaction,
)


class SSLCommerzTests(unittest.TestCase):
    def test_missing_credentials_fail_without_network_access(self):
        with patch.dict(os.environ, {}, clear=True), patch("sslcommerz._request_json") as request_json:
            with self.assertRaises(PaymentProviderError):
                create_payment_session({"tran_id": "order-1"})
            request_json.assert_not_called()

    def test_sandbox_session_uses_provider_host_and_adds_credentials(self):
        config = {
            "SSLCOMMERZ_STORE_ID": "sandbox-store",
            "SSLCOMMERZ_STORE_PASSWORD": "sandbox-password",
            "SSLCOMMERZ_ENVIRONMENT": "sandbox",
        }
        provider_result = {"status": "SUCCESS", "GatewayPageURL": "https://sandbox.sslcommerz.com/pay"}
        with patch.dict(os.environ, config, clear=True), patch(
            "sslcommerz._request_json", return_value=provider_result
        ) as request_json:
            result = create_payment_session({"tran_id": "txn-1", "currency": "USD"})
        self.assertEqual(result, provider_result)
        request_json.assert_called_once_with(
            "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
            data={
                "tran_id": "txn-1",
                "currency": "USD",
                "store_id": "sandbox-store",
                "store_passwd": "sandbox-password",
            },
        )

    def test_live_validation_uses_validation_api(self):
        config = {
            "SSLCOMMERZ_STORE_ID": "live-store",
            "SSLCOMMERZ_STORE_PASSWORD": "live-password",
            "SSLCOMMERZ_ENVIRONMENT": "live",
        }
        with patch.dict(os.environ, config, clear=True), patch(
            "sslcommerz._request_json", return_value={"status": "VALID"}
        ) as request_json:
            result = validate_transaction("val id")
        self.assertEqual(result, {"status": "VALID"})
        self.assertIn("https://securepay.sslcommerz.com/validator/api/validationserverAPI.php?", request_json.call_args.args[0])
        self.assertIn("val_id=val+id", request_json.call_args.args[0])

    def test_invalid_environment_is_rejected(self):
        config = {
            "SSLCOMMERZ_STORE_ID": "store",
            "SSLCOMMERZ_STORE_PASSWORD": "password",
            "SSLCOMMERZ_ENVIRONMENT": "production",
        }
        with patch.dict(os.environ, config, clear=True):
            with self.assertRaises(PaymentProviderError):
                create_payment_session({})


if __name__ == "__main__":
    unittest.main()
