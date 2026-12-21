import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { clipTime, formatClipTime, trackNumbers, videoSource } from '../lib/video'

const V = uz.video

/** Anonymous video tracks recorded by this camera, linking into the video search. */
export function VideoRecords({ cameraId }: { cameraId: string }) {
  const data = useQuery('video:index', () => videoSource().index())
  if (data.status !== 'ready') return null
  const clips = new Map(data.data.clips.filter((c) => c.cameraId === cameraId).map((c) => [c.id, c]))
  if (clips.size === 0) return null
  const numbers = trackNumbers(data.data)
  const tracks = data.data.tracks.filter((t) => clips.has(t.clipId)).sort((a, b) => clipTime(clips.get(a.clipId)!, a.t0) - clipTime(clips.get(b.clipId)!, b.t0))

  return (
    <section aria-labelledby="video-rec" className="mt-8">
      <h2 id="video-rec" className="mb-1 text-lg">
        {V.records}
        <span className="num ml-2 font-sans text-sm font-normal text-faint">{tracks.length}</span>
      </h2>
      <p className="mt-0 mb-2 text-[13px] text-dim">{V.recordsLead}</p>
      <ul className="m-0 list-none divide-y divide-line-soft rounded-md border border-line-soft p-0 text-sm">
        {tracks.slice(0, 12).map((t) => (
          <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
            <Link to={`/video-qidiruv?track=${encodeURIComponent(t.id)}`}>{V.track(numbers.get(t.id) ?? 0)}</Link>
            <span className="text-[12px] text-dim">
              {[t.attrs.upper && `${V.upperShort}: ${t.attrs.upper}`, t.attrs.lower && `${V.lowerShort}: ${t.attrs.lower}`, t.hasFace && V.face].filter(Boolean).join(' · ')}
            </span>
            <span className="num text-[12px] text-faint">{formatClipTime(clipTime(clips.get(t.clipId)!, t.t0))}</span>
          </li>
        ))}
      </ul>
      <Link to={`/video-qidiruv?camera=${encodeURIComponent(cameraId)}`} className="mt-2 inline-block text-sm">
        {V.openAll}
      </Link>
    </section>
  )
}
