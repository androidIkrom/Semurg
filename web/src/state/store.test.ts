// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { getSession, resetSession, setRole, writeAudit } from './store'

describe('session store', () => {
  beforeEach(() => resetSession())

  it('writes audit entries with the current role and purpose', () => {
    setRole('tergovchi')
    const e = writeAudit('unmask', 'person:0012345#pinfl', 'Jinoiy iş böyiça tergov harakati')
    expect(e.role).toBe('tergovchi')
    expect(e.user).toBe('tergovchi.demo')
    expect(e.at).toMatch(/\+05:00$/)
    expect(getSession().audit[0]).toEqual(e)
    expect(JSON.parse(localStorage.getItem('semurg.session.v1') ?? '{}').audit).toHaveLength(1)
  })
})
