"""Factory profiles: one supplier, one profile; public reads are allowlisted."""
import re
from datetime import datetime, timezone
from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, TypeAdapter, field_validator
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from index_safety import ensure_index
from sessions import supplier

router = APIRouter(prefix="/api", tags=["factories"])


class FactoryData(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=150)
    slug: str = Field(min_length=3, max_length=90, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    short_description: str = Field(default="", max_length=280)
    introduction: str = Field(default="", max_length=5000)
    country: str = Field(default="", max_length=100)
    city: str = Field(default="", max_length=100)
    address: str = Field(default="", max_length=300)
    specialties: list[str] = Field(default_factory=list, max_length=20)
    fabric_categories: list[str] = Field(default_factory=list, max_length=20)
    product_categories: list[str] = Field(default_factory=list, max_length=20)
    capabilities: str = Field(default="", max_length=2000)
    capacity: str = Field(default="", max_length=300)
    certifications: list[str] = Field(default_factory=list, max_length=20)
    images: list[HttpUrl] = Field(default_factory=list, max_length=8)
    public_email: str = Field(default="", max_length=254)
    public_phone: str = Field(default="", max_length=40)
    contact_preferences: str = Field(default="", max_length=500)
    commercial_terms: str = Field(default="", max_length=1000)

    @field_validator("specialties", "fabric_categories", "product_categories", "certifications")
    @classmethod
    def clean_tags(cls, values):
        cleaned = []
        for value in values:
            value = value.strip()
            if not value or len(value) > 80:
                raise ValueError("Use non-empty entries up to 80 characters")
            if value.casefold() not in [item.casefold() for item in cleaned]:
                cleaned.append(value)
        return cleaned

    @field_validator("public_email")
    @classmethod
    def email(cls, value):
        if value:
            return str(TypeAdapter(EmailStr).validate_python(value))
        return value

    @field_validator("images")
    @classmethod
    def safe_images(cls, values):
        if any(value.scheme != "https" or value.username or value.password for value in values):
            raise ValueError("Image references must be HTTPS URLs without credentials")
        return values


class Publication(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["draft", "published"]


PUBLIC_FIELDS = set(FactoryData.model_fields) | {"status", "created_at", "updated_at"}
PUBLIC_PROJECTION = {field: 1 for field in PUBLIC_FIELDS}


def serialize(document):
    return {"id": str(document["_id"]), **{
        key: document[key] for key in PUBLIC_FIELDS if key in document}}


def require_publishable(document):
    missing = [field for field in ("country", "city", "short_description") if not document.get(field)]
    if missing:
        raise HTTPException(422, "Add country, city and a short description before publishing")


async def own(collection, user):
    document = await collection.find_one({"owner_id": user["_id"]})
    if not document:
        raise HTTPException(404, "Factory profile not found")
    return document


@router.post("/supplier/factory", status_code=201)
async def create_factory(data: FactoryData, request: Request, user=Depends(supplier)):
    now = datetime.now(timezone.utc)
    document = {**data.model_dump(mode="json"), "owner_id": user["_id"], "revision": 0,
                "status": "draft", "created_at": now, "updated_at": now}
    try:
        result = await request.app.state.factories.insert_one(document)
    except DuplicateKeyError:
        raise HTTPException(409, "A factory already exists for this supplier or this slug is taken") from None
    document["_id"] = result.inserted_id
    return serialize(document)


@router.get("/supplier/factory")
async def get_factory(request: Request, user=Depends(supplier)):
    return serialize(await own(request.app.state.factories, user))


@router.put("/supplier/factory")
async def update_factory(data: FactoryData, request: Request, user=Depends(supplier)):
    collection = request.app.state.factories
    await own(collection, user)
    fields = data.model_dump(mode="json")
    # An incomplete save atomically returns the profile to draft.
    if not all(fields.get(field) for field in ("country", "city", "short_description")):
        fields["status"] = "draft"
    fields["updated_at"] = datetime.now(timezone.utc)
    try:
        document = await collection.find_one_and_update(
            {"owner_id": user["_id"]}, {"$set": fields, "$inc": {"revision": 1}}, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        raise HTTPException(409, "This public slug is already in use") from None
    return serialize(document)


@router.patch("/supplier/factory/publication")
async def publish_factory(data: Publication, request: Request, user=Depends(supplier)):
    collection = request.app.state.factories
    document = await own(collection, user)
    if data.status == "published":
        require_publishable(document)
    # Compare the observed version so a simultaneous incomplete edit cannot be published.
    updated = await collection.find_one_and_update(
        {"owner_id": user["_id"], "revision": document["revision"]},
        {"$set": {"status": data.status, "updated_at": datetime.now(timezone.utc)}, "$inc": {"revision": 1}},
        return_document=ReturnDocument.AFTER)
    if not updated:
        raise HTTPException(409, "Profile changed. Reload and try again")
    return serialize(updated)


@router.get("/factories")
async def directory(request: Request, q: str = Query("", max_length=100),
                    country: str = Query("", max_length=100), city: str = Query("", max_length=100),
                    specialty: str = Query("", max_length=80),
                    fabric_category: str = Query("", max_length=80),
                    product_category: str = Query("", max_length=80),
                    page: int = Query(1, ge=1, le=10000), page_size: int = Query(12, ge=1, le=48)):
    query = {"status": "published"}
    if q.strip():
        query["name"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    for field, value in (("country", country), ("city", city), ("specialties", specialty),
                         ("fabric_categories", fabric_category), ("product_categories", product_category)):
        if value.strip():
            query[field] = {"$regex": "^" + re.escape(value.strip()) + "$", "$options": "i"}
    collection = request.app.state.factories
    total = await collection.count_documents(query)
    cursor = collection.find(query, PUBLIC_PROJECTION).sort([("name", 1), ("_id", 1)])
    documents = await cursor.skip((page - 1) * page_size).limit(page_size).to_list(length=page_size)
    return {"items": [serialize(item) for item in documents], "total": total,
            "page": page, "page_size": page_size}


@router.get("/factories/{identifier}")
async def public_factory(identifier: str, request: Request):
    document = await request.app.state.factories.find_one(
        {"status": "published", "slug": identifier}, PUBLIC_PROJECTION)
    if document is None and ObjectId.is_valid(identifier):
        document = await request.app.state.factories.find_one(
            {"status": "published", "_id": ObjectId(identifier)}, PUBLIC_PROJECTION)
    if not document:
        raise HTTPException(404, "Factory not found")
    return serialize(document)


async def create_indexes(sessions, factories):
    await ensure_index(sessions, "expires_at", expireAfterSeconds=0, name="session_expiry")
    await ensure_index(sessions, "user_id", name="session_user")
    await ensure_index(factories, "owner_id", unique=True, name="one_factory_per_supplier")
    await ensure_index(factories, "slug", unique=True, name="unique_factory_slug")
    for field in ("name", "country", "city", "specialties", "fabric_categories", "product_categories"):
        await ensure_index(factories, [("status", 1), (field, 1), ("_id", 1)], name="directory_" + field)
