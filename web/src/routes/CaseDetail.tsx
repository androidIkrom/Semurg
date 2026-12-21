import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CaseSummary, OntologyObject } from '../types/contract'
import type { DataClient } from '../data/client'
import { uz } from '../i18n/uz'
import { useClient, useQuery } from '../data/hooks'
import { formatDate, formatDateTime, formatSoum } from '../lib/format'
import { crimeLabel } from '../lib/labels'
import { linkLabel } from '../lib/links'
import { caseRoute, objectRoute, typeOfId } from '../lib/routes'
import { addToGraph, mergeCases, useSession } from '../state/store'
import { TypeIcon } from '../components/TypeIcon'
import { Empty, ErrorState, Loading } from '../components/States'
import type { ObjectType } from '../types/contract'

/** Region code of a case id such as "case:TK-2026-00123"; scenario ids ("case:A1") have none. */
function regionOfCase(id: string): string | null {
  const m = /^case:([A-Z]{2})-\d{4}-/.exec(id)
  return m ? m[1]! : null
}

async function loadCase(c: DataClient, id: string): Promise<{ found: CaseSummary | null; known: Map<string, CaseSummary> }> {
  const index = await c.cases()
  const known = new Map(index.map((x) => [x.id, x]))
  let found = known.get(id) ?? null
  if (!found) {
    const region = regionOfCase(id)
    if (region) {
      for (const x of await c.casesRegion(region)) known.set(x.id, x)
      found = known.get(id) ?? null
    }
  }
  if (found) {
    // Linked cases from other regions, so their numbers can be shown.
    const missing = found.linkedCaseIds.filter((l) => !known.has(l))
    const regions = new Set(missing.map(regionOfCase).filter((r): r is string => r !== null))
    for (const r of regions) for (const x of await c.casesRegion(r)) known.set(x.id, x)
  }
  return { found, known }
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-dim">{label}</dt>
      <dd className="m-0 mt-0.5">{children}</dd>
    </div>
  )
}

