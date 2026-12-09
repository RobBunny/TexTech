"""Factory demo catalog and idempotent development seed."""

import json
from pathlib import Path

from buying_house_catalog import DEMO_DATA_ENABLED


DEMO_FACTORIES = json.loads(
    Path(__file__).with_name("demo_factories.json").read_text(encoding="utf-8")
)


async def seed_demo_factories(collection):
    """Upsert the five clearly marked sample factory profiles without duplicating them."""
    if not DEMO_DATA_ENABLED:
        return
    for profile in DEMO_FACTORIES:
        await collection.update_one(
            {"id": profile["id"]},
            {"$set": profile},
            upsert=True,
        )
