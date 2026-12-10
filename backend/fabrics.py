"""Fabric catalogue: suppliers manage their own fabrics; buyers read published ones.

Relationship: users -> factories (one per supplier) -> fabrics. Every supplier
query is scoped by the authenticated user's ID. Every public query requires the
fabric AND its factory to be published, checked at read time, so unpublishing a
factory hides all of its fabrics without rewriting them.
"""
import re
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from factories import own as own_factory
from index_safety import ensure_index
from sessions import supplier

router = APIRouter(prefix="/api", tags=["fabrics"])

OBJECT_ID = re.compile(r"^[0-9a-fA-F]{24}$")
PUBLISH_REQUIRED = ("category", "construction", "composition")
LENGTH_UNITS = Literal["meter", "yard", "kg"]


def problem(status, code, message):
    # A stable machine-readable code lets the frontend pick its own wording.
    return HTTPException(status, {"code": code, "message": message})


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Price(Strict):
    amount: Decimal = Field(gt=0, le=1_000_000, max_digits=12, decimal_places=2)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    unit: LENGTH_UNITS


class MinimumOrder(Strict):
    quantity: int = Field(gt=0, le=10_000_000)
    unit: Literal["meter", "yard", "kg", "roll"]


class Commercial(Strict):
    """Optional, structured terms. Absent values mean "not provided", never zero.

    Phase 6 can add price tiers and payment terms beside these fields.
    """
    price: Optional[Price] = None
    minimum_order: Optional[MinimumOrder] = None
    lead_time_days: Optional[int] = Field(default=None, ge=1, le=365)
    samples_available: Optional[bool] = None


class Specification(Strict):
    label: str = Field(min_length=1, max_length=60)
    value: str = Field(min_length=1, max_length=200)


class FabricData(Strict):
    name: str = Field(min_length=2, max_length=150)
    reference: str = Field(min_length=1, max_length=60, pattern=r"^[A-Za-z0-9][A-Za-z0-9._/-]*$")
    short_description: str = Field(default="", max_length=500)
    category: str = Field(default="", max_length=80)
    construction: Literal["", "woven", "knit", "other"] = ""
    composition: str = Field(default="", max_length=200)
    colors: list[str] = Field(default_factory=list, max_length=30)
    gsm: Optional[float] = Field(default=None, gt=0, le=2000)
    width_cm: Optional[float] = Field(default=None, gt=0, le=1000)
    finish: str = Field(default="", max_length=200)
    specifications: list[Specification] = Field(default_factory=list, max_length=12)
    images: list[HttpUrl] = Field(default_factory=list, max_length=8)
    commercial: Commercial = Field(default_factory=Commercial)

    @field_validator("colors")
    @classmethod
    def clean_colors(cls, values):
        cleaned = []
        for value in values:
            value = value.strip()
            if not value or len(value) > 60:
                raise ValueError("Use non-empty colour names up to 60 characters")
            if value.casefold() not in [item.casefold() for item in cleaned]:
                cleaned.append(value)
        return cleaned

    @field_validator("images")
    @classmethod
    def safe_images(cls, values):
        if any(value.scheme != "https" or value.username or value.password for value in values):
            raise ValueError("Image references must be HTTPS URLs without credentials")
        return values


class FabricUpdate(FabricData):
    revision: int = Field(ge=0)


class Publication(Strict):
    status: Literal["draft", "published"]
    revision: int = Field(ge=0)


class Revision(Strict):
    revision: int = Field(ge=0)


CONTENT_FIELDS = set(FabricData.model_fields)
SUPPLIER_FIELDS = CONTENT_FIELDS | {"status", "revision", "created_at", "updated_at", "published_at"}
PUBLIC_FIELDS = CONTENT_FIELDS | {"updated_at"}
PUBLIC_PROJECTION = {field: 1 for field in PUBLIC_FIELDS | {"factory_id"}}
FACTORY_SUMMARY = {"name": 1, "slug": 1, "city": 1, "country": 1}


def pick(document, fields):
    return {"id": str(document["_id"]), **{key: document[key] for key in fields if key in document}}