export function CaseDetail() {
  const { id: raw = '' } = useParams()
  const id = decodeURIComponent(raw)
  const navigate = useNavigate()
  const client = useClient()
  const data = useQuery(`case:${id}`, (c) => loadCase(c, id))
  const links = useQuery(`links:${id}`, (c) => c.links(id))
  const districts = useQuery('districts', (c) => c.districts())
  const manifest = useQuery('manifest', (c) => c.manifest())
  const merges = useSession((s) => s.merges)
  const c = data.data?.found ?? null
  const viaIds = useMemo(() => [...new Set(c?.linkEvidence.flatMap((e) => e.via) ?? [])], [c])
  const via = useQuery(`via:${viaIds.join(',')}`, (cl) => cl.objects(viaIds))
  const [deselected, setDeselected] = useState<string[]>([])

  if (data.status === 'loading') return <Loading />
  if (data.status === 'error') return <ErrorState error={data.error} onRetry={data.reload} />
  if (!c) {
    return (
      <>
        <p className="text-dim">{uz.cases.notFound(id)}</p>
        <Link to="/ishlar" className="btn">
          {uz.cases.title}
        </Link>
      </>
    )
  }

  const known = data.data.known
  const viaLabel = new Map<string, OntologyObject>((via.data ?? []).map((o) => [o.id, o]))
  const districtName = new Map((districts.data ?? []).map((d) => [d.id, d.name]))
  const crimeLabels = new Map((manifest.data?.crimeTypes ?? []).map((x) => [x.id, x.label]))
  const merge = merges.find((m) => m.caseIds.includes(c.id))
  const selected = c.linkedCaseIds.filter((l) => !deselected.includes(l))
  const people = (links.data ?? []).filter((l) => l.toType === 'person')

  // The group: this case, the selected linked cases, the shared evidence and everyone in those cases.
  const openGraph = async () => {
    const others = await Promise.all(selected.map((id) => client.links(id)))
    const persons = [...people, ...others.flat()].filter((l) => l.toType === 'person').map((l) => l.to)
    addToGraph([c.id, ...selected, ...viaIds, ...new Set(persons)])
    navigate('/graf')
  }

  return (
    <article>
      <header className="mb-6 border-b border-line-soft pb-5">
        <Link to="/ishlar" className="text-sm text-dim">
          {uz.cases.title}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="num text-[34px] leading-tight">{c.number}</h1>
            <p className="mt-0.5 mb-0 text-dim">
              {crimeLabel(crimeLabels, c.crimeType)}, {districtName.get(c.districtId) ?? c.districtId}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to={objectRoute('case', c.id)} className="btn no-underline">
              {uz.cases.objectCard}
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => void openGraph()}>
              {uz.cases.toGraph}
            </button>
          </div>
        </div>
        <dl className="m-0 mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Fact label={uz.cases.article}>{c.article}</Fact>
          <Fact label={uz.cases.cols.opened}>{formatDateTime(c.openedAt)}</Fact>
          <Fact label={uz.cases.cols.status}>{uz.cases.statuses[c.status]}</Fact>
          <Fact label={uz.cases.cols.investigator}>{c.investigator}</Fact>
          <Fact label={uz.cases.cols.persons}>{c.persons}</Fact>
          <Fact label={uz.cases.damage}>{c.damageSoum ? formatSoum(c.damageSoum) : '–'}</Fact>
        </dl>
      </header>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="sugg">
          <h2 id="sugg" className="text-xl">
            {uz.cases.suggestions}
            <span className="num ml-2 font-sans text-sm font-normal text-faint">{c.linkedCaseIds.length}</span>
          </h2>
          {merge ? (
            <div className="mt-3 rounded-md border border-gold/50 bg-gold/10 p-4">
              <h3 className="text-lg text-gold">{uz.cases.merged}</h3>
              <p className="mt-1 mb-2 text-sm">{uz.cases.mergedLead(merge.caseIds.length)}</p>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {merge.caseIds.map((m) => (
                  <li key={m}>
                    <Link to={caseRoute(m)} className="num">
                      {known.get(m)?.number ?? m.slice(5)}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-2 mb-0 text-[12px] text-faint">{formatDateTime(merge.at)}</p>
            </div>
          ) : (
            <p className="mt-1 text-sm text-dim">{c.linkEvidence.length ? uz.cases.suggestionsLead : uz.cases.suggestionsNone}</p>
          )}
          <ul className="m-0 mt-3 list-none space-y-3 p-0">
            {c.linkEvidence.map((e) => {
              const other = known.get(e.caseId)
              const on = selected.includes(e.caseId)
              return (
                <li key={e.caseId} className={`rounded-md border p-4 ${on && !merge ? 'border-line bg-panel' : 'border-line-soft bg-panel/50'}`}>
                  <div className="flex flex-wrap items-start gap-3">
                    {!merge && (
                      <input
                        type="checkbox"
                        checked={on}
                        aria-label={uz.cases.select(other?.number ?? e.caseId)}
                        onChange={() => setDeselected((d) => (on ? [...d, e.caseId] : d.filter((x) => x !== e.caseId)))}
                        className="mt-1.5 accent-[var(--color-gold)]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <Link to={caseRoute(e.caseId)} className="num text-[17px] font-medium text-text">
                        {other?.number ?? e.caseId.slice(5)}
                      </Link>
                      {other && (
                        <span className="ml-2 text-sm text-dim">
                          {districtName.get(other.districtId) ?? other.districtId}, {other.investigator}, {formatDate(other.openedAt)}
                        </span>
                      )}
                      <p className="mt-1 mb-2">{e.reason}</p>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-faint">{uz.cases.via}:</span>
                        {e.via.map((v) => {
                          const o = viaLabel.get(v)
                          const t = (o?.type ?? typeOfId(v)) as ObjectType
                          return (
                            <Link key={v} to={objectRoute(t, v)} className="inline-flex items-center gap-1.5 rounded-[4px] border border-line px-2 py-0.5 text-text no-underline hover:border-dim">
                              <TypeIcon type={t} size={14} className="text-dim" />
                              {o?.label ?? v.slice(v.indexOf(':') + 1)}
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {!merge && c.linkedCaseIds.length > 0 && (
            <button type="button" className="btn btn-primary mt-4" disabled={selected.length === 0} onClick={() => mergeCases([c.id, ...selected])}>
              {uz.cases.merge(selected.length + 1)}
            </button>
          )}
        </section>

        <section aria-labelledby="ppl">
          <h2 id="ppl" className="text-xl">
            {uz.cases.participants}
          </h2>
          {links.status === 'loading' ? (
            <Loading />
          ) : people.length === 0 ? (
            <Empty>{uz.object.linksNone}</Empty>
          ) : (
            <ul className="m-0 mt-3 list-none p-0">
              {people.map((l) => (
                <li key={l.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-raised">
                  <TypeIcon type="person" className="text-dim" />
                  <Link to={objectRoute('person', l.to)} className="flex-1 text-text">
                    {l.toLabel}
                  </Link>
                  <span className="text-[13px] text-faint">{linkLabel({ type: l.type, dir: 'out' })}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  )
}
