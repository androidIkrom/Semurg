// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { FixtureClient } from '../data/client'
import { DataProvider } from '../data/DataProvider'
import { buildFixtureFiles } from '../fixtures'
import { videoFaces, videoIndex } from '../fixtures/video'
import { setVideoSource, staticVideoSource } from '../lib/video'
import { getSession, resetSession, setRole } from '../state/store'
import type { RoleId } from '../state/roles'
import { uz } from '../i18n/uz'
import { VideoSearch } from './VideoSearch'

const V = uz.video

function page(path = '/video-qidiruv', role: RoleId = 'tergovchi', index: unknown = videoIndex, faces: unknown = videoFaces) {
  resetSession()
  setRole(role)
  setVideoSource(staticVideoSource(index, faces))
  return render(
    <DataProvider client={new FixtureClient(buildFixtureFiles())}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/video-qidiruv" element={<VideoSearch />} />
        </Routes>
      </MemoryRouter>
    </DataProvider>,
  )
}

afterEach(() => setVideoSource(null))

describe('video search page', () => {
  it('lists every track, then narrows by colour and face', async () => {
    const user = userEvent.setup()
    page()
    expect(await screen.findByText(V.count(5))).toBeTruthy()
    expect(screen.getByRole('note').textContent).toContain('biometrik vektorlar saqlanmaydi')
    const upper = screen.getByRole('group', { name: V.upper })
    await user.click(within(upper).getByRole('button', { name: 'qizil' }))
    expect(screen.getByText(V.count(2))).toBeTruthy()
    await user.click(screen.getByLabelText(V.faceOnly))
    expect(screen.getByText(V.count(2))).toBeTruthy()
    await user.click(within(upper).getByRole('button', { name: 'qizil' }))
    expect(screen.getByText(V.count(4))).toBeTruthy()
  })

  it('writes the audit entry before any face match is shown, then ranks by similarity', async () => {
    const user = userEvent.setup()
    page('/video-qidiruv?track=trk-clipA-1')
    await user.click(await screen.findByRole('button', { name: V.findFaces }))
    const dialog = screen.getByRole('dialog', { name: V.faceTitle })
    expect(screen.queryByText(V.facesTitle)).toBeNull()
    expect(getSession().audit.some((e) => e.action === 'face_search')).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: uz.unmask.submit }))
    const entry = getSession().audit[0]!
    expect(entry).toMatchObject({ action: 'face_search', target: 'trk-clipA-1', purpose: uz.unmask.purposes[0] })
    const list = screen.getByRole('heading', { name: V.facesTitle }).closest('section')!
    const scores = within(list).getAllByText(/^\d+%$/).map((n) => n.textContent)
    expect(scores).toEqual(['78%', '52%', '41%'])
    const chips = within(list).getAllByText(new RegExp(`^(${V.sameCamera}|${V.otherCamera})$`)).map((n) => n.textContent)
    expect(chips).toEqual([V.otherCamera, V.sameCamera, V.otherCamera])
    expect(within(list).getByText(V.faceNote)).toBeTruthy()
  })

  it('labels a match from another clip of the same camera as the same camera, whatever sameClip says', async () => {
    const user = userEvent.setup()
    const clipC = { ...videoIndex.clips[0]!, id: 'clipC', startTs: '2026-12-20T21:00:00+05:00' }
    const index = { clips: [...videoIndex.clips, clipC], tracks: [...videoIndex.tracks, { ...videoIndex.tracks[1]!, id: 'trk-clipC-1', clipId: 'clipC' }] }
    const faces = { ...videoFaces, items: [{ trackId: 'trk-clipA-1', similar: [{ trackId: 'trk-clipC-1', score: 0.6, sameClip: false }] }] }
    page('/video-qidiruv?track=trk-clipA-1', 'tergovchi', index, faces)
    await user.click(await screen.findByRole('button', { name: V.findFaces }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: uz.unmask.submit }))
    const list = screen.getByRole('heading', { name: V.facesTitle }).closest('section')!
    expect(within(list).getByText(V.sameCamera)).toBeTruthy()
    expect(within(list).queryByText(V.otherCamera)).toBeNull()
  })

  it('opens the player when ?track= changes while the page is already open', async () => {
    resetSession()
    setRole('tergovchi')
    setVideoSource(staticVideoSource(videoIndex, videoFaces))
    let go: (to: string) => void = () => {}
    function Nav() {
      go = useNavigate()
      return null
    }
    render(
      <DataProvider client={new FixtureClient(buildFixtureFiles())}>
        <MemoryRouter initialEntries={['/video-qidiruv']}>
          <Nav />
          <Routes>
            <Route path="/video-qidiruv" element={<VideoSearch />} />
          </Routes>
        </MemoryRouter>
      </DataProvider>,
    )
    expect(await screen.findByText(V.count(5))).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    act(() => go('/video-qidiruv?track=trk-clipB-2'))
    expect(await screen.findByRole('heading', { level: 2, name: V.track(5) })).toBeTruthy()
    act(() => go('/video-qidiruv?camera=camera%3AK09999'))
    expect(await screen.findByText(V.count(2))).toBeTruthy()
  })

  it('stops just after the selected track ends and keeps its gold box', async () => {
    page('/video-qidiruv?track=trk-clipA-1')
    await screen.findByRole('heading', { level: 2, name: V.track(1) })
    const v = document.querySelector('video')!
    const pause = vi.fn()
    Object.defineProperty(v, 'paused', { configurable: true, get: () => false })
    Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 6.35, set: () => {} })
    v.pause = pause
    // The player attaches its media listeners in a passive effect, which React may run a task after the
    // heading is committed; keep sending the tick until the listener is there. Once the stop fires it
    // disarms, so later ticks cannot pause again and the count below stays exact.
    await waitFor(() => {
      fireEvent(v, new Event('timeupdate'))
      expect(pause).toHaveBeenCalled()
    })
    expect(pause).toHaveBeenCalledTimes(1)
    expect(screen.getByText(`${V.track(1)} · 91%`)).toBeTruthy()
    // Played again: no second stop, and the box goes once past the hold.
    fireEvent(v, new Event('play'))
    Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 7, set: () => {} })
    fireEvent(v, new Event('timeupdate'))
    expect(pause).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(`${V.track(1)} · 91%`)).toBeNull()
  })

  it('cancelling the reason dialog shows nothing and writes nothing', async () => {
    const user = userEvent.setup()
    page('/video-qidiruv?track=trk-clipA-1')
    await user.click(await screen.findByRole('button', { name: V.findFaces }))
    await user.click(screen.getByRole('button', { name: uz.common.cancel }))
    expect(screen.queryByText(V.facesTitle)).toBeNull()
    expect(getSession().audit).toEqual([])
  })

  it('offers no face search on a track without a face', async () => {
    page('/video-qidiruv?track=trk-clipA-3')
    expect(await screen.findByRole('heading', { level: 2, name: V.track(3) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: V.findFaces })).toBeNull()
  })

  it('does not crash on a stub with missing files, fields or cameras', async () => {
    const stub = {
      clips: [{ id: 'clip01', src: 'clips/clip01.mp4', cameraId: 'camera:K01129', cameraLabel: 'Olmazor, ANPR-01129', tumanId: 'TK-olmazor', startTs: '2026-12-20T17:42:00+05:00', durationS: 15, width: 1280, height: 720, licence: 'stub', author: 'stub', sourceUrl: 'stub' }],
      tracks: [{ id: 'trk-stub-1', clipId: 'clip01', t0: 0, t1: 6, boxes: [[0, 0.1, 0.3, 0.08, 0.4]], conf: 0.91, attrs: { upper: 'qizil' }, hasFace: true }, { id: 'trk-orphan', clipId: 'nope', t0: 0, t1: 1 }],
    }
    page('/video-qidiruv?track=trk-stub-1', 'tahlilchi', stub, null)
    expect(await screen.findByText(V.count(1))).toBeTruthy()
    expect(screen.queryByRole('link', { name: V.cameraCard })).toBeNull()
    resetSession()
  })

  it('shows an empty state when there is no video data', async () => {
    page('/video-qidiruv', 'tergovchi', null, null)
    expect(await screen.findByText(V.noData)).toBeTruthy()
  })

  it('is closed to roles other than Tergovçi and Tahlilçi', async () => {
    page('/video-qidiruv', 'auditor')
    expect(await screen.findByText(V.rolesOnly)).toBeTruthy()
  })
})

describe('camera card', () => {
  it('lists video tracks of the camera with links into the video search', async () => {
    const { ObjectCard } = await import('./ObjectCard')
    resetSession()
    setRole('tahlilchi')
    setVideoSource(staticVideoSource(videoIndex, videoFaces))
    render(
      <DataProvider client={new FixtureClient(buildFixtureFiles())}>
        <MemoryRouter initialEntries={[`/obyekt/camera/${encodeURIComponent('camera:TSH-0412')}`]}>
          <Routes>
            <Route path="/obyekt/:type/:id" element={<ObjectCard />} />
          </Routes>
        </MemoryRouter>
      </DataProvider>,
    )
    const section = (await screen.findByRole('heading', { name: new RegExp(V.records) })).closest('section')!
    const links = within(section).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/video-qidiruv?track=trk-clipA-1',
      '/video-qidiruv?track=trk-clipA-2',
      '/video-qidiruv?track=trk-clipA-3',
      `/video-qidiruv?camera=${encodeURIComponent('camera:TSH-0412')}`,
    ])
  })
})
