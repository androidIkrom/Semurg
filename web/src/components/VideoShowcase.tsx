import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import {
  boxAt,
  clampBox,
  clipTime,
  filterTracks,
  formatClipTime,
  mediaUrl,
  NO_FILTER,
  similarFaces,
  trackNumbers,
  videoSource,
  type FacesFile,
  type VideoFilter,
  type VideoIndex,
  type VideoTrack,
} from '../lib/video'

const S = uz.landing.showcase
const MEDIA = `${import.meta.env.BASE_URL}media/`

// The demo query, as a filter. Everything shown for it is computed from index.json and faces.json.
type ChipId = 'upper' | 'face' | 'tuman' | 'time'
const CHIPS: ChipId[] = ['upper', 'face', 'tuman', 'time']
function filterOf(on: ChipId[]): VideoFilter {
  return {
    ...NO_FILTER,
    upper: on.includes('upper') ? ['qizil'] : [],
    faceOnly: on.includes('face'),
    tumanId: on.includes('tuman') ? 'TK-cilonzor' : undefined,
    from: on.includes('time') ? Date.parse('2026-12-20T14:00:00+05:00') : undefined,
    to: on.includes('time') ? Date.parse('2026-12-20T14:10:00+05:00') : undefined,
  }
}

// The frame under the boxes: clip06 at 2,8 s (web/public/media/video-frame.webp), with Kuzatuv #240 selected.
const FRAME = { clipId: 'clip06', t: 2.8, trackId: 'trk-clip06-11', image: 'video-frame.webp' }

const pct = (x: number) => `${Math.round(x * 100)}%`
const fmtMs = (ms: number) => (ms < 1 ? ms.toFixed(2) : ms.toFixed(1)).replace('.', ',')

function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/** True once the element comes within `margin` of the viewport; true at once without IntersectionObserver. */
function useNearView(ref: React.RefObject<Element | null>, margin = '300px'): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (near || !ref.current) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: margin },
    )
    io.observe(ref.current)
    return () => io.disconnect()
  }, [near, ref, margin])
  return near
}

interface Run {
  tracks: VideoTrack[]
  ms: number
}

function run(index: VideoIndex, on: ChipId[]): Run {
  const t0 = performance.now()
  const tracks = filterTracks(index, filterOf(on))
  return { tracks, ms: performance.now() - t0 }
}

function ScanIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
      <circle cx="12" cy="10" r="2.6" />
      <path d="M7.5 17.5c.9-2.2 2.5-3.4 4.5-3.4s3.6 1.2 4.5 3.4" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

