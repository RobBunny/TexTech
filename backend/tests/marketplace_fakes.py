"""Small in-memory Mongo operation model for offline tests; no database imports."""
import copy
import json
import re
from types import SimpleNamespace
from urllib.parse import urlsplit

from bson import ObjectId
from pymongo.errors import DuplicateKeyError


def matches(doc, query):
    for key, value in query.items():
        if key == "$or":
            if not any(matches(doc, clause) for clause in value):
                return False
        elif isinstance(value, dict):
            actual = doc.get(key)
            if "$regex" in value:
                values = actual if isinstance(actual, list) else [actual]
                if not any(isinstance(item, str) and re.search(value["$regex"], item,
                    re.I if value.get("$options") == "i" else 0) for item in values):
                    return False
            if "$gt" in value and (actual is None or actual <= value["$gt"]):
                return False
        elif doc.get(key) != value:
            return False
    return True


def project(doc, projection=None):
    if not projection:
        return copy.deepcopy(doc)
    if not any(projection.values()):  # Exclusion projection such as {"_id": 0}.
        return copy.deepcopy({key: value for key, value in doc.items() if key not in projection})
    return copy.deepcopy({key: value for key, value in doc.items() if key == "_id" or projection.get(key)})


class Cursor:
    def __init__(self, documents):
        self.documents = documents
        self.offset = 0
        self.size = len(documents)

    def sort(self, fields):
        # Stable sorts applied from the last key to the first honour each direction.
        for key, direction in reversed(fields):
            self.documents.sort(key=lambda doc: str(doc.get(key, "")), reverse=direction == -1)
        return self

    def skip(self, number):
        self.offset = number
        return self

    def limit(self, number):
        self.size = number
        return self

    async def to_list(self, length):
        length = self.size if length is None else length  # None: every document, as in PyMongo.
        return self.documents[self.offset:self.offset + min(self.size, length)]


class Collection:
    def __init__(self, unique=()):
        self.documents = []
        self.unique = ("_id", *unique)
        self.indexes = []

    def check(self, document, excluded=None):
        # A unique entry is one field name or a tuple of fields (compound index).
        for fields in self.unique:
            fields = fields if isinstance(fields, tuple) else (fields,)
            if any(item is not excluded and all(item.get(field) == document.get(field) for field in fields)
                   for item in self.documents):
                raise DuplicateKeyError("Duplicate offline value",
                                        details={"keyPattern": {field: 1 for field in fields}})

    async def create_index(self, keys, **kwargs):
        self.indexes.append((keys, kwargs))

    async def list_indexes(self):
        """`self.indexes` in the server's listIndexes shape (default names as MongoDB makes them)."""
        specs = [{"v": 2, "key": {"_id": 1}, "name": "_id_"}]
        for keys, options in self.indexes:
            pairs = [(keys, 1)] if isinstance(keys, str) else list(keys)
            name = options.get("name") or "_".join(f"{field}_{direction}" for field, direction in pairs)
            specs.append({"v": 2, "key": dict(pairs), **{k: v for k, v in options.items() if k != "name"}, "name": name})
        return Cursor(specs)

    async def insert_one(self, document):
        document = copy.deepcopy(document)
        document.setdefault("_id", ObjectId())
        self.check(document)
        self.documents.append(document)
        return SimpleNamespace(inserted_id=document["_id"])

    async def find_one(self, query, projection=None):
        document = next((doc for doc in self.documents if matches(doc, query)), None)
        return project(document, projection) if document else None

    def find(self, query, projection=None):
        return Cursor([project(doc, projection) for doc in self.documents if matches(doc, query)])

    async def count_documents(self, query):
        return sum(matches(doc, query) for doc in self.documents)

    async def find_one_and_update(self, query, update, **kwargs):
        doc = next((doc for doc in self.documents if matches(doc, query)), None)
        if doc is None:
            return None
        new = {**doc, **update.get("$set", {})}
        for key, number in update.get("$inc", {}).items():
            new[key] = new.get(key, 0) + number
        for key in update.get("$unset", {}):
            new.pop(key, None)
        self.check(new, excluded=doc)
        doc.clear()
        doc.update(new)
        return copy.deepcopy(doc)

    async def update_one(self, query, update, upsert=False, **kwargs):
        result = await self.find_one_and_update(query, update)
        if result is None and upsert:
            await self.insert_one({**query, **update.get("$set", {})})
        return SimpleNamespace(modified_count=int(result is not None))

    async def delete_one(self, query):
        doc = next((doc for doc in self.documents if matches(doc, query)), None)
        if doc is not None:
            self.documents.remove(doc)
        return SimpleNamespace(deleted_count=int(doc is not None))


async def http(app, path, method="GET", body=None, cookie=None, origin="http://localhost:5173"):
    url = urlsplit(path)
    headers = [(b"content-type", b"application/json")]
    if origin is not None:
        headers.append((b"origin", origin.encode()))
    if cookie:
        headers.append((b"cookie", cookie.encode()))
    events = []
    received = False

    async def receive():
        nonlocal received
        if not received:
            received = True
            return {"type": "http.request", "body": json.dumps(body).encode(), "more_body": False}
        return {"type": "http.disconnect"}

    async def send(event):
        events.append(event)

    await app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
        "method": method, "scheme": "http", "path": url.path, "raw_path": url.path.encode(),
        "query_string": url.query.encode(), "root_path": "", "headers": headers,
        "client": ("127.0.0.1", 1), "server": ("offline", 80)}, receive, send)
    start = next(event for event in events if event["type"] == "http.response.start")
    content = b"".join(event.get("body", b"") for event in events if event["type"] == "http.response.body")
    return start["status"], json.loads(content) if content else None, dict(start["headers"])
