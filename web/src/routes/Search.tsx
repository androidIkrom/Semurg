import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ObjectType, SearchHit } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { searchPlan } from '../lib/normalize'
import { objectRoute, searchRoute } from '../lib/routes'
import { writeAudit } from '../state/store'
import { SourceBadge, TypeBadge } from '../components/Badges'
import { TypeIcon } from '../components/TypeIcon'
import { Empty, ErrorState, Loading, PageHeader } from '../components/States'

const TYPE_ORDER: ObjectType[] = ['person', 'vehicle', 'phone', 'card', 'case', 'complaint', 'address', 'mahalla', 'camera', 'organization', 'event']
const EXAMPLES = ['Şerzod', 'Sherzod', 'Шерзод', '01 A 123 BC', '+998 90 123']

function matchedTerm(hit: SearchHit, q: string): string | undefined {
  return hit.terms.find((t) => t.startsWith(q)) ?? hit.terms.find((t) => t.includes(q))
}

function HitRow({ hit, q }: { hit: SearchHit; q: string }) {
  // Show which spelling matched, but never a digit term: it could reveal a masked number.
  const term = /^\d+$/.test(q) ? undefined : matchedTerm(hit, q)
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-line-soft px-1 py-3 last:border-0">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-line bg-deck">
        <TypeIcon type={hit.type} />
      </span>
      <div className="min-w-48 flex-1">
        <Link to={objectRoute(hit.type, hit.id)} className="text-[16px] font-medium text-text">
          {hit.label}
        </Link>
        {hit.subtitle && <div className="text-sm text-dim">{hit.subtitle}</div>}
        {term && (
          <div className="mt-0.5 text-[12px] text-faint">
            {uz.search.matchedAs}: <span className="num text-dim">{term}</span>
          </div>
        )}
      </div>
      <div className="ml-11 flex max-w-full flex-wrap gap-1 md:ml-0 md:max-w-[50%] md:justify-end">
        {hit.sources.map((s) => (
          <SourceBadge key={s} source={s} />
        ))}
      </div>
    </li>
  )
}

export function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const type = params.get('type') as ObjectType | null
  const plan = searchPlan(q)
  const result = useQuery(`search:${q}`, (c) => c.search(q))
  const audited = useRef('')

  useEffect(() => {
    if (plan.kind !== 'short' && audited.current !== q) {
      audited.current = q
      writeAudit('search', q)
    }
  }, [q, plan.kind])

  const hits = result.status === 'ready' ? result.data : []
  const groups = TYPE_ORDER.map((t) => ({ type: t, hits: hits.filter((h) => h.type === t) })).filter((g) => g.hits.length > 0)
  const visible = type ? groups.filter((g) => g.type === type) : groups
  const setType = (t: ObjectType | null) => {
    const next = new URLSearchParams(params)
    if (t) next.set('type', t)
    else next.delete('type')
    setParams(next, { replace: true })
  }

  return (
    <>
      <PageHeader title={uz.search.title} lead={uz.search.lead} />
      {plan.kind === 'short' ? (
        <div className="max-w-2xl">
          {q && <p className="text-dim">{plan.reason === 'digits' ? uz.search.minDigits : uz.search.tooShort}</p>}
          <p className="mb-2 text-sm text-dim">{uz.search.examples}:</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <Link key={ex} to={searchRoute(ex)} className="btn text-sm no-underline">
                {ex}
              </Link>
            ))}
          </div>
        </div>
      ) : result.status === 'loading' ? (
        <Loading />
      ) : result.status === 'error' ? (
        <ErrorState error={result.error} onRetry={result.reload} />
      ) : hits.length === 0 ? (
        <Empty>
          {uz.search.none}
          {plan.kind === 'digits' && plan.cardHint && <span className="mt-1 block text-sm">{uz.search.cardHint}</span>}
        </Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[13rem_1fr]">
          <div>
            <p className="mt-0 mb-2 text-sm text-dim">
              <span className="block font-cond text-[22px] font-semibold text-text">{uz.search.results(hits.length)}</span>
              {uz.search.resultsFor(q)}
            </p>
            <div role="group" aria-label={uz.search.filterType} className="flex flex-wrap gap-1 xl:flex-col">
              <button type="button" aria-pressed={!type} className={`rounded-md px-2.5 py-1 text-left text-sm ${!type ? 'bg-raised text-text' : 'text-dim hover:text-text'}`} onClick={() => setType(null)}>
                {uz.common.all} <span className="num text-faint">{hits.length}</span>
              </button>
              {groups.map((g) => (
                <button
                  key={g.type}
                  type="button"
                  aria-pressed={type === g.type}
                  className={`rounded-md px-2.5 py-1 text-left text-sm ${type === g.type ? 'bg-raised text-text' : 'text-dim hover:text-text'}`}
                  onClick={() => setType(g.type)}
                >
                  {uz.types[g.type].many} <span className="num text-faint">{g.hits.length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            {visible.map((g) => (
              <section key={g.type} aria-labelledby={`grp-${g.type}`}>
                <h2 id={`grp-${g.type}`} className="mb-1 flex items-center gap-2 text-lg">
                  <TypeBadge type={g.type} withLabel={false} />
                  {uz.types[g.type].many}
                  <span className="num font-sans text-sm font-normal text-faint">{g.hits.length}</span>
                </h2>
                <ul className="m-0 list-none rounded-md border border-line-soft bg-panel/60 p-0 px-3">
                  {g.hits.map((h) => (
                    <HitRow key={h.id} hit={h} q={plan.q} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
