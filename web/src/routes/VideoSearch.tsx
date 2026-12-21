import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { objectRoute } from '../lib/routes'
import {
  boxAt,
  clampBox,
  clipTime,
  COLOURS,
  filterTracks,
  formatClipTime,
  HOLD_S,
  lanes,
  mediaUrl,
  NO_FILTER,
  similarFaces,
  sourcesOf,
  SWATCH,
  trackNumbers,
  videoSource,
  type Colour,
  type FacesFile,
  type VideoClip,
  type VideoFilter,
  type VideoIndex,
  type VideoTrack,
} from '../lib/video'
import { useSession, writeAudit } from '../state/store'
import { Empty, ErrorState, Loading, PageHeader } from '../components/States'
import { UnmaskDialog } from '../components/UnmaskDialog'

const V = uz.video
const pct = (x: number) => `${Math.round(x * 100)}%`

/** "2026-12-20T17:42" in a datetime-local field means Tashkent time. */
const parseLocal = (v: string) => (v ? Date.parse(`${v}:00+05:00`) : undefined)

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Swatch({ colour }: { colour: string }) {
  const c = SWATCH[colour as Colour]
  return <span className="inline-block size-3 shrink-0 rounded-full border border-white/30" style={{ background: c ?? 'transparent' }} aria-hidden="true" />
}

