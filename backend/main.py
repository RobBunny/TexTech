
from contextlib import asynccontextmanager
import asyncio
import logging
import re
import secrets
from datetime import date, datetime, timedelta, timezone
import hashlib
import os
from pathlib import PurePosixPath
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Literal, Optional
from urllib.parse import parse_qs, quote, urlsplit

<<<<<<< Updated upstream
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from pymongo.errors import DuplicateKeyError

from database import client, users_collection


password_hash = PasswordHash.recommended()
=======
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from gridfs.asynchronous import AsyncGridFSBucket
from gridfs.errors import NoFile
from pydantic import AliasChoices, BaseModel, EmailStr, Field, TypeAdapter, ValidationError
from pwdlib import PasswordHash
from pymongo.errors import ConnectionFailure, DuplicateKeyError, OperationFailure
from bson import ObjectId
from bson.errors import InvalidId

from database import (
    carts_collection,
    client,
    db,
    fabrics_collection,
    messages_collection,
    notifications_collection,
    orders_collection,
    payments_collection,
    buying_house_orders_collection,
    buying_houses_collection,
    buying_house_reviews_collection,
    buying_house_issues_collection,
    buyer_saves_collection,
    quotations_collection,
    sessions_collection,
    shipments_collection,
    users_collection,
)
from email_delivery import EmailDeliveryError, EmailSubmissionUncertain, SMTPEmailSender, _log_failure
from email_verification import (
    RESEND_COOLDOWN,
    create_token_fields,
    hash_token,
    verify_email,
    TOKEN_PATTERN,
)
from password_reset import issue_password_reset, reset_password, TOKEN_INDEX_NAME as RESET_TOKEN_INDEX_NAME
from sslcommerz import PaymentProviderError, create_payment_session, validate_transaction


password_hash = PasswordHash.recommended()
email_sender = SMTPEmailSender()
TOKEN_INDEX_NAME = "unique_email_verification_token_hash"
SESSION_LIFETIME = timedelta(hours=12)
MAX_ORDER_FILE_BYTES = 10 * 1024 * 1024
ALLOWED_ORDER_FILE_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def order_files_bucket():
    return AsyncGridFSBucket(db, bucket_name="order_files")


async def ensure_phone_unique_index():
    indexes = await users_collection.index_information()
    existing_phone_index = next(
        (
            (name, index) for name, index in indexes.items()
            if index.get("key") == [("phone", 1)]
        ),
        None,
    )
    if existing_phone_index:
        index_name, index = existing_phone_index
        partial_filter = index.get("partialFilterExpression")
        if index.get("unique") is True and partial_filter in (
            None,
            {"phone": {"$type": "string"}},
        ):
            # A legacy full unique index is already stricter than the desired
            # string-only constraint, so it remains valid.
            return

    duplicate_cursor = await users_collection.aggregate([
        {"$match": {"phone": {"$type": "string"}}},
        {"$group": {"_id": "$phone", "count": {"$sum": 1}}},
        {"$match": {"count": {"$gt": 1}}},
        {"$limit": 1},
    ])
    duplicates = await duplicate_cursor.to_list(length=1)
    if duplicates:
        # Existing duplicate account data must not prevent the API from starting.
        # Keep/create a non-unique lookup index; signup and profile updates check
        # for collisions before writing until the duplicates are resolved.
        if not existing_phone_index:
            await users_collection.create_index("phone")
        logging.warning(
            "Unique phone index was not created because duplicate phone numbers exist."
        )
        return

    if existing_phone_index:
        # MongoDB cannot create the new unique phone_1 index while an older
        # non-unique index with the same key/name exists.
        await users_collection.drop_index(existing_phone_index[0])

    try:
        await users_collection.create_index(
            "phone",
            unique=True,
            partialFilterExpression={"phone": {"$type": "string"}},
        )
    except DuplicateKeyError:
        # A phone may have been duplicated after the scan by another app process.
        # Keep startup available and retain indexed lookups without deleting data.
        await users_collection.create_index("phone")
        logging.warning(
            "Unique phone index was not created because duplicate phone numbers exist."
        )
>>>>>>> Stashed changes


@asynccontextmanager
async def lifespan(app: FastAPI):
<<<<<<< Updated upstream
    await client.admin.command("ping")
    await users_collection.create_index("work_email", unique=True)
    yield
    await client.close()
=======
    try:
        await client.admin.command("ping")
        await users_collection.create_index("work_email", unique=True)
        await ensure_phone_unique_index()
        await fabrics_collection.create_index([("status", 1), ("name", 1)])
        await sessions_collection.create_index("token_hash", unique=True)
        await sessions_collection.create_index("expires_at", expireAfterSeconds=0)
        await carts_collection.create_index(
            [("buyer_id", 1), ("fabric_id", 1)], unique=True
        )
        await quotations_collection.create_index([("buyer_id", 1), ("created_at", -1)])
        await orders_collection.create_index([("buyer_id", 1), ("created_at", -1)])
        await orders_collection.create_index(
            "cart_item_id",
            unique=True,
            partialFilterExpression={"cart_item_id": {"$type": "objectId"}},
        )
        await orders_collection.create_index(
            "quotation_id",
            unique=True,
            partialFilterExpression={"quotation_id": {"$type": "objectId"}},
        )
        await messages_collection.create_index([("sender_id", 1), ("created_at", -1)])
        await messages_collection.create_index([("recipient_id", 1), ("created_at", -1)])
        await shipments_collection.create_index([("order_id", 1)], unique=True)
        await payments_collection.create_index("tran_id", unique=True)
        await buying_house_orders_collection.create_index([("buyer_id", 1), ("created_at", -1)])
        await buying_house_orders_collection.create_index([("buying_house_id", 1), ("created_at", -1)])
        await db["buyer_order_drafts"].create_index([("buyer_id", 1), ("buying_house_id", 1)], unique=True)
        await notifications_collection.create_index([("user_id", 1), ("created_at", -1)])
        await buying_house_reviews_collection.create_index("order_id", unique=True)
        await buying_house_reviews_collection.create_index([("buying_house_id", 1), ("created_at", -1)])
        await buying_house_issues_collection.create_index([("order_id", 1), ("created_at", -1)])
        await buyer_saves_collection.create_index(
            [("buyer_id", 1), ("item_type", 1), ("item_id", 1)], unique=True
        )
        await payments_collection.create_index(
            [("order_type", 1), ("order_id", 1), ("status", 1)]
        )
        try:
            await users_collection.create_index(
                "email_verification_token_hash",
                name=TOKEN_INDEX_NAME,
                unique=True,
                partialFilterExpression={"email_verification_token_hash": {"$type": "string"}},
            )
        except Exception:
            raise RuntimeError(
                "Verification token uniqueness index initialization failed; API startup aborted"
            ) from None
        try:
            await users_collection.create_index(
                "password_reset_token_hash", name=RESET_TOKEN_INDEX_NAME, unique=True,
                partialFilterExpression={"password_reset_token_hash": {"$type": "string"}},
            )
        except Exception:
            raise RuntimeError("Password reset token uniqueness index initialization failed; API startup aborted") from None
        yield
    finally:
        await client.close()
>>>>>>> Stashed changes


app = FastAPI(title="TexTech API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SignupData(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    work_email: EmailStr
    phone: str = Field(min_length=6, max_length=20)
    account_type: Literal[
        "foreign_buyer",
        "buying_house",
        "textile_supplier",
    ]
    organization: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=8, max_length=128)
    country: Optional[str] = Field(default=None, min_length=2, max_length=80)
    website: Optional[str] = Field(default=None, max_length=200)
    contact_person: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1500)
    public_email: Optional[EmailStr] = None
    public_phone: Optional[str] = Field(default=None, max_length=20)
    services: list[str] = Field(default_factory=list, max_length=12)
    specialties: list[str] = Field(default_factory=list, max_length=12)
    success_stories: list[str] = Field(default_factory=list, max_length=12)


class LoginData(BaseModel):
    identifier: str = Field(
        min_length=3,
        max_length=254,
        validation_alias=AliasChoices("identifier", "work_email"),
    )
    password: str = Field(min_length=1, max_length=128)
    account_type: Literal[
        "foreign_buyer",
        "buying_house",
        "textile_supplier",
        "admin_authority",
    ]


class VerificationResendData(BaseModel):
    work_email: EmailStr


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    organization: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=6, max_length=20)
    address: str = Field(default="", max_length=300)
    country: Optional[str] = Field(default=None, max_length=80)
    website: Optional[str] = Field(default=None, max_length=200)
    contact_person: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1500)
    public_email: Optional[EmailStr] = None
    public_phone: Optional[str] = Field(default=None, max_length=20)
    services: list[str] = Field(default_factory=list, max_length=12)
    specialties: list[str] = Field(default_factory=list, max_length=12)
    success_stories: list[str] = Field(default_factory=list, max_length=12)


class CartItemData(BaseModel):
    fabric_id: str = Field(min_length=24, max_length=24)
    quantity: int = Field(gt=0, le=1_000_000)


class OrderRequestData(BaseModel):
    fabric_id: str = Field(min_length=24, max_length=24)
    quantity: int = Field(gt=0, le=1_000_000)


class QuotationRequestData(BaseModel):
    supplier_id: str = Field(min_length=24, max_length=24)
    fabric_id: Optional[str] = Field(default=None, min_length=24, max_length=24)
    specifications: dict[str, str] = Field(default_factory=dict)
    quantity: int = Field(gt=0, le=1_000_000)
    expected_delivery_date: date


class BuyerMessageData(BaseModel):
    recipient_id: str = Field(min_length=24, max_length=24)
    context_type: Literal["quotation", "order"]
    context_id: str = Field(min_length=24, max_length=24)
    body: str = Field(min_length=1, max_length=5000)


