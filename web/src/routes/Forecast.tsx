import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { CauseEntry, CrimeType, Forecast as F, MahallaRisk } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDate, formatDecimal, formatNumber } from '../lib/format'
import { RiskPill, ScoreBar } from '../components/Badges'
import { ForecastChart, type ChartSeries } from '../components/ForecastChart'
import { Empty, ErrorState, Loading } from '../components/States'

type Scope = 'country' | 'region' | 'district' | 'mahalla'
type Kind = CrimeType | 'all'

/** Always one decimal, for error metrics: 3,0 */
const fixed1 = (n: number) => n.toFixed(1).replace('.', ',')

// Counts of 100 and more read better whole; small mahalla counts keep one decimal.
const fmt1 = (n: number) => (Math.abs(n) >= 100 ? formatNumber(n) : formatDecimal(n))

function BacktestNote({ f }: { f: F }) {
  const { metric, model, baseline, months } = f.backtest
  const diff = baseline > 0 ? Math.round(((baseline - model) / baseline) * 100) : 0
  return (
    <div className="text-sm">
      <div className="text-dim">{uz.forecast.backtest}</div>
      <div className="mt-0.5">{uz.forecast.backtestLine(metric, fixed1(model) + (metric === 'MAPE' ? '%' : ''), fixed1(baseline) + (metric === 'MAPE' ? '%' : ''), months)}</div>
      <div className={diff >= 0 ? 'text-risk-green' : 'text-risk-yellow'}>{diff >= 0 ? uz.forecast.better(diff) : uz.forecast.worse(-diff)}</div>
    </div>
  )
}

function Change({ pct }: { pct: number }) {
  const up = pct > 0
  return (
    <span className={`num ${up ? 'text-risk-red' : 'text-risk-green'}`}>
      {up ? '+' : ''}
      {fmt1(pct)}%
    </span>
  )
}

function Summary({ f }: { f: F }) {
  const next = f.forecast[0]
  const three = f.forecast.slice(0, 3).reduce((a, p) => a + p.value, 0)
  return (
    <dl className="m-0 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div>
        <dt className="text-sm text-dim">
          {uz.forecast.nextMonth} {next ? `(${next.month})` : ''}
        </dt>
        <dd className="num m-0 font-cond text-[30px] leading-tight font-semibold text-gold">{next ? fmt1(next.value) : '–'}</dd>
        {next && (
          <dd className="num m-0 text-[13px] text-faint">
            {fmt1(next.lo)} – {fmt1(next.hi)}
          </dd>
        )}
      </div>
      <div>
        <dt className="text-sm text-dim">{uz.forecast.threeMonths}</dt>
        <dd className="num m-0 font-cond text-[30px] leading-tight font-semibold">{fmt1(three)}</dd>
      </div>
      <div>
        <dt className="text-sm text-dim">{uz.forecast.change}</dt>
        <dd className="m-0 font-cond text-[30px] leading-tight font-semibold">
          <Change pct={f.changePct} />
        </dd>
      </div>
      <div>
        <BacktestNote f={f} />
      </div>
    </dl>
  )
}

interface Row {
  id: string
  name: string
  f?: F
  red: number
  risk?: MahallaRisk
}

