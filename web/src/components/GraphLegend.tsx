import type { ObjectType } from '../types/contract'
import { uz } from '../i18n/uz'

// SVG outlines matching the Cytoscape node shapes used on /graf.
const SHAPES: Record<ObjectType, string> = {
  person: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z',
  event: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z',
  vehicle: 'M3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2Z',
  phone: 'M3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2Z',
  card: 'M3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2Z',
  case: 'M8 1.5 14.5 8 8 14.5 1.5 8Z',
  address: 'M8 2 14.5 14h-13Z',
  mahalla: 'M4.5 2h7L15 8l-3.5 6h-7L1 8Z',
  complaint: 'M2 3h8.5L14.5 8l-4 5H2Z',
  camera: 'M8 1.5l6.5 4.7-2.5 7.8H4l-2.5-7.8Z',
  organization: 'M5.3 1.5h5.4l3.8 3.8v5.4l-3.8 3.8H5.3l-3.8-3.8V5.3Z',
}
const COMMUNITY = ['#5aa9e6', '#f28c38', '#a08bf0', '#3fb68b', '#ef5a5f', '#3fc1c9']

export function GraphLegend({ types, communities, path }: { types: ObjectType[]; communities: number; path: boolean }) {
  if (types.length === 0) return null
  return (
    <div className="rounded-md border border-line-soft p-2.5 text-[12px] text-dim">
      <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0">
        {types.map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d={SHAPES[t] ?? SHAPES.event} fill="#1e364e" stroke="#9fb2c6" strokeWidth="1.2" />
            </svg>
            {uz.types[t]?.one ?? t}
          </li>
        ))}
      </ul>
      {communities > 1 && (
        <p className="m-0 mt-2 flex items-center gap-1.5">
          <span className="flex gap-0.5" aria-hidden="true">
            {COMMUNITY.slice(0, Math.min(communities, COMMUNITY.length)).map((c) => (
              <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />
            ))}
          </span>
          {uz.graph.legendCommunity}
        </p>
      )}
      <p className="m-0 mt-1">{uz.graph.legendArrow}</p>
      {path && <p className="m-0 mt-1 text-gold">{uz.graph.legendPath}</p>}
    </div>
  )
}
