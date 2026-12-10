"""Create indexes safely in a database shared with other TexTech applications.

Before creating an index, the collection's existing indexes are read:
- the same keys and options under any name: that index is reused as-is;
- the same keys with other options, or the same name with another definition:
  startup stops with an error naming the collection, both indexes and the fix;
- otherwise the index is created.
Nothing here ever drops, replaces or modifies an existing index.

Error messages name collections, indexes and MongoDB error codes only. They never
include driver error text, which can carry host names or connection details.
"""
from pymongo.errors import PyMongoError

# Index options that change what an index enforces. Defaults are filled in so
# that, for example, `unique: False` and an absent `unique` compare equal.
COMPARED_OPTIONS = {"unique": False, "sparse": False, "expireAfterSeconds": None,
                    "partialFilterExpression": None, "collation": None}


class IndexInitializationError(RuntimeError):
    def __init__(self, collection, index, problem, code=None):
        self.collection, self.index, self.code = collection, index, code
        detail = f" (MongoDB error code {code})" if code is not None else ""
        super().__init__(f"collection `{collection}`, index `{index}`: {problem}{detail}")


def key_pattern(keys):
    """`"field"` or `[("field", 1), ...]` as a list of (field, direction) pairs."""
    pairs = [(keys, 1)] if isinstance(keys, str) else list(keys)
    return [(field, int(direction) if isinstance(direction, float) else direction) for field, direction in pairs]


def plain(value):
    """Server documents (SON) to plain dicts, so comparisons ignore their type."""
    if isinstance(value, dict):
        return {key: plain(item) for key, item in value.items()}
    if isinstance(value, list):
        return [plain(item) for item in value]
    return value


def compared(options):
    return {name: plain(options.get(name, default)) for name, default in COMPARED_OPTIONS.items()}


def describe(keys, options):
    settings = {name: value for name, value in compared(options).items() if value != COMPARED_OPTIONS[name]}
    return f"keys {key_pattern(keys)}" + (f", options {settings}" if settings else "")


async def ensure_index(collection, keys, *, name, **options):
    """Create the index or reuse an identical one. Returns the name in use."""
    label = getattr(collection, "name", "unknown")
    wanted_keys, wanted_options = key_pattern(keys), compared(options)
    try:
        existing = await (await collection.list_indexes()).to_list(None)
    except PyMongoError as error:
        raise IndexInitializationError(label, name, "existing indexes could not be read",
                                       getattr(error, "code", None)) from None
    for index in existing:
        if key_pattern(index["key"].items()) == wanted_keys and compared(index) == wanted_options:
            return index["name"]  # Identical definition, possibly under another name.
    for index in existing:
        if index["name"] == name or key_pattern(index["key"].items()) == wanted_keys:
            raise IndexInitializationError(
                label, name,
                f"existing index `{index['name']}` ({describe(index['key'].items(), index)}) is incompatible "
                f"with the required definition ({describe(keys, options)}). Startup never drops or changes "
                "indexes: agree the definition with the collection's other users and adjust it manually")
    try:
        await collection.create_index(keys, name=name, **options)
    except PyMongoError as error:
        raise IndexInitializationError(label, name, "could not be created",
                                       getattr(error, "code", None)) from None
    return name
