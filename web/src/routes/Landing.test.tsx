// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { resetSession, setRole } from '../state/store'
import { uz } from '../i18n/uz'
import { AppRoutes } from '../App'
import { setVideoSource, staticVideoSource } from '../lib/video'

const S = uz.landing.showcase

function reducedMotion(on: boolean) {
  const prev = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  return () => {
    window.matchMedia = prev
  }
}

// clip06 in Çilonzor at 14:02:05 as in the real data, plus one Olmazor camera.
const box = [[0, 0.4, 0.2, 0.1, 0.5], [6, 0.5, 0.2, 0.1, 0.5]]
const clip = (id: string, cameraId: string, tumanId: string, startTs: string) => ({ id, src: `clips/${id}.mp4`, cameraId, cameraLabel: cameraId, tumanId, startTs, durationS: 12, width: 1280, height: 720, licence: 'CC BY-SA 3.0', author: 'a', sourceUrl: 'https://x' })
const track = (id: string, clipId: string, upper: string, hasFace: boolean) => ({ id, clipId, t0: 0, t1: 6, boxes: box, conf: 0.8, attrs: { upper, lower: 'qora' }, hasFace, thumb: `thumbs/${id}.jpg` })
const showIndex = {
  clips: [clip('clip06', 'camera:K01063', 'TK-cilonzor', '2026-12-20T14:02:05+05:00'), clip('clip02', 'camera:K01130', 'TK-olmazor', '2026-12-20T12:15:40+05:00')],
  tracks: [track('trk-clip06-11', 'clip06', 'qizil', true), track('trk-clip06-21', 'clip06', 'qizil', true), track('trk-clip06-3', 'clip06', 'qizil', false), track('trk-clip02-5', 'clip02', 'qizil', false)],
}
const showFaces = { model: 'SFace', metric: 'cosine', threshold: 0.36, items: [{ trackId: 'trk-clip06-11', similar: [{ trackId: 'trk-clip06-21', score: 0.46 }, { trackId: 'trk-clip02-5', score: 0.43 }] }, { trackId: 'trk-clip06-21', similar: [] }] }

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
    expect(screen.getByText(uz.app.bannerVideo)).toBeTruthy()
    expect(screen.getByText(uz.landing.decree)).toBeTruthy()
    expect(screen.queryByText(uz.dashboard.title)).toBeNull()
  })

  it('shows the video search showpiece right after the hero, with live stats from the filter', async () => {
    const restore = reducedMotion(true)
    resetSession()
    setVideoSource(staticVideoSource(showIndex, showFaces))
    app('/')
    const section = (await screen.findByRole('heading', { name: S.title })).closest('section')!
    expect(section.previousElementSibling?.querySelector('h1')).toBeTruthy()
    // Reduced motion: the final state at once, chips instead of typing.
    const stats = await within(section).findByText(/natija: \d+ ta/)
    expect(stats.textContent).toMatch(/^2 kamera · 4 kuzatuv · 2 yuz · natija: 2 ta · \d+,\d+ ms$/)
    expect(within(section).getAllByText(/^Kuzatuv #\d+$/).length).toBeGreaterThan(0)
    await userEvent.click(within(section).getByRole('button', { name: S.remove(S.chips.face) }))
    expect(within(section).getByText(/natija: 3 ta/)).toBeTruthy()
    expect(within(section).getByText(uz.video.otherCamera)).toBeTruthy()
    const cta = within(section).getByRole('link', { name: S.cta })
    expect(cta.getAttribute('href')).toBe('/video-qidiruv?track=trk-clip06-11')
    expect(screen.getByText(uz.app.bannerVideo)).toBeTruthy()
    setVideoSource(null)
    restore()
  })

  it('types the query first, then shows it as removable filters', async () => {
    const restore = reducedMotion(false)
    resetSession()
    setVideoSource(staticVideoSource(showIndex, showFaces))
    app('/')
    const section = (await screen.findByRole('heading', { name: S.title })).closest('section')!
    expect(within(section).queryByRole('button', { name: S.remove(S.chips.upper) })).toBeNull()
    expect(await within(section).findByRole('button', { name: S.remove(S.chips.upper) }, { timeout: 4000 })).toBeTruthy()
    setVideoSource(null)
    restore()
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
