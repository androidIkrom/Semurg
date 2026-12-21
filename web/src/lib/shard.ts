// Shard of an object id: fnv1a32 over the UTF-8 bytes of the full id, unsigned, % shards.
const encoder = new TextEncoder()

export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5
  for (const byte of encoder.encode(text)) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function shardOf(id: string, shards: number): number {
  return fnv1a32(id) % shards
}
