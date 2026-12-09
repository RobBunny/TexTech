r"""Opt-in browser sandbox. In-memory data only, no .env, MongoDB, or SMTP.

Run from backend: .\venv\Scripts\python.exe -B tests\offline_preview.py
The two local-only test accounts are printed below in the documentation, never
inserted into the real marketplace. Restarting this server discards all data.
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import uvicorn
from fastapi import FastAPI
from marketplace_fakes import Collection
from test_signup_email_verification import load_main


async def prepare():
    module = load_main()  # Replaces database module before importing application.
    users = Collection(unique=("work_email",))
    module.users_collection = users
    module.app.state.sessions = Collection()
    module.app.state.factories = Collection(unique=("owner_id", "slug"))
    module.app.state.fabrics = Collection(unique=(("factory_id", "reference_key"),))
    # The buying-house demo uses its own fictional sample records, seeded here
    # regardless of DEMO_DATA_ENABLED because this sandbox is in-memory only.
    import buying_house_catalog, factory_catalog
    module.buying_houses_collection = Collection(unique=("id",))
    module.demo_factories_collection = Collection(unique=("id",))
    for profile in buying_house_catalog.DEMO_BUYING_HOUSES:
        await module.buying_houses_collection.insert_one(profile)
    for profile in factory_catalog.DEMO_FACTORIES:
        await module.demo_factories_collection.insert_one(profile)
    for email, role in (("supplier@example.com", "textile_supplier"), ("buyer@example.com", "buying_house")):
        await users.insert_one({"full_name": "Local test account", "work_email": email,
            "account_type": role, "organization": "Offline workspace", "email_verified": True,
            "password_hash": module.password_hash.hash("Local-preview-only-123")})

    # Mounting skips the production lifespan entirely. Auth email operations are
    # explicitly blocked, including background reset tasks, even during preview.
    class BlockEmails:
        async def send_verification(self, *args):
            raise AssertionError("Email is disabled in offline preview")

        async def send_password_reset(self, *args):
            raise AssertionError("Email is disabled in offline preview")
    module.email_sender = BlockEmails()
    wrapper = FastAPI()

    @wrapper.middleware("http")
    async def preview_boundary(request, call_next):
        if request.url.path in ("/api/auth/register", "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/verify-email", "/health"):
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Not available in offline preview"}, status_code=503)
        return await call_next(request)

    wrapper.mount("/", module.app)
    return wrapper


if __name__ == "__main__":
    uvicorn.run(asyncio.run(prepare()), host="127.0.0.1", port=8000, access_log=False)
