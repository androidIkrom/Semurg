import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { CaseSummary } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDate, formatSoum } from '../lib/format'
import { normalize } from '../lib/normalize'
import { caseRoute } from '../lib/routes'
import { crimeLabel } from '../lib/labels'
import { Empty, ErrorState, Loading, PageHeader } from '../components/States'

const PAGE = 100
const STATUSES = ['open', 'suspended', 'court', 'closed'] as const

export function Cases() {
  const [params, setParams] = useSearchParams()
  const region = params.get('hudud') ?? ''
  const crime = params.get('tur') ?? ''
  const status = params.get('holat') ?? ''
  const linkedOnly = params.get('boglik') === '1'
  const [find, setFind] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const list = useQuery(`cases:${region}`, (c) => (region ? c.casesRegion(region) : c.cases()))
  const regions = useQuery('regions', (c) => c.regions())
  const districts = useQuery('districts', (c) => c.districts())
  const manifest = useQuery('manifest', (c) => c.manifest())

  const districtName = useMemo(() => new Map((districts.data ?? []).map((d) => [d.id, d.name])), [districts.data])
  const crimeLabels = useMemo(() => new Map((manifest.data?.crimeTypes ?? []).map((c) => [c.id, c.label])), [manifest.data])

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
    setLimit(PAGE)
  }

  const rows = useMemo(() => {
    const all = list.data ?? []
    const q = normalize(find)
    return all
      .filter((c) => !crime || c.crimeType === crime)
      .filter((c) => !status || c.status === status)
      .filter((c) => !linkedOnly || c.linkedCaseIds.length > 0)
      .filter((c) => !q || normalize(c.number).includes(q) || normalize(c.investigator).includes(q))
      .sort((a, b) => b.linkedCaseIds.length - a.linkedCaseIds.length || b.openedAt.localeCompare(a.openedAt))
  }, [list.data, crime, status, linkedOnly, find])

  return (
    <>
      <PageHeader title={uz.cases.title} lead={uz.cases.lead} />
      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()} aria-label={uz.cases.title}>
        <label className="text-sm">
          <span className="mb-1 block text-dim">{uz.cases.region}</span>
          <select className="field w-56" value={region} onChange={(e) => set('hudud', e.target.value)}>
            <option value="">{uz.cases.regionAll}</option>
            {(regions.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-dim">{uz.cases.crimeType}</span>
          <select className="field w-52" value={crime} onChange={(e) => set('tur', e.target.value)}>
            <option value="">{uz.common.all}</option>
            {(manifest.data?.crimeTypes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-dim">{uz.cases.status}</span>
          <select className="field w-44" value={status} onChange={(e) => set('holat', e.target.value)}>
            <option value="">{uz.common.all}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {uz.cases.statuses[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-dim">{uz.cases.find}</span>
          <input className="field w-52" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={linkedOnly} onChange={(e) => set('boglik', e.target.checked ? '1' : '')} className="accent-[var(--color-gold)]" />
          {uz.cases.linkedOnly}
        </label>
      </form>
      {!region && <p className="mt-0 mb-3 text-sm text-faint">{uz.cases.recentNote}</p>}

      {list.status === 'loading' ? (
        <Loading />
      ) : list.status === 'error' ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : rows.length === 0 ? (
        <Empty>{uz.cases.none}</Empty>
      ) : (
        <>
          <p className="mt-0 mb-2 text-sm text-dim">{uz.cases.shown(Math.min(limit, rows.length), rows.length)}</p>
          <div className="overflow-x-auto rounded-md border border-line-soft">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-deck text-left text-dim">
                <tr>
                  {Object.values(uz.cases.cols).map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((c) => (
                  <CaseRow key={c.id} c={c} district={districtName.get(c.districtId) ?? c.districtId} crime={crimeLabel(crimeLabels, c.crimeType)} />
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > limit && (
            <button type="button" className="btn mt-3" onClick={() => setLimit((l) => l + PAGE)}>
              {uz.cases.more}
            </button>
          )}
        </>
      )}
    </>
  )
}

function CaseRow({ c, district, crime }: { c: CaseSummary; district: string; crime: string }) {
  return (
    <tr className="border-t border-line-soft hover:bg-panel">
      <td className="px-3 py-2 whitespace-nowrap">
        <Link to={caseRoute(c.id)} className="num font-medium text-text">
          {c.number}
        </Link>
      </td>
      <td className="px-3 py-2">{crime}</td>
      <td className="px-3 py-2">{district}</td>
      <td className="num px-3 py-2 whitespace-nowrap text-dim">{formatDate(c.openedAt)}</td>
      <td className="px-3 py-2 whitespace-nowrap">{uz.cases.statuses[c.status]}</td>
      <td className="px-3 py-2 whitespace-nowrap text-dim">{c.investigator}</td>
      <td className="num px-3 py-2 text-right">{c.persons}</td>
      <td className="num px-3 py-2 text-right whitespace-nowrap">{c.damageSoum ? formatSoum(c.damageSoum) : '–'}</td>
      <td className="px-3 py-2">
        {c.linkedCaseIds.length > 0 ? (
          <span className="num inline-flex items-center gap-1.5 rounded-[4px] border border-gold/50 px-1.5 text-[12px] text-gold">{c.linkedCaseIds.length}</span>
        ) : (
          <span className="text-faint">–</span>
        )}
      </td>
    </tr>
  )
}
