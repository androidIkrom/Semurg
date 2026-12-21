import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Link as OLink, OntologyObject, Property, Provenance, TimelineEvent } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDate, formatDateTime } from '../lib/format'
import { objectRoute, timelineRoute } from '../lib/routes'
import { addToGraph, useSession, writeAudit } from '../state/store'
import { ScoreBar, SourceBadge, SourceStrip, TypeBadge } from '../components/Badges'
import { sourceColor } from '../lib/colors'
import { linkLabel } from '../lib/links'
import { MaskedValue } from '../components/MaskedValue'
import { TypeIcon } from '../components/TypeIcon'
import { Empty, ErrorState, Loading, NotFound } from '../components/States'
import { VideoRecords } from '../components/VideoRecords'

/** One property, with the provenance rail: one colour segment per source that supplied it. */
function PropertyRow({ objectId, prop }: { objectId: string; prop: Property }) {
  const [shown, setShown] = useState(false)
  // A sensitive value's raw spellings would leak it: show them only after an audited reveal.
  const showRaw = !prop.sensitive || shown
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-1 border-b border-line-soft py-3 last:border-0 sm:grid-cols-[10rem_1fr]">
      <dt className="text-sm text-dim">{prop.label}</dt>
      <dd className="m-0 flex min-w-0 gap-3">
        <span className="flex w-[3px] shrink-0 flex-col gap-[2px]" aria-hidden="true">
          {prop.provenance.map((p, i) => (
            <span key={i} className="min-h-2 flex-1 rounded-full" style={{ background: sourceColor(p.source) }} />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-[16px]">
            <MaskedValue objectId={objectId} prop={prop} shown={shown} setShown={setShown} />
          </span>
          <ul className="m-0 mt-1.5 list-none space-y-1 p-0" aria-label={uz.object.provenance}>
            {prop.provenance.map((p, i) => (
              <ProvenanceLine key={i} p={p} showRaw={showRaw} />
            ))}
          </ul>
        </span>
      </dd>
    </div>
  )
}

function ProvenanceLine({ p, showRaw }: { p: Provenance; showRaw: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-faint">
      <SourceBadge source={p.source} />
      {p.rawValue && showRaw && (
        <span>
          {uz.object.rawSpelling}: <span className="text-dim">«{p.rawValue}»</span>
        </span>
      )}
      <span className="num">
        {p.field ? `${p.field} · ` : ''}
        {p.recordId}
      </span>
    </li>
  )
}

function MergedFrom({ records, sensitive }: { records: Provenance[]; sensitive: boolean }) {
  return (
    <section aria-labelledby="merged" className="mt-6 rounded-md border border-line-soft bg-panel/60 p-4">
      <h2 id="merged" className="text-lg">
        {uz.object.mergedFrom}
      </h2>
      <p className="mt-1 mb-3 text-sm text-dim">{uz.object.mergedLead(records.length)}</p>
      <ol className="m-0 list-none space-y-2 p-0">
        {records.map((r, i) => (
          <li key={i} className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 text-sm">
            <SourceBadge source={r.source} />
            <span>
              {r.rawValue && !sensitive ? <span className="text-text">«{r.rawValue}»</span> : null}
              <span className="num ml-2 text-faint">{r.recordId}</span>
              {r.seenAt && <span className="ml-2 text-faint">{formatDate(r.seenAt)}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function LinkGroups({ links }: { links: OLink[] }) {
  if (links.length === 0) return <Empty>{uz.object.linksNone}</Empty>
  const groups = new Map<string, OLink[]>()
  for (const l of links) groups.set(`${l.type}/${l.dir}`, [...(groups.get(`${l.type}/${l.dir}`) ?? []), l])
  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([key, list]) => (
        <section key={key} aria-label={linkLabel(list[0]!)}>
          <h3 className="mb-1 flex items-baseline justify-between font-sans text-sm font-medium text-dim">
            {linkLabel(list[0]!)}
            <span className="num text-faint">{list.length}</span>
          </h3>
          <ul className="m-0 list-none p-0">
            {list.map((l) => (
              <li key={l.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-raised">
                <TypeIcon type={l.toType} className="shrink-0 text-dim" />
                <Link to={objectRoute(l.toType, l.to)} className="min-w-0 flex-1 truncate text-text">
                  {l.toLabel}
                </Link>
                {l.weight > 1 && <span className="num shrink-0 text-[12px] text-faint">{uz.object.weight(l.weight)}</span>}
                <span className="flex shrink-0 gap-1">
                  {[...new Set(l.provenance.map((p) => p.source))].map((s) => (
                    <SourceBadge key={s} source={s} compact />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function MiniTimeline({ events, obj }: { events: TimelineEvent[]; obj: OntologyObject }) {
  const latest = [...events].reverse().slice(0, 6)
  return (
    <section aria-labelledby="mini-tl" className="mt-6">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 id="mini-tl" className="text-lg">
          {uz.object.timeline}
        </h2>
        {events.length > 0 && (
          <Link to={timelineRoute(obj.type, obj.id)} className="text-sm text-dim">
            {uz.object.timelineAll}
          </Link>
        )}
      </div>
      {latest.length === 0 ? (
        <Empty>{uz.object.timelineNone}</Empty>
      ) : (
        <ol className="m-0 list-none border-l border-line p-0 pl-4">
          {latest.map((e) => (
            <li key={e.id} className="relative pb-3">
              <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-ink" style={{ background: sourceColor(e.source) }} aria-hidden="true" />
              <div className="num text-[12px] text-faint">{formatDateTime(e.at)}</div>
              <div className="text-sm">{e.title}</div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function ObjectCard() {
  const { id: rawId = '' } = useParams()
  const id = decodeURIComponent(rawId)
  const obj = useQuery(`object:${id}`, (c) => c.object(id))
  const links = useQuery(`links:${id}`, (c) => c.links(id))
  const events = useQuery(`events:${id}`, (c) => c.events(id))
  const inGraph = useSession((s) => s.graph.includes(id))
  const canVideo = useSession((s) => s.role === 'tergovchi' || s.role === 'tahlilchi')
  const viewed = useRef('')

  useEffect(() => {
    if (obj.status === 'ready' && obj.data && viewed.current !== id) {
      viewed.current = id
      writeAudit('view', id)
    }
  }, [obj.status, obj.data, id])

  if (obj.status === 'loading') return <Loading />
  if (obj.status === 'error') return <ErrorState error={obj.error} onRetry={obj.reload} />
  const o = obj.data
  if (!o) return <NotFound id={id} />

  return (
    <article>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-line-soft pb-5">
        <div className="min-w-0">
          <TypeBadge type={o.type} />
          <h1 className="mt-2 text-[34px] leading-tight">{o.label}</h1>
          {o.subtitle && <p className="mt-0.5 mb-0 text-dim">{o.subtitle}</p>}
          <div className="mt-3">
            <SourceStrip sources={o.sources} />
          </div>
        </div>
        <div className="flex flex-col items-end gap-3">
          <div className="flex gap-2">
            {events.status === 'ready' && events.data.length > 0 && (
              <Link to={timelineRoute(o.type, o.id)} className="btn no-underline">
                {uz.object.timelineAll}
              </Link>
            )}
            {events.status === 'ready' && events.data.some((e) => e.geo) && (
              <Link to={`/xarita?object=${encodeURIComponent(o.id)}`} className="btn no-underline">
                {uz.map.showOnMap}
              </Link>
            )}
            {inGraph ? (
              <Link to="/graf" className="btn no-underline">
                {uz.object.inGraph}
              </Link>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => addToGraph([o.id])}>
                {uz.object.addToGraph}
              </button>
            )}
          </div>
          {o.risk && (
            <div className="max-w-xs text-right">
              <div className="flex items-center justify-end gap-2 text-sm text-dim">
                {uz.object.risk} <ScoreBar score={o.risk.score} />
              </div>
              <ul className="m-0 mt-1 list-none p-0 text-[13px] text-faint">
                {o.risk.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <section aria-labelledby="props">
            <h2 id="props" className="text-lg">
              {uz.object.properties}
            </h2>
            <dl className="m-0 mt-2">
              {o.properties.map((p) => (
                <PropertyRow key={p.key} objectId={o.id} prop={p} />
              ))}
            </dl>
          </section>
          {o.mergedFrom && o.mergedFrom.length > 0 && (
            <MergedFrom records={o.mergedFrom} sensitive={o.properties.some((p) => p.sensitive && p.key === 'fullName')} />
          )}
        </div>
        <div>
          <section aria-labelledby="links">
            <h2 id="links" className="mb-3 text-lg">
              {uz.object.links}
              {links.status === 'ready' && <span className="num ml-2 font-sans text-sm font-normal text-faint">{links.data.length}</span>}
            </h2>
            {links.status === 'loading' ? <Loading /> : links.status === 'error' ? <ErrorState error={links.error} onRetry={links.reload} /> : <LinkGroups links={links.data} />}
          </section>
          {events.status === 'ready' && <MiniTimeline events={events.data} obj={o} />}
          {o.type === 'camera' && canVideo && <VideoRecords cameraId={o.id} />}
        </div>
      </div>
    </article>
  )
}
