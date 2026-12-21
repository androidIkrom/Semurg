import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Feature, FeatureCollection } from 'geojson'
import type { Alert, District, Region, TimelineEvent } from '../types/contract'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { MAP_SCALE as SCALE, classOf, monthsBetween, quantileBreaks } from '../lib/mapScale'
import { formatDateTime, formatDecimal, formatNumber } from '../lib/format'
import { caseRoute, objectRoute, typeOfId } from '../lib/routes'
import { ErrorState, Loading, PageHeader } from '../components/States'

const BOUNDARIES = 'Boundaries: geoBoundaries (OCHA ROCCA, CC BY 3.0 IGO; © OpenStreetMap contributors, ODbL)'
const TILES = 'Map tiles © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const GOLD = '#2f9bff'
const RED = '#ef5a5f'
const TEAL = '#3fc1c9'
const UZ_CENTER: [number, number] = [41.4, 64.6]

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const monthOf = (iso: string) => iso.slice(0, 7)

function Legend({ breaks }: { breaks: number[] }) {
  if (breaks.length === 0) return null
  const edges = [0, ...breaks]
  return (
    <div className="text-[13px]">
      <div className="mb-1.5 text-dim">{uz.map.rateLegend}</div>
      <ul className="m-0 list-none space-y-1 p-0">
        {SCALE.map((c, i) => (
          <li key={c} className="flex items-center gap-2">
            <span className="h-3 w-6 rounded-sm" style={{ background: c }} aria-hidden="true" />
            <span className="num">
              {formatDecimal(edges[i]!)}
              {i < breaks.length ? ` – ${formatDecimal(breaks[i]!)}` : ' +'}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border border-dashed border-text" aria-hidden="true" />
          <span className="text-dim">{uz.map.noPolygon}</span>
        </li>
      </ul>
    </div>
  )
}

export function MapView() {
  const [params, setParams] = useSearchParams()
  const regionId = params.get('region') ?? ''
  const objectId = params.get('object') ?? ''

  const regions = useQuery('regions', (c) => c.regions())
  const districts = useQuery('districts', (c) => c.districts())
  const geoRegions = useQuery('geo:regions', (c) => c.geoRegions())
  const geoDistricts = useQuery('geo:districts', (c) => c.geoDistricts())
  const risk = useQuery('risk', (c) => c.risk())
  const alerts = useQuery('alerts', (c) => c.alerts())
  const regionStats = useQuery('stats:regions:all', async (c) => {
    const list = await c.regions()
    const sets = await Promise.all(list.map((r) => c.statsRegion(r.id).catch(() => null)))
    return new Map(list.map((r, i) => [r.id, sets[i]]))
  })
  const districtFc = useQuery(`fc:d:${regionId}`, (c) => (regionId ? c.forecastDistricts(regionId) : Promise.resolve([])))
  const mahallas = useQuery(`mahallas:${regionId}`, (c) => (regionId ? c.mahallas(regionId) : Promise.resolve([])))
  const incidents = useQuery(`incidents:${regionId || 'all'}`, async (c) => {
    if (regionId) return c.incidents(regionId)
    const list = await c.regions()
    return (await Promise.all(list.map((r) => c.incidents(r.id)))).flat()
  })
  const cameraObjs = useQuery('alerts:cameras', async (c) => {
    const al = (await c.alerts()).filter((a) => a.kind === 'watchlist_camera')
    const ids = [...new Set(al.flatMap((a) => a.objectIds.filter((id) => typeOfId(id) === 'camera')))]
    return c.objects(ids)
  })
  const route = useQuery(`route:${objectId}`, async (c) => {
    if (!objectId) return { object: null, events: [] as TimelineEvent[] }
    const [object, events] = await Promise.all([c.object(objectId), c.events(objectId)])
    const located = events.filter((e) => e.geo).sort((a, b) => a.at.localeCompare(b.at))
    const last = located[located.length - 1]
    const from = last ? Date.parse(last.at) - 24 * 3600 * 1000 : 0
    return { object, events: located.filter((e) => Date.parse(e.at) >= from) }
  })

  // Point layers are dense nationally and compete with a route, so they open with a region only.
  // The toggles still override this until the scope changes again.
  const detail = Boolean(regionId) && !objectId
  const [layers, setLayers] = useState({ incidents: detail, red: detail, density: false, cameras: true })
  const [scopeKey, setScopeKey] = useState(`${regionId}|${objectId}`)
  if (scopeKey !== `${regionId}|${objectId}`) {
    setScopeKey(`${regionId}|${objectId}`)
    setLayers((l) => ({ ...l, incidents: detail, red: detail }))
  }
  const [win, setWin] = useState(3)
  const [untilIdx, setUntilIdx] = useState(-1)
  const [selDistrict, setSelDistrict] = useState('')

  const regionById = useMemo(() => new Map((regions.data ?? []).map((r) => [r.id, r])), [regions.data])
  const districtById = useMemo(() => new Map((districts.data ?? []).map((d) => [d.id, d])), [districts.data])
  const region: Region | undefined = regionById.get(regionId)

  // Crimes per 10 000 people over the last 12 months: regions from stats, districts from the forecast history.
  const rates = useMemo(() => {
    const out = new Map<string, number>()
    if (!regionId) {
      for (const r of regions.data ?? []) {
        const pts = regionStats.data?.get(r.id)?.total.points ?? []
        if (pts.length && r.population) out.set(r.id, (pts.slice(-12).reduce((a, p) => a + p.value, 0) / r.population) * 1e4)
      }
    } else {
      for (const f of districtFc.data ?? []) {
        const d = districtById.get(f.scopeId)
        if (f.crimeType !== 'all' || !d?.population) continue
        out.set(f.scopeId, (f.history.slice(-12).reduce((a, p) => a + p.value, 0) / d.population) * 1e4)
      }
    }
    return out
  }, [regionId, regions.data, regionStats.data, districtFc.data, districtById])
  const breaks = useMemo(() => quantileBreaks([...rates.values()]), [rates])

  const redBy = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of risk.data ?? []) if (r.category === 'red') m.set(regionId ? r.districtId : r.regionId, (m.get(regionId ? r.districtId : r.regionId) ?? 0) + 1)
    return m
  }, [risk.data, regionId])

  const months = useMemo(() => {
    const list = incidents.data ?? []
    if (list.length === 0) return []
    let lo = list[0]!.at
    let hi = lo
    for (const i of list) {
      if (i.at < lo) lo = i.at
      if (i.at > hi) hi = i.at
    }
    return monthsBetween(monthOf(lo), monthOf(hi))
  }, [incidents.data])
  const until = months[untilIdx < 0 || untilIdx >= months.length ? months.length - 1 : untilIdx] ?? ''
  const fromMonth = win === 0 ? '' : (months[Math.max(0, months.indexOf(until) - win + 1)] ?? '')
  const shownIncidents = useMemo(
    () => (incidents.data ?? []).filter((i) => monthOf(i.at) <= until && (!fromMonth || monthOf(i.at) >= fromMonth)),
    [incidents.data, until, fromMonth],
  )

  // --- Leaflet ---
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const groups = useRef<Record<string, L.LayerGroup>>({})

  useEffect(() => {
    if (!box.current) return
    const map = L.map(box.current, { preferCanvas: true, zoomSnap: 0.25, minZoom: 5, maxZoom: 17 }).setView(UZ_CENTER, 6)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: TILES, className: 'map-tiles', maxZoom: 19 }).addTo(map)
    map.attributionControl.setPrefix(false)
    map.attributionControl.addAttribution(BOUNDARIES)
    for (const k of ['base', 'points', 'density', 'incidents', 'red', 'cameras', 'route']) groups.current[k] = L.layerGroup().addTo(map)
    mapRef.current = map
    if (import.meta.env.DEV) (window as unknown as { __map?: L.Map }).__map = map
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      map.remove()
      mapRef.current = null
      groups.current = {}
    }
  }, [])

  // Choropleth: regions nationally, the region's districts after a drill-down.
  useEffect(() => {
    const map = mapRef.current
    const base = groups.current.base
    const points = groups.current.points
    if (!map || !base || !points) return
    base.clearLayers()
    points.clearLayers()
    const fc: FeatureCollection | undefined = regionId ? geoDistricts.data : geoRegions.data
    if (!fc) return
    const ids = new Set<string>()
    const nameOf = (id: string) => (regionId ? districtById.get(id)?.name : regionById.get(id)?.name) ?? id
    const tip = (id: string, extra = '') => {
      const r = rates.get(id)
      const red = redBy.get(id) ?? 0
      return `<strong>${esc(nameOf(id))}</strong><br>${uz.map.rate}: ${r === undefined ? '–' : formatDecimal(r)}<br>${uz.map.redCount}: ${red}${extra}`
    }
    const colour = (id: string) => {
      const r = rates.get(id)
      return r === undefined ? '#102552' : SCALE[classOf(r, breaks)]!
    }
    const layer = L.geoJSON(fc, {
      filter: (f: Feature) => {
        const id = String(f.properties?.id ?? '')
        return regionId ? districtById.get(id)?.regionId === regionId : true
      },
      style: (f?: Feature) => {
        const id = String(f?.properties?.id ?? '')
        const sel = id === selDistrict
        return { color: sel ? GOLD : '#030b24', weight: sel ? 3 : 1.2, fillColor: colour(id), fillOpacity: objectId ? 0.1 : 0.42 }
      },
      onEachFeature: (f, l) => {
        const id = String(f.properties?.id ?? '')
        ids.add(id)
        l.bindTooltip(tip(id), { sticky: true, className: 'map-tip' })
        l.on('click', () => (regionId ? setSelDistrict(id) : setParams({ region: id })))
      },
    }).addTo(base)
    // Districts with no polygon in the boundary set: a dashed marker at their centre.
    if (regionId) {
      for (const d of districts.data ?? []) {
        if (d.regionId !== regionId || ids.has(d.id)) continue
        L.circleMarker(d.center, { radius: 11, color: d.id === selDistrict ? GOLD : '#eaf4ff', weight: 2, dashArray: '3 3', fillColor: colour(d.id), fillOpacity: 0.8 })
          .bindTooltip(tip(d.id, `<br><em>${uz.map.noPolygon}</em>`), { className: 'map-tip' })
          .on('click', () => setSelDistrict(d.id))
          .addTo(points)
      }
    }
    if (!objectId) {
      const target = regionId ? layer.getBounds() : null
      if (target && target.isValid()) map.fitBounds(target, { padding: [24, 24] })
      else if (!regionId) map.fitBounds(layer.getBounds(), { padding: [12, 12] })
    }
  }, [regionId, geoRegions.data, geoDistricts.data, rates, breaks, redBy, districts.data, districtById, regionById, selDistrict, objectId, setParams])

  // Incidents and their density.
  useEffect(() => {
    const g = groups.current.incidents
    const d = groups.current.density
    if (!g || !d) return
    g.clearLayers()
    d.clearLayers()
    if (layers.incidents) {
      for (const i of shownIncidents) {
        const link = i.caseId ? `<br><a href="#${caseRoute(i.caseId)}">${uz.map.case}: ${esc(i.caseId.replace(/^case:/, ''))}</a>` : ''
        L.circleMarker(i.geo, { radius: regionId ? 5.5 : 3.5, color: '#030b24', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1 })
          .bindPopup(`<strong>${esc(uz.crime[i.crimeType] ?? i.crimeType)}</strong><br>${esc(formatDateTime(i.at))}${link}`)
          .addTo(g)
      }
    }
    if (layers.density) {
      const cell = regionId ? 0.02 : 0.25
      const bins = new Map<string, { n: number; lat: number; lon: number }>()
      for (const i of shownIncidents) {
        const k = `${Math.floor(i.geo[0] / cell)}:${Math.floor(i.geo[1] / cell)}`
        const b = bins.get(k) ?? { n: 0, lat: 0, lon: 0 }
        b.n++
        b.lat += i.geo[0]
        b.lon += i.geo[1]
        bins.set(k, b)
      }
      const max = Math.max(1, ...[...bins.values()].map((b) => b.n))
      for (const b of bins.values()) {
        L.circleMarker([b.lat / b.n, b.lon / b.n], { radius: 8 + 26 * Math.sqrt(b.n / max), stroke: false, fillColor: GOLD, fillOpacity: 0.15 + 0.4 * (b.n / max), interactive: false }).addTo(d)
      }
    }
  }, [shownIncidents, layers.incidents, layers.density, regionId])

  // Red mahallas: counted per district nationally, one marker per mahalla inside a region.
  useEffect(() => {
    const g = groups.current.red
    if (!g) return
    g.clearLayers()
    if (!layers.red) return
    if (!regionId) {
      const perDistrict = new Map<string, number>()
      for (const r of risk.data ?? []) if (r.category === 'red') perDistrict.set(r.districtId, (perDistrict.get(r.districtId) ?? 0) + 1)
      for (const [id, n] of perDistrict) {
        const d: District | undefined = districtById.get(id)
        if (!d) continue
        L.circleMarker(d.center, { radius: 3 + 2.2 * Math.sqrt(n), color: '#030b24', weight: 2, fillColor: RED, fillOpacity: 1 })
          .bindTooltip(`<strong>${esc(d.name)}</strong><br>${uz.map.redCount}: ${n}`, { className: 'map-tip' })
          .addTo(g)
      }
      return
    }
    const riskById = new Map((risk.data ?? []).map((r) => [r.mahallaId, r]))
    for (const m of mahallas.data ?? []) {
      const r = riskById.get(m.id)
      if ((r?.category ?? m.category) !== 'red') continue
      L.circleMarker(m.center, { radius: 7, color: '#030b24', weight: 2.5, fillColor: RED, fillOpacity: 1 })
        .bindPopup(
          `<strong>${esc(m.name)}</strong><br>${esc(districtById.get(m.districtId)?.name ?? '')}${r ? `<br>${uz.forecast.colScore}: ${formatDecimal(r.score)}` : ''}<br><a href="#/prognoz?scope=mahalla&id=${encodeURIComponent(m.id)}">${uz.map.openForecast}</a>`,
        )
        .addTo(g)
    }
  }, [layers.red, regionId, risk.data, mahallas.data, districtById])

  // Watchlist camera hits from the alerts.
  useEffect(() => {
    const g = groups.current.cameras
    if (!g) return
    g.clearLayers()
    if (!layers.cameras) return
    const cams = new Map((cameraObjs.data ?? []).map((o) => [o.id, o]))
    for (const a of (alerts.data ?? []) as Alert[]) {
      if (a.kind !== 'watchlist_camera' || (regionId && a.regionId !== regionId)) continue
      const cam = a.objectIds.map((id) => cams.get(id)).find((o) => o?.geo)
      if (!cam?.geo) continue
      const target = a.objectIds.find((id) => typeOfId(id) !== 'camera')
      const links = target
        ? `<br><a href="#/xarita?object=${encodeURIComponent(target)}">${uz.map.route}</a> · <a href="#${objectRoute(typeOfId(target), target)}">${uz.map.openCard}</a>`
        : ''
      L.circleMarker(cam.geo, { radius: 8, color: '#030b24', weight: 2, fillColor: TEAL, fillOpacity: 0.95 })
        .bindPopup(`<strong>${esc(a.title)}</strong><br>${esc(a.detail)}<br>${esc(formatDateTime(a.at))}${links}`)
        .addTo(g)
    }
  }, [layers.cameras, alerts.data, cameraObjs.data, regionId])

  // A route: the object's located events over its last 24 hours.
  useEffect(() => {
    const map = mapRef.current
    const g = groups.current.route
    if (!map || !g) return
    g.clearLayers()
    const ev = route.data?.events ?? []
    if (!objectId || ev.length === 0) return
    const pts = ev.map((e) => e.geo!) as L.LatLngExpression[]
    L.polyline(pts, { color: '#030b24', weight: 8, opacity: 0.7 }).addTo(g)
    L.polyline(pts, { color: GOLD, weight: 4, dashArray: '8 6' }).addTo(g)
    ev.forEach((e, i) => {
      L.marker(e.geo!, { icon: L.divIcon({ className: 'map-step', html: `<span>${i + 1}</span>`, iconSize: [26, 26] }) })
        .bindPopup(`<strong>${i + 1}. ${esc(e.title)}</strong><br>${esc(formatDateTime(e.at))}`)
        .addTo(g)
    })
    map.fitBounds(L.latLngBounds(pts as L.LatLngTuple[]), { padding: [60, 60], maxZoom: 13 })
  }, [route.data, objectId])

  const core = [regions, districts, geoRegions, geoDistricts]
  const failed = core.find((q) => q.status === 'error')
  const sel = selDistrict ? districtById.get(selDistrict) : undefined
  const toggle = (k: keyof typeof layers) => setLayers((l) => ({ ...l, [k]: !l[k] }))

  return (
    <>
      <PageHeader title={region ? `${uz.map.title}: ${region.name}` : uz.map.title} lead={uz.map.lead} />
      {failed && failed.status === 'error' ? <ErrorState error={failed.error} onRetry={failed.reload} /> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="relative h-[560px] overflow-hidden rounded-lg border border-line-soft xl:h-[calc(100vh-16rem)]">
          <div ref={box} className="h-full w-full bg-ink" aria-label={uz.map.title} role="region" />
          {core.some((q) => q.status === 'loading') && (
            <div className="absolute inset-0 grid place-items-center bg-ink/60">
              <Loading />
            </div>
          )}
        </div>
        <aside className="space-y-6 text-sm">
          {route.data?.object && (
            <section aria-labelledby="route" className="rounded-md border border-gold/60 bg-panel/70 p-3">
              <h2 id="route" className="font-sans text-sm font-medium text-gold">
                {uz.map.route}: {route.data.object.label}
              </h2>
              {route.data.events.length === 0 ? (
                <p className="m-0 mt-1 text-dim">{uz.map.routeNone}</p>
              ) : (
                <>
                  <p className="m-0 mt-1 text-dim">{uz.map.routeLead(route.data.events.length)}</p>
                  <ol className="m-0 mt-2 list-none space-y-1.5 p-0 text-[13px]">
                    {route.data.events.map((e, i) => (
                      <li key={e.id} className="grid grid-cols-[1.4rem_1fr] gap-1.5">
                        <span className="num font-semibold text-gold">{i + 1}</span>
                        <span>
                          {e.title.replace(/^Kamera:\s*/, '')}
                          <span className="block text-faint">{formatDateTime(e.at)}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              <Link className="btn mt-3 w-full justify-center" to={objectRoute(route.data.object.type, route.data.object.id)}>
                {uz.map.openCard}
              </Link>
            </section>
          )}

          <section aria-label={region?.name ?? uz.map.country}>
            <h2 className="font-sans text-[17px] font-medium">{region?.name ?? uz.map.country}</h2>
            {region ? (
              <dl className="m-0 mt-2 grid grid-cols-2 gap-y-1">
                <dt className="text-dim">{uz.map.population}</dt>
                <dd className="num m-0 text-right">{formatNumber(region.population)}</dd>
                <dt className="text-dim">{uz.map.redCount}</dt>
                <dd className="num m-0 text-right text-risk-red">{(risk.data ?? []).filter((r) => r.regionId === region.id && r.category === 'red').length}</dd>
              </dl>
            ) : (
              <p className="m-0 mt-1 text-dim">{uz.map.hint}</p>
            )}
            {region && (
              <div className="mt-3 flex flex-col gap-2">
                <Link className="btn justify-center" to={`/prognoz?scope=region&id=${encodeURIComponent(region.id)}`}>
                  {uz.map.openForecast}
                </Link>
                <button
                  type="button"
                  className="btn justify-center"
                  onClick={() => {
                    setSelDistrict('')
                    setParams({})
                  }}
                >
                  {uz.map.back}
                </button>
              </div>
            )}
          </section>

          {sel && (
            <section aria-label={sel.name} className="rounded-md border border-line-soft bg-panel/60 p-3">
              <h3 className="m-0 font-sans text-[15px] font-medium">{sel.name}</h3>
              <dl className="m-0 mt-2 grid grid-cols-2 gap-y-1">
                <dt className="text-dim">{uz.map.rate}</dt>
                <dd className="num m-0 text-right">{rates.has(sel.id) ? formatDecimal(rates.get(sel.id)!) : '–'}</dd>
                <dt className="text-dim">{uz.map.population}</dt>
                <dd className="num m-0 text-right">{formatNumber(sel.population)}</dd>
                <dt className="text-dim">{uz.map.redCount}</dt>
                <dd className="num m-0 text-right text-risk-red">{redBy.get(sel.id) ?? 0}</dd>
              </dl>
              <Link className="btn mt-3 w-full justify-center" to={`/prognoz?scope=district&id=${encodeURIComponent(sel.id)}`}>
                {uz.map.openForecast}
              </Link>
            </section>
          )}

          <Legend breaks={breaks} />

          <fieldset className="border-0 p-0">
            <legend className="mb-1.5 font-medium">{uz.map.layers}</legend>
            {(
              [
                ['incidents', uz.map.layerIncidents, '#eaf4ff'],
                ['density', uz.map.layerDensity, GOLD],
                ['red', uz.map.layerRed, RED],
                ['cameras', uz.map.layerCameras, TEAL],
              ] as const
            ).map(([k, label, c]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 py-0.5">
                <input type="checkbox" className="accent-gold" checked={layers[k]} onChange={() => toggle(k)} />
                <span className="size-2.5 rounded-full" style={{ background: c }} aria-hidden="true" />
                {label}
              </label>
            ))}
          </fieldset>

          {months.length > 0 && (
            <fieldset className="border-0 p-0">
              <legend className="mb-1.5 font-medium">{uz.map.period}</legend>
              <input
                type="range"
                className="w-full accent-gold"
                min={0}
                max={months.length - 1}
                value={months.indexOf(until)}
                onChange={(e) => setUntilIdx(Number(e.target.value))}
                aria-label={uz.map.period}
                aria-valuetext={uz.map.until(until)}
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="num">{win === 0 ? `${months[0]} – ${until}` : fromMonth === until ? until : `${fromMonth} – ${until}`}</span>
                <select className="field w-28 py-1" value={win} onChange={(e) => setWin(Number(e.target.value))} aria-label={uz.map.window}>
                  {[1, 3, 12, 0].map((w) => (
                    <option key={w} value={w}>
                      {uz.map.windows[w]}
                    </option>
                  ))}
                </select>
              </div>
              <p className="m-0 mt-1 text-[13px] text-faint" aria-live="polite">
                {uz.map.shown(shownIncidents.length)}
              </p>
            </fieldset>
          )}
        </aside>
      </div>
    </>
  )
}

