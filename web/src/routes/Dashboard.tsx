import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDateTime, formatNumber } from '../lib/format'
import { objectRoute, typeOfId } from '../lib/routes'
import { useSession } from '../state/store'
import { ErrorState, Loading, PageHeader } from '../components/States'

const SEVERITY_COLOR = { high: 'var(--color-risk-red)', medium: 'var(--color-risk-yellow)', low: 'var(--color-dim)' } as const

export function Dashboard() {
  const manifest = useQuery('manifest', (c) => c.manifest())
  const scenarios = useQuery('scenarios', (c) => c.scenarios())
  const alerts = useQuery('alerts', (c) => c.alerts())
  const acked = useSession((s) => s.ackedAlerts)

  if (manifest.status === 'loading') return <Loading />
  if (manifest.status === 'error') return <ErrorState error={manifest.error} onRetry={manifest.reload} />
  const m = manifest.data
  const objectsTotal = Object.entries(m.counts)
    .filter(([k]) => k !== 'links' && k !== 'events')
    .reduce((a, [, v]) => a + (v ?? 0), 0)
  const active = alerts.status === 'ready' ? alerts.data.filter((a) => !acked.includes(a.id)) : []

  const kpis = [
    { label: uz.dashboard.objects, value: objectsTotal },
    { label: uz.dashboard.persons, value: m.counts.person ?? 0 },
    { label: uz.dashboard.links, value: m.counts.links },
    { label: uz.dashboard.events, value: m.counts.events },
    { label: uz.dashboard.alertsActive, value: active.length },
  ]

  return (
    <>
      <PageHeader title={uz.dashboard.title} lead={uz.dashboard.lead} />
      <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft md:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="bg-panel px-4 py-3">
            <dt className="text-sm text-dim">{k.label}</dt>
            <dd className="num m-0 mt-1 font-cond text-[30px] leading-none font-semibold">{formatNumber(k.value)}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="scen">
          <h2 id="scen" className="mb-3 text-xl">
            {uz.dashboard.scenarios}
          </h2>
          {scenarios.status === 'ready' && (
            <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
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
        <section aria-labelledby="alr">
          <h2 id="alr" className="mb-3 text-xl">
            {uz.dashboard.alertsLatest}
          </h2>
          <ul className="m-0 list-none space-y-2 p-0">
            {active.slice(0, 6).map((a) => (
              <li key={a.id} className="rounded-md border border-line-soft border-l-[3px] bg-panel/60 px-3 py-2" style={{ borderLeftColor: SEVERITY_COLOR[a.severity] }}>
                <div className="num text-[12px] text-faint">{formatDateTime(a.at)}</div>
                <div className="font-medium">{a.title}</div>
                <div className="text-sm text-dim">{a.detail}</div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                  {a.objectIds.slice(0, 3).map((id) => (
                    <Link key={id} to={objectRoute(typeOfId(id), id)}>
                      {id.slice(id.indexOf(':') + 1)}
                    </Link>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
