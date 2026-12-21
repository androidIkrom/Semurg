import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { SourceId, TimelineEvent } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDate } from '../lib/format'
import { sourceColor } from '../lib/colors'
import { objectRoute } from '../lib/routes'
import { SourceBadge } from '../components/Badges'
import { ObjectChips } from '../components/ObjectChips'
import { Empty, ErrorState, Loading, NotFound, PageHeader } from '../components/States'

export function Timeline() {
  const { type = '', id: raw = '' } = useParams()
  const id = decodeURIComponent(raw)
  const obj = useQuery(`object:${id}`, (c) => c.object(id))
  const events = useQuery(`events:${id}`, (c) => c.events(id))
  const [off, setOff] = useState<Set<SourceId>>(new Set())

  const counts = useMemo(() => {
    const m = new Map<SourceId, number>()
    for (const e of events.data ?? []) m.set(e.source, (m.get(e.source) ?? 0) + 1)
    return m
  }, [events.data])

  const days = useMemo(() => {
    const list = [...(events.data ?? [])].filter((e) => !off.has(e.source)).reverse()
    const groups: { day: string; items: TimelineEvent[] }[] = []
    for (const e of list) {
      const day = e.at.slice(0, 10)
      const last = groups[groups.length - 1]
      if (last && last.day === day) last.items.push(e)
      else groups.push({ day, items: [e] })
    }
    return groups
  }, [events.data, off])

  const label = obj.data?.label ?? id
  const total = events.data?.length ?? 0
  if (obj.status === 'ready' && obj.data === null) return <NotFound id={id} />

  return (
    <>
      <PageHeader title={uz.timeline.title(label)} lead={uz.timeline.lead}>
        <Link to={objectRoute(type, id)} className="btn no-underline">
          {uz.timeline.toCard}
        </Link>
      </PageHeader>
      {events.status === 'loading' ? (
        <Loading />
      ) : events.status === 'error' ? (
        <ErrorState error={events.error} onRetry={events.reload} />
      ) : total === 0 ? (
        <Empty>{uz.timeline.none}</Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <fieldset className="m-0 border-0 p-0 text-sm">
            <legend className="mb-2 font-medium">{uz.timeline.filter}</legend>
            <p className="mt-0 mb-2 text-dim">{uz.timeline.count(total)}</p>
            {[...counts.entries()].map(([s, n]) => (
              <label key={s} className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  checked={!off.has(s)}
                  onChange={() =>
                    setOff((o) => {
                      const next = new Set(o)
                      if (next.has(s)) next.delete(s)
                      else next.add(s)
                      return next
                    })
                  }
                  className="accent-[var(--color-gold)]"
                />
                <SourceBadge source={s} />
                <span className="num ml-auto text-faint">{n}</span>
              </label>
            ))}
          </fieldset>
          {days.length === 0 ? (
            <Empty>{uz.timeline.noneFiltered}</Empty>
          ) : (
            <ol className="m-0 list-none p-0">
              {days.map((g) => (
                <li key={g.day} className="mb-5">
                  <h2 className="num mb-2 font-sans text-sm font-medium text-dim">{formatDate(g.day)}</h2>
                  <ol className="m-0 list-none border-l border-line p-0 pl-5">
                    {g.items.map((e) => (
                      <li key={e.id} className="relative pb-4">
                        <span className="absolute top-1.5 -left-[26px] size-2.5 rounded-full border-2 border-ink" style={{ background: sourceColor(e.source) }} aria-hidden="true" />
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="num text-[13px] text-faint">{e.at.slice(11, 16)}</span>
                          <span className="font-medium">{e.title}</span>
                          <SourceBadge source={e.source} />
                        </div>
                        {e.detail && <p className="mt-1 mb-0 text-sm text-dim">{e.detail}</p>}
                        {e.related.length > 0 && (
                          <div className="mt-1.5">
                            <ObjectChips ids={e.related} max={6} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  )
}