def supplier_view(document):
    return pick(document, SUPPLIER_FIELDS)


def public_view(document, factory):
    return {**pick(document, PUBLIC_FIELDS), "factory": {
        "id": str(factory["_id"]), **{key: factory.get(key, "") for key in FACTORY_SUMMARY}}}


def is_publishable(fields):
    return all(fields.get(field) for field in PUBLISH_REQUIRED)


def object_id(value):
    if not OBJECT_ID.fullmatch(value):
        raise HTTPException(404, "Fabric not found")
    return ObjectId(value)


def content(data):
    fields = data.model_dump(mode="json", include=CONTENT_FIELDS)
    # The reference is unique per factory regardless of letter case.
    fields["reference_key"] = fields["reference"].upper()
    return fields


async def own_fabric(collection, user, fabric_id):
    document = await collection.find_one({"_id": object_id(fabric_id), "owner_id": user["_id"]})
    if not document:
        raise HTTPException(404, "Fabric not found")
    return document


async def guarded_update(collection, user, fabric_id, revision, changes):
    """Apply changes only if the caller saw the latest revision."""
    query = {"_id": object_id(fabric_id), "owner_id": user["_id"], "revision": revision}
    changes["updated_at"] = datetime.now(timezone.utc)
    try:
        updated = await collection.find_one_and_update(
            query, {"$set": changes, "$inc": {"revision": 1}}, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        raise problem(409, "duplicate_reference", "Another fabric in your factory uses this reference") from None
    if updated:
        return updated
    await own_fabric(collection, user, fabric_id)  # 404 when missing or not owned
    raise problem(409, "stale_revision", "This fabric changed since you loaded it. Reload and try again")


# ---- Supplier management -------------------------------------------------

@router.post("/supplier/fabrics", status_code=201)
async def create_fabric(data: FabricData, request: Request, user=Depends(supplier)):
    try:
        factory = await own_factory(request.app.state.factories, user)
    except HTTPException:
        raise problem(404, "factory_required", "Create your factory profile before adding fabrics") from None
    now = datetime.now(timezone.utc)
    document = {**content(data), "factory_id": factory["_id"], "owner_id": user["_id"],
                "status": "draft", "revision": 0, "created_at": now, "updated_at": now}
    try:
        result = await request.app.state.fabrics.insert_one(document)
    except DuplicateKeyError:
        raise problem(409, "duplicate_reference", "Another fabric in your factory uses this reference") from None
    document["_id"] = result.inserted_id
    return supplier_view(document)


@router.get("/supplier/fabrics")
async def list_own_fabrics(request: Request, user=Depends(supplier),
                           q: str = Query("", max_length=100),
                           status: Literal["", "draft", "published", "archived"] = "",
                           page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=50)):
    query = {"owner_id": user["_id"]}
    if status:
        query["status"] = status
    if q.strip():
        pattern = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": pattern}, {"reference": pattern}]
    collection = request.app.state.fabrics
    total = await collection.count_documents(query)
    cursor = collection.find(query).sort([("updated_at", -1), ("_id", -1)])
    documents = await cursor.skip((page - 1) * page_size).limit(page_size).to_list(length=page_size)
    return {"items": [supplier_view(item) for item in documents], "total": total,
            "page": page, "page_size": page_size}


@router.get("/supplier/fabrics/{fabric_id}")
async def get_own_fabric(fabric_id: str, request: Request, user=Depends(supplier)):
    return supplier_view(await own_fabric(request.app.state.fabrics, user, fabric_id))


@router.put("/supplier/fabrics/{fabric_id}")
async def update_fabric(fabric_id: str, data: FabricUpdate, request: Request, user=Depends(supplier)):
    collection = request.app.state.fabrics
    current = await own_fabric(collection, user, fabric_id)
    changes = content(data)
    # Removing a publication requirement takes a live listing back to draft.
    if current["status"] == "published" and not is_publishable(changes):
        changes["status"] = "draft"
    return supplier_view(await guarded_update(collection, user, fabric_id, data.revision, changes))


