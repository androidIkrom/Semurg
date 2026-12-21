import { describe, expect, it } from 'vitest'
import type { Link } from '../types/contract'
import { communities, edgeOf, searchPath, shortestPath, type GEdge } from './graph'

const e = (id: string, source: string, target: string, type: GEdge['type'] = 'called', weight = 1): GEdge => ({ id, source, target, type, weight })

describe('edgeOf', () => {
  it('maps both stored copies to one subject -> object edge', () => {
    const out: Link = { id: 'l1', from: 'p:1', to: 'v:1', type: 'owns', dir: 'out', toType: 'vehicle', toLabel: 'V', weight: 1, provenance: [] }
    const back: Link = { ...out, id: 'l1:r', from: 'v:1', to: 'p:1', dir: 'in', toType: 'person', toLabel: 'P' }
    expect(edgeOf(out)).toEqual(edgeOf(back))
    expect(edgeOf(back)).toMatchObject({ id: 'l1', source: 'p:1', target: 'v:1' })
  })
})

describe('shortestPath', () => {
  const edges = [e('1', 'a', 'b'), e('2', 'b', 'c'), e('3', 'c', 'd'), e('4', 'd', 'e'), e('5', 'e', 'f'), e('6', 'a', 'x', 'owns')]
  it('finds the shortest undirected path', () => {
    expect(shortestPath(edges, 'd', 'a')?.nodes).toEqual(['d', 'c', 'b', 'a'])
  })
  it('respects the depth limit', () => {
    expect(shortestPath(edges, 'a', 'e', 4)?.nodes).toHaveLength(5)
    expect(shortestPath(edges, 'a', 'f', 4)).toBeNull()
  })
  it('respects the link-type filter', () => {
    expect(shortestPath(edges, 'b', 'x', 4, new Set(['called']))).toBeNull()
  })
})

describe('searchPath', () => {
  it('loads links level by level until the ends meet', async () => {
    const graph: Record<string, string[]> = { a: ['b'], b: ['a', 'c'], c: ['b', 'd'], d: ['c'] }
    const load = async (id: string): Promise<Link[]> =>
      (graph[id] ?? []).map((to) => ({ id: [id, to].sort().join('-'), from: id, to, type: 'called', dir: 'out', toType: 'phone', toLabel: to, weight: 1, provenance: [] }))
    const r = await searchPath(load, 'a', 'd')
    expect(r?.path.nodes).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('communities', () => {
  it('separates two cliques joined by one weak edge', () => {
    const edges = [e('1', 'a', 'b', 'called', 9), e('2', 'b', 'c', 'called', 9), e('3', 'a', 'c', 'called', 9), e('4', 'x', 'y', 'called', 9), e('5', 'y', 'z', 'called', 9), e('6', 'x', 'z', 'called', 9), e('7', 'c', 'x')]
    const c = communities(['a', 'b', 'c', 'x', 'y', 'z'], edges)
    expect(c.get('a')).toBe(c.get('b'))
    expect(c.get('x')).toBe(c.get('z'))
    expect(c.get('a')).not.toBe(c.get('z'))
  })
})
