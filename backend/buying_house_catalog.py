"""Buying house demo catalog and idempotent development seed."""

import json
import os
from pathlib import Path


DEMO_BUYING_HOUSES = json.loads(
    Path(__file__).with_name("demo_buying_houses.json").read_text(encoding="utf-8")
)
DEMO_DATA_ENABLED = os.environ.get("DEMO_DATA_ENABLED", "false").strip().lower() in {
    "1", "true", "yes", "on"
}


async def seed_demo_buying_houses(collection):
    """Upsert the five clearly marked sample profiles without duplicating them.

    Off unless DEMO_DATA_ENABLED is set, so production never gets sample records.
    """
    if not DEMO_DATA_ENABLED:
        return
    for profile in DEMO_BUYING_HOUSES:
        await collection.update_one(
            {"id": profile["id"]},
            {"$set": profile},
            upsert=True,
        )
