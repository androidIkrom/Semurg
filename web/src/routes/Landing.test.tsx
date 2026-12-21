// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { resetSession, setRole } from '../state/store'
import { uz } from '../i18n/uz'
import { AppRoutes } from '../App'

const app = (path = '/') =>
  render(
    <DataProvider client={new FixtureClient(buildFixtureFiles())}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </DataProvider>,
  )

describe('landing', () => {
  it('is the front page without a session, with the banner and the decree band', async () => {
    resetSession()
    app('/')
    expect(await screen.findByRole('heading', { level: 1, name: uz.app.name })).toBeTruthy()
    expect(screen.getByText(uz.landing.heroSub)).toBeTruthy()
    expect(screen.getByText(uz.app.banner)).toBeTruthy()
    expect(screen.getByText(uz.landing.decree)).toBeTruthy()
    expect(screen.queryByText(uz.dashboard.title)).toBeNull()
  })

  it('the demo CTA opens the sign-in', async () => {
    resetSession()
    app('/')
    const [cta] = await screen.findAllByRole('link', { name: uz.landing.ctaDemo })
    await userEvent.click(cta!)
    expect(await screen.findByText(uz.login.title)).toBeTruthy()
  })

  it('a signed-in user still lands on the dashboard; /haqida stays reachable', async () => {
    resetSession()
    setRole('tergovchi')
    const view = app('/')
    expect(await screen.findByRole('heading', { level: 1, name: uz.dashboard.title })).toBeTruthy()
    view.unmount()
    app('/haqida')
    expect(await screen.findByText(uz.landing.heroSub)).toBeTruthy()
    expect(screen.getAllByRole('link', { name: uz.landing.ctaDashboard }).length).toBeGreaterThan(0)
  })
})