function ColourChips({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="border-0 p-0">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {COLOURS.map((c) => {
          const on = value.includes(c)
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c])}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] ${on ? 'border-gold bg-gold/15 text-text' : 'border-line text-dim hover:text-text'}`}
            >
              <Swatch colour={c} />
              {c}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function AttrChips({ track }: { track: VideoTrack }) {
  return (
    <div className="flex flex-wrap gap-1.5 text-[12px] text-dim">
      {track.attrs.upper && (
        <span className="inline-flex items-center gap-1 rounded border border-line-soft px-1.5 py-0.5">
          <Swatch colour={track.attrs.upper} />
          {V.upperShort}: {track.attrs.upper}
        </span>
      )}
      {track.attrs.lower && (
        <span className="inline-flex items-center gap-1 rounded border border-line-soft px-1.5 py-0.5">
          <Swatch colour={track.attrs.lower} />
          {V.lowerShort}: {track.attrs.lower}
        </span>
      )}
      {track.hasFace && <span className="rounded border border-src-kamera/40 px-1.5 py-0.5 text-src-kamera">{V.face}</span>}
    </div>
  )
}

function Thumb({ track, className = '' }: { track: VideoTrack; className?: string }) {
  const [broken, setBroken] = useState(false)
  if (!track.thumb || broken) {
    return (
      <div className={`grid place-items-center bg-deck text-faint ${className}`} aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="7" r="3.5" />
          <path d="M5 21c.8-4.5 3.5-7 7-7s6.2 2.5 7 7" />
        </svg>
      </div>
    )
  }
  return <img src={mediaUrl(track.thumb)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className={`bg-black object-contain ${className}`} />
}

function Filters({ index, filter, onChange, districtName }: { index: VideoIndex; filter: VideoFilter; onChange: (f: VideoFilter) => void; districtName: (id: string) => string }) {
  const cameras = useMemo(() => [...new Map(index.clips.map((c) => [c.cameraId, c.cameraLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [index])
  const tumans = useMemo(() => [...new Set(index.clips.map((c) => c.tumanId))].sort(), [index])
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const set = (patch: Partial<VideoFilter>) => onChange({ ...filter, ...patch })
  return (
    <form aria-label={V.filters} className="space-y-5 text-sm" onSubmit={(e) => e.preventDefault()}>
      <label className="block">
        <span className="mb-1 block font-medium">{V.camera}</span>
        <select className="field w-full" value={filter.cameraId ?? ''} onChange={(e) => set({ cameraId: e.target.value || undefined })}>
          <option value="">{uz.common.all}</option>
          {cameras.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">{V.tuman}</span>
        <select className="field w-full" value={filter.tumanId ?? ''} onChange={(e) => set({ tumanId: e.target.value || undefined })}>
          <option value="">{uz.common.all}</option>
          {tumans.map((id) => (
            <option key={id} value={id}>
              {districtName(id)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="border-0 p-0">
        <legend className="mb-1 font-medium">{V.period}</legend>
        <div className="grid gap-2">
          <label>
            <span className="mb-1 block text-[12px] text-dim">{V.from}</span>
            <input
              type="datetime-local"
              className="field w-full"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                set({ from: parseLocal(e.target.value) })
              }}
            />
          </label>
          <label>
            <span className="mb-1 block text-[12px] text-dim">{V.to}</span>
            <input
              type="datetime-local"
              className="field w-full"
              value={to}
              onChange={(e) => {
                setTo(e.target.value)
                set({ to: parseLocal(e.target.value) })
              }}
            />
          </label>
        </div>
      </fieldset>
      <ColourChips label={V.upper} value={filter.upper} onChange={(upper) => set({ upper })} />
      <ColourChips label={V.lower} value={filter.lower} onChange={(lower) => set({ lower })} />
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={filter.faceOnly} onChange={(e) => set({ faceOnly: e.target.checked })} className="accent-[var(--color-gold)]" />
        {V.faceOnly}
      </label>
      <button
        type="button"
        className="btn w-full"
        onClick={() => {
          setFrom('')
          setTo('')
          onChange(NO_FILTER)
        }}
      >
        {V.reset}
      </button>
    </form>
  )
}

/** The clip with boxes of every visible track; the selected one gold. */
function Player({ clip, tracks, selected, numbers, onSelect }: { clip: VideoClip; tracks: VideoTrack[]; selected: VideoTrack; numbers: Map<string, number>; onSelect: (id: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [t, setT] = useState(selected.t0)
  const [broken, setBroken] = useState(false)
  // Stop just after the selected track ends, so the viewer does not lose the subject.
  const [held, setHeld] = useState(false)
  const armed = useRef(true)
  const end = useRef(selected.t1)
  useEffect(() => {
    end.current = selected.t1
  })
  const shownT = broken ? selected.t0 : t
  const laneOf = useMemo(() => lanes(tracks), [tracks])
  const laneCount = Math.max(1, ...[...laneOf.values()].map((l) => l + 1))
  // A busy clip has many lanes: thinner rows keep the strip short.
  const laneH = laneCount > 8 ? 8 : 14
  const dur = clip.durationS || Math.max(...tracks.map((x) => x.t1), 1)

  const seek = (to: number) => {
    const v = video.current
    if (!v) return
    const go = () => {
      v.currentTime = to
      setT(to)
      armed.current = true
      setHeld(false)
      v.play()?.catch(() => {})
    }
    if (v.readyState >= 1) go()
    else v.addEventListener('loadedmetadata', go, { once: true })
  }
  const seekRef = useRef(seek)
  useEffect(() => {
    seekRef.current = seek
  })

  // Open at the selected track's start.
  useEffect(() => {
    seekRef.current(selected.t0)
  }, [selected.id, selected.t0])

  // Follow the playhead: per presented frame where supported, timeupdate otherwise and after seeks.
  useEffect(() => {
    const v = video.current
    if (!v) return
    const at = (time: number) => {
      setT(time)
      if (armed.current && !v.paused && time >= end.current + HOLD_S) {
        armed.current = false
        v.pause()
        setHeld(true)
      }
    }
    const tick = () => at(v.currentTime)
    // A seek back into the track re-arms the stop; pressing play after the stop resumes normally.
    const seeked = () => {
      if (v.currentTime < end.current) armed.current = true
      at(v.currentTime)
    }
    const played = () => setHeld(false)
    v.addEventListener('timeupdate', tick)
    v.addEventListener('seeked', seeked)
    v.addEventListener('play', played)
    let handle = 0
    const rvfc = 'requestVideoFrameCallback' in v
    if (rvfc) {
      const frame = (_: number, meta: VideoFrameCallbackMetadata) => {
        at(meta.mediaTime)
        handle = v.requestVideoFrameCallback(frame)
      }
      handle = v.requestVideoFrameCallback(frame)
    }
    return () => {
      v.removeEventListener('timeupdate', tick)
      v.removeEventListener('seeked', seeked)
      v.removeEventListener('play', played)
      if (rvfc) v.cancelVideoFrameCallback(handle)
    }
  }, [clip.id])

  return (
    <div>
      <div className="relative w-full overflow-hidden rounded-md border border-line-soft bg-black" style={{ aspectRatio: `${clip.width || 16} / ${clip.height || 9}` }}>
        <video
          ref={video}
          key={clip.id}
          src={mediaUrl(clip.src)}
          preload="metadata"
          controls
          muted
          playsInline
          onError={() => setBroken(true)}
          className="absolute inset-0 block h-full w-full"
          aria-label={`${clip.cameraLabel}, ${V.track(numbers.get(selected.id) ?? 0)}`}
        />
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {tracks.map((tr) => {
            const on = tr.id === selected.id
            // While stopped just past its end, the selected track keeps its last box.
            const time = on && (held || (shownT > tr.t1 && shownT <= tr.t1 + HOLD_S)) ? Math.min(shownT, tr.t1) : shownT
            const raw = boxAt(tr, time)
            const b = raw && clampBox(raw)
            if (!b) return null
            const labelInside = b[1] < 0.06
            return (
              <div
                key={tr.id}
                className={`absolute ${on ? 'border-2 border-gold shadow-[0_0_0_1px_rgba(0,0,0,0.6)]' : 'border border-white/55'}`}
                style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }}
              >
                {on && (
                  <span
                    className={`absolute left-[-2px] bg-solid px-1.5 py-0.5 text-[12px] leading-none font-semibold whitespace-nowrap text-white ${labelInside ? 'top-[-2px] rounded-br' : '-top-[22px] rounded-t'}`}
                  >
                    {V.track(numbers.get(tr.id) ?? 0)} · {pct(tr.conf)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {broken && <p className="absolute inset-x-0 bottom-0 m-0 bg-ink/85 px-3 py-2 text-[13px] text-dim">{V.noVideo}</p>}
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-baseline justify-between text-[12px] text-faint">
          <span>{V.timeline}</span>
          <span className="num">
            {mmss(shownT)} / {mmss(dur)}
          </span>
        </div>
        <div className="relative rounded border border-line-soft bg-deck" style={{ height: laneCount * laneH + 8 }}>
          {tracks.map((tr) => {
            const on = tr.id === selected.id
            const n = numbers.get(tr.id) ?? 0
            return (
              <button
                key={tr.id}
                type="button"
                title={`${V.track(n)}, ${mmss(tr.t0)}–${mmss(tr.t1)}`}
                aria-label={`${V.track(n)}, ${mmss(tr.t0)}–${mmss(tr.t1)}`}
                aria-pressed={on}
                onClick={() => {
                  onSelect(tr.id)
                  seek(tr.t0)
                }}
                className={`absolute rounded-sm p-0 ${on ? 'bg-gold' : 'bg-dim/45 hover:bg-dim'}`}
                style={{ left: `${(tr.t0 / dur) * 100}%`, width: `max(4px, ${((tr.t1 - tr.t0) / dur) * 100}%)`, top: 4 + (laneOf.get(tr.id) ?? 0) * laneH, height: laneH - 4 }}
              />
            )
          })}
          <span className="pointer-events-none absolute inset-y-0 w-px bg-text/80" style={{ left: `${Math.min(100, (shownT / dur) * 100)}%` }} aria-hidden="true" />
        </div>
        <p className="mt-1 mb-0 text-[12px] text-faint">{V.timelineHint}</p>
      </div>
    </div>
  )
}

function FaceMatches({ index, faces, track, numbers, clips, onSelect }: { index: VideoIndex; faces: FacesFile | null; track: VideoTrack; numbers: Map<string, number>; clips: Map<string, VideoClip>; onSelect: (id: string) => void }) {
  const byId = useMemo(() => new Map(index.tracks.map((t) => [t.id, t])), [index])
  const matches = similarFaces(faces, index, track.id)
  return (
    <section aria-labelledby="faces-h" className="mt-5 rounded-md border border-line-soft bg-panel/60 p-4">
      <h3 id="faces-h" className="text-[17px]">
        {V.facesTitle}
      </h3>
      <p className="mt-1 mb-3 text-[13px] text-gold">{V.faceNote}</p>
      {matches.length === 0 ? (
        <p className="m-0 text-dim">{V.noMatches}</p>
      ) : (
        <ol className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
          {matches.map((m) => {
            const tr = byId.get(m.trackId)!
            const clip = clips.get(tr.clipId)
            // Same camera from the clips themselves: two clips can come from one camera.
            const own = clips.get(track.clipId)
            const sameCamera = clip && own ? clip.cameraId === own.cameraId : undefined
            return (
              <li key={m.trackId} className="min-w-0">
                <button type="button" onClick={() => onSelect(m.trackId)} className="flex w-full items-center gap-3 rounded-md border border-line-soft bg-deck p-2 text-left hover:border-line">
                  <Thumb track={tr} className="h-12 w-12 shrink-0 rounded" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span className="font-medium">{V.track(numbers.get(tr.id) ?? 0)}</span>
                      {sameCamera !== undefined && (
                        <span className={`rounded border px-1.5 text-[11px] ${sameCamera ? 'border-line text-dim' : 'border-src-kamera/50 text-src-kamera'}`}>{sameCamera ? V.sameCamera : V.otherCamera}</span>
                      )}
                    </span>
                    <span className="block truncate text-[12px] text-dim">
                      {clip?.cameraLabel} · {clip ? formatClipTime(clipTime(clip, tr.t0)) : ''}
                    </span>
                  </span>
                  <span className="num text-right">
                    <span className="block font-cond text-[20px] leading-none font-semibold text-gold">{pct(m.score)}</span>
                    <span className="text-[11px] text-faint">{V.similarity}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {faces && <p className="mt-3 mb-0 text-[12px] text-faint">{V.threshold(String(Math.round(faces.threshold * 100)), faces.model)}</p>}
    </section>
  )
}

function SourcesDialog({ clips, onClose }: { clips: VideoClip[]; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="src-h" className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-lg border border-line bg-panel p-5 shadow-2xl">
        <h2 id="src-h" className="text-xl">
          {V.sourcesTitle}
        </h2>
        <p className="mt-1 text-sm text-dim">{V.sourcesLead}</p>
        <ul className="m-0 mt-3 list-none space-y-3 p-0 text-sm">
          {sourcesOf(clips).map((s) => (
            <li key={`${s.sourceUrl}|${s.author}`} className="rounded border border-line-soft p-3">
              <div>
                <span className="text-dim">{V.author}: </span>
                {s.author}
              </div>
              <div>
                <span className="text-dim">{V.licence}: </span>
                {s.licence}
              </div>
              {/^https?:\/\//.test(s.sourceUrl) ? (
                <a href={s.sourceUrl} rel="noopener noreferrer" target="_blank" className="break-all">
                  {s.sourceUrl}
                </a>
              ) : (
                <div className="break-all text-faint">{s.sourceUrl}</div>
              )}
              <div className="mt-1 text-[12px] text-faint">
                {V.clips}: {s.clips.join(', ')}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end">
          <button ref={closeBtn} type="button" className="btn" onClick={onClose}>
            {uz.common.close}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function CameraLink({ cameraId }: { cameraId: string }) {
  // Full-scale camera ids do not exist in the small bundle: link only when the object is there.
  const cam = useQuery(`object:${cameraId}`, (c) => c.object(cameraId))
  if (cam.status !== 'ready' || !cam.data) return null
  return (
    <Link to={objectRoute('camera', cameraId)} className="text-[13px]">
      {V.cameraCard}
    </Link>
  )
}

export function VideoSearch() {
  const role = useSession((s) => s.role)
  const allowed = role === 'tergovchi' || role === 'tahlilchi'
  const data = useQuery('video:index', () => videoSource().index())
  const faces = useQuery('video:faces', () => videoSource().faces())
  const districts = useQuery('districts', (c) => c.districts())
  const [params] = useSearchParams()
  const [filter, setFilter] = useState<VideoFilter>(() => ({ ...NO_FILTER, cameraId: params.get('camera') ?? undefined }))
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('track'))
  // Follow ?track= and ?camera= when they change while the page is open (camera-card links, hash edits).
  const trackParam = params.get('track')
  const cameraParam = params.get('camera')
  const [seenParams, setSeenParams] = useState({ track: trackParam, camera: cameraParam })
  if (seenParams.track !== trackParam || seenParams.camera !== cameraParam) {
    setSeenParams({ track: trackParam, camera: cameraParam })
    if (trackParam !== seenParams.track && trackParam) setSelectedId(trackParam)
    if (cameraParam !== seenParams.camera) setFilter((f) => ({ ...f, cameraId: cameraParam ?? undefined }))
  }
  const [asking, setAsking] = useState(false)
  const [facesFor, setFacesFor] = useState<string | null>(null)
  const [showSources, setShowSources] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(() => globalThis.matchMedia?.('(min-width: 1024px)').matches ?? true)
  const playerRef = useRef<HTMLDivElement>(null)
  // Growing past the phone layout reopens the filters: the summary that toggles them is hidden there.
  useEffect(() => {
    const mq = globalThis.matchMedia?.('(min-width: 1024px)')
    if (!mq) return
    const on = () => mq.matches && setFiltersOpen(true)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const index = data.data
  const numbers = useMemo(() => (index ? trackNumbers(index) : new Map<string, number>()), [index])
  const clips = useMemo(() => new Map((index?.clips ?? []).map((c) => [c.id, c])), [index])
  const results = useMemo(() => (index ? filterTracks(index, filter) : []), [index, filter])
  const selected = index?.tracks.find((t) => t.id === selectedId) ?? null
  const selClip = selected ? clips.get(selected.clipId) : undefined
  const clipTracks = useMemo(() => (index && selClip ? index.tracks.filter((t) => t.clipId === selClip.id) : []), [index, selClip])
  const active =
    Number(Boolean(filter.cameraId)) + Number(Boolean(filter.tumanId)) + Number(filter.from !== undefined || filter.to !== undefined) + Number(filter.upper.length > 0) + Number(filter.lower.length > 0) + Number(filter.faceOnly)
  const districtName = (id: string) => districts.data?.find((d) => d.id === id)?.name ?? id

  const open = (id: string) => {
    setSelectedId(id)
    requestAnimationFrame(() => playerRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }))
  }

  if (!allowed) {
    return (
      <>
        <PageHeader title={V.title} lead={V.lead} />
        <Empty>{V.rolesOnly}</Empty>
      </>
    )
  }

  return (
    <>
      <PageHeader title={V.title} lead={V.lead} />
      <p className="-mt-3 mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md border border-gold/30 bg-gold/5 px-3 py-2 text-[13px] text-dim" role="note">
        <span>{V.info}</span>
        <button type="button" className="p-0 text-[13px] font-medium text-gold underline underline-offset-2" onClick={() => setShowSources(true)}>
          {V.sources}
        </button>
      </p>

      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorState error={data.error} onRetry={data.reload} />}
      {index && index.tracks.length === 0 && <Empty>{V.noData}</Empty>}
      {index && index.tracks.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-0 lg:self-start">
            {/* Folded on phones so the results come first; always open beside them on wide screens. */}
            <details open={filtersOpen} onToggle={(e) => setFiltersOpen(e.currentTarget.open)} className="rounded-md border border-line-soft p-3 lg:border-0 lg:p-0">
              <summary className="cursor-pointer font-medium lg:hidden">
                {V.filters}
                {active > 0 && <span className="num ml-2 text-gold">{active}</span>}
              </summary>
              <div className="mt-4 lg:mt-0">
                <Filters index={index} filter={filter} onChange={setFilter} districtName={districtName} />
              </div>
            </details>
          </aside>
          <div className="min-w-0">
            {selected && selClip && (
              <section ref={playerRef} aria-label={V.track(numbers.get(selected.id) ?? 0)} className="mb-6 scroll-mt-4 rounded-lg border border-line-soft bg-panel/40 p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[20px]">{V.track(numbers.get(selected.id) ?? 0)}</h2>
                    <p className="m-0 text-[13px] text-dim">
                      {selClip.cameraLabel} · {districtName(selClip.tumanId)} · {formatClipTime(clipTime(selClip, selected.t0))}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <CameraLink cameraId={selClip.cameraId} />
                    {selected.hasFace && (
                      <button type="button" className="btn btn-primary" onClick={() => setAsking(true)}>
                        {V.findFaces}
                      </button>
                    )}
                    <button type="button" className="btn" onClick={() => setSelectedId(null)}>
                      {uz.common.close}
                    </button>
                  </div>
                </div>
                <Player clip={selClip} tracks={clipTracks} selected={selected} numbers={numbers} onSelect={setSelectedId} />
                {facesFor === selected.id && <FaceMatches index={index} faces={faces.data ?? null} track={selected} numbers={numbers} clips={clips} onSelect={open} />}
              </section>
            )}

            <div className="mb-3 flex items-baseline justify-between gap-3">
              <p className="num m-0 font-medium whitespace-nowrap" aria-live="polite">
                {V.count(results.length)}
              </p>
              {!selected && <p className="m-0 text-right text-[13px] text-faint">{V.pick}</p>}
            </div>
            {results.length === 0 ? (
              <Empty>{V.empty}</Empty>
            ) : (
              <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((tr) => {
                  const clip = clips.get(tr.clipId)!
                  const on = tr.id === selectedId
                  return (
                    <li key={tr.id}>
                      <button
                        type="button"
                        onClick={() => open(tr.id)}
                        aria-pressed={on}
                        className={`flex h-full w-full overflow-hidden rounded-md border bg-panel/60 p-0 text-left sm:flex-col ${on ? 'border-gold' : 'border-line-soft hover:border-line'}`}
                      >
                        {/* Phones: thumb beside the text, so a screen holds several results. */}
                        <Thumb track={tr} className="h-auto w-24 shrink-0 border-r border-line-soft sm:aspect-[4/3] sm:w-full sm:border-r-0 sm:border-b" />
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="font-medium">{V.track(numbers.get(tr.id) ?? 0)}</span>
                            <span className="num text-[12px] text-dim">
                              {pct(tr.conf)} <span className="text-faint">{V.confidence}</span>
                            </span>
                          </span>
                          <span className="text-[13px] text-dim">{clip.cameraLabel}</span>
                          <span className="num text-[12px] text-faint">{formatClipTime(clipTime(clip, tr.t0))}</span>
                          <AttrChips track={tr} />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {asking && selected && (
        <UnmaskDialog
          title={V.faceTitle}
          fieldLabel={V.faceField(numbers.get(selected.id) ?? 0)}
          onCancel={() => setAsking(false)}
          onConfirm={(purpose) => {
            // The audit entry is written before any match is shown.
            writeAudit('face_search', selected.id, purpose)
            setAsking(false)
            setFacesFor(selected.id)
          }}
        />
      )}
      {showSources && index && <SourcesDialog clips={index.clips} onClose={() => setShowSources(false)} />}
    </>
  )
}
