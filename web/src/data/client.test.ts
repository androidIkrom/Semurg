import { describe, expect, it } from 'vitest'
import { FixtureClient } from './client'
import { buildFixtureFiles } from '../fixtures'

const client = new FixtureClient(buildFixtureFiles())
const SK = 'person:04120589000017'

describe('FixtureClient search', () => {
  it.each(['Şerzod', 'Sherzod', 'Шерзод', 'Karimov Şerzod', 'KARIMOV SHERZOD'])('finds the same person for %s', async (q) => {
    const hits = await client.search(q)
    expect(hits[0]?.id).toBe(SK)
  })
  it('finds a phone by its digits, with or without 998', async () => {
    expect((await client.search('+998 90 123')).map((h) => h.id)).toContain('phone:998901234567')
    expect((await client.search('90 123 45 67')).map((h) => h.id)).toContain('phone:998901234567')
  })
  it('finds a plate in any spacing', async () => {
    expect((await client.search('01A123')).map((h) => h.id)).toContain('vehicle:01A123BC')
  })
  it('finds a card only with 8+ digits', async () => {
    expect((await client.search('8600 1234')).map((h) => h.id)).toContain('card:8600123456789012')
  })
  it('filters by type', async () => {
    const hits = await client.search('Şerzod', { type: 'vehicle' })
    expect(hits).toHaveLength(0)
  })
})

describe('FixtureClient objects and links', () => {
  it('reads an object, its links (both directions) and events', async () => {
    const o = await client.object(SK)
    expect(o?.label).toBe('Şerzod Karimov')
    const links = await client.links('vehicle:01A123BC')
    const owner = links.find((l) => l.type === 'owns')
    expect(owner).toMatchObject({ dir: 'in', to: SK })
    expect(owner?.id.endsWith(':r')).toBe(true)
    const events = await client.events(SK)
    expect(events.map((e) => e.at)).toEqual([...events.map((e) => e.at)].sort())
  })
  it('returns null for a missing object', async () => {
    expect(await client.object('person:missing')).toBeNull()
  })
})

describe('decodeMaybeGzip', () => {
  it('reads gzip and plain bytes alike', async () => {
    const { gzipSync } = await import('node:zlib')
    const { decodeMaybeGzip } = await import('./client')
    const json = '{"a":"Şerzod"}'
    expect(await decodeMaybeGzip(new Uint8Array(gzipSync(json)))).toBe(json)
    expect(await decodeMaybeGzip(new TextEncoder().encode(json))).toBe(json)
  })
})
