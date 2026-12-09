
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
buying_houses_collection = db["buying_houses"]
fabrics_collection = db["fabrics"]
notifications_collection = db["notifications"]
buying_house_reviews_collection = db["buying_house_reviews"]
buying_house_issues_collection = db["buying_house_issues"]
buyer_saves_collection = db["buyer_saves"]
sessions_collection = db["sessions"]
quotations_collection = db["quotations"]
carts_collection = db["carts"]
orders_collection = db["orders"]
messages_collection = db["messages"]
shipments_collection = db["shipments"]
payments_collection = db["payments"]
buying_house_orders_collection = db["buying_house_orders"]
