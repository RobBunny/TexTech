
import os
from pathlib import Path

from dotenv import load_dotenv
from pymongo import AsyncMongoClient

load_dotenv(Path(__file__).with_name(".env"))

MONGODB_URI = os.getenv("MONGODB_URI")
DATABASE_NAME = os.getenv("DATABASE_NAME", "textech")

if not MONGODB_URI:
    raise RuntimeError("MONGODB_URI is missing from backend/.env")

client = AsyncMongoClient(MONGODB_URI)
db = client[DATABASE_NAME]

users_collection = db["users"]
# Marketplace sessions live apart from `sessions`, which another TexTech
# implementation uses with a different schema and its own indexes.
sessions_collection = db["marketplace_sessions"]
factories_collection = db["factories"]
fabrics_collection = db["fabrics"]
buying_houses_collection = db["buying_houses"]
# Fictional sample factories for the buying-house demo. Kept apart from the real
# supplier-owned `factories` collection so demo records never mix with real ones.
demo_factories_collection = db["demo_factories"]
