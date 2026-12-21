import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDateTime, formatDecimal, formatNumber } from '../lib/format'
import { useSession } from '../state/store'
import { ObjectChips } from '../components/ObjectChips'
import { RegionMap } from '../components/RegionMap'
import { TrendChart } from '../components/TrendChart'
import { ErrorState, Loading, PageHeader } from '../components/States'

const SEVERITY_COLOR = { high: 'var(--color-risk-red)', medium: 'var(--color-risk-yellow)', low: 'var(--color-dim)' } as const
const SEV_ORDER = { high: 0, medium: 1, low: 2 } as const

function Kpi({ label, value, note, tone }: { label: string; value: string; note?: React.ReactNode; tone?: string }) {
  return (
    <div className="bg-panel px-4 py-3">
      <dt className="text-sm text-dim">{label}</dt>
      <dd className={`num m-0 mt-1 font-cond text-[30px] leading-none font-semibold ${tone ?? ''}`}>{value}</dd>
      {note && <dd className="m-0 mt-1 text-[13px] text-dim">{note}</dd>}
    </div>
  )
}

export function Dashboard() {
  const navigate = useNavigate()
  const manifest = useQuery('manifest', (c) => c.manifest())
  const scenarios = useQuery('scenarios', (c) => c.scenarios())
  const alerts = useQuery('alerts', (c) => c.alerts())
  const national = useQuery('stats:national', (c) => c.statsNational())
  const risk = useQuery('risk', (c) => c.risk())
  const regions = useQuery('regions', (c) => c.regions())
  const geo = useQuery('geo:regions', (c) => c.geoRegions())
  const regionStats = useQuery('stats:regions:all', async (c) => {
    const list = await c.regions()
    const sets = await Promise.all(list.map((r) => c.statsRegion(r.id).catch(() => null)))
    return new Map(list.map((r, i) => [r.id, sets[i]]))
  })
  const acked = useSession((s) => s.ackedAlerts)

  const rates = useMemo(() => {
    const out = new Map<string, number>()
    for (const r of regions.data ?? []) {
      const pts = regionStats.data?.get(r.id)?.total.points ?? []
      if (pts.length && r.population) out.set(r.id, (pts.slice(-12).reduce((a, p) => a + p.value, 0) / r.population) * 1e4)
    }
    return out
  }, [regions.data, regionStats.data])
  const names = useMemo(() => new Map((regions.data ?? []).map((r) => [r.id, r.name])), [regions.data])

  if (manifest.status === 'loading') return <Loading />
  if (manifest.status === 'error') return <ErrorState error={manifest.error} onRetry={manifest.reload} />
  const m = manifest.data
  const objectsTotal = Object.entries(m.counts)
    .filter(([k]) => k !== 'links' && k !== 'events')
    .reduce((a, [, v]) => a + (v ?? 0), 0)
  const active = (alerts.data ?? []).filter((a) => !acked.includes(a.id)).sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || b.at.localeCompare(a.at))
  const highActive = active.filter((a) => a.severity === 'high').length

  const pts = national.data?.total.points ?? []
  const last = pts[pts.length - 1]
  const yearAgo = pts[pts.length - 13]
  const yoy = last && yearAgo && yearAgo.value > 0 ? ((last.value - yearAgo.value) / yearAgo.value) * 100 : undefined
  const reds = (risk.data ?? []).filter((r) => r.category === 'red').length
  const top = (national.data?.byType ?? [])
    .map((s) => ({ key: s.key, label: s.label, sum: s.points.slice(-12).reduce((a, p) => a + p.value, 0) }))
    .sort((a, b) => b.sum - a.sum)
    .slice(0, 5)
  const topMax = Math.max(1, ...top.map((t) => t.sum))

  return (
    <>
      <PageHeader title={uz.dashboard.title} lead={uz.dashboard.lead} />
      <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft md:grid-cols-5">
        <Kpi
          label={last ? uz.dashboard.crimesMonth(last.month) : uz.dashboard.cases}
          value={last ? formatNumber(last.value) : formatNumber(m.counts.case ?? 0)}
          note={
            yoy !== undefined && (
              <>
                <span className={yoy > 0 ? 'text-risk-red' : 'text-risk-green'}>
                  {yoy > 0 ? '+' : ''}
                  {formatDecimal(yoy)}%
                </span>{' '}
                {uz.dashboard.vsLastYear}
              </>
            )
          }
        />
        <Kpi label={uz.dashboard.redMahallas} value={formatNumber(reds)} tone="text-risk-red" note={risk.data ? uz.dashboard.redOf(formatNumber(risk.data.length)) : undefined} />
        <Kpi label={uz.dashboard.alertsActive} value={formatNumber(active.length)} note={highActive > 0 ? <span className="text-risk-red">{`${highActive} ${uz.alerts.severities.high.toLowerCase()}`}</span> : undefined} />
        <Kpi label={uz.dashboard.objects} value={formatNumber(objectsTotal)} note={`${formatNumber(m.counts.person ?? 0)} ${uz.dashboard.persons.toLowerCase()}`} />
        <Kpi label={uz.dashboard.links} value={formatNumber(m.counts.links)} note={`${formatNumber(m.counts.events)} ${uz.dashboard.events.toLowerCase()}`} />
      </dl>

      <section aria-labelledby="scen" className="mt-8">
        <h2 id="scen" className="mb-3 text-xl">
          {uz.dashboard.scenarios}
        </h2>
        {scenarios.status === 'ready' && (
          <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 2xl:grid-cols-4">
            {scenarios.data.map((s) => (
              <li key={s.id} className="flex flex-col rounded-lg border border-line-soft bg-panel/70 p-4">
                <div className="flex items-baseline gap-3">
                  <span className="font-cond text-[26px] leading-none font-semibold text-gold">{s.id}</span>
                  <h3 className="text-[17px]">{s.title}</h3>
                </div>
                <p className="mt-2 mb-3 flex-1 text-sm text-dim">{s.summary}</p>
                <Link to={s.entryRoute} className="btn self-start no-underline">
                  {uz.dashboard.scenarioOpen}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="mt-8 grid gap-8 xl:grid-cols-[1.25fr_1fr]">
        <section aria-labelledby="map">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="map" className="text-xl">
              {uz.dashboard.mapTitle}
            </h2>
            <Link to="/xarita" className="text-sm">
              {uz.dashboard.openMap}
            </Link>
          </div>
          <div className="rounded-lg border border-line-soft bg-panel/40 p-4">
            {geo.data ? (
              <RegionMap fc={geo.data} values={rates} names={names} label={uz.dashboard.mapHint} onPick={(id) => navigate(`/xarita?region=${encodeURIComponent(id)}`)} />
            ) : geo.status === 'error' ? (
              <ErrorState error={geo.error} onRetry={geo.reload} />
            ) : (
              <Loading />
            )}
          </div>
        </section>

        <div className="space-y-8">
          <section aria-labelledby="trend">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="trend" className="text-xl">
                {uz.dashboard.trendTitle}
              </h2>
              <Link to="/prognoz" className="text-sm">
                {uz.dashboard.openForecast}
              </Link>
            </div>
            <div className="rounded-lg border border-line-soft bg-panel/40 p-4">
              <TrendChart points={pts.slice(-24)} label={uz.dashboard.trendTitle} />
              {top.length > 0 && (
                <>
                  <h3 className="mt-4 mb-2 font-sans text-sm font-medium text-dim">{uz.dashboard.topTypes}</h3>
                  <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
                    {top.map((t) => (
                      <li key={t.key} className="grid grid-cols-[10rem_1fr_4.5rem] items-center gap-3">
                        <Link to={`/prognoz?type=${encodeURIComponent(t.key)}`} className="truncate text-text">
                          {t.label}
                        </Link>
                        <span className="h-2 rounded-full bg-raised">
                          <span className="block h-full rounded-full bg-gold/80" style={{ width: `${(t.sum / topMax) * 100}%` }} />
                        </span>
                        <span className="num text-right">{formatNumber(t.sum)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </section>

          <section aria-labelledby="alr">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="alr" className="text-xl">
                {uz.dashboard.alertsLatest}
              </h2>
              <Link to="/ogohlantirishlar" className="text-sm">
                {uz.dashboard.alertsAll}
              </Link>
            </div>
            <ul className="m-0 list-none space-y-2 p-0">
              {active.slice(0, 4).map((a) => (
                <li key={a.id} className="rounded-md border border-l-[3px] border-line-soft bg-panel/60 px-3 py-2" style={{ borderLeftColor: SEVERITY_COLOR[a.severity] }}>
                  <div className="num text-[12px] text-faint">{formatDateTime(a.at)}</div>
                  <div className="font-medium">{a.title}</div>
                  <div className="text-sm text-dim">{a.detail}</div>
                  <div className="mt-1.5">
                    <ObjectChips ids={a.objectIds.slice(0, 3)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
