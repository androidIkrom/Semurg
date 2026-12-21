import { useMemo, useState } from 'react'
import type { Alert } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { Link } from 'react-router-dom'
import { formatDateTime } from '../lib/format'
import { typeOfId } from '../lib/routes'
import { ackAlert, useSession } from '../state/store'
import { ObjectChips } from '../components/ObjectChips'
import { Empty, ErrorState, Loading, PageHeader } from '../components/States'

const SEV_COLOR = { high: 'var(--color-risk-red)', medium: 'var(--color-risk-yellow)', low: 'var(--color-dim)' } as const
/** The watched object of a camera alert (not the camera itself). */
const mapTarget = (a: Alert) => a.objectIds.find((id) => typeOfId(id) !== 'camera')

const SEV_ORDER = { high: 0, medium: 1, low: 2 } as const

export function Alerts() {
  const alerts = useQuery('alerts', (c) => c.alerts())
  const watch = useQuery('watchlist', (c) => c.watchlist())
  const acked = useSession((s) => s.ackedAlerts)
  const [sev, setSev] = useState('')
  const [kind, setKind] = useState('')
  const [showAcked, setShowAcked] = useState(false)

  const rows = useMemo(
    () =>
      (alerts.data ?? [])
        .filter((a) => !sev || a.severity === sev)
        .filter((a) => !kind || a.kind === kind)
        .filter((a) => showAcked || !acked.includes(a.id))
        .sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || b.at.localeCompare(a.at)),
    [alerts.data, sev, kind, showAcked, acked],
  )

  return (
    <>
      <PageHeader title={uz.alerts.title} lead={uz.alerts.lead} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
            <label>
              <span className="mb-1 block text-dim">{uz.alerts.severity}</span>
              <select className="field w-40" value={sev} onChange={(e) => setSev(e.target.value)}>
                <option value="">{uz.common.all}</option>
                {(['high', 'medium', 'low'] as const).map((s) => (
                  <option key={s} value={s}>
                    {uz.alerts.severities[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-dim">{uz.alerts.kind}</span>
              <select className="field w-64" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">{uz.common.all}</option>
                {(Object.keys(uz.alerts.kinds) as Alert['kind'][]).map((k) => (
                  <option key={k} value={k}>
                    {uz.alerts.kinds[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 pb-2">
              <input type="checkbox" checked={showAcked} onChange={(e) => setShowAcked(e.target.checked)} className="accent-[var(--color-gold)]" />
              {uz.alerts.showAcked}
            </label>
          </div>
          {alerts.status === 'loading' ? (
            <Loading />
          ) : alerts.status === 'error' ? (
            <ErrorState error={alerts.error} onRetry={alerts.reload} />
          ) : rows.length === 0 ? (
            <Empty>{uz.alerts.none}</Empty>
          ) : (
            <ul className="m-0 list-none space-y-3 p-0">
              {rows.map((a) => {
                const done = acked.includes(a.id)
                return (
                  <li key={a.id} className={`rounded-md border border-l-4 border-line-soft bg-panel/70 p-4 ${done ? 'opacity-60' : ''}`} style={{ borderLeftColor: SEV_COLOR[a.severity] }}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-x-3 text-[13px]">
                          <span style={{ color: SEV_COLOR[a.severity] }} className="font-medium">
                            {uz.alerts.severities[a.severity]}
                          </span>
                          <span className="text-dim">{uz.alerts.kinds[a.kind]}</span>
                          <span className="num text-faint">{formatDateTime(a.at)}</span>
                        </div>
                        <h2 className="mt-1 font-sans text-[17px] font-medium">{a.title}</h2>
                        <p className="mt-1 mb-2 text-sm text-dim">{a.detail}</p>
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="text-faint">{uz.alerts.evidence}:</span>
                          <ObjectChips ids={a.objectIds} />
                          {a.kind === 'watchlist_camera' && mapTarget(a) && (
                            <Link className="text-gold underline underline-offset-4" to={`/xarita?object=${encodeURIComponent(mapTarget(a)!)}`}>
                              {uz.map.showOnMap}
                            </Link>
                          )}
                        </div>
                      </div>
                      {done ? (
                        <span className="text-sm text-dim">{uz.alerts.acked}</span>
                      ) : (
                        <button type="button" className="btn" onClick={() => ackAlert(a.id)}>
                          {uz.alerts.ack}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <aside aria-labelledby="watch">
          <h2 id="watch" className="text-lg">
            {uz.alerts.watchlist}
          </h2>
          {watch.status === 'ready' && watch.data.length === 0 && <p className="text-sm text-dim">{uz.alerts.watchNone}</p>}
          <ul className="m-0 mt-2 list-none space-y-3 p-0">
            {(watch.data ?? []).map((w) => (
              <li key={w.objectId} className="text-sm">
                <ObjectChips ids={[w.objectId]} />
                <p className="mt-1 mb-0">{w.reason}</p>
                <p className="m-0 text-[12px] text-faint">{uz.alerts.addedBy(w.addedBy, formatDateTime(w.addedAt))}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  )
}