function ChildTable({ title, rows, onOpen, mahallas }: { title: string; rows: Row[]; onOpen: (id: string) => void; mahallas: boolean }) {
  const [limit, setLimit] = useState(30)
  return (
    <section aria-label={title} className="mt-8">
      <h2 className="mb-3 text-xl">{title}</h2>
      <div className="overflow-x-auto rounded-md border border-line-soft">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-deck text-left text-dim">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {uz.forecast.colName}
              </th>
              {mahallas && (
                <th scope="col" className="px-3 py-2 font-medium">
                  {uz.forecast.colCategory}
                </th>
              )}
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {uz.forecast.colNext}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {uz.forecast.colChange}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {uz.forecast.colBacktest}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {mahallas ? uz.forecast.colScore : uz.forecast.colRed}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((r) => (
              <tr key={r.id} className="border-t border-line-soft hover:bg-panel">
                <td className="px-3 py-2">
                  <button type="button" className="text-left font-medium text-text underline decoration-line underline-offset-4 hover:decoration-gold" onClick={() => onOpen(r.id)}>
                    {r.name}
                  </button>
                </td>
                {mahallas && <td className="px-3 py-2">{r.risk ? <RiskPill category={r.risk.category} /> : '–'}</td>}
                <td className="num px-3 py-2 text-right">{r.f?.forecast[0] ? fmt1(r.f.forecast[0].value) : '–'}</td>
                <td className="px-3 py-2 text-right">{r.f ? <Change pct={r.f.changePct} /> : '–'}</td>
                <td className="num px-3 py-2 text-right text-dim">{r.f ? `${fmt1(r.f.backtest.model)} / ${fmt1(r.f.backtest.baseline)}` : '–'}</td>
                <td className="num px-3 py-2 text-right">{mahallas ? r.risk ? <ScoreBar score={r.risk.score} /> : '–' : r.red > 0 ? <span className="text-risk-red">{r.red}</span> : <span className="text-faint">0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button type="button" className="btn mt-3" onClick={() => setLimit((l) => l + 50)}>
          {uz.forecast.showMore(Math.min(50, rows.length - limit))}
        </button>
      )}
    </section>
  )
}

function RedMahallas({ list, onOpen, place }: { list: MahallaRisk[]; onOpen: (id: string) => void; place: (r: MahallaRisk) => string }) {
  const [limit, setLimit] = useState(8)
  return (
    <section aria-labelledby="red" className="mt-10">
      <h2 id="red" className="text-xl">
        {uz.forecast.redTitle} <span className="num font-sans text-base font-normal text-risk-red">{list.length}</span>
      </h2>
      <p className="mt-1 text-sm text-dim">{uz.forecast.redLead}</p>
      {list.length === 0 ? (
        <Empty>{uz.forecast.redNone}</Empty>
      ) : (
        <ul className="m-0 mt-3 grid list-none gap-3 p-0 lg:grid-cols-2">
          {list.slice(0, limit).map((r) => (
            <li key={r.mahallaId} className="rounded-md border border-l-4 border-line-soft border-l-risk-red bg-panel/70 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <button type="button" className="text-left text-[17px] font-medium text-text underline decoration-line underline-offset-4 hover:decoration-gold" onClick={() => onOpen(r.mahallaId)}>
                  {r.name}
                </button>
                <ScoreBar score={r.score} />
              </div>
              <p className="mt-1 mb-2 text-[13px] text-dim">
                {place(r)}. {uz.forecast.topCrime}: {uz.crime[r.topCrimeType]}
              </p>
              <ul className="m-0 list-none space-y-0.5 p-0 text-[13px]">
                {r.drivers.slice(0, 3).map((d) => (
                  <li key={d.key} className="flex justify-between gap-3">
                    <span className="text-dim">{d.label}</span>
                    <span className="num">{fmt1(d.value)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && (
        <button type="button" className="btn mt-3" onClick={() => setLimit((l) => l + 12)}>
          {uz.forecast.showMore(Math.min(12, list.length - limit))}
        </button>
      )}
    </section>
  )
}

const STATUS_COLOR: Record<CauseEntry['status'], string> = {
  planned: 'text-dim',
  in_progress: 'text-src-aholi',
  done: 'text-risk-green',
  overdue: 'text-risk-red',
}

const STATUS_ORDER: CauseEntry['status'][] = ['overdue', 'in_progress', 'planned', 'done']

function Causes({ list, place }: { list: CauseEntry[]; place: (c: CauseEntry) => string }) {
  const [limit, setLimit] = useState(15)
  return (
    <section aria-labelledby="causes" className="mt-10">
      <h2 id="causes" className="text-xl">
        {uz.forecast.causes}
      </h2>
      <p className="mt-1 text-sm text-dim">{uz.forecast.causesLead}</p>
      {list.length > 0 && (
        <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">
          {STATUS_ORDER.map((st) => (
            <li key={st} className={STATUS_COLOR[st]}>
              {uz.forecast.causeStatus[st]}: <span className="num font-medium">{list.filter((c) => c.status === st).length}</span>
            </li>
          ))}
        </ul>
      )}
      {list.length === 0 ? (
        <Empty>{uz.forecast.causesNone}</Empty>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-md border border-line-soft">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-deck text-left text-dim">
              <tr>
                {[uz.forecast.causeCols.place, ...Object.values(uz.forecast.causeCols).filter((h) => h !== uz.forecast.causeCols.place)].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((c) => (
                <tr key={c.id} className="border-t border-line-soft align-top">
                  <td className="px-3 py-2 text-dim">{place(c)}</td>
                  <td className="px-3 py-2">{c.cause}</td>
                  <td className="px-3 py-2 text-dim">{uz.forecast.causeKinds[c.kind]}</td>
                  <td className="px-3 py-2">{c.agency}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-dim">{c.official}</td>
                  <td className="px-3 py-2">{c.measure}</td>
                  <td className={`px-3 py-2 whitespace-nowrap ${STATUS_COLOR[c.status]}`}>{uz.forecast.causeStatus[c.status]}</td>
                  <td className="num px-3 py-2 whitespace-nowrap text-dim">{formatDate(c.dueDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length > limit && (
        <button type="button" className="btn mt-3" onClick={() => setLimit((l) => l + 30)}>
          {uz.forecast.showMore(Math.min(30, list.length - limit))}
        </button>
      )}
    </section>
  )
}

function MahallaDetail({ risk }: { risk: MahallaRisk }) {
  return (
    <section aria-labelledby="mh" className="mt-8 grid gap-6 rounded-lg border border-line-soft bg-panel/60 p-5 lg:grid-cols-2">
      <div>
        <div className="flex items-center gap-3">
          <h2 id="mh" className="text-xl">
            {risk.name}
          </h2>
          <RiskPill category={risk.category} />
          <ScoreBar score={risk.score} />
        </div>
        <p className="mt-1 text-sm text-dim">
          {uz.forecast.topCrime}: {uz.crime[risk.topCrimeType]}
        </p>
        <h3 className="mt-4 mb-2 font-sans text-sm font-medium text-dim">{uz.forecast.drivers}</h3>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {risk.drivers.map((d) => (
              <tr key={d.key} className="border-t border-line-soft">
                <td className="py-1.5">{d.label}</td>
                <td className="num py-1.5 text-right font-medium">{fmt1(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="mb-2 font-sans text-sm font-medium text-dim">{uz.forecast.recommendations}</h3>
        <ol className="m-0 list-none space-y-3 p-0">
          {risk.recommendations.map((r, i) => (
            <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-2">
              <span className="num font-cond text-lg leading-6 font-semibold text-gold">{i + 1}</span>
              <span>
                {r.text}
                <span className="block text-[13px] text-faint">
                  {uz.forecast.agency}: {r.agency}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Forecast() {
  const [params, setParams] = useSearchParams()
  const rawScope = params.get('scope')
  const scope: Scope = rawScope === 'region' || rawScope === 'district' || rawScope === 'mahalla' ? rawScope : 'country'
  const id = (params.get('id') ?? '').replace(/^mahalla:/, '')
  const type = (params.get('type') ?? 'all') as Kind

  const manifest = useQuery('manifest', (c) => c.manifest())
  const regions = useQuery('regions', (c) => c.regions())
  const districts = useQuery('districts', (c) => c.districts())
  const risk = useQuery('risk', (c) => c.risk())
  const causes = useQuery('causes', (c) => c.causes())

  const riskById = useMemo(() => new Map((risk.data ?? []).map((r) => [r.mahallaId, r])), [risk.data])
  const districtById = useMemo(() => new Map((districts.data ?? []).map((d) => [d.id, d])), [districts.data])
  const regionById = useMemo(() => new Map((regions.data ?? []).map((r) => [r.id, r])), [regions.data])

  // Parents come from the data (risk and admin), never from parsing the id.
  const mahallaRisk = scope === 'mahalla' ? riskById.get(id) : undefined
  const districtId = scope === 'district' ? id : scope === 'mahalla' ? mahallaRisk?.districtId : undefined
  const regionId = scope === 'region' ? id : districtId ? (districtById.get(districtId)?.regionId ?? mahallaRisk?.regionId) : undefined

  const regionFc = useQuery('fc:regions', (c) => c.forecastRegions())
  const districtFc = useQuery(`fc:d:${regionId ?? ''}`, (c) => (regionId ? c.forecastDistricts(regionId) : Promise.resolve([])))
  const mahallaFc = useQuery(`fc:m:${districtId ?? ''}`, (c) => (districtId ? c.forecastMahallas(districtId) : Promise.resolve([])))
  const national = useQuery('stats:national', (c) => c.statsNational())

  const go = (next: { scope?: Scope; id?: string; type?: Kind }) => {
    const p = new URLSearchParams()
    const s = next.scope ?? scope
    if (s !== 'country') {
      p.set('scope', s)
      p.set('id', next.id ?? id)
    }
    const t = next.type ?? type
    if (t !== 'all') p.set('type', t)
    setParams(p)
    // Drilling to another place starts at the top; changing the crime type keeps the reader where they are.
    if (next.scope) document.querySelector('main')?.scrollTo({ top: 0 })
  }

  const pick = (list: F[] | undefined, scopeId: string) => list?.find((f) => f.scopeId === scopeId && f.crimeType === type)

  const current: F | undefined =
    scope === 'region' ? pick(regionFc.data, id) : scope === 'district' ? pick(districtFc.data, id) : scope === 'mahalla' ? pick(mahallaFc.data, id) : undefined

  const nationalSeries = scope === 'country' && national.data ? (type === 'all' ? national.data.total : national.data.byType.find((b) => b.key === type)) : undefined
  const chart: ChartSeries | null = current ? { history: current.history, forecast: current.forecast } : nationalSeries ? { history: nationalSeries.points.slice(-36) } : null

  const redCount = (pred: (r: MahallaRisk) => boolean) => (risk.data ?? []).filter((r) => r.category === 'red' && pred(r)).length

  const rows: Row[] =
    scope === 'country'
      ? (regions.data ?? []).map((r) => ({ id: r.id, name: r.name, f: pick(regionFc.data, r.id), red: redCount((x) => x.regionId === r.id) }))
      : scope === 'region'
        ? (districts.data ?? [])
            .filter((d) => d.regionId === id)
            .map((d) => ({ id: d.id, name: d.name, f: pick(districtFc.data, d.id), red: redCount((x) => x.districtId === d.id) }))
        : scope === 'district'
          ? (risk.data ?? [])
              .filter((r) => r.districtId === id)
              .map((r) => ({ id: r.mahallaId, name: r.name, f: pick(mahallaFc.data, r.mahallaId), red: 0, risk: r }))
          : []
  rows.sort((a, b) => (b.risk?.score ?? b.red) - (a.risk?.score ?? a.red) || a.name.localeCompare(b.name))

  const inScope = (r: { regionId?: string; districtId?: string; mahallaId?: string }) =>
    scope === 'country' || (scope === 'region' && (r.regionId ?? districtById.get(r.districtId ?? '')?.regionId) === id) || (scope === 'district' && r.districtId === id) || (scope === 'mahalla' && r.mahallaId === id)
  const reds = (risk.data ?? []).filter((r) => r.category === 'red' && inScope(r)).sort((a, b) => b.score - a.score)
  const causeRows = (causes.data ?? []).filter((c) => inScope(c)).sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.dueDate.localeCompare(b.dueDate))

  const name =
    scope === 'country'
      ? uz.forecast.country
      : scope === 'region'
        ? (regionById.get(id)?.name ?? id)
        : scope === 'district'
          ? (districtById.get(id)?.name ?? id)
          : (mahallaRisk?.name ?? id)

  const crumbs: { label: string; to?: { scope: Scope; id?: string } }[] = [{ label: uz.forecast.country, to: { scope: 'country' } }]
  if (regionId) crumbs.push({ label: regionById.get(regionId)?.name ?? regionId, to: { scope: 'region', id: regionId } })
  if (districtId) crumbs.push({ label: districtById.get(districtId)?.name ?? districtId, to: { scope: 'district', id: districtId } })
  if (scope === 'mahalla') crumbs.push({ label: name })

  const loading = [regions, districts, risk, regionFc].some((q) => q.status === 'loading')
  const failed = [regions, districts, risk, regionFc].find((q) => q.status === 'error')
  const childScope: Scope = scope === 'country' ? 'region' : scope === 'region' ? 'district' : 'mahalla'

  return (
    <>
      <header className="mb-6 border-b border-line-soft pb-4">
        <nav aria-label="Hudud" className="text-sm">
          <ol className="m-0 flex list-none flex-wrap gap-1 p-0 text-dim">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true">›</span>}
                {c.to && i < crumbs.length - 1 ? (
                  <button type="button" className="text-dim underline decoration-line underline-offset-4 hover:text-text" onClick={() => go({ scope: c.to!.scope, id: c.to!.id })}>
                    {c.label}
                  </button>
                ) : (
                  <span className="text-text">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="text-[28px] leading-tight">
              {uz.forecast.title}: {name}
            </h1>
            <p className="mt-1 mb-0 text-dim">{uz.forecast.lead}</p>
          </div>
          <label className="text-sm">
            <span className="mb-1 block text-dim">{uz.forecast.crimeType}</span>
            <select className="field w-60" value={type} onChange={(e) => go({ type: e.target.value as Kind })}>
              <option value="all">{uz.forecast.all}</option>
              {(manifest.data?.crimeTypes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {loading ? (
        <Loading />
      ) : failed && failed.status === 'error' ? (
        <ErrorState error={failed.error} onRetry={failed.reload} />
      ) : (
        <>
          <section aria-label={uz.forecast.forecast} className="rounded-lg border border-line-soft bg-panel/50 p-4">
            {current && <Summary f={current} />}
            {scope === 'country' && <p className="mt-0 mb-2 text-sm text-dim">{uz.forecast.nationalNote}</p>}
            {chart ? <ForecastChart data={chart} height={300} /> : <Empty>{uz.forecast.noForecast}</Empty>}
          </section>
          {mahallaRisk && <MahallaDetail risk={mahallaRisk} />}
          {scope !== 'mahalla' && (
            <ChildTable
              title={scope === 'country' ? uz.forecast.regions : scope === 'region' ? uz.forecast.districts : uz.forecast.mahallas}
              rows={rows}
              mahallas={scope === 'district'}
              onOpen={(cid) => go({ scope: childScope, id: cid })}
            />
          )}
          {scope !== 'mahalla' && <RedMahallas list={reds} onOpen={(mid) => go({ scope: 'mahalla', id: mid })} place={(r) => [scope === 'country' ? regionById.get(r.regionId)?.name : null, districtById.get(r.districtId)?.name].filter(Boolean).join(', ')} />}
          <Causes list={causeRows} place={(c) => [c.mahallaId ? riskById.get(c.mahallaId)?.name : null, districtById.get(c.districtId)?.name].filter(Boolean).join(', ')} />
          {current && (
            <p className="mt-6 text-[12px] text-faint">
              Model: {current.model}. Taqqoslaş: {current.baseline}.
            </p>
          )}
        </>
      )}
    </>
  )
}

