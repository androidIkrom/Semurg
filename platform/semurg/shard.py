"""Shard of an object id: fnv1a32 over the UTF-8 bytes of the full id, % SHARDS."""

SHARDS = 64
_OFFSET = 2166136261
_PRIME = 16777619


def fnv1a32(text: str) -> int:
    h = _OFFSET
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * _PRIME) & 0xFFFFFFFF
    return h


def shard_of(object_id: str, shards: int = SHARDS) -> int:
    return fnv1a32(object_id) % shards
