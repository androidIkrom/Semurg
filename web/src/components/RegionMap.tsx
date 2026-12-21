import { useMemo, useState } from 'react'
import type { FeatureCollection, Position } from 'geojson'
import { MAP_SCALE, classOf, quantileBreaks } from '../lib/mapScale'
import { formatDecimal } from '../lib/format'

type Ring = Position[]

function polygonsOf(geom: FeatureCollection['features'][number]['geometry']): Ring[][] {
  if (geom.type === 'Polygon') return [geom.coordinates]
  if (geom.type === 'MultiPolygon') return geom.coordinates
  return []
}

/**
 * A light SVG choropleth of the regions, so the dashboard needs no map library.
 * Equirectangular projection scaled by cos(latitude), which is close enough at Uzbekistan's size.
 */
export function RegionMap({
  fc,
  values,
  names,
  label,
  onPick,
}: {
  fc: FeatureCollection
  values: Map<string, number>
  names: Map<string, string>
  label: string
  onPick?: (id: string) => void
}) {
  const [hover, setHover] = useState('')
  const shapes = useMemo(() => {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    const k = Math.cos((41.3 * Math.PI) / 180)
    const proj = (p: Position): [number, number] => [p[0]! * k, -p[1]!]
    for (const f of fc.features)
      for (const poly of polygonsOf(f.geometry))
        for (const ring of poly)
          for (const p of ring) {
            const [x, y] = proj(p)
            if (x < minX) minX = x
            if (y < minY) minY = y
            if (x > maxX) maxX = x
            if (y > maxY) maxY = y
          }
    const W = 1000
    const s = W / (maxX - minX)
    const H = Math.round((maxY - minY) * s)
    const list = fc.features.map((f) => {
      const id = String(f.properties?.id ?? '')
      const d = polygonsOf(f.geometry)
        .map((poly) =>
          poly
            .map(
              (ring) =>
                'M' +
                ring
                  .map((p) => {
                    const [x, y] = proj(p)
                    return `${((x - minX) * s).toFixed(1)},${((y - minY) * s).toFixed(1)}`
                  })
                  .join('L') +
                'Z',
            )
            .join(''),
        )
        .join('')
      return { id, d }
    })
    return { W, H, list }
  }, [fc])

  const breaks = useMemo(() => quantileBreaks([...values.values()]), [values])
  const hv = hover ? values.get(hover) : undefined

  return (
    <figure className="m-0">
      <svg viewBox={`-8 -8 ${shapes.W + 16} ${shapes.H + 16}`} className="block h-auto w-full" role="img" aria-label={label}>
        {shapes.list.map((s) => {
          const v = values.get(s.id)
          const fill = v === undefined ? '#102552' : MAP_SCALE[classOf(v, breaks)]!
          return (
            <path
              key={s.id}
              d={s.d}
              fill={fill}
              stroke={hover === s.id ? '#eaf4ff' : '#030b24'}
              strokeWidth={hover === s.id ? 3 : 1.5}
              className={onPick ? 'cursor-pointer' : undefined}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover('')}
              onClick={() => onPick?.(s.id)}
            >
              <title>{`${names.get(s.id) ?? s.id}: ${v === undefined ? '–' : formatDecimal(v)}`}</title>
            </path>
          )
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[13px] text-dim">
        <span aria-live="polite" className="min-h-5 text-text">
          {hover ? `${names.get(hover) ?? hover}: ${hv === undefined ? '–' : formatDecimal(hv)}` : label}
        </span>
        <span className="flex items-center gap-1" aria-hidden="true">
          {breaks.length > 0 && <span className="num">{formatDecimal(Math.min(...values.values()))}</span>}
          {MAP_SCALE.map((c) => (
            <span key={c} className="h-2.5 w-6" style={{ background: c }} />
          ))}
          {breaks.length > 0 && <span className="num">{formatDecimal(Math.max(...values.values()))}</span>}
        </span>
      </figcaption>
    </figure>
  )
}
