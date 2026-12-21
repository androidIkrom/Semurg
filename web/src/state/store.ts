// Local session state: role, audit entries written in this browser, acknowledged alerts,
// merged investigations and the graph working set. Persisted in localStorage.
import { useSyncExternalStore } from 'react'
import type { AuditEntry } from '../types/contract'
import { DEMO_USER, isRole, type RoleId } from './roles'

/** Audit actions this browser writes: the contract's, plus a face search on video tracks. */
export type AuditAction = AuditEntry['action'] | 'face_search'
export type SessionAuditEntry = Omit<AuditEntry, 'action'> & { action: AuditAction }

export interface SessionState {
  role: RoleId | null
  audit: SessionAuditEntry[]
  ackedAlerts: string[]
  graph: string[]
  merges: { id: string; caseIds: string[]; at: string }[]
}

const KEY = 'semurg.session.v1'

function empty(): SessionState {
  return { role: null, audit: [], ackedAlerts: [], graph: [], merges: [] }
}

function load(): SessionState {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return empty()
    const parsed = JSON.parse(raw) as Partial<SessionState>
    return {
      ...empty(),
      ...parsed,
      role: isRole(parsed.role) ? parsed.role : null,
    }
  } catch {
    return empty()
  }
}

let state: SessionState = load()
const listeners = new Set<() => void>()

function set(next: SessionState) {
  state = next
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(state))
  } catch {
    // storage full or disabled: keep the in-memory state
  }
  listeners.forEach((l) => l())
}

export function getSession(): SessionState {
  return state
}

export function resetSession() {
  set(empty())
}

export function useSession<T>(select: (s: SessionState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => select(state),
    () => select(state),
  )
}

export function setRole(role: RoleId) {
  set({ ...state, role })
}

let seq = 0
function nowIso(): string {
  // Local time with the Tashkent offset, matching the contract examples.
  const d = new Date(Date.now() + 5 * 3600_000)
  return d.toISOString().replace(/\.\d{3}Z$/, '+05:00')
}

export function writeAudit(action: AuditAction, target: string, purpose?: string): SessionAuditEntry {
  const role = state.role ?? 'tergovchi'
  seq += 1
  const entry: SessionAuditEntry = {
    id: `local:${Date.now().toString(36)}${seq}`,
    at: nowIso(),
    user: DEMO_USER[role],
    role,
    action,
    target,
    ...(purpose ? { purpose } : {}),
  }
  set({ ...state, audit: [entry, ...state.audit].slice(0, 2000) })
  return entry
}

export function ackAlert(alertId: string) {
  if (state.ackedAlerts.includes(alertId)) return
  set({ ...state, ackedAlerts: [...state.ackedAlerts, alertId] })
  writeAudit('ack_alert', alertId)
}

export function addToGraph(ids: string[]) {
  const next = [...state.graph]
  for (const id of ids) if (!next.includes(id)) next.push(id)
  set({ ...state, graph: next })
}

export function removeFromGraph(id: string) {
  set({ ...state, graph: state.graph.filter((g) => g !== id) })
}

export function setGraph(ids: string[]) {
  set({ ...state, graph: ids })
}

export function clearGraph() {
  set({ ...state, graph: [] })
}

export function mergeCases(caseIds: string[]) {
  const id = `merge:${Date.now().toString(36)}`
  set({ ...state, merges: [...state.merges, { id, caseIds, at: nowIso() }] })
  writeAudit('merge_cases', caseIds.join(','))
  return id
}
