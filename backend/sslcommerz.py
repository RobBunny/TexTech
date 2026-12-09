"""SSLCOMMERZ hosted-session and transaction-validation helpers."""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class PaymentProviderError(Exception):
    """A sanitized payment-provider failure."""


def _configuration():
    store_id = os.environ.get("SSLCOMMERZ_STORE_ID", "")
    store_password = os.environ.get("SSLCOMMERZ_STORE_PASSWORD", "")
    environment = os.environ.get("SSLCOMMERZ_ENVIRONMENT", "sandbox").lower()
    if not store_id or not store_password or len(store_id) > 30 or len(store_password) > 30:
        raise PaymentProviderError("SSLCOMMERZ credentials are missing or invalid")
    if environment not in {"sandbox", "live"}:
        raise PaymentProviderError("SSLCOMMERZ environment is invalid")
    host = "https://sandbox.sslcommerz.com" if environment == "sandbox" else "https://securepay.sslcommerz.com"
    return store_id, store_password, host


def _request_json(url, *, data=None):
    request = Request(
        url,
        data=urlencode(data).encode("utf-8") if data is not None else None,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST" if data is not None else "GET",
    )
    try:
        with urlopen(request, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        raise PaymentProviderError("SSLCOMMERZ could not confirm the request") from None
    if not isinstance(payload, dict):
        raise PaymentProviderError("SSLCOMMERZ returned an invalid response")
    return payload


def create_payment_session(parameters):
    store_id, store_password, host = _configuration()
    fields = {
        **parameters,
        "store_id": store_id,
        "store_passwd": store_password,
    }
    return _request_json(f"{host}/gwprocess/v4/api.php", data=fields)


def validate_transaction(validation_id):
    store_id, store_password, host = _configuration()
    query = urlencode({
        "val_id": validation_id,
        "store_id": store_id,
        "store_passwd": store_password,
        "format": "json",
    })
    return _request_json(f"{host}/validator/api/validationserverAPI.php?{query}")
