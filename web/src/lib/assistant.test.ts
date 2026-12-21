import { describe, expect, it } from 'vitest'
import type { DataClient } from '../data/client'
import { ask, crimeOf } from './assistant'
import { queryTokens } from './normalize'

const hist = (vals: Record<string, number>) => Object.entries(vals).map(([month, value]) => ({ month, value }))

// Only what the district intent reads.
const client = {
  districts: async () => [
    { id: 'TK-olmazor', regionId: 'TK', name: 'Olmazor tumani', population: 1, center: [0, 0] },
    { id: 'TK-sergeli', regionId: 'TK', name: 'Sergeli tumani', population: 1, center: [0, 0] },
  ],
  manifest: async () => ({ generatedAt: '2026-12-21T09:00:00+05:00', months: { first: '2021-01', last: '2026-11' }, crimeTypes: [{ id: 'theft', label: 'Öğirlik' }] }),
  forecastDistricts: async () => [
    { scope: 'district', scopeId: 'TK-olmazor', crimeType: 'theft', history: hist({ '2025-11': 30, '2026-11': 37 }), forecast: [{ month: '2026-12', value: 41, lo: 30, hi: 50 }] },
  ],
  incidents: async () => [
    { id: 'i1', caseId: 'case:TK-2026-1', crimeType: 'theft', at: '2026-11-03T10:00:00+05:00', geo: [0, 0], regionId: 'TK', districtId: 'TK-olmazor' },
    { id: 'i2', caseId: 'case:TK-2026-2', crimeType: 'theft', at: '2026-10-03T10:00:00+05:00', geo: [0, 0], regionId: 'TK', districtId: 'TK-olmazor' },
  ],
} as unknown as DataClient

describe('assistant: district crimes', () => {
  it('reads a crime type from Uzbek word forms', () => {
    expect(crimeOf(queryTokens('öğirliklar'))).toBe('theft')
    expect(crimeOf(queryTokens('köçadagi öğirlik'))).toBe('street_theft')
    expect(crimeOf(queryTokens('firibgarlik'))).toBe('fraud')
    expect(crimeOf(queryTokens('kiberfiribgarlik'))).toBe('cyber_fraud')
    expect(crimeOf(queryTokens('Şerzod Karimov'))).toBeNull()
  })

  it('answers last month for a district with the year-ago value, forecast and cases', async () => {
    const a = await ask(client, 'Olmazor tumanida ötgan oydagi öğirliklar')
    expect(a.text).toBe('Olmazor tumani, 2026-11: 37 ta öğirlik. Ötgan yilning şu oyida 30 ta edi. Prognoz, 2026-12: 41 ta.')
    expect(a.refs.map((r) => r.id)).toEqual(['TK-olmazor', 'case:TK-2026-1'])
    expect(a.refs[0]?.route).toBe('/prognoz?scope=district&id=TK-olmazor&type=theft')
  })

  it('understands the Cyrillic spelling too', async () => {
    const a = await ask(client, 'Олмазор туманида ўтган ойдаги ўғирликлар')
    expect(a.text.startsWith('Olmazor tumani, 2026-11: 37')).toBe(true)
  })
})
