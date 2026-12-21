// Video search data: web/public/video/index.json and faces.json, written by S1 (platform/semurg/video).
// Not part of the ontology bundle, so the shapes live here. Tracks are anonymous: no person, no case.
import { formatDateTime } from './format'

export interface VideoClip {
  id: string
  src: string // relative to video/
  cameraId: string
  cameraLabel: string
  tumanId: string
  startTs: string // ISO with offset
  durationS: number
  width: number
  height: number
  licence: string
  author: string
  sourceUrl: string
}

/** [t, x, y, w, h]: seconds into the clip, then a box normalised to 0–1 of the frame. */
export type Box = [number, number, number, number, number]

export interface VideoTrack {
  id: string
  clipId: string
  t0: number
  t1: number
  boxes: Box[]
  conf: number
  attrs: { upper?: string; lower?: string }
  hasFace: boolean
  thumb?: string // relative to video/
}

export interface VideoIndex {
  clips: VideoClip[]
  tracks: VideoTrack[]
}

export interface FaceMatch {
  trackId: string
  score: number // cosine, 0–1
  sameClip?: boolean // from S1; the UI labels by camera from index.json instead
}

/** Precomputed similarity only: embeddings stay offline and never ship. */
export interface FacesFile {
  model: string
  metric: string
  threshold: number
  items: { trackId: string; similar: FaceMatch[] }[]
}

export const COLOURS = ['qora', 'oq', 'kulrang', 'qizil', 'kök', 'yaşil', 'sariq', 'jigarrang', 'bejeviy'] as const
export type Colour = (typeof COLOURS)[number]

export const SWATCH: Record<Colour, string> = {
  qora: '#16181b',
  oq: '#f3f4f6',
  kulrang: '#8b929b',
  qizil: '#d64545',
  kök: '#3b6fd8',
  yaşil: '#3f9d58',
  sariq: '#e3c341',
  jigarrang: '#7a5230',
  bejeviy: '#d8c3a0',
}

/** A clip or thumb path from index.json, served from the app's base. */
export function mediaUrl(path: string, base = import.meta.env.BASE_URL): string {
  if (/^(https?:)?\/\//.test(path) || path.startsWith('/')) return path
  return `${base}video/${path.replace(/^video\//, '')}`
}

/** Wall-clock time of a moment `t` seconds into the clip, in epoch ms. */
export function clipTime(clip: VideoClip, t: number): number {
  return Date.parse(clip.startTs) + t * 1000
}

/** Tashkent wall-clock time with seconds: "20 dekabr 2026, 17:42:04". */
export function formatClipTime(ms: number): string {
  if (!Number.isFinite(ms)) return ''
  const iso = new Date(ms + 5 * 3600_000).toISOString()
  return `${formatDateTime(iso)}:${iso.slice(17, 19)}`
}

/** Display number for a track ("Kuzatuv #N"): its place in index.json, from 1. */
export function trackNumbers(index: VideoIndex): Map<string, number> {
  return new Map(index.tracks.map((t, i) => [t.id, i + 1]))
}

export interface VideoFilter {
  cameraId?: string
  tumanId?: string
  from?: number // epoch ms
  to?: number
  upper: string[]
  lower: string[]
  faceOnly: boolean
}

export const NO_FILTER: VideoFilter = { upper: [], lower: [], faceOnly: false }

/** Tracks that pass every filter, most confident first; a time range keeps tracks that overlap it. */
export function filterTracks(index: VideoIndex, f: VideoFilter): VideoTrack[] {
  const clips = new Map(index.clips.map((c) => [c.id, c]))
  return index.tracks
    .filter((t) => {
      const clip = clips.get(t.clipId)
      if (!clip) return false
      if (f.cameraId && clip.cameraId !== f.cameraId) return false
      if (f.tumanId && clip.tumanId !== f.tumanId) return false
      if (f.from !== undefined && clipTime(clip, t.t1) < f.from) return false
      if (f.to !== undefined && clipTime(clip, t.t0) > f.to) return false
      if (f.upper.length && !f.upper.includes(t.attrs.upper ?? '')) return false
      if (f.lower.length && !f.lower.includes(t.attrs.lower ?? '')) return false
      if (f.faceOnly && !t.hasFace) return false
      return true
    })
    .sort((a, b) => b.conf - a.conf || a.id.localeCompare(b.id))
}

/** The track's box at time `t`, linearly interpolated between samples; null outside [t0, t1]. */
export function boxAt(track: VideoTrack, t: number): [number, number, number, number] | null {
  const b = track.boxes
  if (!b.length || t < track.t0 || t > track.t1) return null
  if (t <= b[0]![0]) return b[0]!.slice(1) as [number, number, number, number]
  for (let i = 1; i < b.length; i++) {
    const q = b[i]!
    if (t <= q[0]) {
      const p = b[i - 1]!
      const k = q[0] === p[0] ? 0 : (t - p[0]) / (q[0] - p[0])
      return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, p[3] + (q[3] - p[3]) * k, p[4] + (q[4] - p[4]) * k]
    }
  }
  return b[b.length - 1]!.slice(1) as [number, number, number, number]
}

