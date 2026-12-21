import { describe, expect, it } from 'vitest'
import { boxAt, clampBox, filterTracks, lanes, mediaUrl, NO_FILTER, similarFaces, sourcesOf, staticVideoSource } from './video'
import { videoFaces, videoIndex } from '../fixtures/video'

const ids = (f: Partial<typeof NO_FILTER> & object) => filterTracks(videoIndex, { ...NO_FILTER, ...f }).map((t) => t.id)

describe('video filters', () => {
  it('with no filter returns every track, most confident first', () => {
    expect(ids({})).toEqual(['trk-clipA-1', 'trk-clipA-2', 'trk-clipB-1', 'trk-clipB-2', 'trk-clipA-3'])
  })
  it('filters by camera and by tuman', () => {
    expect(ids({ cameraId: 'camera:K09999' })).toEqual(['trk-clipB-1', 'trk-clipB-2'])
    expect(ids({ tumanId: 'TK-olmazor' })).toEqual(['trk-clipA-1', 'trk-clipA-2', 'trk-clipA-3'])
  })
  it('keeps tracks that overlap the time range', () => {
    const at = (s: string) => Date.parse(`2026-12-20T${s}+05:00`)
    // clipA starts 17:00:00; track 2 runs 17:00:04–17:00:12, track 3 17:00:14–17:00:20.
    expect(ids({ from: at('17:00:10'), to: at('17:00:15') })).toEqual(['trk-clipA-2', 'trk-clipA-3'])
    expect(ids({ from: at('18:00:00') })).toEqual(['trk-clipB-1', 'trk-clipB-2'])
  })
  it('matches any chosen colour, upper and lower together', () => {
    expect(ids({ upper: ['qizil'] })).toEqual(['trk-clipA-1', 'trk-clipB-1'])
    expect(ids({ upper: ['qizil', 'oq'], lower: ['qora'] })).toEqual(['trk-clipA-1', 'trk-clipA-3'])
  })
  it('can keep only tracks with a detected face', () => {
    expect(ids({ faceOnly: true, tumanId: 'TK-olmazor' })).toEqual(['trk-clipA-1', 'trk-clipA-2'])
  })
})

describe('video overlay and timeline', () => {
  const t = videoIndex.tracks[0]!
  it('interpolates the box between samples and hides it outside the track', () => {
    expect(boxAt(t, 3)![0]).toBeCloseTo(0.25)
    expect(boxAt(t, 6)![0]).toBeCloseTo(0.4)
    expect(boxAt(t, 6.5)).toBeNull()
  })
  it('cuts boxes to the frame', () => {
    expect(clampBox([0.9, 0.7, 0.2, 0.5])).toEqual([0.9, 0.7, expect.closeTo(0.1), expect.closeTo(0.3)])
    expect(clampBox([-0.1, 0.2, 0.3, 0.3])).toEqual([0, 0.2, expect.closeTo(0.2), 0.3])
    expect(clampBox([1.1, 0.2, 0.3, 0.3])).toBeNull()
  })
  it('puts overlapping tracks in separate lanes', () => {
    const l = lanes(videoIndex.tracks.filter((x) => x.clipId === 'clipA'))
    expect([l.get('trk-clipA-1'), l.get('trk-clipA-2'), l.get('trk-clipA-3')]).toEqual([0, 1, 0])
  })
  it('serves clip paths from the video folder', () => {
    expect(mediaUrl('clips/a.mp4', '/Semurg/')).toBe('/Semurg/video/clips/a.mp4')
    expect(mediaUrl('https://x.org/a.mp4', '/Semurg/')).toBe('https://x.org/a.mp4')
  })
})

describe('face matches', () => {
  it('ranks from similar[] best first, drops unknown tracks and the track itself', () => {
    expect(similarFaces(videoFaces, videoIndex, 'trk-clipA-1')).toEqual([
      { trackId: 'trk-clipB-1', score: 0.78, sameClip: false },
      { trackId: 'trk-clipA-2', score: 0.52, sameClip: true },
      { trackId: 'trk-clipB-2', score: 0.41, sameClip: false },
    ])
  })
  it('caps at ten and tolerates a track without matches or no faces file', () => {
    const many = { ...videoFaces, items: [{ trackId: 'trk-clipA-1', similar: Array.from({ length: 14 }, (_, i) => ({ trackId: videoIndex.tracks[(i % 4) + 1]!.id, score: i / 20 })) }] }
    expect(similarFaces(many, videoIndex, 'trk-clipA-1')).toHaveLength(10)
    expect(similarFaces(videoFaces, videoIndex, 'trk-clipA-3')).toEqual([])
    expect(similarFaces(null, videoIndex, 'trk-clipA-1')).toEqual([])
  })
})

describe('video source', () => {
  it('reads a broken or partial file as empty instead of failing', async () => {
    const s = staticVideoSource({ clips: [{ id: 'c' }], tracks: [{ id: 't', clipId: 'c' }, { nope: 1 }] }, { model: 'x' })
    const idx = await s.index()
    expect(idx.tracks).toHaveLength(1)
    expect(idx.tracks[0]!.boxes).toEqual([])
    expect(await s.faces()).toBeNull()
    expect(await staticVideoSource(null, null).index()).toEqual({ clips: [], tracks: [] })
  })
  it('lists each source once', () => {
    expect(sourcesOf(videoIndex.clips).map((s) => s.author)).toEqual(['Muallif A', 'Muallif B'])
  })
})

describe('clip time', () => {
  it('shows Tashkent time with seconds', async () => {
    const { formatClipTime, clipTime } = await import('./video')
    expect(formatClipTime(clipTime(videoIndex.clips[0]!, 4.4))).toMatch(/2026, 17:00:04$/)
  })
})
