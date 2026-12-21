// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { resetSession, setRole, writeAudit } from '../state/store'
import { Audit } from './Audit'

describe('Audit', () => {
  it('shows seed history and this browser’s unmask with its purpose', async () => {
    resetSession()
    setRole('rahbar')
    writeAudit('unmask', 'person:04120589000017#pinfl', 'Prokuror söroviga javob')
    render(
      <DataProvider client={new FixtureClient(buildFixtureFiles())}>
        <MemoryRouter>
          <Audit />
        </MemoryRouter>
      </DataProvider>,
    )
    expect(await screen.findByText('Prokuror söroviga javob')).toBeTruthy()
    expect(screen.getAllByText('rahbar.demo').length).toBeGreaterThan(0)
    expect(screen.getAllByText('a.rasulov').length).toBeGreaterThan(0)
  })
})
