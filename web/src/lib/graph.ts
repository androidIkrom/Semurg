// Graph model for /graf: nodes, deduplicated edges (one per original link id),
// shortest path (BFS) and community detection (label propagation). Pure, testable.
import type { Link, LinkType, ObjectType } from '../types/contract'

export interface GNode {
  id: string
  type: ObjectType
  label: string
}

export interface GEdge {
  id: string // original link id (":r" stripped)
  source: string // subject of the link type
  target: string
  type: LinkType
  weight: number
}

export function originalId(linkId: string): string {
  return linkId.endsWith(':r') ? linkId.slice(0, -2) : linkId
}

/** Edge in subject -> object direction, whichever copy ("out" or "in") we loaded. */
export function edgeOf(l: Link): GEdge {
  const [source, target] = l.dir === 'in' ? [l.to, l.from] : [l.from, l.to]
  return { id: originalId(l.id), source, target, type: l.type, weight: l.weight }
}

export function adjacency(edges: Iterable<GEdge>, allowed?: Set<LinkType>): Map<string, { to: string; edge: GEdge }[]> {
  const adj = new Map<string, { to: string; edge: GEdge }[]>()
  for (const e of edges) {
    if (allowed && !allowed.has(e.type)) continue
    ;(adj.get(e.source) ?? adj.set(e.source, []).get(e.source)!).push({ to: e.target, edge: e })
    ;(adj.get(e.target) ?? adj.set(e.target, []).get(e.target)!).push({ to: e.source, edge: e })
  }
  return adj
}

export interface Path {
  nodes: string[]
  edges: GEdge[]
}

/** Shortest undirected path over loaded edges, at most maxDepth hops. */
export function shortestPath(edges: Iterable<GEdge>, from: string, to: string, maxDepth = 4, allowed?: Set<LinkType>): Path | null {
  if (from === to) return { nodes: [from], edges: [] }
  const adj = adjacency(edges, allowed)
  const prev = new Map<string, { node: string; edge: GEdge }>()
  let frontier = [from]
  const seen = new Set([from])
  for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
    const next: string[] = []
    for (const n of frontier) {
      for (const { to: m, edge } of adj.get(n) ?? []) {
        if (seen.has(m)) continue
        seen.add(m)
        prev.set(m, { node: n, edge })
        if (m === to) return unwind(prev, from, to)
        next.push(m)
      }
    }
    frontier = next
  }
  return null
}

function unwind(prev: Map<string, { node: string; edge: GEdge }>, from: string, to: string): Path {
  const nodes = [to]
  const edges: GEdge[] = []
  let cur = to
  while (cur !== from) {
    const p = prev.get(cur)!
    edges.unshift(p.edge)
    nodes.unshift(p.node)
    cur = p.node
  }
  return { nodes, edges }
}

/**
 * Path search that loads links as it goes (level by level, both ends), so a path is found
 * even between objects whose neighbourhoods are not on the canvas yet.
 */
export async function searchPath(
  loadLinks: (id: string) => Promise<Link[]>,
  from: string,
  to: string,
  maxDepth = 4,
  budget = 1500,
): Promise<{ path: Path; nodes: Map<string, GNode> } | null> {
  const edges = new Map<string, GEdge>()
  const nodes = new Map<string, GNode>()
  const expanded = new Set<string>()
  let frontier = new Set([from, to])
  for (let depth = 0; depth < maxDepth; depth++) {
    const batch = [...frontier].filter((n) => !expanded.has(n)).slice(0, Math.max(0, budget - expanded.size))
    if (batch.length === 0) break
    const results = await Promise.all(batch.map((n) => loadLinks(n)))
    const next = new Set<string>()
    batch.forEach((n, i) => {
      expanded.add(n)
      for (const l of results[i] ?? []) {
        const e = edgeOf(l)
        edges.set(e.id, e)
        if (!nodes.has(l.to)) nodes.set(l.to, { id: l.to, type: l.toType, label: l.toLabel })
        if (!expanded.has(l.to)) next.add(l.to)
      }
    })
    const path = shortestPath(edges.values(), from, to, maxDepth)
    if (path) return { path, nodes }
    frontier = next
  }
  return null
}

/** Deterministic label propagation; returns community index per node (0 = largest). */
export function communities(nodeIds: string[], edges: Iterable<GEdge>, allowed?: Set<LinkType>): Map<string, number> {
  const adj = adjacency(edges, allowed)
  const ids = [...nodeIds].sort()
  const label = new Map(ids.map((id) => [id, id]))
  for (let round = 0; round < 12; round++) {
    let changed = false
    for (const id of ids) {
      const counts = new Map<string, number>()
      for (const { to, edge } of adj.get(id) ?? []) {
        const l = label.get(to)
        if (l) counts.set(l, (counts.get(l) ?? 0) + Math.max(1, Math.log2(1 + edge.weight)))
      }
      if (counts.size === 0) continue
      let best = label.get(id)!
      let bestScore = -1
      for (const [l, c] of [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
        if (c > bestScore) {
          best = l
          bestScore = c
        }
      }
      if (best !== label.get(id)) {
        label.set(id, best)
        changed = true
      }
    }
    if (!changed) break
  }
  const sizes = new Map<string, number>()
  for (const l of label.values()) sizes.set(l, (sizes.get(l) ?? 0) + 1)
  const order = [...sizes.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([l]) => l)
  const index = new Map(order.map((l, i) => [l, i]))
  return new Map(ids.map((id) => [id, index.get(label.get(id)!)!]))
}

/** Short canvas label: a case shows its number only; the side panel keeps the full label. */
export function shortLabel(n: GNode): string {
  if (n.type === 'case') {
    const m = /№\s*(\S+)/.exec(n.label) ?? /([A-Z]{2}-\d{4}-\d+)/.exec(n.label)
    if (m) return m[1]!
  }
  return n.label
}

