import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import cytoscape, { type Core, type ElementDefinition } from 'cytoscape'
import type { LinkType, ObjectType, SearchHit } from '../types/contract'
import { uz } from '../i18n/uz'
import { useClient } from '../data/hooks'
import { communities, edgeOf, searchPath, shortestPath, shortLabel, type GEdge, type GNode, type Path } from '../lib/graph'
import { GraphLegend } from '../components/GraphLegend'
import { linkLabel } from '../lib/links'
import { objectRoute, typeOfId } from '../lib/routes'
import { getSession, setGraph, writeAudit } from '../state/store'
import { TypeIcon } from '../components/TypeIcon'
import { TYPE_PATHS } from '../components/typePaths'
import { PageHeader } from '../components/States'

const EXPAND_LIMIT = 60
const COMMUNITY = ['#5aa9e6', '#f28c38', '#a08bf0', '#3fb68b', '#ef5a5f', '#3fc1c9', '#d38bc4', '#a9bd73']
const SHAPE: Record<ObjectType, cytoscape.Css.NodeShape> = {
  person: 'ellipse',
  vehicle: 'round-rectangle',
  phone: 'round-rectangle',
  card: 'round-rectangle',
  address: 'round-triangle',
  mahalla: 'round-hexagon',
  case: 'round-diamond',
  complaint: 'round-tag',
  camera: 'round-pentagon',
  event: 'ellipse',
  organization: 'round-octagon',
}

/** Fit on node positions only: labels scale with zoom, so including them would feed back. */
function fitNodes(c: Core) {
  const bb = c.nodes().boundingBox({ includeLabels: false, includeOverlays: false })
  const pad = 70
  const z = Math.min((c.width() - 2 * pad) / Math.max(bb.w, 1), (c.height() - 2 * pad) / Math.max(bb.h, 1), 1.3)
  c.zoom(Math.max(0.15, z))
  c.pan({ x: c.width() / 2 - c.zoom() * (bb.x1 + bb.w / 2), y: c.height() / 2 - c.zoom() * (bb.y1 + bb.h / 2) })
}

function iconUri(type: ObjectType): string {
  const d = TYPE_PATHS[type] ?? TYPE_PATHS.event
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="64" height="64"><path d="${d}" fill="none" stroke="#e8eef4" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const STYLE: cytoscape.StylesheetJson = [
  {
    selector: 'node',
    style: {
      width: 46,
      height: 46,
      shape: (n: cytoscape.NodeSingular) => SHAPE[n.data('type') as ObjectType] ?? 'ellipse',
      'background-color': (n: cytoscape.NodeSingular) => n.data('color') ?? '#1e364e',
      'background-image': (n: cytoscape.NodeSingular) => iconUri(n.data('type') as ObjectType),
      'background-width': '58%',
      'background-height': '58%',
      'border-width': 1.5,
      'border-color': '#4a6a88',
      label: 'data(label)',
      color: '#e8eef4',
      'font-family': 'Tutuq, IBM Plex Sans, sans-serif',
      'font-size': 17,
      'font-weight': 500,
      'text-valign': 'bottom',
      'text-margin-y': 6,
      'text-wrap': 'ellipsis',
      'text-max-width': '190px',
      'text-outline-color': '#0f1c2b',
      'text-outline-width': 3,
    },
  },
  { selector: 'node:selected', style: { 'border-color': '#e8b04b', 'border-width': 3 } },
  {
    selector: 'edge',
    style: {
      width: (e: cytoscape.EdgeSingular) => Math.min(5, 1 + Math.log2(1 + (e.data('weight') as number))),
      'line-color': '#3a5875',
      'curve-style': 'bezier',
      'target-arrow-shape': 'triangle',
      'target-arrow-color': '#3a5875',
      'arrow-scale': 0.6,
    },
  },
  { selector: '.faded', style: { opacity: 0.18 } },
  { selector: 'node.onpath', style: { 'border-color': '#e8b04b', 'border-width': 4, color: '#e8b04b' } },
  {
    selector: 'edge.onpath',
    style: {
      'line-color': '#e8b04b',
      'target-arrow-color': '#e8b04b',
      width: 5,
      label: 'data(typeLabel)',
      'font-family': 'Tutuq, IBM Plex Sans, sans-serif',
      'font-size': 14,
      color: '#e8b04b',
      'text-outline-color': '#0f1c2b',
      'text-outline-width': 2,
      'text-rotation': 'autorotate',
      'text-background-color': '#0f1c2b',
      'text-background-opacity': 0.9,
      'text-background-padding': '2px',
    },
  },
]

/** Adds the synthetic marker band on top of the exported picture. */
async function withBanner(dataUrl: string): Promise<string> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const band = 44
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height + band
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0f1c2b'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#e8b04b'
  ctx.fillRect(0, 0, canvas.width, band)
  ctx.fillStyle = '#0f1c2b'
  ctx.font = '600 22px "IBM Plex Sans Condensed", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(uz.app.banner, canvas.width / 2, band / 2)
  ctx.drawImage(img, 0, band)
  return canvas.toDataURL('image/png')
}