class BuyingHouseOrderMessageData(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class QuotationOfferData(BaseModel):
    price: float = Field(gt=0, le=100_000_000)
    currency: Literal["USD", "BDT"] = "USD"
    price_basis: str = Field(min_length=2, max_length=80)
    valid_until: date


class ShipmentUpdateData(BaseModel):
    tracking_reference: str = Field(min_length=2, max_length=100)
    carrier: str = Field(min_length=2, max_length=100)
    status: Literal["processing", "shipped", "in_transit", "delivered"]


class PaymentStartData(BaseModel):
    order_id: str = Field(min_length=24, max_length=24)
    order_type: Literal["fabric", "buying_house"] = "fabric"


class BuyingHouseOrderStatusData(BaseModel):
    status: Literal[
        "submitted", "confirmed", "sample_requested", "sample_in_development",
        "sample_submitted", "sample_approved", "in_production", "quality_check",
        "shipped", "completed", "cancelled",
    ]
    note: str = Field(default="", max_length=1000)
    expected_date: Optional[date] = None


class BuyingHouseQuoteData(BaseModel):
    total_price: float = Field(gt=0, le=100_000_000)
    currency: Literal["USD", "BDT"] = "USD"
    minimum_order_quantity: int = Field(gt=0, le=1_000_000)
    sample_cost: float = Field(default=0, ge=0, le=100_000_000)
    production_days: int = Field(gt=0, le=3650)
    shipping_estimate: float = Field(default=0, ge=0, le=100_000_000)
    payment_terms: str = Field(min_length=3, max_length=1000)
    valid_until: date
    note: str = Field(default="", max_length=2000)


class BuyingHouseQuoteDecisionData(BaseModel):
    decision: Literal["accept", "reject"]


class BuyingHouseReviewData(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=10, max_length=2000)


class BuyingHouseIssueData(BaseModel):
    order_id: str = Field(min_length=24, max_length=24)
    category: Literal["quality", "delivery", "payment", "specification", "other"]
    title: str = Field(min_length=4, max_length=150)
    description: str = Field(min_length=10, max_length=4000)


class BuyingHouseIssueUpdateData(BaseModel):
    status: Literal["in_review", "resolved", "closed"]
    response: str = Field(default="", max_length=2000)


class BuyerSaveData(BaseModel):
    item_type: Literal["fabric", "buying_house"]
    item_id: str = Field(min_length=1, max_length=80)


class EmergencySupportData(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


class BuyingHouseOrderData(BaseModel):
    buying_house_id: str = Field(min_length=24, max_length=24)
    product_type: str = Field(min_length=2, max_length=150)
    quantity: int = Field(gt=0, le=1_000_000)
    specifications: str = Field(min_length=1, max_length=5000)
    target_date: Optional[date] = None
    estimated_amount: float = Field(gt=0, le=100_000_000)
    payment_plan: Literal["full", "50_percent"] = "50_percent"
    category: str = Field(default="", max_length=100)
    sizes: str = Field(default="", max_length=500)
    materials: str = Field(default="", max_length=1000)
    colors: str = Field(default="", max_length=500)
    quality_standards: str = Field(default="", max_length=1000)
    destination: str = Field(default="", max_length=300)
    packaging: str = Field(default="", max_length=1000)
    certifications: str = Field(default="", max_length=1000)
    tolerance: str = Field(default="", max_length=500)
    measurement_details: str = Field(default="", max_length=2000)
    shipping_address: str = Field(default="", max_length=1000)


class BuyerOrderChangeData(BaseModel):
    message: str = Field(min_length=5, max_length=2000)
    fields: dict[str, str] = Field(default_factory=dict, max_length=20)


class BuyerSampleDecisionData(BaseModel):
    decision: Literal["approved", "revision_requested"]
    note: str = Field(default="", max_length=2000)


class BuyerDeliveryConfirmationData(BaseModel):
    received: bool
    note: str = Field(default="", max_length=2000)


class BuyingHouseTrackingData(BaseModel):
    carrier: str = Field(min_length=2, max_length=100)
    tracking_reference: str = Field(min_length=2, max_length=120)
    tracking_url: Optional[str] = Field(default=None, max_length=500)
    dispatched_at: Optional[date] = None
    estimated_arrival: Optional[date] = None


class BuyerOrderDraftData(BaseModel):
    buying_house_id: str = Field(min_length=24, max_length=24)
    fields: dict[str, str] = Field(default_factory=dict, max_length=30)


def _object_id(value: str, detail: str):
    try:
        return ObjectId(value)
    except InvalidId:
        raise HTTPException(status_code=404, detail=detail) from None


def _hide_buying_house_from_directory(name):
    normalized = re.sub(r"[^a-z0-9]", "", str(name or "").lower())
    return normalized.startswith(("aarong", "arong", "rmacompany", "envoytextile"))


def _catalog_item_for_order(fabric, quantity):
    moq = fabric.get("moq")
    if not isinstance(moq, int) or quantity < moq:
        raise HTTPException(status_code=409, detail="Order quantity must meet the listed minimum order quantity")
    availability = fabric.get("availability")
    if availability in {"available", "in_stock", "limited"}:
        stock = fabric.get("stock_quantity")
        if isinstance(stock, int) and quantity > stock:
            if fabric.get("preorders_enabled") is not True:
                raise HTTPException(status_code=409, detail="Requested quantity is not available")
            return True
        return False
    if availability == "pre_order" and fabric.get("preorders_enabled") is True:
        return True
    raise HTTPException(status_code=409, detail="This fabric is not currently available for ordering")


async def insert_order_with_stock_reservation(fabric, quantity, pre_order, order):
    stock = fabric.get("stock_quantity")
    if isinstance(stock, int) and not pre_order:
        async with client.start_session() as session:
            async with await session.start_transaction():
                reservation = await fabrics_collection.update_one(
                    {
                        "_id": fabric["_id"],
                        "status": "approved",
                        "stock_quantity": {"$gte": quantity},
                    },
                    {"$inc": {"stock_quantity": -quantity}},
                    session=session,
                    upsert=False,
                )
                if reservation.matched_count != 1:
                    raise HTTPException(
                        status_code=409,
                        detail="Requested quantity is no longer available",
                    )
                remaining = await fabrics_collection.find_one(
                    {"_id": fabric["_id"]},
                    {"stock_quantity": 1, "preorders_enabled": 1},
                    session=session,
                )
                if remaining and remaining.get("stock_quantity") == 0:
                    await fabrics_collection.update_one(
                        {"_id": fabric["_id"]},
                        {"$set": {
                            "availability": "pre_order"
                            if remaining.get("preorders_enabled") is True
                            else "out_of_stock"
                        }},
                        session=session,
                        upsert=False,
                    )
                return await orders_collection.insert_one(order, session=session)
    return await orders_collection.insert_one(order)


@app.get("/")
async def home():
    return {"message": "Welcome to TexTech API"}


@app.get("/health")
async def health():
    await client.admin.command("ping")
    return {"status": "ok", "database": "connected"}


@app.get("/api/buying-houses")
async def list_buying_houses():
    try:
        cursor = buying_houses_collection.find({}).sort([("sort_order", 1), ("name", 1)])
        records = [house async for house in cursor]
        account_by_email = {}
        accounts = users_collection.find({
            "account_type": "buying_house",
            "email_verified": True,
        })
        async for account in accounts:
            account_by_email[str(account.get("work_email", "")).strip().lower()] = account
        houses = []
        directory_account_emails = set()
        for record in records:
            if _hide_buying_house_from_directory(record.get("name")):
                continue
            is_demo = record.get("is_demo") is True
            contact_email = str(record.get("contact", "")).strip().lower()
            account = None if is_demo else account_by_email.get(contact_email)
            if account:
                directory_account_emails.add(contact_email)
            specialties = record.get("specialty") or ""
            if isinstance(specialties, str):
                specialties = [item.strip() for item in re.split(r"[,\u00b7/|]", specialties) if item.strip()]
            elif not isinstance(specialties, list):
                specialties = []
            services = record.get("services") or []
            if not isinstance(services, list):
                services = []
            branches = record.get("branches") or []
            if not isinstance(branches, list):
                branches = []
            factories = record.get("factories") or []
            if not isinstance(factories, list):
                factories = []
            houses.append({
                # Keep the user account ID as the public ID when linked so existing
                # order, review, notification, and saved-house flows use one identity.
                "id": str(account["_id"] if account else record["_id"]),
                "directory_id": str(record["_id"]),
                "name": record.get("name") or "Buying house",
                "description": record.get("history") or "",
                "country": record.get("location") or "",
                "website": record.get("website") or "",
                "contact_person": record.get("head") or record.get("agm") or record.get("gm") or "",
                "public_email": contact_email,
                "public_phone": record.get("hotline") or record.get("phone") or "",
                "services": services,
                "specialties": specialties,
                "success_stories": [],
                "image": record.get("image") or "",
                "tagline": record.get("tagline") or "",
                "established": record.get("established"),
                "branches": branches,
                "factories": factories,
                "buyers": record.get("buyers"),
                "people": record.get("people"),
                "rank": record.get("rank") or "",
                "volume": record.get("volume") or "",
                "verified": account is not None,
                "can_order": True,
                "can_save": True,
                "is_sample": is_demo,
            })
        # Also list verified buying-house accounts created through TexTech signup,
        # even when they do not yet have a separate directory profile document.
        for email, account in account_by_email.items():
            if email in directory_account_emails:
                continue
            if _hide_buying_house_from_directory(
                account.get("organization") or account.get("full_name")
            ):
                continue
            houses.append({
                "id": str(account["_id"]),
                "directory_id": "",
                "name": account.get("organization") or account.get("full_name") or "Buying house",
                "description": account.get("description") or "",
                "country": account.get("country") or "",
                "website": account.get("website") or "",
                "contact_person": account.get("contact_person") or account.get("full_name") or "",
                "public_email": str(account.get("public_email") or email),
                "public_phone": account.get("public_phone") or account.get("phone") or "",
                "services": account.get("services") if isinstance(account.get("services"), list) else [],
                "specialties": account.get("specialties") if isinstance(account.get("specialties"), list) else [],
                "success_stories": account.get("success_stories") if isinstance(account.get("success_stories"), list) else [],
                "image": "",
                "tagline": "",
                "established": None,
                "branches": [],
                "factories": [],
                "buyers": None,
                "people": None,
                "rank": "",
                "volume": "",
                "verified": True,
                "can_order": True,
                "can_save": True,
                "is_sample": False,
            })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buying-house directory temporarily unavailable") from None
    return {"items": houses}


def _fabric_response(fabric):
    supplier = fabric.get("supplier") or {}
    certificates = supplier.get("approved_certificates") or []
    price_usd = fabric.get("price_usd")
    exchange_rate = os.environ.get("USD_TO_BDT_RATE")
    price_bdt = "Unavailable"
    if price_usd is not None and exchange_rate:
        try:
            rate = Decimal(exchange_rate)
            if rate <= 0:
                raise InvalidOperation
            price_bdt = float(
                (Decimal(str(price_usd)) * rate).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
            )
        except (InvalidOperation, TypeError, ValueError):
            raise HTTPException(
                status_code=503, detail="Currency conversion temporarily unavailable"
            ) from None
    return {
        "id": str(fabric["_id"]),
        "name": fabric.get("name") or "Unavailable",
        "type": fabric.get("fabric_type") or "Unavailable",
        "composition": fabric.get("composition") or "Unavailable",
        "gsm": fabric.get("gsm") if fabric.get("gsm") is not None else "Unavailable",
        "colour": fabric.get("colour") or "Unavailable",
        "price": fabric.get("price_usd") if fabric.get("price_usd") is not None else "Unavailable",
        "price_usd": price_usd if price_usd is not None else "Unavailable",
        "price_bdt": price_bdt,
        "price_basis": fabric.get("price_basis") or "Unavailable",
        "moq": fabric.get("moq") if fabric.get("moq") is not None else "Unavailable",
        "availability": fabric.get("availability") or "Unavailable",
        "lead_time_days": fabric.get("lead_time_days") if fabric.get("lead_time_days") is not None else "Unavailable",
        "season_suitability": fabric.get("season_suitability") or "Unavailable",
        "supplier_id": str(fabric.get("supplier_id")) if fabric.get("supplier_id") else None,
        "supplier": {
            "name": supplier.get("name") or "Unavailable",
            "approved_certificates": certificates or "Unavailable",
        },
    }


def normalize_phone(value: str) -> str:
    stripped = value.strip()
    if any(
        not (character.isdigit() or character in "+ ()-.")
        for character in stripped
    ) or stripped.count("+") > 1 or ("+" in stripped and not stripped.startswith("+")):
        raise HTTPException(status_code=422, detail="Enter a valid phone number")
    digits = "".join(character for character in stripped if character.isdigit())
    if len(digits) < 6:
        raise HTTPException(status_code=422, detail="Enter a valid phone number")
    return digits


@app.get("/api/fabrics")
async def search_fabrics(
    keyword: Optional[str] = None,
    fabric_type: Optional[str] = None,
    composition: Optional[str] = None,
    min_gsm: Optional[int] = Query(default=None, ge=0),
    max_gsm: Optional[int] = Query(default=None, ge=0),
    colour: Optional[str] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    min_moq: Optional[int] = Query(default=None, ge=0),
    max_moq: Optional[int] = Query(default=None, ge=0),
    availability: Optional[str] = None,
    season: Optional[str] = None,
    supplier_id: Optional[str] = None,
):
    """Search only approved catalog listings; Mongo combines all supplied filters."""
    filters = [{"status": "approved"}]
    if keyword and keyword.strip():
        expression = re.escape(keyword.strip())
        filters.append({
            "$or": [
                {"name": {"$regex": expression, "$options": "i"}},
                {"fabric_type": {"$regex": expression, "$options": "i"}},
                {"composition": {"$regex": expression, "$options": "i"}},
                {"colour": {"$regex": expression, "$options": "i"}},
            ]
        })
    for field, value in (
        ("fabric_type", fabric_type),
        ("composition", composition),
        ("colour", colour),
    ):
        if value and value.strip():
            filters.append({field: {"$regex": re.escape(value.strip()), "$options": "i"}})
    for field, lower, upper in (
        ("gsm", min_gsm, max_gsm),
        ("price_usd", min_price, max_price),
        ("moq", min_moq, max_moq),
    ):
        bounds = {}
        if lower is not None:
            bounds["$gte"] = lower
        if upper is not None:
            bounds["$lte"] = upper
        if bounds:
            filters.append({field: bounds})
    if availability:
        filters.append({"availability": availability})
    if season:
        filters.append({"season_suitability": {"$in": [season]}})
    if supplier_id:
        try:
            supplier_object_id = ObjectId(supplier_id)
        except InvalidId:
            raise HTTPException(status_code=422, detail="Invalid supplier selection") from None
        filters.append({"supplier_id": {"$in": [supplier_object_id, supplier_id]}})
    try:
        cursor = fabrics_collection.find({"$and": filters}).sort("name", 1).limit(100)
        return {"items": [_fabric_response(item) async for item in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Fabric search temporarily unavailable") from None


@app.get("/api/fabrics/{fabric_id}")
async def get_fabric(fabric_id: str):
    try:
        object_id = ObjectId(fabric_id)
    except InvalidId:
        raise HTTPException(status_code=404, detail="Fabric listing not found") from None
    try:
        fabric = await fabrics_collection.find_one({"_id": object_id, "status": "approved"})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Fabric details temporarily unavailable") from None
    if fabric is None:
        raise HTTPException(status_code=404, detail="Fabric listing not found")
    return _fabric_response(fabric)


@app.post("/api/auth/register", status_code=201)
async def register(data: SignupData):
    email = str(data.work_email).lower()
    phone = normalize_phone(data.phone)
    try:
        existing_phone = await users_collection.find_one({"phone": phone}, {"_id": 1})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Registration temporarily unavailable") from None
    if existing_phone:
        raise HTTPException(status_code=409, detail="An account with this phone number already exists")
    if data.account_type == "foreign_buyer" and not all(
        (data.country and data.country.strip(),
         data.website and data.website.strip(),
         data.contact_person and data.contact_person.strip())
    ):
        raise HTTPException(
            status_code=422,
            detail="Country, website, and contact person are required for foreign buyers",
        )

    user = {
        "full_name": data.full_name.strip(),
        "work_email": email,
        "phone": phone,
        "account_type": data.account_type,
        "organization": data.organization.strip(),
        "password_hash": password_hash.hash(data.password),
        "email_verified": False,
        "phone_verified": False,
        "buyer_approval_status": "pending" if data.account_type == "foreign_buyer" else "approved",
        "created_at": datetime.now(timezone.utc),
    }
    if data.account_type == "foreign_buyer":
        user.update({
            "country": data.country.strip(),
            "website": data.website.strip(),
            "contact_person": data.contact_person.strip(),
        })
    if data.account_type == "buying_house":
        user.update({
            "country": data.country.strip() if data.country else "",
            "website": data.website.strip() if data.website else "",
            "contact_person": data.contact_person.strip() if data.contact_person else data.full_name.strip(),
            "description": data.description.strip() if data.description else "",
            "public_email": str(data.public_email).lower() if data.public_email else "",
            "public_phone": data.public_phone.strip() if data.public_phone else "",
            "services": [item.strip() for item in data.services if item.strip()],
            "specialties": [item.strip() for item in data.specialties if item.strip()],
            "success_stories": [item.strip() for item in data.success_stories if item.strip()],
        })

<<<<<<< Updated upstream
    try:
        result = await users_collection.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists"
=======
    for attempt in range(3):
        token, fields = create_token_fields()
        user.update(fields)
        try:
            result = await users_collection.insert_one(user)
            break
        except DuplicateKeyError as error:
            # Inspect structured key metadata, never expose provider error text.
            key_pattern = (error.details or {}).get("keyPattern", {})
            if key_pattern == {"email_verification_token_hash": 1}:
                if attempt < 2:
                    # insert_one may have assigned an _id before the rejected write.
                    user.pop("_id", None)
                    continue
                _log_failure("registration_token_collision", error, "failed")
                raise HTTPException(status_code=503, detail="Registration temporarily unavailable") from None
            if "work_email" in key_pattern or await users_collection.find_one({"work_email": email}):
                raise HTTPException(
                    status_code=409,
                    detail="An account with this email already exists",
                ) from None
            if "phone" in key_pattern or await users_collection.find_one({"phone": phone}):
                raise HTTPException(
                    status_code=409,
                    detail="An account with this phone number already exists",
                ) from None
            _log_failure("registration_unique_index", error, "failed")
            raise HTTPException(status_code=503, detail="Registration temporarily unavailable") from None

    delivery_status = "submitted"
    delivery_message = "Verification email submitted. Check your inbox."
    try:
        await email_sender.send_verification(email, token)
    except EmailSubmissionUncertain:
        delivery_status = "uncertain"
        delivery_message = (
            "Your account was created, but email submission could not be confirmed. "
            "The email may still arrive; check your inbox. Do not register again. "
            "Log in to request another verification email."
        )
    except EmailDeliveryError:
        delivery_status = "failed"
        delivery_message = (
            "Your account was created, but the verification email could not be submitted. "
            "Do not register again. Log in to request another verification email."
        )

    except Exception:
        delivery_status = "uncertain"
        delivery_message = (
            "Your account was created, but email submission could not be confirmed. "
            "The email may still arrive; check your inbox. Do not register again. "
            "Log in to request another verification email."
>>>>>>> Stashed changes
        )

    return {
        "message": "Registration successful",
        "user_id": str(result.inserted_id),
<<<<<<< Updated upstream
        "email_verification_required": True
    }


@app.post("/api/auth/login")
async def login(data: LoginData):
    email = str(data.work_email).lower()
    user = await users_collection.find_one({"work_email": email})
=======
        "email_verification_required": True,
        "approval_required": data.account_type == "foreign_buyer",
        "buyer_approval_status": user["buyer_approval_status"],
        "verification_email_status": delivery_status,
        "verification_email_message": delivery_message,
    }


@app.post("/api/auth/verify-email")
async def verify_email_endpoint(request: Request):
    # Parse manually so validation errors never echo a secret token.
    invalid_detail = "Invalid or expired verification token"
    try:
        payload = await request.json()
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail=invalid_detail) from None
    if not isinstance(payload, dict) or not isinstance(payload.get("token"), str):
        raise HTTPException(status_code=400, detail=invalid_detail)
    try:
        pending_user = await users_collection.find_one(
            {"email_verification_token_hash": hash_token(payload["token"])},
            {"_id": 1, "account_type": 1, "full_name": 1, "organization": 1},
        )
        verified = await verify_email(users_collection, payload["token"])
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(
            status_code=503, detail="Email verification temporarily unavailable"
        ) from None
    if not verified:
        raise HTTPException(status_code=400, detail=invalid_detail)
    if pending_user and pending_user.get("account_type") == "foreign_buyer":
        now = datetime.now(timezone.utc)
        try:
            admins = users_collection.find({"account_type": "admin_authority", "email_verified": True}, {"_id": 1, "work_email": 1})
            async for admin in admins:
                await notifications_collection.insert_one({
                    "user_id": admin["_id"],
                    "category": "buyer_approval",
                    "title": "Foreign buyer awaiting approval",
                    "body": f"{pending_user.get('full_name', 'A new buyer')} ({pending_user.get('organization', 'organization not provided')}) verified their email and is awaiting approval.",
                    "related_id": pending_user["_id"],
                    "read": False,
                    "created_at": now,
                })
        except (ConnectionFailure, OperationFailure):
            # The verified account remains valid; the admin queue is the durable fallback.
            logging.warning("Admin approval notification could not be recorded; pending queue remains available.")
    return {"message": "Email verified successfully"}


@app.post("/api/auth/resend-verification")
async def resend_verification(data: VerificationResendData):
    email = str(data.work_email).lower()
    now = datetime.now(timezone.utc)
    cutoff = now - RESEND_COOLDOWN
    eligibility = {
        "work_email": email,
        "email_verified": {"$ne": True},
        "$or": [
            {"email_verification_issued_at": {"$lte": cutoff}},
            {"email_verification_issued_at": {"$exists": False}},
        ],
    }
    token = None
    try:
        for attempt in range(3):
            candidate, fields = create_token_fields(now=now)
            try:
                result = await users_collection.update_one(
                    eligibility,
                    {"$set": fields},
                    upsert=False,
                )
                if result.matched_count == 1:
                    token = candidate
                break
            except DuplicateKeyError as error:
                key_pattern = (error.details or {}).get("keyPattern", {})
                if key_pattern != {"email_verification_token_hash": 1} or attempt == 2:
                    raise
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(
            status_code=503,
            detail="Verification email request temporarily unavailable",
        ) from None
    except DuplicateKeyError:
        raise HTTPException(
            status_code=503,
            detail="Verification email request temporarily unavailable",
        ) from None

    if token:
        try:
            await email_sender.send_verification(email, token)
        except (EmailSubmissionUncertain, EmailDeliveryError):
            pass
        except Exception as error:
            _log_failure("verification_resend", error, "uncertain")

    return {
        "message": (
            "If this address belongs to an unverified account and a request is eligible, "
            "a resend was attempted. This does not confirm delivery. Check your inbox and "
            "spam folder; if no email arrives, the server's SMTP settings may need configuration."
        )
    }


@app.post("/api/auth/login")
async def login(data: LoginData, request: Request, response: Response):
    identifier = data.identifier.strip()
    if "@" in identifier:
        try:
            query = {"work_email": str(TypeAdapter(EmailStr).validate_python(identifier)).lower()}
        except ValidationError:
            raise HTTPException(
                status_code=401,
                detail="Invalid email, password, or account type",
            ) from None
    else:
        try:
            query = {"phone": normalize_phone(identifier)}
        except HTTPException:
            raise HTTPException(
                status_code=401,
                detail="Invalid email, password, or account type",
            ) from None
    try:
        user = await users_collection.find_one(query)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Login temporarily unavailable") from None
>>>>>>> Stashed changes

    if (
        user is None
        or user["account_type"] != data.account_type
        or not password_hash.verify(data.password, user["password_hash"])
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email, password, or account type"
        )

<<<<<<< Updated upstream
=======
    if user.get("email_verified") is not True:
        raise HTTPException(status_code=403, detail="Email verification required before login")
    session_token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    try:
        await sessions_collection.insert_one({
            "token_hash": hashlib.sha256(session_token.encode("ascii")).hexdigest(),
            "user_id": str(user["_id"]),
            "account_type": user["account_type"],
            "created_at": now,
            "expires_at": now + SESSION_LIFETIME,
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Login temporarily unavailable") from None
    response.set_cookie(
        "textech_session",
        session_token,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
        max_age=int(SESSION_LIFETIME.total_seconds()),
        path="/",
    )
>>>>>>> Stashed changes
    return {
        "user_id": str(user["_id"]),
        "full_name": user["full_name"],
        "account_type": user["account_type"],
        "organization": user["organization"],
<<<<<<< Updated upstream
    }
=======
        "buyer_approval_status": get_buyer_approval_status(user),
    }


async def get_current_user(request: Request):
    session_token = request.cookies.get("textech_session")
    if not session_token:
        raise HTTPException(status_code=401, detail="Authentication required")
    token_hash = hashlib.sha256(session_token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc)
    try:
        session = await sessions_collection.find_one({
            "token_hash": token_hash,
            "expires_at": {"$gt": now},
        })
        if session is None:
            raise HTTPException(status_code=401, detail="Authentication required")
        user_id = ObjectId(session["user_id"])
        user = await users_collection.find_one({"_id": user_id})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Authentication temporarily unavailable") from None
    except (InvalidId, KeyError, TypeError):
        raise HTTPException(status_code=401, detail="Authentication required") from None
    session_created_at = session.get("created_at") if session else None
    password_changed_at = user.get("password_changed_at") if user else None
    if (
        not isinstance(session_created_at, datetime)
        or (
            isinstance(password_changed_at, datetime)
            and _as_utc(session_created_at) <= _as_utc(password_changed_at)
        )
    ):
        raise HTTPException(status_code=401, detail="Authentication required")
    if (
        user is None
        or user.get("email_verified") is not True
    ):
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _bson_utc_date(value):
    """Convert a Pydantic date to a BSON-compatible UTC midnight datetime."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return _as_utc(value)
    return datetime.combine(value, datetime.min.time(), tzinfo=timezone.utc)


def _serialize_buying_house_order(order, include_id=False):
    created = order.get("created_at")
    target = order.get("target_date")
    if isinstance(target, datetime):
        target = target.date()
    def serialize_quote(quote):
        if not isinstance(quote, dict):
            return None
        result = dict(quote)
        for key in ("submitted_by", "decided_by"):
            if result.get(key) is not None:
                result[key] = str(result[key])
        for key in ("valid_until", "submitted_at", "at"):
            value = result.get(key)
            if isinstance(value, datetime):
                result[key] = value.isoformat()
            elif isinstance(value, date):
                result[key] = value.isoformat()
        return result
    sample_decision = order.get("sample_decision")
    if isinstance(sample_decision, dict):
        sample_decision = dict(sample_decision)
        for key in ("at",):
            if isinstance(sample_decision.get(key), datetime):
                sample_decision[key] = sample_decision[key].isoformat()
        if sample_decision.get("by") is not None:
            sample_decision["by"] = str(sample_decision["by"])
    confirmation = order.get("confirmation_snapshot")
    if isinstance(confirmation, dict):
        confirmation = dict(confirmation)
        if isinstance(confirmation.get("confirmed_at"), datetime):
            confirmation["confirmed_at"] = confirmation["confirmed_at"].isoformat()
        if isinstance(confirmation.get("target_date"), (date, datetime)):
            confirmation["target_date"] = confirmation["target_date"].isoformat()
        confirmation["quote"] = serialize_quote(confirmation.get("quote"))
    return {
        "id": str(order["_id"]),
        "buying_house_id": str(order["buying_house_id"]),
        "buying_house_name": order.get("buying_house_name"),
        "buying_house_contact_person": order.get("buying_house_contact_person", ""),
        "buying_house_email": order.get("buying_house_email", ""),
        "buying_house_phone": order.get("buying_house_phone", ""),
        "buying_house_website": order.get("buying_house_website", ""),
        "buyer_name": order.get("buyer_name", ""),
        "buyer_organization": order.get("buyer_organization", ""),
        "buyer_email": order.get("buyer_email", ""),
        "buyer_phone": order.get("buyer_phone", ""),
        "product_type": order.get("product_type"),
        "category": order.get("category", ""),
        "sizes": order.get("sizes", ""),
        "materials": order.get("materials", ""),
        "colors": order.get("colors", ""),
        "quality_standards": order.get("quality_standards", ""),
        "destination": order.get("destination", ""),
        "packaging": order.get("packaging", ""),
        "certifications": order.get("certifications", ""),
        "tolerance": order.get("tolerance", ""),
        "measurement_details": order.get("measurement_details", ""),
        "shipping_address": order.get("shipping_address", ""),
        "confirmation_snapshot": confirmation,
        "change_requests": [
            {**entry, "at": entry["at"].isoformat() if isinstance(entry.get("at"), datetime) else entry.get("at")}
            for entry in order.get("change_requests", [])
        ],
        "sample_decision": sample_decision,
        "delivery_confirmation": order.get("delivery_confirmation"),
        "tracking": order.get("tracking", {}),
        "quantity": order.get("quantity"),
        "specifications": order.get("specifications"),
        "target_date": target.isoformat() if isinstance(target, date) else target,
        "estimated_amount": order.get("estimated_amount"),
        "budget_estimate": order.get("budget_estimate"),
        "quote_status": order.get("quote_status", "requested"),
        "quote": serialize_quote(order.get("quote")),
        "quote_history": [serialize_quote(entry) for entry in order.get("quote_history", []) if isinstance(entry, dict)],
        "payment_plan": order.get("payment_plan"),
        "payment_due": order.get("payment_due"),
        "amount_paid": order.get("amount_paid", 0.0),
        "payment_status": order.get("payment_status"),
        "currency": order.get("currency", "USD"),
        "status": order.get("status"),
        "status_history": [
            {**entry, "at": entry["at"].isoformat() if isinstance(entry.get("at"), datetime) else entry.get("at")}
            for entry in order.get("status_history", [])
        ],
        "created_at": created.isoformat() if isinstance(created, datetime) else created,
        "updated_at": order.get("updated_at").isoformat() if isinstance(order.get("updated_at"), datetime) else order.get("updated_at"),
    }


def buyer_identity(user):
    if user.get("account_type") not in {"foreign_buyer", "buying_house"}:
        raise HTTPException(status_code=403, detail="Buyer account required")
    return user


def get_buyer_approval_status(user):
    # Older buyer records stored approval under `approval_status`.
    return user.get("buyer_approval_status", user.get("approval_status", "pending"))


def require_buyer(user):
    buyer_identity(user)
    if (
        user.get("account_type") == "foreign_buyer"
        and get_buyer_approval_status(user) != "approved"
    ):
        approval_status = get_buyer_approval_status(user)
        detail = (
            "Your foreign buyer account was not approved. Contact an administrator before placing quotation requests or orders."
            if approval_status == "rejected"
            else "Your foreign buyer account is awaiting administrator approval. Quotations and orders are unavailable until approval."
        )
        raise HTTPException(
            status_code=403,
            detail=detail,
        )
    return user


async def send_notification_background(recipient, subject, body):
    try:
        await email_sender.send_notification(recipient, subject, body)
    except EmailSubmissionUncertain as error:
        _log_failure("notification_background", error, "uncertain")
    except EmailDeliveryError as error:
        _log_failure("notification_background", error, "failed")
    except (ConnectionFailure, OperationFailure) as error:
        _log_failure("notification_database", error, "failed")


async def record_user_notification(user_id, category, title, body, order_id=None):
    notification = {
        "user_id": user_id,
        "category": category,
        "title": title,
        "body": body,
        "order_id": order_id,
        "read": False,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        await notifications_collection.insert_one(notification)
        return True
    except (ConnectionFailure, OperationFailure) as error:
        _log_failure("notification_persistence", error, "failed")
        return False


def serialize_notification(item):
    return {
        "id": str(item["_id"]),
        "category": item.get("category", "update"),
        "title": item.get("title", ""),
        "body": item.get("body", ""),
        "order_id": str(item["order_id"]) if item.get("order_id") else None,
        "read": item.get("read") is True,
        "created_at": item["created_at"].isoformat() if isinstance(item.get("created_at"), datetime) else item.get("created_at"),
    }


@app.get("/api/auth/me")
async def current_account(user=Depends(get_current_user)):
    return {
        "user_id": str(user["_id"]),
        "full_name": user.get("full_name", ""),
        "organization": user.get("organization", ""),
        "account_type": user["account_type"],
        "buyer_approval_status": get_buyer_approval_status(user),
    }


@app.get("/api/buyer/notifications")
async def list_buyer_notifications(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = notifications_collection.find({"user_id": user["_id"]}).sort("created_at", -1).limit(100)
        return {"items": [serialize_notification(item) async for item in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Notifications temporarily unavailable") from None


@app.post("/api/buyer/notifications/read")
async def mark_buyer_notifications_read(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        await notifications_collection.update_many(
            {"user_id": user["_id"], "read": False},
            {"$set": {"read": True}},
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Notifications could not be updated") from None
    return {"message": "Notifications marked as read"}


@app.post("/api/auth/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get("textech_session")
    if session_token:
        token_hash = hashlib.sha256(session_token.encode("utf-8")).hexdigest()
        try:
            await sessions_collection.delete_one({"token_hash": token_hash})
        except (ConnectionFailure, OperationFailure):
            raise HTTPException(status_code=503, detail="Logout temporarily unavailable") from None
    response.delete_cookie("textech_session", path="/", httponly=True, samesite="lax")
    return {"message": "Logged out"}


@app.get("/api/profile")
async def get_profile(user=Depends(get_current_user)):
    return {
        "full_name": user.get("full_name", ""),
        "organization": user.get("organization", ""),
        "phone": user.get("phone", ""),
        "address": user.get("address", ""),
        "country": user.get("country", ""),
        "website": user.get("website", ""),
        "contact_person": user.get("contact_person", ""),
        "description": user.get("description", ""),
        "public_email": str(user["public_email"]) if user.get("public_email") else "",
        "public_phone": user.get("public_phone", ""),
        "services": user.get("services", []),
        "specialties": user.get("specialties", []),
        "success_stories": user.get("success_stories", []),
    }


@app.put("/api/profile")
async def update_profile(data: ProfileUpdate, user=Depends(get_current_user)):
    phone = normalize_phone(data.phone)
    try:
        if phone != user.get("phone"):
            existing_phone = await users_collection.find_one(
                {"phone": phone, "_id": {"$ne": user["_id"]}},
                {"_id": 1},
            )
            if existing_phone:
                raise HTTPException(status_code=409, detail="An account with this phone number already exists")
        await users_collection.update_one(
            {"_id": user["_id"]},
            {"$set": {
                "full_name": data.full_name.strip(),
                "organization": data.organization.strip(),
                "phone": phone,
                "address": data.address.strip(),
                "country": data.country.strip() if data.country else "",
                "website": data.website.strip() if data.website else "",
                "contact_person": data.contact_person.strip() if data.contact_person else "",
                "description": data.description.strip() if data.description else "",
                "public_email": str(data.public_email).lower() if data.public_email else "",
                "public_phone": data.public_phone.strip() if data.public_phone else "",
                "services": [item.strip() for item in data.services if item.strip()],
                "specialties": [item.strip() for item in data.specialties if item.strip()],
                "success_stories": [item.strip() for item in data.success_stories if item.strip()],
            }},
            upsert=False,
        )
    except HTTPException:
        raise
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="An account with this phone number already exists") from None
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Profile update temporarily unavailable") from None
    return {"message": "Profile updated"}


class BuyerApprovalData(BaseModel):
    status: Literal["approved", "rejected"]


@app.get("/api/admin/foreign-buyers")
async def list_admin_foreign_buyers(status: Literal["pending", "approved", "rejected", "all"] = "pending", admin=Depends(get_current_user)):
    if admin.get("account_type") != "admin_authority":
        raise HTTPException(status_code=403, detail="Administrator access required")
    query = {"account_type": "foreign_buyer", "email_verified": True}
    if status != "all":
        query["$or"] = [
            {"buyer_approval_status": status},
            {"buyer_approval_status": {"$exists": False}, "approval_status": status},
        ]
    cursor = users_collection.find(query, {
        "full_name": 1, "work_email": 1, "organization": 1, "phone": 1,
        "country": 1, "website": 1, "contact_person": 1, "created_at": 1,
        "email_verified_at": 1, "buyer_approval_status": 1, "approval_status": 1, "buyer_approval_updated_at": 1,
    }).sort("email_verified_at", -1).limit(200)
    items = []
    async for buyer in cursor:
        items.append({
            "id": str(buyer["_id"]), "full_name": buyer.get("full_name", ""),
            "work_email": buyer.get("work_email", ""), "organization": buyer.get("organization", ""),
            "phone": buyer.get("phone", ""), "country": buyer.get("country", ""),
            "website": buyer.get("website", ""), "contact_person": buyer.get("contact_person", ""),
            "buyer_approval_status": get_buyer_approval_status(buyer),
            "email_verified_at": buyer.get("email_verified_at").isoformat() if isinstance(buyer.get("email_verified_at"), datetime) else None,
            "created_at": buyer.get("created_at").isoformat() if isinstance(buyer.get("created_at"), datetime) else None,
        })
    return {"items": items}


@app.get("/api/admin/notifications")
async def list_admin_notifications(admin=Depends(get_current_user)):
    if admin.get("account_type") != "admin_authority":
        raise HTTPException(status_code=403, detail="Administrator access required")
    cursor = notifications_collection.find({"user_id": admin["_id"]}).sort("created_at", -1).limit(50)
    items = []
    async for item in cursor:
        items.append({
            "id": str(item["_id"]), "category": item.get("category", "general"),
            "title": item.get("title", "Notification"), "body": item.get("body", ""),
            "related_id": str(item["related_id"]) if item.get("related_id") else None,
            "read": item.get("read", False),
            "created_at": item.get("created_at").isoformat() if isinstance(item.get("created_at"), datetime) else None,
        })
    return {"items": items, "unread_count": sum(1 for item in items if not item["read"])}


@app.post("/api/admin/notifications/read")
async def mark_admin_notifications_read(admin=Depends(get_current_user)):
    if admin.get("account_type") != "admin_authority":
        raise HTTPException(status_code=403, detail="Administrator access required")
    await notifications_collection.update_many({"user_id": admin["_id"], "read": {"$ne": True}}, {"$set": {"read": True}})
    return {"message": "Notifications marked as read"}


@app.patch("/api/admin/foreign-buyers/{buyer_id}/approval")
async def set_buyer_approval(
    buyer_id: str,
    data: BuyerApprovalData,
    background_tasks: BackgroundTasks,
    admin=Depends(get_current_user),
):
    if admin.get("account_type") != "admin_authority":
        raise HTTPException(status_code=403, detail="Administrator access required")
    try:
        object_id = ObjectId(buyer_id)
    except InvalidId:
        raise HTTPException(status_code=404, detail="Foreign buyer account not found") from None
    try:
        result = await users_collection.update_one(
            {"_id": object_id, "account_type": "foreign_buyer"},
            {"$set": {
                "buyer_approval_status": data.status,
                "buyer_approval_updated_at": datetime.now(timezone.utc),
                "buyer_approval_updated_by": str(admin["_id"]),
            }},
            upsert=False,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buyer approval temporarily unavailable") from None
    if result.matched_count != 1:
        raise HTTPException(status_code=404, detail="Foreign buyer account not found")
    try:
        buyer = await users_collection.find_one({"_id": object_id})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buyer approval temporarily unavailable") from None
    if buyer and buyer.get("work_email"):
        await record_user_notification(
            buyer["_id"], "approval", "Foreign buyer account update",
            f"Your foreign buyer account has been {data.status}." if data.status == "approved" else "Your foreign buyer account was not approved. Contact TexTech support for next steps.",
        )
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "TexTech account approval update",
            f"Your foreign buyer account has been {data.status}.",
        )
    return {"buyer_id": buyer_id, "buyer_approval_status": data.status}


@app.post("/api/buyer/buying-house-orders", status_code=201)
async def create_buying_house_order(
    data: BuyingHouseOrderData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    requested_house_id = _object_id(data.buying_house_id, "Buying house not found")
    try:
        house_account = await users_collection.find_one({
            "_id": requested_house_id,
            "account_type": "buying_house",
            "email_verified": True,
        })
        directory_house = None
        if house_account:
            contact_email = str(house_account.get("work_email", "")).strip().lower()
            directory_house = await buying_houses_collection.find_one({"contact": contact_email})
        else:
            directory_house = await buying_houses_collection.find_one({"_id": requested_house_id})
            if directory_house and _hide_buying_house_from_directory(directory_house.get("name")):
                directory_house = None
            if directory_house and directory_house.get("is_demo") is not True:
                contact_email = str(directory_house.get("contact", "")).strip().lower()
                house_account = await users_collection.find_one({
                    "work_email": contact_email,
                    "account_type": "buying_house",
                    "email_verified": True,
                }) if contact_email else None
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buying-house order could not be submitted") from None
    if house_account is None and directory_house is None:
        raise HTTPException(status_code=404, detail="Buying house not found")
    house_id = house_account["_id"] if house_account else directory_house["_id"]
    house_name = (
        directory_house.get("name") if directory_house else None
    ) or (house_account.get("organization") if house_account else None) or "Buying house"
    notification_email = (
        house_account.get("work_email") if house_account else None
    ) or (directory_house.get("contact") if directory_house else "") or ""
    contact_person = (
        directory_house.get("head") or directory_house.get("agm") or directory_house.get("gm")
        if directory_house else None
    ) or (house_account.get("contact_person") if house_account else "") or ""
    public_email = (
        directory_house.get("contact") if directory_house else None
    ) or (house_account.get("public_email") if house_account else "") or ""
    public_phone = (
        (directory_house.get("hotline") or directory_house.get("phone")) if directory_house else None
    ) or (house_account.get("public_phone") if house_account else "") or ""
    website = (directory_house.get("website") if directory_house else None) or (house_account.get("website") if house_account else "") or ""
    amount = Decimal(str(data.estimated_amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    payment_due = amount if data.payment_plan == "full" else (amount / Decimal("2")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    now = datetime.now(timezone.utc)
    order = {
        "buyer_id": user["_id"], "buying_house_id": house_id,
        "buying_house_user_id": house_account["_id"] if house_account else None,
        "buying_house_directory_id": directory_house["_id"] if directory_house else None,
        "buying_house_name": house_name,
        "buying_house_notification_email": notification_email,
        "buying_house_contact_person": contact_person,
        "buying_house_email": public_email,
        "buying_house_phone": public_phone,
        "buying_house_website": website,
        "buyer_name": user.get("full_name") or "",
        "buyer_organization": user.get("organization") or "",
        "buyer_email": user.get("work_email") or "",
        "buyer_phone": user.get("phone") or "",
        "product_type": data.product_type.strip(), "quantity": data.quantity,
        "specifications": data.specifications.strip(), "target_date": _bson_utc_date(data.target_date),
        "currency": "USD",
        "estimated_amount": float(amount), "budget_estimate": float(amount), "payment_plan": data.payment_plan,
        "category": data.category.strip(),
        "sizes": data.sizes.strip(),
        "materials": data.materials.strip(),
        "colors": data.colors.strip(),
        "quality_standards": data.quality_standards.strip(),
        "destination": data.destination.strip(),
        "packaging": data.packaging.strip(),
        "certifications": data.certifications.strip(),
        "tolerance": data.tolerance.strip(),
        "measurement_details": data.measurement_details.strip(),
        "shipping_address": data.shipping_address.strip(),
        "quote_status": "requested",
        "quote_history": [],
        "payment_due": 0.0, "amount_paid": 0.0, "payment_status": "pending",
        "status": "submitted",
        "status_history": [{"status": "submitted", "note": "Order details submitted; payment is pending", "at": now}],
        "change_requests": [],
        "tracking": {},
        "created_at": now, "updated_at": now,
    }
    try:
        result = await buying_house_orders_collection.insert_one(order)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buying-house order could not be submitted") from None
    order["_id"] = result.inserted_id
    if house_account:
        await record_user_notification(
            house_account["_id"],
            "order",
            "New buying-house order",
            f"{user.get('full_name', 'A buyer')} submitted an order for {data.product_type.strip()}.",
            result.inserted_id,
        )
    if order["buying_house_notification_email"]:
        background_tasks.add_task(
            send_notification_background,
            order["buying_house_notification_email"],
            "New TexTech buying-house order",
            f"{user.get('full_name', 'A buyer')} submitted order {result.inserted_id} for {data.product_type.strip()}.",
        )
    return _serialize_buying_house_order(order)


@app.put("/api/buyer/order-drafts/{buying_house_id}")
async def save_buyer_order_draft(
    buying_house_id: str, data: BuyerOrderDraftData, user=Depends(get_current_user)
):
    # Drafts are private working copies. Allow pending buyers to prepare them;
    # actual order submission still requires administrator approval.
    buyer_identity(user)
    house_id = _object_id(buying_house_id, "Buying house not found")
    if data.buying_house_id != buying_house_id:
        raise HTTPException(status_code=422, detail="Draft buying-house id does not match the URL")
    allowed = {"productType", "category", "quantity", "sizes", "materials", "colors", "qualityStandards", "packaging", "certifications", "measurementDetails", "tolerance", "destination", "shippingAddress", "specifications", "targetDate", "estimatedAmount", "paymentPlan"}
    fields = {key: str(value)[:5000] for key, value in data.fields.items() if key in allowed}
    now = datetime.now(timezone.utc)
    await db["buyer_order_drafts"].update_one(
        {"buyer_id": user["_id"], "buying_house_id": house_id},
        {"$set": {"fields": fields, "updated_at": now}, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"saved": True, "updated_at": now.isoformat()}


@app.get("/api/buyer/order-drafts/{buying_house_id}")
async def get_buyer_order_draft(buying_house_id: str, user=Depends(get_current_user)):
    buyer_identity(user)
    house_id = _object_id(buying_house_id, "Buying house not found")
    draft = await db["buyer_order_drafts"].find_one({"buyer_id": user["_id"], "buying_house_id": house_id})
    return {"fields": draft.get("fields", {}) if draft else {}}


@app.get("/api/buyer/buying-house-orders")
async def list_buyer_buying_house_orders(user=Depends(get_current_user)):
    require_buyer(user)
    try:
        cursor = buying_house_orders_collection.find({"buyer_id": user["_id"]}).sort("created_at", -1)
        return {"items": [_serialize_buying_house_order(order) async for order in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buying-house orders temporarily unavailable") from None


@app.get("/api/buyer/buying-house-orders/{order_id}")
async def get_buyer_buying_house_order(order_id: str, user=Depends(get_current_user)):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": object_id,
            "buyer_id": user["_id"],
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order details temporarily unavailable") from None
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return _serialize_buying_house_order(order)


@app.get("/api/buyer/buying-house-orders/{order_id}/payments")
async def list_buying_house_order_payments(order_id: str, user=Depends(get_current_user)):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    if await buying_house_orders_collection.find_one({"_id": object_id, "buyer_id": user["_id"]}) is None:
        raise HTTPException(status_code=404, detail="Order not found")
    cursor = payments_collection.find({"order_id": object_id, "buyer_id": user["_id"], "order_type": "buying_house"}).sort("created_at", -1)
    items = []
    async for payment in cursor:
        created = payment.get("validated_at") or payment.get("created_at")
        items.append({
            "transaction_id": payment.get("tran_id"),
            "amount": float(payment.get("amount", 0)),
            "currency": payment.get("currency", "USD"),
            "status": payment.get("status", "pending"),
            "paid_at": created.isoformat() if isinstance(created, datetime) else None,
        })
    return {"items": items}


@app.post("/api/buyer/buying-house-orders/{order_id}/change-requests", status_code=201)
async def request_buying_house_order_change(
    order_id: str, data: BuyerOrderChangeData, user=Depends(get_current_user)
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    order = await buying_house_orders_collection.find_one({"_id": object_id, "buyer_id": user["_id"]})
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") in {"shipped", "completed", "cancelled"}:
        raise HTTPException(status_code=409, detail="Changes cannot be requested after shipment")
    now = datetime.now(timezone.utc)
    change = {"message": data.message.strip(), "fields": data.fields, "status": "pending", "at": now, "requested_by": user["_id"]}
    await buying_house_orders_collection.update_one(
        {"_id": object_id, "buyer_id": user["_id"]},
        {"$push": {"change_requests": change}, "$set": {"updated_at": now}},
    )
    house_id = order.get("buying_house_user_id") or order.get("buying_house_id")
    if house_id:
        await record_user_notification(house_id, "order_change", "Buyer requested an order change", data.message.strip(), object_id)
    return {"status": "pending"}


@app.post("/api/buyer/buying-house-orders/{order_id}/sample-decision")
async def decide_buying_house_sample(
    order_id: str, data: BuyerSampleDecisionData, user=Depends(get_current_user)
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    order = await buying_house_orders_collection.find_one({"_id": object_id, "buyer_id": user["_id"]})
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") != "sample_submitted":
        raise HTTPException(status_code=409, detail="A submitted sample is not awaiting review")
    decision = {"decision": data.decision, "note": data.note.strip(), "at": datetime.now(timezone.utc), "by": user["_id"]}
    await buying_house_orders_collection.update_one(
        {"_id": object_id, "buyer_id": user["_id"], "status": "sample_submitted"},
        {"$set": {"sample_decision": decision, "updated_at": decision["at"]},
         "$push": {"status_history": {"status": "sample_reviewed", "note": data.note.strip() or f"Buyer {data.decision.replace('_', ' ')} the sample", "at": decision["at"]}}},
    )
    house_id = order.get("buying_house_user_id") or order.get("buying_house_id")
    if house_id:
        await record_user_notification(house_id, "sample", f"Buyer {data.decision.replace('_', ' ')} sample", data.note.strip() or "Sample reviewed", object_id)
    return {"decision": data.decision}


@app.post("/api/buyer/buying-house-orders/{order_id}/delivery-confirmation")
async def confirm_buying_house_delivery(
    order_id: str, data: BuyerDeliveryConfirmationData, user=Depends(get_current_user)
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    order = await buying_house_orders_collection.find_one({"_id": object_id, "buyer_id": user["_id"]})
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") != "shipped":
        raise HTTPException(status_code=409, detail="Delivery can be confirmed after shipment")
    now = datetime.now(timezone.utc)
    confirmation = {"received": data.received, "note": data.note.strip(), "at": now}
    fields = {"delivery_confirmation": confirmation, "updated_at": now}
    if data.received:
        fields["status"] = "completed"
    await buying_house_orders_collection.update_one({"_id": object_id, "buyer_id": user["_id"]}, {"$set": fields})
    if data.received:
        await buying_house_orders_collection.update_one({"_id": object_id}, {"$push": {"status_history": {"status": "completed", "note": data.note.strip() or "Buyer confirmed delivery", "at": now}}})
    return {"received": data.received}


async def get_buying_house_order_for_party(order_id, user):
    account_type = user.get("account_type")
    if account_type == "foreign_buyer":
        require_buyer(user)
        query = {"_id": order_id, "buyer_id": user["_id"]}
    elif account_type == "buying_house":
        query = {"_id": order_id, **_buying_house_order_scope(user)}
    else:
        raise HTTPException(status_code=403, detail="Order participant access required")
    try:
        return await buying_house_orders_collection.find_one(query)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order temporarily unavailable") from None


def _buying_house_order_scope(user):
    clauses = [
        {"buying_house_id": user["_id"]},
        {"buying_house_user_id": user["_id"]},
    ]
    email = str(user.get("work_email", "")).strip().lower()
    if email:
        clauses.append({"buying_house_notification_email": email})
    return {"$or": clauses}


@app.put("/api/buying-house/orders/{order_id}/quote")
async def submit_buying_house_order_quote(
    order_id: str,
    data: BuyingHouseQuoteData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house account required")
    object_id = _object_id(order_id, "Order not found")
    order = await get_buying_house_order_for_party(object_id, user)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") in {"cancelled", "completed"} or order.get("quote_status") == "accepted":
        raise HTTPException(status_code=409, detail="This order can no longer be quoted")
    if data.valid_until <= datetime.now(timezone.utc).date():
        raise HTTPException(status_code=422, detail="Quote expiry must be a future date")
    now = datetime.now(timezone.utc)
    quote = {
        "total_price": round(data.total_price, 2),
        "currency": data.currency,
        "minimum_order_quantity": data.minimum_order_quantity,
        "sample_cost": round(data.sample_cost, 2),
        "production_days": data.production_days,
        "shipping_estimate": round(data.shipping_estimate, 2),
        "payment_terms": data.payment_terms.strip(),
        "valid_until": _bson_utc_date(data.valid_until),
        "note": data.note.strip(),
        "submitted_at": now,
        "submitted_by": user["_id"],
    }
    try:
        result = await buying_house_orders_collection.update_one(
            {"_id": object_id, **_buying_house_order_scope(user), "quote_status": {"$ne": "accepted"}},
            {
                "$set": {"quote": quote, "quote_status": "quoted", "updated_at": now},
                "$push": {"quote_history": quote},
            },
        )
        if result.matched_count != 1:
            raise HTTPException(status_code=409, detail="The order changed. Refresh and try again.")
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quote could not be submitted") from None
    buyer = await users_collection.find_one({"_id": order["buyer_id"]})
    if buyer:
        await record_user_notification(
            buyer["_id"], "quote", "Buying-house quote received",
            f"{order.get('buying_house_name', 'The buying house')} sent a quote for {order.get('product_type', 'your request')}.",
            object_id,
        )
        if buyer.get("work_email"):
            background_tasks.add_task(
                send_notification_background, buyer["work_email"],
                "TexTech buying-house quote received",
                f"A formal quote for order {order_id} is ready. Review it in your TexTech dashboard.",
            )
    return {"order_id": order_id, "quote_status": "quoted"}


@app.post("/api/buyer/buying-house-orders/{order_id}/quote-decision")
async def decide_buying_house_order_quote(
    order_id: str,
    data: BuyingHouseQuoteDecisionData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    order = await buying_house_orders_collection.find_one({"_id": object_id, "buyer_id": user["_id"]})
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    quote = order.get("quote")
    if order.get("quote_status") != "quoted" or not quote:
        raise HTTPException(status_code=409, detail="There is no quote awaiting your decision")
    quote_expiry = quote.get("valid_until")
    if isinstance(quote_expiry, datetime):
        quote_expiry = quote_expiry.date()
    if quote_expiry and quote_expiry < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=409, detail="This quote has expired")
    now = datetime.now(timezone.utc)
    if data.decision == "accept":
        total = Decimal(str(quote["total_price"])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        due = total if order.get("payment_plan") == "full" else (total / Decimal("2")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        fields = {
            "quote_status": "accepted",
            "estimated_amount": float(total),
            "currency": quote.get("currency", "USD"),
            "payment_due": float(due),
            "payment_status": "pending",
            "updated_at": now,
        }
        status = "accepted"
    else:
        fields = {"quote_status": "rejected", "updated_at": now}
        status = "rejected"
    try:
        result = await buying_house_orders_collection.update_one(
            {"_id": object_id, "buyer_id": user["_id"], "quote_status": "quoted"},
            {"$set": fields, "$push": {"quote_history": {
                "decision": data.decision, "at": now, "decided_by": user["_id"],
            }}},
        )
        if result.matched_count != 1:
            raise HTTPException(status_code=409, detail="Quote decision already recorded")
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quote decision could not be saved") from None
    house_account_id = order.get("buying_house_user_id")
    if house_account_id:
        await record_user_notification(
            house_account_id, "quote", f"Buyer {status} quote",
            f"The buyer {status} the quote for order {order_id}.", object_id,
        )
    if order.get("buying_house_notification_email"):
        background_tasks.add_task(
            send_notification_background,
            order["buying_house_notification_email"],
            f"TexTech buyer {status} your quote",
            f"The buyer {status} the quote for order {order_id}.",
        )
    return {"order_id": order_id, "quote_status": status}


def _serialize_order_message(message):
    created = message.get("created_at")
    return {
        "id": str(message["_id"]),
        "sender_id": str(message["sender_id"]),
        "recipient_id": str(message["recipient_id"]),
        "body": message.get("body", ""),
        "created_at": created.isoformat() if isinstance(created, datetime) else created,
    }


@app.get("/api/buyer/buying-house-orders/{order_id}/messages")
@app.get("/api/buying-house/orders/{order_id}/messages")
async def list_buying_house_order_messages(order_id: str, user=Depends(get_current_user)):
    object_id = _object_id(order_id, "Order not found")
    try:
        order = await get_buying_house_order_for_party(object_id, user)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        cursor = messages_collection.find({
            "context_type": "buying_house_order",
            "context_id": object_id,
        }).sort("created_at", 1)
        return {"items": [_serialize_order_message(item) async for item in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order messages temporarily unavailable") from None


@app.post("/api/buyer/buying-house-orders/{order_id}/messages", status_code=201)
@app.post("/api/buying-house/orders/{order_id}/messages", status_code=201)
async def send_buying_house_order_message(
    order_id: str,
    data: BuyingHouseOrderMessageData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    object_id = _object_id(order_id, "Order not found")
    order = await get_buying_house_order_for_party(object_id, user)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    is_buyer = str(user["_id"]) == str(order["buyer_id"])
    recipient_id = (
        order.get("buying_house_user_id") or order["buying_house_id"]
        if is_buyer else order["buyer_id"]
    )
    try:
        recipient = await users_collection.find_one({"_id": recipient_id}) if is_buyer else await users_collection.find_one({"_id": recipient_id})
        if not is_buyer and recipient is None:
            raise HTTPException(status_code=404, detail="Message recipient not found")
        result = await messages_collection.insert_one({
            "sender_id": user["_id"],
            "recipient_id": recipient_id,
            "context_type": "buying_house_order",
            "context_id": object_id,
            "body": data.body.strip(),
            "created_at": datetime.now(timezone.utc),
        })
        if recipient:
            await record_user_notification(
                recipient_id,
                "message",
                "New order message",
                f"New message about order {order_id}.",
                object_id,
            )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order message could not be sent") from None
    recipient_email = (
        order.get("buying_house_notification_email") if is_buyer
        else recipient.get("work_email") if recipient else None
    )
    if recipient_email:
        background_tasks.add_task(
            send_notification_background,
            recipient_email,
            "New TexTech buying-house order message",
            f"You have a new message about order {order_id} from {user.get('full_name', 'the other order participant')}.",
        )
    return {"message_id": str(result.inserted_id)}


@app.post("/api/buyer/buying-house-orders/{order_id}/pay")
async def initiate_buying_house_payment(order_id: str, user=Depends(get_current_user)):
    require_buyer(user)
    order_id = _object_id(order_id, "Order not found")
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": order_id,
            "buyer_id": user["_id"],
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment could not be started") from None
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("quote_status") != "accepted" or not order.get("quote"):
        raise HTTPException(status_code=409, detail="Accept the buying-house quote before making a payment")
    if order.get("payment_status") == "paid":
        raise HTTPException(status_code=409, detail="This order has already been paid")
    amount = Decimal(str(order.get("payment_due", 0))).quantize(Decimal("0.01"))
    if amount <= 0:
        raise HTTPException(status_code=409, detail="No payment is currently due")
    return await create_sslcommerz_session(
        order_id=order_id,
        order_type="buying_house",
        amount=amount,
        currency=order.get("currency", "USD"),
        product_name=order.get("product_type") or "Buying-house order",
        user=user,
        address=order.get("shipping_address") or user.get("address") or "Not provided",
    )


@app.post("/api/buyer/buying-house-orders/{order_id}/files", status_code=201)
async def upload_buying_house_order_file(order_id: str, request: Request, user=Depends(get_current_user)):
    object_id = _object_id(order_id, "Order not found")
    order = await get_buying_house_order_for_party(object_id, user)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if content_type not in ALLOWED_ORDER_FILE_TYPES:
            raise HTTPException(status_code=415, detail="File type is not supported")
        filename = request.headers.get("x-file-name", "order-attachment").replace("\\", "/").split("/")[-1].strip()
        if not filename or len(filename) > 160 or any(ord(char) < 32 for char in filename):
            raise HTTPException(status_code=422, detail="Invalid file name")
        allowed_types = {
            ".pdf": "application/pdf",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
            ".txt": "text/plain",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }
        extension = PurePosixPath(filename).suffix.lower()
        if allowed_types.get(extension) != content_type:
            raise HTTPException(status_code=415, detail="File name extension does not match the file type")
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > MAX_ORDER_FILE_BYTES:
                raise HTTPException(status_code=413, detail="Files must be 10 MB or smaller")
        if not body:
            raise HTTPException(status_code=422, detail="File is empty")
        file_id = await order_files_bucket().upload_from_stream(
            filename,
            bytes(body),
            metadata={
                "order_id": object_id,
                "buyer_id": order["buyer_id"],
                "buying_house_id": order["buying_house_id"],
                "content_type": content_type,
                "uploaded_by": str(user["_id"]),
                "created_at": datetime.now(timezone.utc),
            },
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="File could not be stored") from None
    recipient_id = order["buying_house_id"] if str(user["_id"]) == str(order["buyer_id"]) else order["buyer_id"]
    await record_user_notification(
        recipient_id,
        "file",
        "New order document",
        f"{filename} was added to order {order_id}.",
        object_id,
    )
    return {"id": str(file_id), "filename": filename, "content_type": content_type}


@app.get("/api/buyer/buying-house-orders/{order_id}/files")
async def list_buying_house_order_files(order_id: str, user=Depends(get_current_user)):
    object_id = _object_id(order_id, "Order not found")
    try:
        order = await get_buying_house_order_for_party(object_id, user)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        cursor = db["order_files.files"].find({"metadata.order_id": object_id})
        items = []
        async for item in cursor:
            items.append({
                "id": str(item["_id"]),
                "filename": item.get("filename", ""),
                "content_type": item.get("metadata", {}).get("content_type", "application/octet-stream"),
                "created_at": item.get("uploadDate").isoformat() if isinstance(item.get("uploadDate"), datetime) else None,
            })
        return {"items": items}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order files temporarily unavailable") from None


@app.get("/api/buyer/buying-house-orders/{order_id}/files/{file_id}")
async def download_buying_house_order_file(order_id: str, file_id: str, user=Depends(get_current_user)):
    object_id = _object_id(order_id, "Order not found")
    file_object_id = _object_id(file_id, "File not found")
    try:
        order = await get_buying_house_order_for_party(object_id, user)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        file_stream = await order_files_bucket().open_download_stream(file_object_id)
        metadata = file_stream.metadata or {}
        if metadata.get("order_id") != object_id:
            raise HTTPException(status_code=404, detail="File not found")
        content = await file_stream.read()
    except NoFile:
        raise HTTPException(status_code=404, detail="File not found") from None
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="File could not be downloaded") from None
    safe_filename = re.sub(r"[^A-Za-z0-9._ -]", "_", file_stream.filename)[:160] or "order-file"
    encoded_filename = quote(file_stream.filename, safe="")
    return Response(
        content=content,
        media_type=metadata.get("content_type", "application/octet-stream"),
        headers={
            "Content-Disposition": f"attachment; filename=\"{safe_filename}\"; filename*=UTF-8''{encoded_filename}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@app.post("/api/buyer/buying-house-orders/{order_id}/reviews", status_code=201)
async def create_buying_house_review(
    order_id: str,
    data: BuyingHouseReviewData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": object_id,
            "buyer_id": user["_id"],
            "status": "completed",
        })
        if order is None:
            raise HTTPException(status_code=409, detail="Only completed buying-house orders can be reviewed")
        result = await buying_house_reviews_collection.insert_one({
            "order_id": object_id,
            "buyer_id": user["_id"],
            "buying_house_id": order["buying_house_id"],
            "rating": data.rating,
            "comment": data.comment.strip(),
            "created_at": datetime.now(timezone.utc),
        })
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="A review has already been submitted for this order") from None
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Review could not be submitted") from None
    await record_user_notification(
        order["buying_house_id"],
        "review",
        "New verified buyer review",
        f"A buyer submitted a {data.rating}-star review for a completed order.",
        object_id,
    )
    if order.get("buying_house_notification_email"):
        background_tasks.add_task(
            send_notification_background,
            order["buying_house_notification_email"],
            "New buying-house review",
            f"A buyer submitted a {data.rating}-star review for completed order {order_id}.",
        )
    return {"id": str(result.inserted_id), "message": "Review submitted"}


@app.get("/api/buying-houses/{house_id}/reviews")
async def list_buying_house_reviews(house_id: str):
    house_object_id = _object_id(house_id, "Buying house not found")
    try:
        house_ids = [house_object_id]
        profile = await buying_houses_collection.find_one({"_id": house_object_id})
        if profile and profile.get("contact"):
            linked_account = await users_collection.find_one({
                "work_email": str(profile["contact"]).strip().lower(),
                "account_type": "buying_house",
                "email_verified": True,
            })
            if linked_account:
                house_ids.append(linked_account["_id"])
        elif not profile:
            linked_account = await users_collection.find_one({"_id": house_object_id, "account_type": "buying_house"})
            if linked_account and linked_account.get("work_email"):
                linked_profile = await buying_houses_collection.find_one({"contact": linked_account["work_email"].strip().lower()})
                if linked_profile:
                    house_ids.append(linked_profile["_id"])
        cursor = buying_house_reviews_collection.find({
            "buying_house_id": {"$in": house_ids},
        }).sort("created_at", -1).limit(100)
        return {"items": [{
            "id": str(review["_id"]),
            "rating": review["rating"],
            "comment": review["comment"],
            "buyer_name": "Verified buyer",
            "created_at": review["created_at"].isoformat() if isinstance(review.get("created_at"), datetime) else review.get("created_at"),
        } async for review in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Reviews temporarily unavailable") from None


@app.post("/api/buyer/buying-house-orders/{order_id}/issues", status_code=201)
async def create_buying_house_issue(
    order_id: str,
    data: BuyingHouseIssueData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    object_id = _object_id(order_id, "Order not found")
    if object_id != _object_id(data.order_id, "Order not found"):
        raise HTTPException(status_code=422, detail="Issue order reference does not match the URL")
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": object_id,
            "buyer_id": user["_id"],
        })
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        issue = {
            "order_id": object_id,
            "buyer_id": user["_id"],
            "buyer_email": user.get("work_email") or "",
            "buying_house_id": order["buying_house_id"],
            "category": data.category,
            "title": data.title.strip(),
            "description": data.description.strip(),
            "status": "open",
            "response": "",
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        }
        result = await buying_house_issues_collection.insert_one(issue)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Issue report could not be submitted") from None
    await record_user_notification(
        order["buying_house_id"],
        "issue",
        "New buyer issue report",
        data.title.strip(),
        object_id,
    )
    if order.get("buying_house_notification_email"):
        background_tasks.add_task(
            send_notification_background,
            order["buying_house_notification_email"],
            "Buyer reported an order issue",
            f"Issue {result.inserted_id}: {data.title.strip()} (order {order_id}).",
        )
    return {"id": str(result.inserted_id), "status": "open"}


@app.get("/api/buyer/buying-house-orders/{order_id}/issues")
async def list_buying_house_order_issues(order_id: str, user=Depends(get_current_user)):
    object_id = _object_id(order_id, "Order not found")
    try:
        order = await get_buying_house_order_for_party(object_id, user)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        cursor = buying_house_issues_collection.find({"order_id": object_id}).sort("created_at", -1)
        return {"items": [{
            "id": str(issue["_id"]),
            "category": issue["category"],
            "title": issue["title"],
            "description": issue["description"],
            "status": issue["status"],
            "response": issue.get("response", ""),
            "created_at": issue["created_at"].isoformat() if isinstance(issue.get("created_at"), datetime) else issue.get("created_at"),
        } async for issue in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Issue reports temporarily unavailable") from None


@app.get("/api/buying-house/issues")
async def list_buying_house_issues(user=Depends(get_current_user)):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house access required")
    try:
        orders_cursor = buying_house_orders_collection.find(
            _buying_house_order_scope(user), {"_id": 1}
        )
        order_ids = [order["_id"] async for order in orders_cursor]
        if not order_ids:
            return {"items": []}
        cursor = buying_house_issues_collection.find({
            "order_id": {"$in": order_ids},
        }).sort("created_at", -1).limit(100)
        return {"items": [{
            "id": str(issue["_id"]),
            "order_id": str(issue["order_id"]),
            "category": issue["category"],
            "title": issue["title"],
            "description": issue["description"],
            "status": issue["status"],
            "response": issue.get("response", ""),
            "created_at": issue["created_at"].isoformat() if isinstance(issue.get("created_at"), datetime) else issue.get("created_at"),
        } async for issue in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Issue reports temporarily unavailable") from None


@app.patch("/api/buying-house/issues/{issue_id}")
async def update_buying_house_issue(
    issue_id: str,
    data: BuyingHouseIssueUpdateData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house access required")
    object_id = _object_id(issue_id, "Issue report not found")
    try:
        issue = await buying_house_issues_collection.find_one({"_id": object_id})
        if issue is None:
            raise HTTPException(status_code=404, detail="Issue report not found")
        order = await get_buying_house_order_for_party(issue["order_id"], user)
        if order is None:
            raise HTTPException(status_code=404, detail="Issue report not found")
        await buying_house_issues_collection.update_one(
            {"_id": object_id, "order_id": issue["order_id"]},
            {"$set": {
                "status": data.status,
                "response": data.response.strip(),
                "updated_at": datetime.now(timezone.utc),
            }},
            upsert=False,
        )
        await record_user_notification(
            issue["buyer_id"],
            "issue",
            f"Issue update: {data.status.replace('_', ' ')}",
            data.response.strip() or f"The buying house updated issue “{issue['title']}”.",
            issue["order_id"],
        )
        buyer_email = issue.get("buyer_email")
        if not buyer_email:
            buyer = await users_collection.find_one({"_id": issue["buyer_id"]})
            buyer_email = buyer.get("work_email") if buyer else None
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Issue report could not be updated") from None
    if buyer_email:
        background_tasks.add_task(
            send_notification_background,
            buyer_email,
            "TexTech issue report updated",
            f"Issue “{issue['title']}” is now {data.status.replace('_', ' ')}. {data.response.strip()}",
        )
    return {"id": issue_id, "status": data.status}


@app.get("/api/buyer/saved")
async def list_buyer_saves(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = buyer_saves_collection.find({"buyer_id": user["_id"]}).sort("created_at", -1)
        items = []
        async for saved in cursor:
            item_id = saved.get("item_id")
            items.append({
                "id": str(saved["_id"]),
                "item_type": saved["item_type"],
                "item_id": str(item_id),
            })
        return {"items": items}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Saved items temporarily unavailable") from None


@app.put("/api/buyer/saved")
async def save_buyer_item(data: BuyerSaveData, user=Depends(get_current_user)):
    buyer_identity(user)
    target_id = data.item_id
    if data.item_type == "buying_house":
        object_id = _object_id(data.item_id, "Buying house not found")
        target = await users_collection.find_one({
            "_id": object_id,
            "account_type": "buying_house",
            "email_verified": True,
        })
        if target is None:
            target = await buying_houses_collection.find_one({"_id": object_id})
            if target and _hide_buying_house_from_directory(target.get("name")):
                target = None
        if target is None:
            raise HTTPException(status_code=404, detail="Buying house not found")
        target_id = object_id
    else:
        object_id = _object_id(data.item_id, "Fabric listing not found")
        target = await fabrics_collection.find_one({"_id": object_id, "status": "approved"})
        if target is None:
            raise HTTPException(status_code=404, detail="Fabric listing not found")
        target_id = object_id
    try:
        await buyer_saves_collection.update_one(
            {"buyer_id": user["_id"], "item_type": data.item_type, "item_id": target_id},
            {"$setOnInsert": {"buyer_id": user["_id"], "item_type": data.item_type, "item_id": target_id, "created_at": datetime.now(timezone.utc)}},
            upsert=True,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Item could not be saved") from None
    return {"message": "Item saved"}


@app.delete("/api/buyer/saved/{item_type}/{item_id}")
async def remove_buyer_save(item_type: Literal["fabric", "buying_house"], item_id: str, user=Depends(get_current_user)):
    buyer_identity(user)
    target_id = _object_id(item_id, "Saved item not found")
    try:
        await buyer_saves_collection.delete_one({
            "buyer_id": user["_id"],
            "item_type": item_type,
            "item_id": target_id,
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Saved item could not be removed") from None
    return {"message": "Saved item removed"}


@app.post("/api/buyer/emergency-support")
async def emergency_buyer_support(data: EmergencySupportData, user=Depends(get_current_user)):
    require_buyer(user)
    api_key = os.getenv("AI_API_KEY", "").strip()
    endpoint = os.getenv("AI_API_URL", "https://api.openai.com/v1/chat/completions").strip()
    model = os.getenv("AI_MODEL", "").strip()
    if not api_key or not model:
        return {
            "answer": "Live AI support is not configured. For urgent order help, open the order details and contact the buying house directly. You can also submit an issue report from the order.",
            "mode": "fallback",
        }
    parsed_endpoint = urlsplit(endpoint)
    if parsed_endpoint.scheme != "https" or not parsed_endpoint.hostname:
        raise HTTPException(status_code=503, detail="AI support endpoint must use HTTPS")

    def request_ai_response():
        import json
        from urllib.error import URLError
        from urllib.request import Request as URLRequest, urlopen
        body = json.dumps({
            "model": model,
            "messages": [
                {"role": "system", "content": "You are TexTech buyer support. Give concise, practical help about textile sourcing, specifications, quotes, order milestones, quality, shipments, payment and issue reporting. Never claim to change order status, process a payment, or contact a company. For urgent disputes tell the buyer to use the order issue form and official buying-house contact."},
                {"role": "user", "content": data.question.strip()},
            ],
            "max_tokens": 500,
            "temperature": 0.2,
        }).encode("utf-8")
        request = URLRequest(
            endpoint,
            data=body,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlopen(request, timeout=20) as response:
                payload = json.loads(response.read(256_000))
        except (URLError, TimeoutError, OSError, json.JSONDecodeError) as error:
            _log_failure("buyer_ai_provider", error, "failed")
            raise HTTPException(status_code=503, detail="AI support is temporarily unavailable") from None
        try:
            answer = payload["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            raise HTTPException(status_code=503, detail="AI support returned an invalid response") from None
        if not isinstance(answer, str) or not answer.strip():
            raise HTTPException(status_code=503, detail="AI support returned an empty response")
        return answer.strip()[:5000]

    answer = await asyncio.to_thread(request_ai_response)
    return {"answer": answer, "mode": "ai"}


@app.get("/api/buying-house/orders")
async def list_buying_house_orders(user=Depends(get_current_user)):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house access required")
    try:
        cursor = buying_house_orders_collection.find(_buying_house_order_scope(user)).sort("created_at", -1)
        return {"items": [_serialize_buying_house_order(order) async for order in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Buying-house orders temporarily unavailable") from None


@app.patch("/api/buying-house/orders/{order_id}/status")
async def update_buying_house_order_status(
    order_id: str,
    data: BuyingHouseOrderStatusData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house access required")
    object_id = _object_id(order_id, "Order not found")
    now = datetime.now(timezone.utc)
    entry = {
        "status": data.status,
        "note": data.note.strip() or f"Order status changed to {data.status.replace('_', ' ')}",
        "at": now,
        **({"expected_date": _bson_utc_date(data.expected_date)} if data.expected_date else {}),
    }
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": object_id,
            **_buying_house_order_scope(user),
        })
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.get("quote_status") != "accepted":
            raise HTTPException(status_code=409, detail="The buyer must accept the formal quote before order milestones can begin")
        if data.status == "confirmed" and order.get("payment_status") not in {"partial", "paid"}:
            raise HTTPException(status_code=409, detail="The buyer's agreed advance payment must clear before confirming production")
        allowed_next = {
            "submitted": {"confirmed", "cancelled"},
            "confirmed": {"sample_requested", "in_production", "cancelled"},
            "sample_requested": {"sample_in_development", "cancelled"},
            "sample_in_development": {"sample_submitted", "cancelled"},
            "sample_submitted": {"sample_approved", "sample_in_development", "cancelled"},
            "sample_approved": {"in_production", "cancelled"},
            "in_production": {"quality_check", "cancelled"},
            "quality_check": {"in_production", "shipped", "cancelled"},
            "shipped": {"completed"},
            "completed": set(),
            "cancelled": set(),
        }
        if data.status not in allowed_next.get(order.get("status", "submitted"), set()):
            raise HTTPException(status_code=409, detail="That order status transition is not allowed")
        update_fields = {"status": data.status, "updated_at": now}
        if data.status == "confirmed":
            update_fields["confirmation_snapshot"] = {
                "confirmed_at": now,
                "quote": order.get("quote"),
                "product_type": order.get("product_type"),
                "quantity": order.get("quantity"),
                "specifications": order.get("specifications"),
                "category": order.get("category", ""),
                "sizes": order.get("sizes", ""),
                "materials": order.get("materials", ""),
                "colors": order.get("colors", ""),
                "quality_standards": order.get("quality_standards", ""),
                "packaging": order.get("packaging", ""),
                "certifications": order.get("certifications", ""),
                "target_date": order.get("target_date"),
            }
        result = await buying_house_orders_collection.update_one(
            {"_id": object_id, **_buying_house_order_scope(user), "status": order.get("status")},
            {"$set": update_fields, "$push": {"status_history": entry}},
            upsert=False,
        )
        if result.matched_count == 0:
            raise HTTPException(status_code=409, detail="Order status changed; refresh and try again")
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order status could not be updated") from None
    buyer = await users_collection.find_one({"_id": order["buyer_id"]})
    await record_user_notification(
        order["buyer_id"],
        "milestone",
        f"Order update: {data.status.replace('_', ' ')}",
        entry["note"],
        object_id,
    )
    if buyer and buyer.get("work_email"):
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "TexTech buying-house order update",
            f"Order {order_id}: {entry['note']}",
        )
    return {"message": "Order status updated"}


@app.put("/api/buying-house/orders/{order_id}/tracking")
async def set_buying_house_order_tracking(
    order_id: str, data: BuyingHouseTrackingData, user=Depends(get_current_user)
):
    if user.get("account_type") != "buying_house":
        raise HTTPException(status_code=403, detail="Buying-house access required")
    object_id = _object_id(order_id, "Order not found")
    order = await get_buying_house_order_for_party(object_id, user)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") not in {"quality_check", "shipped"}:
        raise HTTPException(status_code=409, detail="Shipment tracking can be added during quality check or after dispatch")
    now = datetime.now(timezone.utc)
    tracking = data.model_dump()
    tracking["dispatched_at"] = _bson_utc_date(data.dispatched_at)
    tracking["estimated_arrival"] = _bson_utc_date(data.estimated_arrival)
    tracking["updated_at"] = now
    await buying_house_orders_collection.update_one(
        {"_id": object_id, **_buying_house_order_scope(user)},
        {"$set": {"tracking": tracking, "updated_at": now}},
    )
    await record_user_notification(order["buyer_id"], "shipment", "Shipment tracking updated", f"{data.carrier}: {data.tracking_reference}", object_id)
    return {"tracking": {**tracking, "updated_at": now.isoformat(), "dispatched_at": data.dispatched_at.isoformat() if data.dispatched_at else None, "estimated_arrival": data.estimated_arrival.isoformat() if data.estimated_arrival else None}}


@app.get("/api/buyer/cart")
async def get_buyer_cart(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = carts_collection.find({"buyer_id": user["_id"]}).sort("updated_at", -1)
        items = []
        async for cart_item in cursor:
            fabric = await fabrics_collection.find_one({
                "_id": cart_item["fabric_id"],
                "status": "approved",
            })
            if fabric is not None:
                item = _fabric_response(fabric)
                item["quantity"] = cart_item["quantity"]
                items.append(item)
        return {"items": items}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Cart temporarily unavailable") from None


@app.put("/api/buyer/cart/items")
async def update_cart_item(data: CartItemData, user=Depends(get_current_user)):
    buyer_identity(user)
    fabric_id = _object_id(data.fabric_id, "Fabric listing not found")
    try:
        fabric = await fabrics_collection.find_one({"_id": fabric_id, "status": "approved"})
        if fabric is None:
            raise HTTPException(status_code=404, detail="Fabric listing not found")
        _catalog_item_for_order(fabric, data.quantity)
        await carts_collection.update_one(
            {"buyer_id": user["_id"], "fabric_id": fabric_id},
            {"$set": {
                "quantity": data.quantity,
                "updated_at": datetime.now(timezone.utc),
            }},
            upsert=True,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Cart update temporarily unavailable") from None
    return {"message": "Cart item saved"}


@app.delete("/api/buyer/cart/items/{fabric_id}")
async def remove_cart_item(fabric_id: str, user=Depends(get_current_user)):
    buyer_identity(user)
    object_id = _object_id(fabric_id, "Fabric listing not found")
    try:
        await carts_collection.delete_one({"buyer_id": user["_id"], "fabric_id": object_id})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Cart update temporarily unavailable") from None
    return {"message": "Cart item removed"}


@app.post("/api/buyer/cart/checkout", status_code=201)
async def checkout_buyer_cart(
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    try:
        cart_cursor = carts_collection.find({"buyer_id": user["_id"]})
        cart_items = [item async for item in cart_cursor]
        if not cart_items:
            raise HTTPException(status_code=409, detail="Your cart is empty")
        created_orders = []
        prepared = []
        for cart_item in cart_items:
            existing_order = await orders_collection.find_one({
                "buyer_id": user["_id"],
                "cart_item_id": cart_item["_id"],
            })
            if existing_order is not None:
                await carts_collection.delete_one({
                    "_id": cart_item["_id"],
                    "buyer_id": user["_id"],
                })
                created_orders.append({
                    "order_id": str(existing_order["_id"]),
                    "fabric_name": existing_order.get("fabric_name") or "Unavailable",
                    "pre_order": existing_order.get("pre_order", False),
                })
                continue
            fabric = await fabrics_collection.find_one({
                "_id": cart_item["fabric_id"],
                "status": "approved",
            })
            if fabric is None:
                raise HTTPException(status_code=409, detail="A cart listing is no longer available")
            pre_order = _catalog_item_for_order(fabric, cart_item["quantity"])
            supplier_id_value = fabric.get("supplier_id")
            if supplier_id_value is None:
                raise HTTPException(status_code=409, detail="Supplier information is unavailable")
            supplier_id = _object_id(str(supplier_id_value), "Supplier not found")
            supplier = await users_collection.find_one({
                "_id": supplier_id,
                "account_type": "textile_supplier",
            })
            price = fabric.get("price_usd")
            if supplier is None or not isinstance(price, (int, float)) or price <= 0:
                raise HTTPException(status_code=409, detail="A cart listing cannot be ordered right now")
            prepared.append((cart_item, fabric, supplier, supplier_id, pre_order, price))
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Cart checkout temporarily unavailable") from None

    for cart_item, fabric, supplier, supplier_id, pre_order, price in prepared:
        try:
            existing = await orders_collection.find_one({
                "buyer_id": user["_id"],
                "cart_item_id": cart_item["_id"],
            })
            if existing is None:
                order_document = {
                    "buyer_id": user["_id"],
                    "supplier_id": supplier_id,
                    "fabric_id": fabric["_id"],
                    "fabric_name": fabric.get("name"),
                    "quantity": cart_item["quantity"],
                    "unit_price": price,
                    "currency": "USD",
                    "status": "pending_payment",
                    "payment_status": "unpaid",
                    "pre_order": pre_order,
                    "cart_item_id": cart_item["_id"],
                    "created_at": datetime.now(timezone.utc),
                }
                result = await insert_order_with_stock_reservation(
                    fabric, cart_item["quantity"], pre_order, order_document
                )
                order_id = result.inserted_id
                background_tasks.add_task(
                    send_notification_background,
                    supplier["work_email"],
                    "New TexTech order",
                    f"{user.get('full_name', 'A buyer')} placed an order for {cart_item['quantity']} units of {fabric.get('name', 'a fabric listing')}.",
                )
            else:
                order_id = existing["_id"]
            await carts_collection.delete_one({"_id": cart_item["_id"], "buyer_id": user["_id"]})
            created_orders.append({
                "order_id": str(order_id),
                "fabric_name": fabric.get("name") or "Unavailable",
                "pre_order": pre_order,
            })
        except DuplicateKeyError:
            existing = await orders_collection.find_one({
                "buyer_id": user["_id"],
                "cart_item_id": cart_item["_id"],
            })
            if existing is None:
                raise HTTPException(status_code=503, detail="Cart checkout temporarily unavailable") from None
            await carts_collection.delete_one({"_id": cart_item["_id"], "buyer_id": user["_id"]})
            created_orders.append({
                "order_id": str(existing["_id"]),
                "fabric_name": fabric.get("name") or "Unavailable",
                "pre_order": existing.get("pre_order", False),
            })
        except (ConnectionFailure, OperationFailure):
            raise HTTPException(status_code=503, detail="Cart checkout temporarily unavailable") from None
    return {"orders": created_orders}


@app.post("/api/buyer/quotations", status_code=201)
async def request_quotation(
    data: QuotationRequestData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    if data.expected_delivery_date < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=422, detail="Expected delivery date must be in the future")
    supplier_id = _object_id(data.supplier_id, "Supplier not found")
    fabric = None
    try:
        supplier = await users_collection.find_one({
            "_id": supplier_id,
            "account_type": "textile_supplier",
        })
        if supplier is None:
            raise HTTPException(status_code=404, detail="Supplier not found")
        if data.fabric_id:
            fabric_id = _object_id(data.fabric_id, "Fabric listing not found")
            fabric = await fabrics_collection.find_one({
                "_id": fabric_id,
                "status": "approved",
            })
            if fabric is None:
                raise HTTPException(status_code=404, detail="Fabric listing not found")
            listed_supplier_id = fabric.get("supplier_id")
            if str(listed_supplier_id) != str(supplier_id):
                raise HTTPException(status_code=400, detail="Fabric is not listed by the selected supplier")
        elif not data.specifications:
            raise HTTPException(
                status_code=422,
                detail="Provide either a fabric listing or custom specifications",
            )
        document = {
            "buyer_id": user["_id"],
            "supplier_id": supplier_id,
            "fabric_id": fabric["_id"] if fabric else None,
            "fabric_name": fabric.get("name") if fabric else None,
            "specifications": data.specifications,
            "quantity": data.quantity,
            "expected_delivery_date": datetime.combine(
                data.expected_delivery_date, datetime.min.time(), tzinfo=timezone.utc
            ),
            "status": "pending",
            "created_at": datetime.now(timezone.utc),
        }
        result = await quotations_collection.insert_one(document)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quotation request temporarily unavailable") from None
    background_tasks.add_task(
        send_notification_background,
        supplier["work_email"],
        "New TexTech quotation request",
        f"{user.get('full_name', 'A buyer')} requested a quotation for {document.get('fabric_name') or 'custom fabric requirements'}.",
    )
    return {"quotation_id": str(result.inserted_id), "status": "pending"}


@app.get("/api/buyer/quotations")
async def list_buyer_quotations(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = quotations_collection.find({"buyer_id": user["_id"]}).sort("created_at", -1)
        quotations = [{
            "id": str(item["_id"]),
            "supplier_id": str(item["supplier_id"]),
            "fabric_id": str(item["fabric_id"]) if item.get("fabric_id") else None,
            "fabric_name": item.get("fabric_name") or "Custom requirement",
            "specifications": item.get("specifications", {}),
            "quantity": item["quantity"],
            "expected_delivery_date": item["expected_delivery_date"],
            "status": item["status"],
            "quoted_price": item.get("quoted_price", "Unavailable"),
            "currency": item.get("currency", "USD"),
            "price_basis": item.get("price_basis", "Unavailable"),
            "valid_until": item.get("valid_until"),
        } async for item in cursor]
        return {"items": quotations}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quotations temporarily unavailable") from None


async def change_quotation_status(
    quotation_id: str,
    status: str,
    user,
    background_tasks: BackgroundTasks,
):
    require_buyer(user)
    object_id = _object_id(quotation_id, "Quotation not found")
    try:
        quotation = await quotations_collection.find_one({
            "_id": object_id,
            "buyer_id": user["_id"],
        })
        if quotation is None:
            raise HTTPException(status_code=404, detail="Quotation not found or no longer available")
        if status == "accepted":
            existing_order = await orders_collection.find_one({"quotation_id": object_id})
            if existing_order is not None and quotation.get("status") in {"quoted", "accepting", "accepted"}:
                await quotations_collection.update_one(
                    {"_id": object_id, "buyer_id": user["_id"], "status": {"$in": ["quoted", "accepting"]}},
                    {"$set": {"status": "accepted", "updated_at": datetime.now(timezone.utc)}},
                    upsert=False,
                )
                return {
                    "quotation_id": quotation_id,
                    "status": "accepted",
                    "order_id": str(existing_order["_id"]),
                }
            if quotation.get("status") == "quoted":
                if quotation.get("valid_until") and _as_utc(quotation["valid_until"]) <= datetime.now(timezone.utc):
                    raise HTTPException(status_code=409, detail="This quotation has expired")
            elif quotation.get("status") not in {"accepting", "accepted"}:
                raise HTTPException(status_code=409, detail="This quotation is no longer available")
            supplier = await users_collection.find_one({"_id": quotation["supplier_id"]})
            if supplier is None:
                raise HTTPException(status_code=409, detail="Supplier information is unavailable")
            quote_price = quotation.get("quoted_price")
            if not isinstance(quote_price, (int, float)) or quote_price <= 0:
                raise HTTPException(status_code=409, detail="This quotation does not have a valid price")
            fabric = None
            pre_order = False
            if quotation.get("fabric_id"):
                fabric = await fabrics_collection.find_one({
                    "_id": quotation["fabric_id"],
                    "status": "approved",
                })
                if fabric is None:
                    raise HTTPException(status_code=409, detail="The quoted fabric is no longer available")
                pre_order = _catalog_item_for_order(fabric, quotation["quantity"])
            if quotation.get("status") == "quoted":
                quote_status_update = await quotations_collection.update_one(
                    {"_id": object_id, "buyer_id": user["_id"], "status": "quoted"},
                    {"$set": {"status": "accepting", "updated_at": datetime.now(timezone.utc)}},
                    upsert=False,
                )
                if quote_status_update.matched_count != 1:
                    raise HTTPException(status_code=409, detail="This quotation is no longer available")
                quotation["status"] = "accepting"
            existing_order = await orders_collection.find_one({"quotation_id": object_id})
            if existing_order is not None:
                await quotations_collection.update_one(
                    {"_id": object_id, "buyer_id": user["_id"], "status": "accepting"},
                    {"$set": {"status": "accepted", "updated_at": datetime.now(timezone.utc)}},
                    upsert=False,
                )
                return {
                    "quotation_id": quotation_id,
                    "status": "accepted",
                    "order_id": str(existing_order["_id"]),
                }
            order = {
                "buyer_id": user["_id"],
                "supplier_id": quotation["supplier_id"],
                "fabric_id": quotation.get("fabric_id"),
                "quotation_id": object_id,
                "quantity": quotation["quantity"],
                "unit_price": quote_price,
                "currency": quotation.get("currency", "USD"),
                "status": "pending_payment",
                "payment_status": "unpaid",
                "pre_order": pre_order,
                "created_at": datetime.now(timezone.utc),
            }
            created_new_order = False
            try:
                order_result = (
                    await insert_order_with_stock_reservation(
                        fabric, quotation["quantity"], pre_order, order
                    )
                    if fabric
                    else await orders_collection.insert_one(order)
                )
                order_id = order_result.inserted_id
                created_new_order = True
            except HTTPException:
                await quotations_collection.update_one(
                    {"_id": object_id, "buyer_id": user["_id"], "status": "accepting"},
                    {"$set": {"status": "quoted", "updated_at": datetime.now(timezone.utc)}},
                    upsert=False,
                )
                raise
            except DuplicateKeyError:
                existing_order = await orders_collection.find_one({"quotation_id": object_id})
                if existing_order is None:
                    raise HTTPException(status_code=503, detail="Quotation update temporarily unavailable") from None
                order_id = existing_order["_id"]
            await quotations_collection.update_one(
                {"_id": object_id, "buyer_id": user["_id"], "status": "accepting"},
                {"$set": {"status": "accepted", "updated_at": datetime.now(timezone.utc)}},
                upsert=False,
            )
            if created_new_order and supplier.get("work_email"):
                background_tasks.add_task(
                    send_notification_background,
                    supplier["work_email"],
                    "TexTech quotation accepted",
                    f"A buyer accepted quotation {quotation_id}; order {order_id} is awaiting payment.",
                )
            return {"quotation_id": quotation_id, "status": "accepted", "order_id": str(order_id)}
        if quotation.get("status") != "quoted":
            raise HTTPException(status_code=409, detail="This quotation is no longer available")
        result = await quotations_collection.update_one(
            {"_id": object_id, "buyer_id": user["_id"], "status": "quoted"},
            {"$set": {"status": "rejected", "updated_at": datetime.now(timezone.utc)}},
            upsert=False,
        )
        if result.matched_count != 1:
            raise HTTPException(status_code=409, detail="This quotation is no longer available")
        return {"quotation_id": quotation_id, "status": status}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quotation update temporarily unavailable") from None


@app.post("/api/buyer/quotations/{quotation_id}/accept")
async def accept_quotation(
    quotation_id: str,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    return await change_quotation_status(quotation_id, "accepted", user, background_tasks)


@app.post("/api/buyer/quotations/{quotation_id}/reject")
async def reject_quotation(
    quotation_id: str,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    return await change_quotation_status(quotation_id, "rejected", user, background_tasks)


@app.post("/api/buyer/orders", status_code=201)
async def place_order(
    data: OrderRequestData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    require_buyer(user)
    fabric_id = _object_id(data.fabric_id, "Fabric listing not found")
    try:
        fabric = await fabrics_collection.find_one({"_id": fabric_id, "status": "approved"})
        if fabric is None:
            raise HTTPException(status_code=404, detail="Fabric listing not found")
        pre_order = _catalog_item_for_order(fabric, data.quantity)
        supplier_id_value = fabric.get("supplier_id")
        if supplier_id_value is None:
            raise HTTPException(status_code=409, detail="Supplier information is unavailable")
        supplier_id = _object_id(str(supplier_id_value), "Supplier not found")
        supplier = await users_collection.find_one({
            "_id": supplier_id,
            "account_type": "textile_supplier",
        })
        if supplier is None:
            raise HTTPException(status_code=409, detail="Supplier information is unavailable")
        price = fabric.get("price_usd")
        if not isinstance(price, (int, float)) or price <= 0:
            raise HTTPException(status_code=409, detail="Price is unavailable for this listing")
        order_document = {
            "buyer_id": user["_id"],
            "supplier_id": supplier_id,
            "fabric_id": fabric_id,
            "fabric_name": fabric.get("name"),
            "quantity": data.quantity,
            "unit_price": price,
            "currency": "USD",
            "status": "pending_payment",
            "payment_status": "unpaid",
            "pre_order": pre_order,
            "created_at": datetime.now(timezone.utc),
        }
        result = await insert_order_with_stock_reservation(
            fabric, data.quantity, pre_order, order_document
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Order placement temporarily unavailable") from None
    background_tasks.add_task(
        send_notification_background,
        supplier["work_email"],
        "New TexTech order",
        f"{user.get('full_name', 'A buyer')} placed an order for {data.quantity} units of {fabric.get('name', 'a fabric listing')}.",
    )
    return {
        "order_id": str(result.inserted_id),
        "status": "pending_payment",
        "pre_order": pre_order,
        "currency": "USD",
    }


@app.get("/api/buyer/orders")
async def list_buyer_orders(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = orders_collection.find({"buyer_id": user["_id"]}).sort("created_at", -1)
        items = [{
            "id": str(order["_id"]),
            "fabric_name": order.get("fabric_name") or "Unavailable",
            "quantity": order["quantity"],
            "unit_price": order["unit_price"],
            "currency": order.get("currency", "USD"),
            "status": order.get("status", "Unavailable"),
            "payment_status": order.get("payment_status", "Unavailable"),
            "pre_order": order.get("pre_order", False),
            "supplier_id": str(order.get("supplier_id")),
            "created_at": order.get("created_at"),
        } async for order in cursor]
        return {"items": items}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Orders temporarily unavailable") from None


@app.get("/api/buyer/shipments")
async def list_buyer_shipments(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        order_cursor = orders_collection.find({"buyer_id": user["_id"]}, {"_id": 1})
        order_ids = [order["_id"] async for order in order_cursor]
        cursor = shipments_collection.find({"order_id": {"$in": order_ids}}).sort("updated_at", -1)
        return {"items": [{
            "order_id": str(shipment["order_id"]),
            "tracking_reference": shipment.get("tracking_reference") or "Unavailable",
            "carrier": shipment.get("carrier") or "Unavailable",
            "status": shipment.get("status") or "Unavailable",
            "updated_at": shipment.get("updated_at"),
        } async for shipment in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Shipment details temporarily unavailable") from None


@app.post("/api/buyer/messages", status_code=201)
async def send_buyer_message(
    data: BuyerMessageData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    buyer_identity(user)
    context_id = _object_id(data.context_id, "Message context not found")
    recipient_id = _object_id(data.recipient_id, "Recipient not found")
    try:
        collection = orders_collection if data.context_type == "order" else quotations_collection
        context = await collection.find_one({
            "_id": context_id,
            "buyer_id": user["_id"],
        })
        if context is None or str(context.get("supplier_id")) != str(recipient_id):
            raise HTTPException(status_code=404, detail="Message context not found")
        recipient = await users_collection.find_one({
            "_id": recipient_id,
            "account_type": "textile_supplier",
        })
        if recipient is None:
            raise HTTPException(status_code=404, detail="Recipient not found")
        result = await messages_collection.insert_one({
            "sender_id": user["_id"],
            "recipient_id": recipient_id,
            "context_type": data.context_type,
            "context_id": context_id,
            "body": data.body.strip(),
            "created_at": datetime.now(timezone.utc),
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Message could not be sent") from None
    background_tasks.add_task(
        send_notification_background,
        recipient["work_email"],
        "New TexTech message",
        f"You have a new message from {user.get('full_name', 'a buyer')} about a {data.context_type}.",
    )
    return {"message_id": str(result.inserted_id)}


@app.get("/api/buyer/messages")
async def list_buyer_messages(user=Depends(get_current_user)):
    buyer_identity(user)
    try:
        cursor = messages_collection.find({
            "$or": [
                {"sender_id": user["_id"]},
                {"recipient_id": user["_id"]},
            ]
        }).sort("created_at", 1)
        return {"items": [{
            "id": str(message["_id"]),
            "sender_id": str(message["sender_id"]),
            "recipient_id": str(message["recipient_id"]),
            "context_type": message["context_type"],
            "context_id": str(message["context_id"]),
            "body": message["body"],
            "created_at": message["created_at"],
        } async for message in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Messages temporarily unavailable") from None


@app.post("/api/supplier/messages", status_code=201)
async def send_supplier_message(
    data: BuyerMessageData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "textile_supplier":
        raise HTTPException(status_code=403, detail="Supplier access required")
    context_id = _object_id(data.context_id, "Message context not found")
    buyer_id = _object_id(data.recipient_id, "Recipient not found")
    try:
        collection = orders_collection if data.context_type == "order" else quotations_collection
        context = await collection.find_one({
            "_id": context_id,
            "supplier_id": user["_id"],
            "buyer_id": buyer_id,
        })
        if context is None:
            raise HTTPException(status_code=404, detail="Message context not found")
        buyer = await users_collection.find_one({
            "_id": buyer_id,
            "account_type": {"$in": ["foreign_buyer", "buying_house"]},
        })
        if buyer is None:
            raise HTTPException(status_code=404, detail="Recipient not found")
        result = await messages_collection.insert_one({
            "sender_id": user["_id"],
            "recipient_id": buyer_id,
            "context_type": data.context_type,
            "context_id": context_id,
            "body": data.body.strip(),
            "created_at": datetime.now(timezone.utc),
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Message could not be sent") from None
    if buyer.get("work_email"):
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "New TexTech message",
            f"You have a new supplier message about a {data.context_type}.",
        )
    return {"message_id": str(result.inserted_id)}


@app.get("/api/supplier/messages")
async def list_supplier_messages(user=Depends(get_current_user)):
    if user.get("account_type") != "textile_supplier":
        raise HTTPException(status_code=403, detail="Supplier access required")
    try:
        cursor = messages_collection.find({
            "$or": [
                {"sender_id": user["_id"]},
                {"recipient_id": user["_id"]},
            ]
        }).sort("created_at", 1)
        return {"items": [{
            "id": str(message["_id"]),
            "sender_id": str(message["sender_id"]),
            "recipient_id": str(message["recipient_id"]),
            "context_type": message["context_type"],
            "context_id": str(message["context_id"]),
            "body": message["body"],
            "created_at": message["created_at"],
        } async for message in cursor]}
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Messages temporarily unavailable") from None


@app.post("/api/supplier/quotations/{quotation_id}/offer")
async def submit_quotation_offer(
    quotation_id: str,
    data: QuotationOfferData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "textile_supplier":
        raise HTTPException(status_code=403, detail="Supplier access required")
    if data.valid_until < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=422, detail="Quotation validity date must be today or later")
    object_id = _object_id(quotation_id, "Quotation not found")
    try:
        quotation = await quotations_collection.find_one({
            "_id": object_id,
            "supplier_id": user["_id"],
            "status": "pending",
        })
        if quotation is None:
            raise HTTPException(status_code=404, detail="Quotation not found or no longer available")
        result = await quotations_collection.update_one(
            {
                "_id": object_id,
                "supplier_id": user["_id"],
                "status": "pending",
            },
            {"$set": {
                "status": "quoted",
                "quoted_price": data.price,
                "currency": data.currency,
                "price_basis": data.price_basis.strip(),
                "valid_until": datetime.combine(
                    data.valid_until, datetime.min.time(), tzinfo=timezone.utc
                ),
                "updated_at": datetime.now(timezone.utc),
            }},
            upsert=False,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quotation update temporarily unavailable") from None
    if result.matched_count != 1:
        raise HTTPException(status_code=404, detail="Quotation not found or no longer available")
    try:
        buyer = await users_collection.find_one({"_id": quotation["buyer_id"]})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Quotation update temporarily unavailable") from None
    if buyer and buyer.get("work_email"):
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "New TexTech quotation",
            f"A supplier sent a quotation for {quotation.get('fabric_name') or 'your custom requirements'}.",
        )
    return {"quotation_id": quotation_id, "status": "quoted"}


@app.put("/api/supplier/orders/{order_id}/shipment")
async def update_shipment(
    order_id: str,
    data: ShipmentUpdateData,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    if user.get("account_type") != "textile_supplier":
        raise HTTPException(status_code=403, detail="Supplier access required")
    object_id = _object_id(order_id, "Order not found")
    now = datetime.now(timezone.utc)
    try:
        order = await orders_collection.find_one({
            "_id": object_id,
            "supplier_id": user["_id"],
            "payment_status": "paid",
        })
        if order is None:
            raise HTTPException(status_code=404, detail="Paid order not found")
        await shipments_collection.update_one(
            {"order_id": object_id},
            {"$set": {
                "order_id": object_id,
                "buyer_id": order["buyer_id"],
                "supplier_id": user["_id"],
                "tracking_reference": data.tracking_reference.strip(),
                "carrier": data.carrier.strip(),
                "status": data.status,
                "updated_at": now,
            }, "$setOnInsert": {"created_at": now}},
            upsert=True,
        )
        await orders_collection.update_one(
            {"_id": object_id, "supplier_id": user["_id"]},
            {"$set": {"status": data.status, "updated_at": now}},
            upsert=False,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Shipment update temporarily unavailable") from None
    await record_user_notification(
        order["buyer_id"],
        "shipment",
        f"Shipment update: {data.status.replace('_', ' ')}",
        f"{data.carrier} tracking {data.tracking_reference}.",
        object_id,
    )
    try:
        buyer = await users_collection.find_one({"_id": order["buyer_id"]})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Shipment update temporarily unavailable") from None
    if buyer and buyer.get("work_email"):
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "TexTech order status update",
            f"Your order {order_id} is now {data.status}.",
        )
    return {"order_id": order_id, "status": data.status}


@app.post("/api/payments/sslcommerz/initiate")
async def initiate_sslcommerz_payment(data: PaymentStartData, user=Depends(get_current_user)):
    require_buyer(user)
    order_id = _object_id(data.order_id, "Order not found")
    if data.order_type == "buying_house":
        try:
            order = await buying_house_orders_collection.find_one({
                "_id": order_id,
                "buyer_id": user["_id"],
            })
        except (ConnectionFailure, OperationFailure):
            raise HTTPException(status_code=503, detail="Payment could not be started") from None
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.get("payment_status") == "paid":
            raise HTTPException(status_code=409, detail="This order has already been paid")
        amount = Decimal(str(order.get("payment_due", 0))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if amount <= 0:
            raise HTTPException(status_code=409, detail="No payment is currently due")
        if not user.get("address"):
            raise HTTPException(status_code=409, detail="Add your delivery address to your profile before paying")
        return await create_sslcommerz_session(
            order_id=order_id,
            order_type="buying_house",
            amount=amount,
            currency=order.get("currency", "USD"),
            product_name=order.get("product_type") or "Buying-house order",
            user=user,
        )
    try:
        order = await orders_collection.find_one({
            "_id": order_id,
            "buyer_id": user["_id"],
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment could not be started") from None
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("payment_status") == "paid":
        raise HTTPException(status_code=409, detail="This order has already been paid")
    if not user.get("address"):
        raise HTTPException(status_code=409, detail="Add your delivery address to your profile before paying")
    currency = order.get("currency", "USD")
    if currency not in {"USD", "BDT"}:
        raise HTTPException(status_code=409, detail="Order currency is not supported")
    amount = Decimal(str(order["unit_price"])) * int(order["quantity"])
    amount = amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if amount <= 0:
        raise HTTPException(status_code=409, detail="Order amount is invalid")
    return await create_sslcommerz_session(
        order_id=order_id,
        order_type="fabric",
        amount=amount,
        currency=currency,
        product_name=order.get("fabric_name") or "Fabric order",
        user=user,
    )


async def create_sslcommerz_session(
    order_id, order_type, amount, currency, product_name, user, address=None
):
    store_id = os.environ.get("SSLCOMMERZ_STORE_ID", "")
    store_password = os.environ.get("SSLCOMMERZ_STORE_PASSWORD", "")
    frontend_url = os.environ.get("FRONTEND_BASE_URL", "").rstrip("/")
    api_public_url = os.environ.get("API_PUBLIC_BASE_URL", "").rstrip("/")
    frontend_parts = urlsplit(frontend_url)
    api_parts = urlsplit(api_public_url)
    if (
        not store_id or not store_password
        or frontend_parts.scheme not in {"https", "http"}
        or not frontend_parts.hostname
        or frontend_parts.username or frontend_parts.password
        or frontend_parts.query or frontend_parts.fragment
        or api_parts.scheme != "https"
        or not api_parts.hostname
        or api_parts.username or api_parts.password
        or api_parts.query or api_parts.fragment
    ):
        raise HTTPException(status_code=503, detail="SSLCOMMERZ payment is not configured")
    billing_address = (address or user.get("address") or "").strip()
    if not billing_address:
        raise HTTPException(status_code=409, detail="Add your delivery address to your profile before paying")
    payment_phone = user.get("phone", "").strip()
    if len(payment_phone) < 6:
        raise HTTPException(status_code=409, detail="Add a valid phone number to your profile before paying")
    transaction_id = secrets.token_hex(12)
    now = datetime.now(timezone.utc)
    try:
        await payments_collection.insert_one({
            "tran_id": transaction_id,
            "order_id": order_id,
            "order_type": order_type,
            "buyer_id": user["_id"],
            "amount": str(amount),
            "currency": currency,
            "status": "initiating",
            "created_at": now,
        })
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment could not be started") from None
    parameters = {
        "total_amount": format(amount, ".2f"),
        "currency": currency,
        "tran_id": transaction_id,
        "success_url": f"{frontend_url}/?payment=success&order_id={order_id}",
        "fail_url": f"{frontend_url}/?payment=failed&order_id={order_id}",
        "cancel_url": f"{frontend_url}/?payment=cancelled&order_id={order_id}",
        "ipn_url": f"{api_public_url}/api/payments/sslcommerz/ipn",
        "shipping_method": "YES",
        "product_name": product_name,
        "product_category": "clothing",
        "product_profile": "physical-goods",
        "cus_name": user.get("full_name", "TexTech buyer")[:50],
        "cus_email": user["work_email"][:50],
        "cus_add1": billing_address[:50],
        "cus_city": "Not provided",
        "cus_country": (user.get("country") or "Not provided")[:50],
        "cus_phone": payment_phone[:20],
        "ship_name": user.get("full_name", "TexTech buyer")[:50],
        "ship_add1": billing_address[:50],
        "ship_city": "Not provided",
        "ship_postcode": "0000",
        "ship_country": (user.get("country") or "Not provided")[:50],
    }
    try:
        provider_result = await asyncio.to_thread(create_payment_session, parameters)
    except PaymentProviderError:
        await payments_collection.update_one(
            {"tran_id": transaction_id},
            {"$set": {"status": "failed", "updated_at": datetime.now(timezone.utc)}},
            upsert=False,
        )
        raise HTTPException(status_code=503, detail="SSLCOMMERZ payment could not be started") from None
    redirect_url = provider_result.get("GatewayPageURL")
    redirect_host = urlsplit(redirect_url).hostname if isinstance(redirect_url, str) else None
    if (
        provider_result.get("status") != "SUCCESS"
        or not isinstance(redirect_url, str)
        or redirect_host not in {"sandbox.sslcommerz.com", "securepay.sslcommerz.com"}
    ):
        await payments_collection.update_one(
            {"tran_id": transaction_id},
            {"$set": {"status": "failed", "updated_at": datetime.now(timezone.utc)}},
            upsert=False,
        )
        raise HTTPException(status_code=503, detail="SSLCOMMERZ payment could not be started")
    try:
        await payments_collection.update_one(
            {"tran_id": transaction_id},
            {"$set": {
                "status": "pending",
                "session_key": provider_result.get("sessionkey"),
                "updated_at": datetime.now(timezone.utc),
            }},
            upsert=False,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment status could not be saved") from None
    return {"transaction_id": transaction_id, "payment_url": redirect_url}


async def confirm_buying_house_payment(payment, transaction_id, validation_id, background_tasks):
    now = datetime.now(timezone.utc)
    try:
        order = await buying_house_orders_collection.find_one({
            "_id": payment["order_id"],
            "buyer_id": payment["buyer_id"],
        })
        if order is None:
            raise HTTPException(status_code=404, detail="Buying-house order not found")
        if transaction_id in order.get("payment_transaction_ids", []):
            await payments_collection.update_one(
                {"tran_id": transaction_id, "status": {"$ne": "paid"}},
                {"$set": {
                    "status": "paid",
                    "validated_at": now,
                    "provider_validation_id": validation_id,
                }},
                upsert=False,
            )
            return {"transaction_id": transaction_id, "status": "paid"}
        previous_paid = Decimal(str(order.get("amount_paid", 0))).quantize(Decimal("0.01"))
        total = Decimal(str(order["estimated_amount"])).quantize(Decimal("0.01"))
        amount = Decimal(payment["amount"]).quantize(Decimal("0.01"))
        next_paid = previous_paid + amount
        if next_paid > total:
            raise HTTPException(status_code=409, detail="Payment exceeds the remaining order balance")
        next_status = "paid" if next_paid == total else "partial"
        remaining = (total - next_paid).quantize(Decimal("0.01"))
        amount_filter = (
            {"amount_paid": {"$exists": False}}
            if "amount_paid" not in order
            else {"amount_paid": order["amount_paid"]}
        )
        updated = await buying_house_orders_collection.update_one(
            {
                "_id": payment["order_id"],
                "buyer_id": payment["buyer_id"],
                "payment_transaction_ids": {"$ne": transaction_id},
                **amount_filter,
            },
            {
                "$set": {
                    "amount_paid": float(next_paid),
                    "payment_due": float(remaining),
                    "payment_status": next_status,
                    "payment_provider": "sslcommerz",
                    "updated_at": now,
                    **({"paid_at": now} if next_status == "paid" else {}),
                },
                "$addToSet": {"payment_transaction_ids": transaction_id},
            },
            upsert=False,
        )
        if updated.matched_count != 1:
            current = await buying_house_orders_collection.find_one({
                "_id": payment["order_id"],
                "buyer_id": payment["buyer_id"],
                "payment_transaction_ids": transaction_id,
            })
            if current is None:
                raise HTTPException(status_code=409, detail="Order payment changed; retry payment for the current balance")
            await payments_collection.update_one(
                {"tran_id": transaction_id, "status": {"$ne": "paid"}},
                {"$set": {
                    "status": "paid",
                    "validated_at": now,
                    "provider_validation_id": validation_id,
                }},
                upsert=False,
            )
            return {"transaction_id": transaction_id, "status": "paid"}
        await payments_collection.update_one(
            {"tran_id": transaction_id, "status": {"$ne": "paid"}},
            {"$set": {
                "status": "paid",
                "validated_at": now,
                "provider_validation_id": validation_id,
            }},
            upsert=False,
        )
        buyer = await users_collection.find_one({"_id": payment["buyer_id"]})
        house = await users_collection.find_one({"_id": order.get("buying_house_user_id") or order["buying_house_id"]})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment confirmation temporarily unavailable") from None

    update_note = (
        "Buying-house order paid in full."
        if next_status == "paid"
        else f"Payment received; remaining balance is {order.get('currency', 'USD')} {remaining:.2f}."
    )
    await record_user_notification(
        payment["buyer_id"],
        "payment",
        "Buying-house payment confirmed",
        update_note,
        payment["order_id"],
    )
    if buyer and buyer.get("work_email"):
        background_tasks.add_task(
            send_notification_background,
            buyer["work_email"],
            "TexTech buying-house payment confirmed",
            f"Payment for order {payment['order_id']} has been verified. {update_note}",
        )
    if house and house.get("work_email"):
        await record_user_notification(
            house["_id"],
            "payment",
            "Buyer payment received",
            f"A payment was verified for buying-house order {payment['order_id']}.",
            payment["order_id"],
        )
        background_tasks.add_task(
            send_notification_background,
            house["work_email"],
            "TexTech order payment confirmed",
            f"A buyer payment was verified for order {payment['order_id']}.",
        )
    elif order.get("buying_house_notification_email"):
        background_tasks.add_task(
            send_notification_background,
            order["buying_house_notification_email"],
            "TexTech order payment confirmed",
            f"A buyer payment was verified for order {payment['order_id']}.",
        )
    return {"transaction_id": transaction_id, "status": next_status}


@app.post("/api/payments/sslcommerz/ipn")
async def sslcommerz_ipn(request: Request, background_tasks: BackgroundTasks):
    try:
        raw_body = (await request.body()).decode("utf-8")
        payload = {key: values[0] for key, values in parse_qs(raw_body).items() if values}
    except (UnicodeDecodeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid payment notification") from None
    transaction_id = payload.get("tran_id")
    validation_id = payload.get("val_id")
    if not transaction_id or not validation_id:
        raise HTTPException(status_code=400, detail="Invalid payment notification")
    try:
        payment = await payments_collection.find_one({"tran_id": transaction_id})
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment confirmation temporarily unavailable") from None
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment transaction not found")
    try:
        validation = await asyncio.to_thread(validate_transaction, validation_id)
    except PaymentProviderError:
        raise HTTPException(status_code=503, detail="Payment confirmation temporarily unavailable") from None
    try:
        amount_matches = Decimal(str(validation.get("amount"))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        ) == Decimal(payment["amount"])
    except (InvalidOperation, TypeError, KeyError):
        amount_matches = False
    if (
        validation.get("status") not in {"VALID", "VALIDATED"}
        or validation.get("tran_id") != transaction_id
        or validation.get("val_id") != validation_id
        or validation.get("currency_type") != payment["currency"]
        or not amount_matches
        or str(validation.get("risk_level", "1")) != "0"
    ):
        raise HTTPException(status_code=400, detail="Payment could not be verified")
    if payment.get("order_type", "fabric") == "buying_house":
        return await confirm_buying_house_payment(
            payment, transaction_id, validation_id, background_tasks
        )
    now = datetime.now(timezone.utc)
    try:
        order = await orders_collection.find_one({
            "_id": payment["order_id"],
            "buyer_id": payment["buyer_id"],
        })
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        buyer = await users_collection.find_one({"_id": payment["buyer_id"]})
        supplier = await users_collection.find_one({"_id": order["supplier_id"]})
        await payments_collection.update_one(
            {"tran_id": transaction_id},
            {"$set": {
                "status": "paid",
                "validated_at": now,
                "provider_validation_id": validation_id,
            }},
            upsert=False,
        )
        order_update = await orders_collection.update_one(
            {"_id": payment["order_id"], "buyer_id": payment["buyer_id"], "payment_status": {"$ne": "paid"}},
            {"$set": {
                "payment_status": "paid",
                "status": "confirmed",
                "paid_at": now,
                "payment_provider": "sslcommerz",
                "payment_transaction_id": transaction_id,
            }},
            upsert=False,
        )
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Payment confirmation temporarily unavailable") from None
    if order_update.matched_count != 1:
        return {"transaction_id": transaction_id, "status": "paid"}
    for recipient, subject, body in (
        (
            buyer.get("work_email") if buyer else None,
            "TexTech payment confirmed",
            f"Payment for order {payment['order_id']} has been confirmed.",
        ),
        (
            supplier.get("work_email") if supplier else None,
            "TexTech order payment confirmed",
            f"Order {payment['order_id']} has been paid and can be prepared for fulfillment.",
        ),
    ):
        if recipient:
            background_tasks.add_task(send_notification_background, recipient, subject, body)
    return {"transaction_id": transaction_id, "status": "paid"}


RESET_REQUEST_MESSAGE = "If an account exists for this email, a password-reset link may arrive. Check your inbox and spam folder."


async def send_password_reset_background(email):
    try:
        await issue_password_reset(users_collection, email, email_sender)
    except EmailSubmissionUncertain:
        pass  # SMTP adapter already emits sanitized diagnostics.
    except EmailDeliveryError:
        pass
    except (ConnectionFailure, OperationFailure) as error:
        _log_failure("reset_database", error, "failed")
    except Exception as error:
        # Background failures must never emit raw exception text or a traceback.
        _log_failure("reset_background", error, "failed")


async def read_reset_payload(request):
    try:
        payload = await request.json()
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail="Invalid request") from None
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid request")
    return payload


@app.post("/api/auth/forgot-password", status_code=202)
async def forgot_password(request: Request, background_tasks: BackgroundTasks):
    payload = await read_reset_payload(request)
    try:
        email = str(TypeAdapter(EmailStr).validate_python(payload.get("work_email"))).lower()
    except ValidationError:
        raise HTTPException(status_code=422, detail="Enter a valid work email address") from None
    # Schedule the same task for every valid input; no account lookup or SMTP wait
    # occurs before this generic response is returned.
    background_tasks.add_task(send_password_reset_background, email)
    return {"message": RESET_REQUEST_MESSAGE}


@app.post("/api/auth/reset-password")
async def reset_password_endpoint(request: Request):
    payload = await read_reset_payload(request)
    token = payload.get("token")
    invalid_detail = "Invalid or expired password reset token"
    if not isinstance(token, str) or TOKEN_PATTERN.fullmatch(token) is None:
        raise HTTPException(status_code=400, detail=invalid_detail)
    new_password = payload.get("new_password")
    if not isinstance(new_password, str) or not 8 <= len(new_password) <= 128:
        raise HTTPException(status_code=422, detail="Password must contain 8 to 128 characters")
    # Keep password hashing errors outside the database-failure boundary.
    new_hash = password_hash.hash(new_password)
    try:
        changed = await reset_password(users_collection, token, new_hash)
    except (ConnectionFailure, OperationFailure):
        raise HTTPException(status_code=503, detail="Password reset temporarily unavailable") from None
    if not changed:
        raise HTTPException(status_code=400, detail=invalid_detail)
    return {"message": "Password reset successfully. Log in with your new password; email verification is still required."}
>>>>>>> Stashed changes
