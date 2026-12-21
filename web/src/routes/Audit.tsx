import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDateTime } from '../lib/format'
import { objectRoute, typeOfId } from '../lib/routes'
import { isRole } from '../state/roles'
import { useSession, type AuditAction, type SessionAuditEntry } from '../state/store'
import { Empty, ErrorState, Loading, PageHeader } from '../components/States'

const ACTIONS = Object.keys(uz.audit.actions) as AuditAction[]
const OBJECT_TYPES = new Set(Object.keys(uz.types))

function Target({ target }: { target: string }) {
  const [id, field] = target.split('#') as [string, string | undefined]
  const type = typeOfId(id)
  if (!OBJECT_TYPES.has(type) || target.includes(',')) return <span className="num break-all">{target}</span>
  return (
    <span>
      <Link to={objectRoute(type, id)} className="num break-all">
        {id}
      </Link>
      {field && <span className="text-dim"> · {field}</span>}
    </span>
  )
}

export function Audit() {
  const seed = useQuery('audit-seed', (c) => c.auditSeed())
  const local = useSession((s) => s.audit)
  const [user, setUser] = useState('')
  const [action, setAction] = useState('')

  const localIds = useMemo(() => new Set(local.map((e) => e.id)), [local])
  const all = useMemo(() => ([...local, ...(seed.data ?? [])] as SessionAuditEntry[]).sort((a, b) => b.at.localeCompare(a.at)), [local, seed.data])
  const users = useMemo(() => [...new Set(all.map((e) => e.user))].sort(), [all])
  const rows = all.filter((e) => (!user || e.user === user) && (!action || e.action === action))

  return (
    <>
      <PageHeader title={uz.auditView.title} lead={uz.auditView.lead} />
      <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label>
          <span className="mb-1 block text-dim">{uz.auditView.user}</span>
          <select className="field w-56" value={user} onChange={(e) => setUser(e.target.value)}>
            <option value="">{uz.common.all}</option>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-dim">{uz.auditView.action}</span>
          <select className="field w-60" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">{uz.common.all}</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {uz.audit.actions[a]}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-2 text-dim">{uz.auditView.count(rows.length)}</span>
      </div>
      {seed.status === 'loading' ? (
        <Loading />
      ) : seed.status === 'error' ? (
        <ErrorState error={seed.error} onRetry={seed.reload} />
      ) : rows.length === 0 ? (
        <Empty>{uz.auditView.none}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-md border border-line-soft">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-deck text-left text-dim">
              <tr>
                {[uz.auditView.at, uz.auditView.user, uz.auditView.role, uz.auditView.action, uz.auditView.target, uz.auditView.purpose].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 500).map((e) => (
                <tr key={e.id} className={`border-t border-line-soft align-top ${e.action === 'unmask' ? 'bg-gold/5' : ''}`}>
                  <td className="num px-3 py-2 whitespace-nowrap text-dim">
                    {formatDateTime(e.at)}
                    {localIds.has(e.id) && <span className="ml-2 rounded-[3px] border border-line px-1 text-[11px] text-faint">{uz.auditView.local}</span>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{e.user}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-dim">{isRole(e.role) ? uz.roles[e.role].name : e.role}</td>
                  <td className={`px-3 py-2 whitespace-nowrap ${e.action === 'unmask' ? 'text-gold' : ''}`}>{uz.audit.actions[e.action] ?? e.action}</td>
                  <td className="px-3 py-2">
                    <Target target={e.target} />
                  </td>
                  <td className="px-3 py-2">{e.purpose ?? <span className="text-faint">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
