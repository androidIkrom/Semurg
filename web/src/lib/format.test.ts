import { describe, expect, it } from 'vitest'
import { formatDecimal, formatNumber } from './format'

describe('formatDecimal', () => {
  it('uses a decimal comma and groups thousands', () => {
    expect(formatDecimal(2667.94)).toBe('2\u00a0667,9')
    expect(formatDecimal(0.7)).toBe('0,7')
  })
  it('drops a zero fraction', () => {
    expect(formatDecimal(4)).toBe('4')
    expect(formatDecimal(3.04)).toBe('3')
  })
  it('keeps the sign', () => {
    expect(formatDecimal(-12.35)).toBe('−12,3')
  })
})

describe('formatNumber', () => {
  it('rounds and groups', () => {
    expect(formatNumber(155002.4)).toBe('155\u00a0002')
  })
})