export function VideoShowcase({ onHow }: { onHow: (e: React.MouseEvent) => void }) {
  const root = useRef<HTMLElement>(null)
  const near = useNearView(root)
  // Typing waits until the section is really on screen, not just near it.
  const seen = useNearView(root, '0px 0px -35% 0px')
  const [reduce] = useState(prefersReducedMotion)
  const [typed, setTyped] = useState(() => (reduce ? S.query.length : 0))
  const typingDone = typed >= S.query.length
  const [on, setOn] = useState<ChipId[]>(CHIPS)
  const [data, setData] = useState<{ index: VideoIndex; faces: FacesFile | null; result: Run } | null>(null)

  // Data loads only as the section nears the viewport.
  useEffect(() => {
    if (!near) return
    let alive = true
    Promise.all([videoSource().index(), videoSource().faces()]).then(([index, faces]) => {
      if (alive) setData({ index, faces, result: run(index, CHIPS) })
    })
    return () => {
      alive = false
    }
  }, [near])

  // The query types itself once, when the section is in view.
  useEffect(() => {
    if (!seen || typingDone) return
    const id = setInterval(() => setTyped((n) => Math.min(S.query.length, n + 2)), 32)
    return () => clearInterval(id)
  }, [seen, typingDone])

  const removeChip = (c: ChipId) => {
    const next = on.filter((x) => x !== c)
    setOn(next)
    if (data) setData({ ...data, result: run(data.index, next) })
  }

  const numbers = useMemo(() => (data ? trackNumbers(data.index) : new Map<string, number>()), [data])
  const clips = useMemo(() => new Map((data?.index.clips ?? []).map((c) => [c.id, c])), [data])
  const frameClip = clips.get(FRAME.clipId)
  const frameBoxes = useMemo(() => {
    if (!data) return []
    return data.index.tracks
      .filter((t) => t.clipId === FRAME.clipId)
      .map((t) => ({ t, b: (() => { const raw = boxAt(t, FRAME.t); return raw && clampBox(raw) })() }))
      .filter((x): x is { t: VideoTrack; b: [number, number, number, number] } => Boolean(x.b))
      .sort((a, b) => Number(a.t.id === FRAME.trackId) - Number(b.t.id === FRAME.trackId))
  }, [data])
  const matches = data ? similarFaces(data.faces, data.index, FRAME.trackId, 4) : []
  const byId = useMemo(() => new Map((data?.index.tracks ?? []).map((t) => [t.id, t])), [data])
  const ready = Boolean(data) && typingDone
  const cams = data ? new Set(data.index.clips.map((c) => c.cameraId)).size : 0
  // Two result cards and a link to the rest keep one row, so nothing below moves.
  const shown = data?.result.tracks.slice(0, 2) ?? []
  const anim = !reduce

  return (
    <section ref={root} id="video-qidiruv" tabIndex={-1} aria-labelledby="video-qidiruv-h" className="vs-show relative scroll-mt-16 overflow-hidden border-b border-line-soft py-8 outline-none md:py-10">
      <div className="relative mx-auto max-w-6xl px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="video-qidiruv-h" className="text-[26px] leading-tight md:text-[30px]">
            {S.title}
          </h2>
          <p className="m-0 text-[13px] text-faint">{S.honesty}</p>
        </div>

        {/* The search bar: the query types itself, then turns into removable filters. */}
        <div role="search" aria-label={S.searchLabel} className="vs-bar mt-4 flex h-16 items-center gap-3 rounded-xl border border-gold/45 px-4 md:px-5">
          <span className="shrink-0 text-gold">
            <ScanIcon />
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            {typingDone ? (
              <ul className="vs-chips m-0 flex min-w-0 list-none gap-2 overflow-x-auto p-0" aria-label={S.searchLabel}>
                {on.map((c) => (
                  <li key={c} className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-gold/10 py-1 pr-1 pl-3 text-[14px] text-text">
                      {S.chips[c]}
                      <button type="button" onClick={() => removeChip(c)} aria-label={S.remove(S.chips[c])} className="grid size-6 place-items-center rounded-full p-0 text-dim hover:bg-gold/20 hover:text-text">
                        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                          <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 truncate font-mono text-[15px] text-text md:text-[17px]" aria-label={S.query}>
                {S.query.slice(0, typed)}
                <span className="vs-caret ml-0.5 inline-block h-5 w-[2px] translate-y-1 bg-gold" aria-hidden="true" />
              </p>
            )}
          </div>
          <span className={`num hidden shrink-0 rounded-md bg-solid px-2.5 py-1 text-[14px] font-semibold text-white sm:inline-block ${ready ? '' : 'invisible'}`} aria-hidden={!ready}>
            {ready ? `${data!.result.tracks.length} ta` : '\u00a0'}
          </span>
        </div>

        {/* Live numbers from the files and the filter run; same height before and after loading. */}
        <p className="num mt-2 mb-0 h-5 text-[13px] text-dim" aria-live="polite" data-testid="vs-stats">
          {ready ? S.stats(cams, data!.index.tracks.length, data!.faces?.items.length ?? 0, data!.result.tracks.length, fmtMs(data!.result.ms)) : ''}
        </p>

        <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="relative aspect-video overflow-hidden rounded-lg border border-line bg-black">
              <img src={`${MEDIA}${FRAME.image}`} alt={S.frameAlt} width={1024} height={576} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div className={`pointer-events-none absolute inset-0 ${data ? 'opacity-100' : 'opacity-0'} ${anim ? 'transition-opacity duration-500' : ''}`} aria-hidden="true">
                {frameBoxes.map(({ t, b }) => {
                  const sel = t.id === FRAME.trackId
                  return (
                    <div
                      key={t.id}
                      className={`absolute ${sel ? 'border-2 border-gold shadow-[0_0_0_1px_rgba(0,0,0,.55),0_0_24px_rgba(47,155,255,.35)]' : 'border border-white/45'}`}
                      style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }}
                    >
                      {sel && (
                        <span className={`absolute left-[-2px] bg-solid px-1.5 py-0.5 text-[12px] leading-none font-semibold whitespace-nowrap text-white ${b[1] < 0.06 ? 'top-[-2px] rounded-br' : '-top-[22px] rounded-t'}`}>
                          {uz.video.track(numbers.get(t.id) ?? 0)} · {pct(t.conf)}
                        </span>
                      )}
                    </div>
                  )
                })}
                {anim && ready && <span className="vs-scan absolute inset-x-0 top-0 h-[2px]" />}
              </div>
              {frameClip && (
                <span className="absolute right-2 bottom-2 rounded bg-ink/80 px-2 py-0.5 text-[12px] text-dim">
                  {frameClip.cameraLabel} · {formatClipTime(clipTime(frameClip, FRAME.t))}
                </span>
              )}
            </div>

            {/* Results of the query: real thumbs, staggered in. */}
            <h3 className="sr-only">{S.results}</h3>
            <ol className="m-0 mt-3 grid min-h-[92px] list-none grid-cols-1 gap-2 p-0 sm:grid-cols-3">
              {ready && shown.length === 0 && <li className="self-center text-[14px] text-dim">{S.noResults}</li>}
              {ready &&
                shown.map((t, i) => {
                  const clip = clips.get(t.clipId)
                  return (
                    <li key={t.id} className={anim ? 'vs-in' : ''} style={anim ? { animationDelay: `${i * 90}ms` } : undefined}>
                      <Link to={`/video-qidiruv?track=${encodeURIComponent(t.id)}`} className={`flex h-[92px] gap-2.5 overflow-hidden rounded-md border bg-panel/70 p-1.5 no-underline ${t.id === FRAME.trackId ? 'border-gold/70' : 'border-line-soft hover:border-line'}`}>
                        <img src={t.thumb ? mediaUrl(t.thumb) : ''} alt="" loading="lazy" className="h-full w-[38px] shrink-0 rounded bg-black object-contain" />
                        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                          <span className="text-[14px] font-medium text-text">{uz.video.track(numbers.get(t.id) ?? 0)}</span>
                          <span className="truncate text-[12px] text-dim">{clip?.cameraLabel}</span>
                          <span className="num truncate text-[11px] text-faint">{clip ? formatClipTime(clipTime(clip, t.t0)).replace(/^\d+ \S+ \d{4}, /, '') : ''}</span>
                          <span className="mt-0.5 flex items-center gap-1.5" title={`${pct(t.conf)} ${S.confidence}`}>
                            <span className="h-1 flex-1 overflow-hidden rounded bg-line">
                              <span className="block h-full rounded bg-gold" style={{ width: pct(t.conf) }} />
                            </span>
                            <span className="num text-[11px] text-dim">{pct(t.conf)}</span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              {ready && data!.result.tracks.length > shown.length && (
                <li className={anim ? 'vs-in' : ''} style={anim ? { animationDelay: `${shown.length * 90}ms` } : undefined}>
                  <Link to="/video-qidiruv" className="grid h-[92px] place-items-center rounded-md border border-dashed border-line text-[14px] text-gold">
                    {S.more(data!.result.tracks.length - shown.length)}
                  </Link>
                </li>
              )}
            </ol>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="vs-glass rounded-lg border border-line p-4">
              <h3 className="text-[18px]">{S.facesTitle}</h3>
              <p className="mt-0.5 mb-3 text-[12px] text-faint">{S.facesFor(numbers.get(FRAME.trackId) ?? 240)}</p>
              <ol className="m-0 min-h-[176px] list-none space-y-2 p-0">
                {matches.map((m, i) => {
                  const tr = byId.get(m.trackId)!
                  const other = clips.get(tr.clipId)?.cameraId !== frameClip?.cameraId
                  return (
                    <li key={m.trackId} className={`flex items-center gap-2.5 ${anim ? 'vs-in' : ''}`} style={anim ? { animationDelay: `${300 + i * 90}ms` } : undefined}>
                      <img src={tr.thumb ? mediaUrl(tr.thumb) : ''} alt="" loading="lazy" className="h-10 w-7 shrink-0 rounded bg-black object-contain" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 text-[13px]">
                          <span className="font-medium">{uz.video.track(numbers.get(tr.id) ?? 0)}</span>
                          {other && <span className="rounded border border-src-kamera/50 px-1.5 text-[11px] text-src-kamera">{uz.video.otherCamera}</span>}
                        </span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded bg-line">
                          <span className="block h-full rounded bg-gold/85" style={{ width: pct(m.score) }} />
                        </span>
                      </span>
                      <span className="num w-10 text-right font-cond text-[17px] font-semibold text-gold">{pct(m.score)}</span>
                    </li>
                  )
                })}
              </ol>
              <p className="mt-3 mb-0 flex items-center gap-2 border-t border-line-soft pt-3 text-[13px] text-dim">
                <span className="text-gold">
                  <LockIcon />
                </span>
                {S.lock}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={S.route} className="btn btn-primary px-4 py-2.5 text-[15px] no-underline">
                {S.cta}
              </Link>
              <a href="#xavfsizlik" onClick={onHow} className="btn px-4 py-2.5 text-[15px] no-underline">
                {S.how}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
