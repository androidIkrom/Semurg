import { describe, expect, it } from 'vitest'
import { normalize, queryTokens, searchKey, searchPlan } from './normalize'
import sharedJson from '../../../contracts/normalize_cases.json'

interface Cases {
  cases: { in: string; out: string }[]
  searchKey: { in: string; key: string }[]
}


const shared = sharedJson as Cases

describe('normalize (shared contract cases)', () => {
  it.each(shared.cases)('$in -> $out', ({ in: input, out }) => {
    expect(normalize(input)).toBe(out)
  })
  it.each(shared.searchKey)('searchKey($in) = $key', ({ in: input, key }) => {
    expect(searchKey(input)).toBe(key)
  })
})

describe('queryTokens', () => {
  it('splits words and normalizes each', () => {
    expect(queryTokens('Karimov  Шерзод')).toEqual(['karimov', 'serzod'])
  })
})

describe('searchPlan', () => {
  it('strips 998 from phone queries and keys on 4 digits', () => {
    expect(searchPlan('+998 90 123')).toEqual({ kind: 'digits', q: '90123', keys: ['9012'], cardHint: true })
  })
  it('adds the 8-digit card key', () => {
    const p = searchPlan('8600 1234 5678')
    expect(p.kind === 'digits' && p.keys).toEqual(['8600', '86001234'])
  })
  it('asks for at least 4 digits', () => {
    expect(searchPlan('90 1')).toEqual({ kind: 'short', q: '901', reason: 'digits' })
  })
  it('reads one key per word for text queries', () => {
    const p = searchPlan('Karimov Шерзод')
    expect(p.kind === 'text' && p.keys).toEqual(['ka', 'se'])
  })
})
