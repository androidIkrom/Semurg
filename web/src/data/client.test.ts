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

describe('search ranking within equal match quality', () => {
  // Three kinds that all match "Şerzod Karimov" exactly.
  const hit = (id: string, label: string, sources: string[], subtitle?: string) => ({
    id,
    type: 'person',
    label,
    subtitle,
    terms: ['serzodkarimov', 'karimovserzod', 'serzod', 'karimov'],
    sources,
  })
  const kinds = [
    hit('person:Umobil-AB0091928', 'Karimov Sherzod', ['mobil'], 'Aholi reyestrida topilmadi'),
    hit('person:00000000000002', 'Şerzod Karimov', ['aholi']),
    hit('person:00020260000001', 'Şerzod Karimov', ['aholi', 'mobil', 'ishlar', 'avto']),
  ]
  const files = buildFixtureFiles()
  files['search/se.json'] = kinds
  files['search/ka.json'] = kinds
  const ranked = new FixtureClient(files)

  it.each(['Şerzod Karimov', 'Karimov Sherzod', 'Шерзод Каримов'])('puts the multi-source register person first, the unresolved record last: %s', async (q) => {
    const ids = (await ranked.search(q)).map((h) => h.id)
    expect(ids).toEqual(['person:00020260000001', 'person:00000000000002', 'person:Umobil-AB0091928'])
  })

  it('ranks more links first among resolved persons, before source count; missing degree is 0', async () => {
    const f = buildFixtureFiles()
    const few = { ...hit('person:00000000000009', 'Şerzod Karimov', ['aholi', 'mobil', 'ishlar', 'avto']), degree: 2 }
    const many = { ...hit('person:01987654321000', 'Şerzod Karimov', ['aholi']), degree: 40 }
    const none = hit('person:00000000000001', 'Şerzod Karimov', ['aholi', 'mobil'])
    const unresolved = { ...kinds[0]!, degree: 99 }
    const set = [none, few, unresolved, many]
    f['search/se.json'] = set
    f['search/ka.json'] = set
    const ids = (await new FixtureClient(f).search('Şerzod Karimov')).map((h) => h.id)
    expect(ids).toEqual(['person:01987654321000', 'person:00000000000009', 'person:00000000000001', 'person:Umobil-AB0091928'])
  })

  it('puts a watch-listed person above a namesake with more sources and case links', async () => {
    const f = buildFixtureFiles()
    const watched = { ...hit('person:09999999999999', 'Şerzod Karimov', ['aholi']), degree: 1 }
    const busy = { ...hit('person:00000000000005', 'Şerzod Karimov', ['aholi', 'mobil', 'ishlar', 'avto', 'bank']), degree: 30, caseLinks: 2 }
    f['search/se.json'] = [busy, watched]
    f['search/ka.json'] = [busy, watched]
    f['watchlist.json'] = [{ objectId: watched.id, reason: 'test', addedAt: '2026-12-01T00:00:00+05:00', addedBy: 'tergovchi.demo' }]
    const ids = (await new FixtureClient(f).search('Şerzod Karimov')).map((h) => h.id)
    expect(ids).toEqual([watched.id, busy.id])
  })

  it('ranks case links above link degree', async () => {
    const f = buildFixtureFiles()
    const cases = { ...hit('person:01000000000001', 'Şerzod Karimov', ['aholi']), degree: 3, caseLinks: 1 }
    const links = { ...hit('person:01000000000002', 'Şerzod Karimov', ['aholi']), degree: 50 }
    f['search/se.json'] = [links, cases]
    f['search/ka.json'] = [links, cases]
    const ids = (await new FixtureClient(f).search('Şerzod Karimov')).map((h) => h.id)
    expect(ids).toEqual([cases.id, links.id])
  })

  it('breaks a full tie by id, so the pinned scenario person wins', async () => {
    const f = buildFixtureFiles()
    const twins = [hit('person:01987654321000', 'Şerzod Karimov', ['aholi', 'mobil', 'ishlar', 'avto']), kinds[2]!]
    f['search/se.json'] = twins
    f['search/ka.json'] = twins
    const ids = (await new FixtureClient(f).search('Şerzod Karimov')).map((h) => h.id)
    expect(ids).toEqual(['person:00020260000001', 'person:01987654321000'])
  })

  it('keeps a better match above a resolved one', async () => {
    const f = buildFixtureFiles()
    f['search/se.json'] = [{ ...kinds[0]!, terms: ['serzod'] }, { ...kinds[2]!, terms: ['serzodbek'] }]
    const ids = (await new FixtureClient(f).search('Şerzod')).map((h) => h.id)
    expect(ids).toEqual(['person:Umobil-AB0091928', 'person:00020260000001'])
  })
})