/** A box cut to the frame (0–1); null when nothing of it is inside. */
export function clampBox(b: [number, number, number, number]): [number, number, number, number] | null {
  const x0 = Math.max(0, b[0])
  const y0 = Math.max(0, b[1])
  const x1 = Math.min(1, b[0] + b[2])
  const y1 = Math.min(1, b[1] + b[3])
  return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null
}

/** How long the player runs past the selected track's end before it stops on it. */
export const HOLD_S = 0.3

/** Up to `limit` precomputed matches for a face track, best first, only tracks that exist. */
export function similarFaces(faces: FacesFile | null, index: VideoIndex, trackId: string, limit = 10): FaceMatch[] {
  const known = new Set(index.tracks.map((t) => t.id))
  const item = faces?.items.find((i) => i.trackId === trackId)
  return (item?.similar ?? [])
    .filter((m) => m.trackId !== trackId && known.has(m.trackId))
    .sort((a, b) => b.score - a.score || a.trackId.localeCompare(b.trackId))
    .slice(0, limit)
}

/** Rows for the timeline strip: each track goes in the first lane where it does not overlap. */
export function lanes(tracks: VideoTrack[]): Map<string, number> {
  const ends: number[] = []
  const out = new Map<string, number>()
  for (const t of [...tracks].sort((a, b) => a.t0 - b.t0 || a.id.localeCompare(b.id))) {
    let lane = ends.findIndex((e) => e <= t.t0)
    if (lane < 0) lane = ends.push(0) - 1
    ends[lane] = t.t1
    out.set(t.id, lane)
  }
  return out
}

/** Distinct sources for the licence list. */
export function sourcesOf(clips: VideoClip[]): { author: string; licence: string; sourceUrl: string; clips: string[] }[] {
  const by = new Map<string, { author: string; licence: string; sourceUrl: string; clips: string[] }>()
  for (const c of clips) {
    const key = `${c.sourceUrl}|${c.author}|${c.licence}`
    const s = by.get(key) ?? { author: c.author, licence: c.licence, sourceUrl: c.sourceUrl, clips: [] }
    s.clips.push(c.id)
    by.set(key, s)
  }
  return [...by.values()]
}

// Defensive reading: the stub and the real export share the schema, but a missing field must not crash a route.
function asIndex(raw: unknown): VideoIndex {
  const r = (raw ?? {}) as Partial<VideoIndex>
  const clips = Array.isArray(r.clips) ? r.clips.filter((c) => c && typeof c.id === 'string') : []
  const tracks = Array.isArray(r.tracks)
    ? r.tracks
        .filter((t) => t && typeof t.id === 'string' && typeof t.clipId === 'string')
        .map((t) => ({ ...t, boxes: Array.isArray(t.boxes) ? t.boxes : [], attrs: t.attrs ?? {}, conf: Number(t.conf) || 0, hasFace: Boolean(t.hasFace) }))
    : []
  return { clips, tracks }
}

function asFaces(raw: unknown): FacesFile | null {
  const r = raw as Partial<FacesFile> | null
  if (!r || !Array.isArray(r.items)) return null
  return {
    model: r.model ?? '',
    metric: r.metric ?? 'cosine',
    threshold: Number(r.threshold) || 0,
    items: r.items.filter((i) => i && typeof i.trackId === 'string').map((i) => ({ trackId: i.trackId, similar: Array.isArray(i.similar) ? i.similar : [] })),
  }
}

export interface VideoSource {
  index(): Promise<VideoIndex>
  faces(): Promise<FacesFile | null>
}

/** Reads the files over HTTP once per page load; a missing file reads as empty. */
export function httpVideoSource(fetcher: typeof fetch = (...a) => fetch(...a), base = import.meta.env.BASE_URL): VideoSource {
  const cache = new Map<string, Promise<unknown>>()
  const get = (name: string) => {
    let p = cache.get(name)
    if (!p) {
      p = fetcher(`${base}video/${name}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      cache.set(name, p)
    }
    return p
  }
  return { index: () => get('index.json').then(asIndex), faces: () => get('faces.json').then(asFaces) }
}

/** Fixed data, for tests. */
export function staticVideoSource(index: unknown, faces: unknown): VideoSource {
  return { index: async () => asIndex(index), faces: async () => asFaces(faces) }
}

let source: VideoSource | null = null
export function videoSource(): VideoSource {
  return (source ??= httpVideoSource())
}
export function setVideoSource(s: VideoSource | null) {
  source = s
}
