"""Opaque, revocable sessions. No connections or environment-file loading here."""
import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response

SESSION_SECONDS = 60 * 60 * 24
router = APIRouter(prefix="/api/auth", tags=["session"])


def settings():
    production = os.getenv("APP_ENV", "development") == "production"
    origins = [value.strip().rstrip("/") for value in os.getenv(
        "FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",") if value.strip()]
    if not origins or any(
        urlsplit(value).scheme not in ("http", "https")
        or not urlsplit(value).netloc or urlsplit(value).path
        or urlsplit(value).query or urlsplit(value).fragment
        or urlsplit(value).username or "*" in value
        or (production and urlsplit(value).scheme != "https") for value in origins
    ):
        raise RuntimeError("FRONTEND_ORIGINS must contain explicit browser origins (HTTPS in production)")
    return production, origins


# Distinct from the `textech_session` cookie of another TexTech app: browsers share
# cookies across ports on one host, so a shared name would log users out of each.
COOKIE_NAME = "textech_marketplace_session"


def cookie_name():
    return f"__Host-{COOKIE_NAME}" if settings()[0] else COOKIE_NAME


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def identity(user):
    return {"user_id": str(user["_id"]), "full_name": user["full_name"],
            "account_type": user["account_type"], "organization": user["organization"]}


async def establish(request, response, user):
    collection = request.app.state.sessions
    old = request.cookies.get(cookie_name())
    if old:
        await collection.delete_one({"_id": digest(old)})
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    await collection.insert_one({"_id": digest(token), "user_id": user["_id"],
        "password_fingerprint": digest(user["password_hash"]),
        "created_at": now, "expires_at": now + timedelta(seconds=SESSION_SECONDS)})
    response.set_cookie(cookie_name(), token, max_age=SESSION_SECONDS, httponly=True,
                        secure=settings()[0], samesite="lax", path="/")
    response.headers["Cache-Control"] = "no-store"


async def current_user(request: Request):
    token = request.cookies.get(cookie_name(), "")
    if len(token) != 43 or any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-" for c in token):
        raise HTTPException(401, "Authentication required")
    session = await request.app.state.sessions.find_one({
        "_id": digest(token), "expires_at": {"$gt": datetime.now(timezone.utc)}})
    if not session:
        raise HTTPException(401, "Authentication required")
    user = await request.app.state.get_user(session["user_id"])
    if (not user or user.get("email_verified") is not True
            or not secrets.compare_digest(session["password_fingerprint"], digest(user["password_hash"]))):
        raise HTTPException(401, "Authentication required")
    return user


async def supplier(user=Depends(current_user)):
    if user["account_type"] != "textile_supplier":
        raise HTTPException(403, "Supplier account required")
    return user


@router.get("/me")
async def me(response: Response, user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return identity(user)


@router.post("/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get(cookie_name())
    if token:
        await request.app.state.sessions.delete_one({"_id": digest(token)})
    response.delete_cookie(cookie_name(), path="/", secure=settings()[0], httponly=True, samesite="lax")
    response.headers["Cache-Control"] = "no-store"
    return {"message": "Logged out"}