@router.patch("/supplier/fabrics/{fabric_id}/publication")
async def publish_fabric(fabric_id: str, data: Publication, request: Request, user=Depends(supplier)):
    collection = request.app.state.fabrics
    current = await own_fabric(collection, user, fabric_id)
    changes = {"status": data.status}
    if data.status == "published":
        if current["status"] == "archived":
            raise problem(409, "archived", "Restore this fabric to draft before publishing it")
        if not is_publishable(current):
            raise problem(422, "not_publishable", "Add a category, construction and composition before publishing")
        changes["published_at"] = datetime.now(timezone.utc)
    return supplier_view(await guarded_update(collection, user, fabric_id, data.revision, changes))


@router.patch("/supplier/fabrics/{fabric_id}/archive")
async def archive_fabric(fabric_id: str, data: Revision, request: Request, user=Depends(supplier)):
    collection = request.app.state.fabrics
    await own_fabric(collection, user, fabric_id)
    return supplier_view(await guarded_update(collection, user, fabric_id, data.revision, {"status": "archived"}))


# ---- Public catalogue ----------------------------------------------------

async def published_factory(factories, identifier):
    factory = await factories.find_one({"status": "published", "slug": identifier}, {**FACTORY_SUMMARY, "status": 1})
    if factory is None and OBJECT_ID.fullmatch(identifier):
        factory = await factories.find_one({"status": "published", "_id": ObjectId(identifier)},
                                           {**FACTORY_SUMMARY, "status": 1})
    if not factory:
        raise HTTPException(404, "Factory not found")
    return factory


@router.get("/factories/{identifier}/fabrics")
async def factory_fabrics(identifier: str, request: Request,
                          q: str = Query("", max_length=100),
                          category: str = Query("", max_length=80),
                          construction: Literal["", "woven", "knit", "other"] = "",
                          page: int = Query(1, ge=1, le=10000), page_size: int = Query(12, ge=1, le=48)):
    factory = await published_factory(request.app.state.factories, identifier)
    query = {"factory_id": factory["_id"], "status": "published"}
    if q.strip():
        pattern = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": pattern}, {"reference": pattern}, {"composition": pattern}]
    if category.strip():
        query["category"] = {"$regex": "^" + re.escape(category.strip()) + "$", "$options": "i"}
    if construction:
        query["construction"] = construction
    collection = request.app.state.fabrics
    total = await collection.count_documents(query)
    cursor = collection.find(query, PUBLIC_PROJECTION).sort([("name", 1), ("_id", 1)])
    documents = await cursor.skip((page - 1) * page_size).limit(page_size).to_list(length=page_size)
    return {"items": [public_view(item, factory) for item in documents], "total": total,
            "page": page, "page_size": page_size}


@router.get("/fabrics/{fabric_id}")
async def public_fabric(fabric_id: str, request: Request):
    document = await request.app.state.fabrics.find_one(
        {"_id": object_id(fabric_id), "status": "published"}, PUBLIC_PROJECTION)
    factory = document and await request.app.state.factories.find_one(
        {"_id": document["factory_id"], "status": "published"}, FACTORY_SUMMARY)
    # Missing, draft, archived and hidden-factory cases are indistinguishable.
    if not document or not factory:
        raise HTTPException(404, "Fabric not found")
    return public_view(document, factory)


# One reference per factory, enforced only for supplier catalogue fabrics. Another
# TexTech app stores fabrics in this collection without these fields; a plain unique
# index would treat all of them as duplicates (missing fields index as null).
FABRIC_REFERENCE_FILTER = {"owner_id": {"$type": "objectId"}, "factory_id": {"$type": "objectId"},
                           "reference_key": {"$type": "string"}}


async def create_indexes(fabrics):
    await ensure_index(fabrics, [("factory_id", 1), ("reference_key", 1)], unique=True,
                       partialFilterExpression=FABRIC_REFERENCE_FILTER, name="unique_fabric_reference")
    await ensure_index(fabrics, [("owner_id", 1), ("updated_at", -1)], name="supplier_fabrics")
    await ensure_index(fabrics, [("factory_id", 1), ("status", 1), ("name", 1), ("_id", 1)], name="public_factory_fabrics")
