import { describe, expect, it } from 'vitest'
import { classOf, monthsBetween, quantileBreaks } from './mapScale'

describe('quantileBreaks', () => {
  it('splits ten values into five classes of two', () => {
    const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    const b = quantileBreaks(v)
    expect(b).toEqual([3, 5, 7, 9])
    expect(v.map((x) => classOf(x, b))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
  it('is empty without values', () => {
    expect(quantileBreaks([])).toEqual([])
    expect(classOf(5, [])).toBe(0)
  })
})

describe('monthsBetween', () => {
  it('crosses a year', () => {
    expect(monthsBetween('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })
})
