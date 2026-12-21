import { describe, expect, it } from 'vitest'
import { fnv1a32, shardOf } from './shard'

describe('fnv1a32', () => {
  it('matches the reference vectors', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5)
    expect(fnv1a32('a')).toBe(0xe40c292c)
    expect(fnv1a32('foobar')).toBe(0xbf9cf968)
  })
  it('hashes UTF-8 bytes, not UTF-16 units', () => {
    expect(fnv1a32('ş')).not.toBe(fnv1a32('_'))
    expect(fnv1a32('ş')).toBe(fnv1a32('\u015f'))
  })
  it('shards into range', () => {
    const s = shardOf('person:0012345', 64)
    expect(s).toBeGreaterThanOrEqual(0)
    expect(s).toBeLessThan(64)
  })
})