export function Graph() {
  const client = useClient()
  const box = useRef<HTMLDivElement>(null)
  const cy = useRef<Core | null>(null)
  const [nodes, setNodes] = useState<Map<string, GNode>>(new Map())
  const [edges, setEdges] = useState<Map<string, GEdge>>(new Map())
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState<Set<LinkType>>(new Set())
  const [colour, setColour] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const [pathEnds, setPathEnds] = useState<{ from?: string; to?: string }>({})
  const [path, setPath] = useState<Path | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const anchor = useRef<string | null>(null)
  // /graf?ids=a,b,c (a scenario link) replaces the working set once, then the URL is cleaned.
  const [params, setParams] = useSearchParams()
  const seed = useRef(params.get('ids'))
  const cleanUrl = useRef(() => setParams({}, { replace: true }))

  /** Add nodes and connect them to what is already on the canvas. */
  const addNodes = useCallback(
    async (incoming: GNode[]) => {
      const all = new Map(nodes)
      for (const n of incoming) if (!all.has(n.id)) all.set(n.id, n)
      const linkLists = await Promise.all(incoming.map((n) => client.links(n.id)))
      const nextEdges = new Map(edges)
      linkLists.flat().forEach((l) => {
        if (all.has(l.to)) {
          const e = edgeOf(l)
          nextEdges.set(e.id, e)
        }
      })
      setNodes(all)
      setEdges(nextEdges)
    },
    [client, nodes, edges],
  )

  // Load the working set saved in the session (search, object cards and cases add to it).
  useEffect(() => {
    let alive = true
    if (seed.current) {
      setGraph(seed.current.split(',').filter(Boolean))
      seed.current = null
      cleanUrl.current()
    }
    const ids = getSession().graph
    ;(async () => {
      const objs = await client.objects(ids)
      const known = new Map(objs.map((o) => [o.id, { id: o.id, type: o.type, label: o.label } as GNode]))
      // Ids from an older export may no longer exist: drop them.
      const list = ids.flatMap((id) => (known.has(id) ? [known.get(id)!] : []))
      const idSet = new Set(list.map((n) => n.id))
      const linkLists = await Promise.all(list.map((n) => client.links(n.id)))
      const es = new Map<string, GEdge>()
      linkLists.flat().forEach((l) => {
        if (idSet.has(l.to)) {
          const e = edgeOf(l)
          es.set(e.id, e)
        }
      })
      if (!alive) return
      setNodes(new Map(list.map((n) => [n.id, n])))
      setEdges(es)
      setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [client])

  // Keep the session working set in step with the canvas.
  useEffect(() => {
    if (ready) setGraph([...nodes.keys()])
  }, [nodes, ready])

  const expand = useCallback(
    async (id: string) => {
      setBusy(true)
      const links = await client.links(id)
      const fresh = links.filter((l) => !nodes.has(l.to))
      const take = fresh.slice(0, EXPAND_LIMIT)
      const all = new Map(nodes)
      for (const l of take) all.set(l.to, { id: l.to, type: l.toType, label: l.toLabel })
      const nextEdges = new Map(edges)
      for (const l of links) if (all.has(l.to)) nextEdges.set(edgeOf(l).id, edgeOf(l))
      // Connect the newcomers to each other and to the rest of the canvas.
      const theirs = await Promise.all(take.map((l) => client.links(l.to)))
      theirs.flat().forEach((l) => {
        if (all.has(l.to)) nextEdges.set(edgeOf(l).id, edgeOf(l))
      })
      anchor.current = id
      setNodes(all)
      setEdges(nextEdges)
      setStatus(uz.graph.expanded(take.length, fresh.length - take.length))
      setBusy(false)
    },
    [client, nodes, edges],
  )
  const expandRef = useRef(expand)
  useEffect(() => {
    expandRef.current = expand
  })

  // Create Cytoscape once.
  useEffect(() => {
    if (!box.current) return
    const c = cytoscape({ container: box.current, style: STYLE, minZoom: 0.15, maxZoom: 3 })
    // Keep labels readable on a projector: at least ~14 px on screen at any zoom.
    const scaleLabels = () => {
      const z = c.zoom()
      const fs = Math.max(16, 14 / z)
      const size = Math.max(46, 30 / z)
      c.style().selector('node').style({ width: size, height: size, 'font-size': fs, 'text-max-width': `${Math.round(fs * 11)}px`, 'text-margin-y': fs * 0.35 }).selector('edge.onpath').style({ 'font-size': Math.max(12, 11 / z) }).update()
    }
    c.on('zoom', scaleLabels)
    c.on('tap', 'node', (e) => setSelected(e.target.id()))
    c.on('dbltap', 'node', (e) => void expandRef.current(e.target.id()))
    c.on('tap', (e) => {
      if (e.target === c) setSelected(null)
    })
    cy.current = c
    // Dev-only handle for browser checks.
    if (import.meta.env.DEV) (window as unknown as { __cy?: Core }).__cy = c
    return () => {
      c.destroy()
      cy.current = null
    }
  }, [])

  const visibleEdges = useMemo(() => [...edges.values()].filter((e) => !hidden.has(e.type)), [edges, hidden])
  const allowed = useMemo(() => {
    const all = new Set<LinkType>([...edges.values()].map((e) => e.type))
    for (const h of hidden) all.delete(h)
    return all
  }, [edges, hidden])
  const community = useMemo(() => (colour ? communities([...nodes.keys()], visibleEdges) : null), [colour, nodes, visibleEdges])

  // Sync elements into Cytoscape.
  useEffect(() => {
    const c = cy.current
    if (!c) return
    const want: ElementDefinition[] = [
      ...[...nodes.values()].map((n) => {
        const idx = community?.get(n.id)
        return { group: 'nodes' as const, data: { id: n.id, type: n.type, label: shortLabel(n), color: idx !== undefined && idx < COMMUNITY.length ? COMMUNITY[idx] : undefined } }
      }),
      ...visibleEdges
        .filter((e) => nodes.has(e.source) && nodes.has(e.target))
        .map((e) => ({ group: 'edges' as const, data: { id: e.id, source: e.source, target: e.target, weight: e.weight, typeLabel: linkLabel({ type: e.type, dir: 'out' }) } })),
    ]
    const wantIds = new Set(want.map((w) => w.data.id!))
    const added: string[] = []
    c.batch(() => {
      c.elements().forEach((el) => {
        if (!wantIds.has(el.id())) el.remove()
      })
      const origin = anchor.current ? c.getElementById(anchor.current) : null
      const base = origin && origin.nonempty() ? origin.position() : { x: 0, y: 0 }
      for (const w of want) {
        const el = c.getElementById(w.data.id!)
        if (el.nonempty()) el.data(w.data)
        else {
          c.add(w.group === 'nodes' ? { ...w, position: { x: base.x + (Math.random() - 0.5) * 80, y: base.y + (Math.random() - 0.5) * 80 } } : w)
          if (w.group === 'nodes') added.push(w.data.id!)
        }
      }
    })
    if (added.length) {
      c.resize()
      const layout = c.layout({
        name: 'cose',
        animate: false,
        randomize: c.nodes().length === added.length,
        fit: true,
        padding: 50,
        nodeRepulsion: () => 250000,
        nodeOverlap: 20,
        idealEdgeLength: () => 95,
        edgeElasticity: () => 100,
        componentSpacing: 90,
        gravity: 60,
        numIter: 1500,
      } as cytoscape.LayoutOptions)
      layout.one('layoutstop', () => fitNodes(c))
      layout.run()
    }
  }, [nodes, visibleEdges, community])

  // Path highlight.
  useEffect(() => {
    const c = cy.current
    if (!c) return
    c.elements().removeClass('onpath faded')
    if (!path) return
    const onPath = new Set([...path.nodes, ...path.edges.map((e) => e.id)])
    c.elements().forEach((el) => {
      el.addClass(onPath.has(el.id()) ? 'onpath' : 'faded')
    })
  }, [path, nodes, edges])

  const findPath = async () => {
    if (!pathEnds.from || !pathEnds.to) return
    setBusy(true)
    setStatus(uz.graph.pathSearching)
    let p = shortestPath(visibleEdges, pathEnds.from, pathEnds.to, 4, allowed)
    if (!p) {
      const found = await searchPath((id) => client.links(id), pathEnds.from, pathEnds.to, 4)
      if (found) {
        p = found.path
        const all = new Map(nodes)
        for (const id of p.nodes) if (!all.has(id)) all.set(id, found.nodes.get(id) ?? { id, type: typeOfId(id) as ObjectType, label: id })
        const es = new Map(edges)
        for (const e of p.edges) es.set(e.id, e)
        anchor.current = pathEnds.from
        setNodes(all)
        setEdges(es)
      }
    }
    setPath(p)
    setStatus(p ? uz.graph.pathFound(p.edges.length) : uz.graph.pathNone)
    setBusy(false)
  }

  const exportPng = async () => {
    const c = cy.current
    if (!c) return
    const url = await withBanner(c.png({ full: true, scale: 2, bg: '#0f1c2b' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'semurg-graf-sintetik.png'
    a.click()
    writeAudit('export', `graf:${nodes.size}`)
  }

  const runSearch = async (e: FormEvent) => {
    e.preventDefault()
    setHits(query.trim() ? await client.search(query, { limit: 8 }) : null)
  }

  const typesPresent = useMemo(() => [...new Set([...edges.values()].map((e) => e.type))].sort(), [edges])
  const sel = selected ? nodes.get(selected) : undefined
  const nameOf = (id?: string) => (id ? (nodes.get(id)?.label ?? id) : uz.graph.pathPick)

  return (
    <>
      <PageHeader title={uz.graph.title} lead={uz.graph.lead}>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={exportPng} disabled={nodes.size === 0}>
            {uz.graph.png}
          </button>
          <button
            type="button"
            className="btn"
            disabled={nodes.size === 0}
            onClick={() => {
              setNodes(new Map())
              setEdges(new Map())
              setPath(null)
              setPathEnds({})
              setSelected(null)
              setStatus('')
            }}
          >
            {uz.graph.clear}
          </button>
        </div>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[15rem_minmax(0,1fr)_15rem]">
        <aside className="space-y-5 text-sm">
          <form onSubmit={runSearch}>
            <label htmlFor="g-add" className="mb-1 block font-medium">
              {uz.graph.add}
            </label>
            <div className="flex gap-2">
              <input id="g-add" className="field" placeholder={uz.graph.addPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="submit" className="btn">
                {uz.top.searchSubmit}
              </button>
            </div>
            {hits && (
              <ul className="m-0 mt-2 list-none space-y-1 p-0">
                {hits.length === 0 && <li className="text-dim">{uz.search.none}</li>}
                {hits.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-raised disabled:opacity-50"
                      disabled={nodes.has(h.id)}
                      onClick={() => {
                        anchor.current = null
                        void addNodes([{ id: h.id, type: h.type, label: h.label }])
                      }}
                    >
                      <TypeIcon type={h.type} className="shrink-0 text-dim" />
                      <span className="truncate">{h.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>

          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1 font-medium">{uz.graph.linkTypes}</legend>
            {typesPresent.map((t) => (
              <label key={t} className="flex items-center gap-2 py-0.5">
                <input
                  type="checkbox"
                  checked={!hidden.has(t)}
                  onChange={() =>
                    setHidden((h) => {
                      const n = new Set(h)
                      if (n.has(t)) n.delete(t)
                      else n.add(t)
                      return n
                    })
                  }
                  className="accent-[var(--color-gold)]"
                />
                {linkLabel({ type: t, dir: 'out' })}
              </label>
            ))}
          </fieldset>

          <label className="flex items-start gap-2">
            <input type="checkbox" checked={colour} onChange={(e) => setColour(e.target.checked)} className="mt-1 accent-[var(--color-gold)]" />
            <span>
              {uz.graph.communities}
              <span className="block text-[12px] text-faint">{uz.graph.communitiesHint}</span>
            </span>
          </label>

          <section aria-labelledby="g-path" className="rounded-md border border-line-soft p-3">
            <h2 id="g-path" className="font-sans text-sm font-medium">
              {uz.graph.path}
            </h2>
            <dl className="m-0 mt-2 space-y-1">
              <div>
                <dt className="text-[12px] text-faint">{uz.graph.pathFrom}</dt>
                <dd className="m-0 truncate">{nameOf(pathEnds.from)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-faint">{uz.graph.pathTo}</dt>
                <dd className="m-0 truncate">{nameOf(pathEnds.to)}</dd>
              </div>
            </dl>
            <button type="button" className="btn btn-primary mt-3 w-full justify-center" disabled={!pathEnds.from || !pathEnds.to || busy} onClick={findPath}>
              {uz.graph.pathFind}
            </button>
          </section>
        </aside>

        <div className="relative h-[560px] overflow-hidden rounded-md border border-line-soft bg-deck xl:h-[calc(100vh-15rem)] xl:min-h-[480px]">
          <div ref={box} className="h-full w-full" aria-label={uz.graph.title} role="img" />
          {ready && nodes.size === 0 && <p className="absolute inset-x-6 top-6 m-0 text-dim">{uz.graph.empty}</p>}
          {!ready && <p className="absolute inset-x-6 top-6 m-0 text-dim">{uz.graph.loading}</p>}
          <p className="absolute bottom-2 left-3 m-0 text-[12px] text-faint" aria-live="polite">
            {uz.graph.nodes(nodes.size, visibleEdges.length)}
            {status && ` · ${status}`}
          </p>
        </div>

        <aside className="text-sm">
          <GraphLegend types={[...new Set([...nodes.values()].map((n) => n.type))]} communities={colour ? new Set(community?.values() ?? []).size : 0} path={path !== null} />
          <h2 className="mt-4 font-sans text-sm font-medium">{uz.graph.selected}</h2>
          {nodes.size > 0 && (
            // The canvas cannot take keyboard focus; this list selects the same nodes.
            <select className="field mt-2 w-full" value={selected ?? ''} onChange={(e) => setSelected(e.target.value || null)} aria-label={uz.graph.pickNode}>
              <option value="">{uz.graph.pickNode}</option>
              {[...nodes.values()]
                .sort((a, b) => a.type.localeCompare(b.type) || a.label.localeCompare(b.label))
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {`${uz.types[n.type]?.one ?? n.type}: ${n.label}`}
                  </option>
                ))}
            </select>
          )}
          {sel ? (
            <div className="mt-2 space-y-3">
              <div className="flex items-start gap-2">
                <TypeIcon type={sel.type} className="mt-1 shrink-0 text-dim" />
                <span className="text-[16px] font-medium">{sel.label}</span>
              </div>
              <div className="text-dim">{uz.types[sel.type]?.one}</div>
              <div className="flex flex-col gap-2">
                <Link to={objectRoute(sel.type, sel.id)} className="btn justify-center no-underline">
                  {uz.graph.openCard}
                </Link>
                <button type="button" className="btn justify-center" disabled={busy} onClick={() => void expand(sel.id)}>
                  {uz.graph.expand}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn justify-center" onClick={() => setPathEnds((p) => ({ ...p, from: sel.id }))}>
                    {uz.graph.setFrom}
                  </button>
                  <button type="button" className="btn justify-center" onClick={() => setPathEnds((p) => ({ ...p, to: sel.id }))}>
                    {uz.graph.setTo}
                  </button>
                </div>
                <button
                  type="button"
                  className="btn justify-center"
                  onClick={() => {
                    const n = new Map(nodes)
                    n.delete(sel.id)
                    setNodes(n)
                    setSelected(null)
                    setPath(null)
                  }}
                >
                  {uz.graph.remove}
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-dim">{uz.graph.selectHint}</p>
          )}
        </aside>
      </div>
    </>
  )
}
