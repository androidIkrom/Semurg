// @vitest-environment jsdom
// Screens must stay usable when the P2 files (forecast, risk, causes, stats) are missing from the bundle.
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { resetSession, setRole } from '../state/store'
import { uz } from '../i18n/uz'
import { Forecast } from './Forecast'
import { Dashboard } from './Dashboard'

function bare() {
  const files = buildFixtureFiles()
  for (const k of Object.keys(files)) if (/^(forecast|risk|causes|stats)/.test(k)) delete files[k]
  return new FixtureClient(files)
}

const at = (path: string, el: React.ReactNode) =>
  render(
    <DataProvider client={bare()}>
      <MemoryRouter initialEntries={[path]}>{el}</MemoryRouter>
    </DataProvider>,
  )

describe('screens without forecast data', () => {
  it('national forecast shows empty states, not an error', async () => {
    resetSession()
    setRole('tahlilchi')
    at('/prognoz', <Forecast />)
    expect(await screen.findByText(uz.forecast.noForecast)).toBeTruthy()
    expect(screen.getByText(uz.forecast.causesNone)).toBeTruthy()
    expect(screen.queryByText(uz.common.retry)).toBeNull()
  })

  it('an unknown mahalla id still renders with the id as its name', async () => {
    at('/prognoz?scope=mahalla&id=XX-nowhere-m001', <Forecast />)
    expect(await screen.findByText(/XX-nowhere-m001/, { selector: 'h1' })).toBeTruthy()
    expect(screen.getByText(uz.forecast.noForecast)).toBeTruthy()
  })

  it('dashboard keeps its scenarios and KPIs', async () => {
    at('/', <Dashboard />)
    expect(await screen.findByText(uz.dashboard.scenarios)).toBeTruthy()
    expect(screen.getByText(uz.dashboard.redMahallas)).toBeTruthy()
  })
})
