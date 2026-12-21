// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { getSession, resetSession, setRole } from '../state/store'
import type { RoleId } from '../state/roles'
import { ObjectCard } from './ObjectCard'

const SK = 'person:04120589000017'

function renderCard(role: RoleId) {
  setRole(role)
  return render(
    <DataProvider client={new FixtureClient(buildFixtureFiles())}>
      <MemoryRouter initialEntries={[`/obyekt/person/${encodeURIComponent(SK)}`]}>
        <Routes>
          <Route path="/obyekt/:type/:id" element={<ObjectCard />} />
        </Routes>
      </MemoryRouter>
    </DataProvider>,
  )
}

describe('ObjectCard', () => {
  beforeEach(() => resetSession())

  it('shows properties with provenance and writes a view entry', async () => {
    renderCard('tergovchi')
    expect(await screen.findByRole('heading', { level: 1, name: 'Şerzod Karimov' })).toBeTruthy()
    expect(screen.getAllByText('«Каримов Шерзод»').length).toBeGreaterThan(0)
    expect(getSession().audit.some((a) => a.action === 'view' && a.target === SK)).toBe(true)
  })

  it('unmasks PINFL only after a purpose, and audits it', async () => {
    const user = userEvent.setup()
    renderCard('tergovchi')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText('04120589000017')).toBeNull()
    await user.click(screen.getAllByRole('button', { name: 'Körsatiş' })[0]!)
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Boşqa asos' }))
    await user.click(within(dialog).getByRole('button', { name: 'Asos bilan oçiş' }))
    expect(screen.getByRole('dialog')).toBeTruthy() // note required for "Boşqa asos"
    await user.type(within(dialog).getByRole('textbox'), 'Sud söroviga javob')
    await user.click(within(dialog).getByRole('button', { name: 'Asos bilan oçiş' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getAllByText('04120589000017').length).toBeGreaterThan(0)
    const entry = getSession().audit.find((a) => a.action === 'unmask')
    expect(entry).toMatchObject({ target: `${SK}#pinfl`, role: 'tergovchi', purpose: 'Boşqa asos: Sud söroviga javob' })
  })

  it('gives an analyst no way to unmask', async () => {
    renderCard('tahlilchi')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'Körsatiş' })).toBeNull()
    expect(screen.getAllByText(/Tahlilçi roli maxfiy maydonni oça olmaydi/).length).toBeGreaterThan(0)
  })
})
