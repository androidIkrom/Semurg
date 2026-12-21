// DataClient: the only way screens read data. Shapes come from contracts/contract.ts.
// StaticClient reads the generated bundle under BASE_URL/data/; FixtureClient serves the
// same paths from web/src/fixtures/ until the exporter is connected; ApiClient is the final mode.
import type { FeatureCollection } from 'geojson'
import type {
  Alert,
  AuditEntry,
  CaseSummary,
  CauseEntry,
  District,
  EntityResolutionStats,
  Forecast,
  Incident,
  Link,
  Mahalla,
  MahallaRisk,
  Manifest,
  ObjectType,
  OntologyObject,
  Region,
  Scenario,
  SearchHit,
  SeriesSet,
  SourceInfo,
  TimelineEvent,
  WatchItem,
} from '../types/contract'
import { normalize, queryTokens, searchPlan } from '../lib/normalize'
import { shardOf } from '../lib/shard'

export type DataMode = 'static' | 'fixtures' | 'api'

export interface SearchOptions {
  type?: ObjectType
  limit?: number
}

export interface DataClient {
  readonly mode: DataMode
  manifest(): Promise<Manifest>
  regions(): Promise<Region[]>
  districts(): Promise<District[]>
  mahallas(regionId: string): Promise<Mahalla[]>
  geoRegions(): Promise<FeatureCollection>
  geoDistricts(): Promise<FeatureCollection>
  sources(): Promise<SourceInfo[]>
  erStats(): Promise<EntityResolutionStats>
  object(id: string): Promise<OntologyObject | null>
  objects(ids: string[]): Promise<OntologyObject[]>
  links(id: string): Promise<Link[]>
  events(id: string): Promise<TimelineEvent[]>
  search(query: string, options?: SearchOptions): Promise<SearchHit[]>
  /** Recent cases: last 90 days, every case with linked cases, scenario cases. */
  cases(): Promise<CaseSummary[]>
  /** Every case of one region. */
  casesRegion(regionId: string): Promise<CaseSummary[]>
  incidents(regionId: string): Promise<Incident[]>
  statsNational(): Promise<SeriesSet>
  statsRegion(regionId: string): Promise<SeriesSet>
  forecastRegions(): Promise<Forecast[]>
  forecastDistricts(regionId: string): Promise<Forecast[]>
  forecastMahallas(districtId: string): Promise<Forecast[]>
  risk(): Promise<MahallaRisk[]>
  causes(): Promise<CauseEntry[]>
  alerts(): Promise<Alert[]>
  watchlist(): Promise<WatchItem[]>
  scenarios(): Promise<Scenario[]>
  auditSeed(): Promise<AuditEntry[]>
}

export class NotFoundError extends Error {
  constructor(path: string) {
    super(`${path} topilmadi`)
    this.name = 'NotFoundError'
  }
}

/** Rank a search hit against the query; 0 means no match. Exported for tests. */
export function matchScore(hit: SearchHit, query: string): number {
  const whole = normalize(query)
  if (!whole) return 0
  const terms = hit.terms
  let score = 0
  if (terms.some((t) => t === whole)) score = 100
  else if (terms.some((t) => t.startsWith(whole))) score = 60
  else if (terms.some((t) => t.includes(whole))) score = 30
  else {
    const tokens = queryTokens(query)
    if (tokens.length > 1 && tokens.every((tok) => terms.some((t) => t.startsWith(tok)))) score = 50
    else if (tokens.length > 1 && tokens.every((tok) => terms.some((t) => t.includes(tok)))) score = 20
  }
  if (score === 0) return 0
  return score + Math.min(hit.score ?? 0, 10)
}

/** A person record that entity resolution could not tie to the population register ("person:U<source>-<record>"). */
export const isUnresolved = (h: SearchHit) => h.type === 'person' && h.id.startsWith('person:U')

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * Order hits of equal match quality: register-resolved before unresolved records, then watch-listed
 * objects, then more case links, more links, more source systems, then name, then id. A bundle
 * exported before degree existed reads it as 0.
 */
export function compareHits(watched: ReadonlySet<string> = new Set()) {
  return (a: { h: SearchHit; s: number }, b: { h: SearchHit; s: number }): number =>
    b.s - a.s ||
    Number(isUnresolved(a.h)) - Number(isUnresolved(b.h)) ||
    Number(watched.has(b.h.id)) - Number(watched.has(a.h.id)) ||
    num(b.h.caseLinks) - num(a.h.caseLinks) ||
    num(b.h.degree) - num(a.h.degree) ||
    b.h.sources.length - a.h.sources.length ||
    a.h.label.localeCompare(b.h.label) ||
    // Last, the id in code-unit order: pinned scenario ids (person:000…) come before random PINFLs.
    (a.h.id < b.h.id ? -1 : a.h.id > b.h.id ? 1 : 0)
}

/** Shared implementation over a JSON file reader with the bundle layout from the contract. */
abstract class BundleClient implements DataClient {
  abstract readonly mode: DataMode
  private cache = new Map<string, Promise<unknown>>()

  protected abstract read(path: string): Promise<unknown>

  protected get<T>(path: string): Promise<T> {
    let p = this.cache.get(path)
    if (!p) {
      p = this.read(path)
      p.catch(() => this.cache.delete(path))
      this.cache.set(path, p)
    }
    return p as Promise<T>
  }

  /** Optional per-scope files (a region without incidents, a shard without links). */
  protected async getOr<T>(path: string, fallback: T): Promise<T> {
    try {
      return await this.get<T>(path)
    } catch (e) {
      if (e instanceof NotFoundError) return fallback
      throw e
    }
  }

  private async shard(id: string): Promise<number> {
    const m = await this.manifest()
    return shardOf(id, m.shards)
  }

  manifest() {
    return this.get<Manifest>('manifest.json')
  }
  regions() {
    return this.get<Region[]>('admin/regions.json')
  }
  districts() {
    return this.get<District[]>('admin/districts.json')
  }
  mahallas(regionId: string) {
    return this.getOr<Mahalla[]>(`admin/mahallas/${regionId}.json`, [])
  }
  geoRegions() {
    return this.get<FeatureCollection>('geo/regions.geojson')
  }
  geoDistricts() {
    return this.get<FeatureCollection>('geo/districts.geojson')
  }
  sources() {
    return this.get<SourceInfo[]>('sources.json')
  }
  erStats() {
    return this.get<EntityResolutionStats>('er_stats.json')
  }
  async object(id: string) {
    const shard = await this.getOr<Record<string, OntologyObject>>(`objects/${await this.shard(id)}.json`, {})
    return shard[id] ?? null
  }
  async objects(ids: string[]) {
    const found = await Promise.all(ids.map((id) => this.object(id)))
    return found.filter((o): o is OntologyObject => o !== null)
  }
  async links(id: string) {
    const shard = await this.getOr<Record<string, Link[]>>(`links/${await this.shard(id)}.json`, {})
    return shard[id] ?? []
  }
  async events(id: string) {
    const shard = await this.getOr<Record<string, TimelineEvent[]>>(`events/${await this.shard(id)}.json`, {})
    return shard[id] ?? []
  }
  async search(query: string, options: SearchOptions = {}) {
    const plan = searchPlan(query)
    if (plan.kind === 'short') return []
    // The watchlist ranks equal matches, so it loads with the index files (cached after the first search).
    const [watch, ...files] = await Promise.all([
      this.getOr<WatchItem[]>('watchlist.json', []),
      ...plan.keys.map((k) => this.getOr<SearchHit[]>(`search/${k}.json`, [])),
    ])
    const watched = new Set(watch.map((w) => w.objectId))
    // A hit can sit in several key files (one per word); merge its terms.
    const merged = new Map<string, SearchHit>()
    for (const hits of files) {
      for (const h of hits) {
        const seen = merged.get(h.id)
        if (seen) seen.terms = [...new Set([...seen.terms, ...h.terms])]
        else merged.set(h.id, { ...h, terms: [...h.terms] })
      }
    }
    const scored: { h: SearchHit; s: number }[] = []
    for (const h of merged.values()) {
      if (options.type && h.type !== options.type) continue
      const s =
        plan.kind === 'digits'
          ? h.terms.some((t) => t === plan.q)
            ? 100
            : h.terms.some((t) => t.startsWith(plan.q))
              ? 60
              : 0
          : matchScore(h, query)
      if (s > 0) scored.push({ h, s })
    }
    return scored
      .sort(compareHits(watched))
      .slice(0, options.limit ?? 200)
      .map((x) => x.h)
  }
  cases() {
    return this.get<CaseSummary[]>('cases/index.json')
  }
  casesRegion(regionId: string) {
    return this.getOr<CaseSummary[]>(`cases/regions/${regionId}.json`, [])
  }
  incidents(regionId: string) {
    return this.getOr<Incident[]>(`incidents/${regionId}.json`, [])
  }
  statsNational() {
    return this.get<SeriesSet>('stats/national.json')
  }
  statsRegion(regionId: string) {
    return this.get<SeriesSet>(`stats/regions/${regionId}.json`)
  }
  forecastRegions() {
    return this.getOr<Forecast[]>('forecast/regions.json', [])
  }
  forecastDistricts(regionId: string) {
    return this.getOr<Forecast[]>(`forecast/districts/${regionId}.json`, [])
  }
  forecastMahallas(districtId: string) {
    return this.getOr<Forecast[]>(`forecast/mahallas/${districtId}.json`, [])
  }
  risk() {
    return this.getOr<MahallaRisk[]>('risk/mahallas.json', [])
  }
  causes() {
    return this.getOr<CauseEntry[]>('causes.json', [])
  }
  alerts() {
    return this.getOr<Alert[]>('alerts.json', [])
  }
  watchlist() {
    return this.getOr<WatchItem[]>('watchlist.json', [])
  }
  scenarios() {
    return this.getOr<Scenario[]>('scenarios.json', [])
  }
  auditSeed() {
    return this.getOr<AuditEntry[]>('audit_seed.json', [])
  }
}

export class StaticClient extends BundleClient {
  readonly mode = 'static' as const
  private readonly root: string

  constructor(root = `${import.meta.env.BASE_URL}data/`) {
    super()
    this.root = root
  }

  protected async read(path: string): Promise<unknown> {
    // Big sharded files ship gzipped as <name>.json.gz.
    return this.fetchJson(GZ_PREFIXES.some((p) => path.startsWith(p)) ? `${path}.gz` : path)
  }

  private async fetchJson(path: string): Promise<unknown> {
    const res = await fetch(this.root + path)
    if (res.status === 404) throw new NotFoundError(path)
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
    // Vite's dev server answers unknown paths with index.html; treat that as missing.
    const type = res.headers.get('content-type') ?? ''
    if (type.includes('text/html')) throw new NotFoundError(path)
    const bytes = new Uint8Array(await res.arrayBuffer())
    return JSON.parse(await decodeMaybeGzip(bytes))
  }
}

const GZ_PREFIXES = ['objects/', 'links/', 'events/', 'search/', 'forecast/mahallas/', 'risk/mahallas']

/** Gunzip when the bytes start with the gzip magic 1f 8b; a server may already have decoded them. */
export async function decodeMaybeGzip(bytes: Uint8Array): Promise<string> {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).text()
  }
  return new TextDecoder().decode(bytes)
}

export class FixtureClient extends BundleClient {
  readonly mode = 'fixtures' as const
  private readonly files: Record<string, unknown>

  constructor(files: Record<string, unknown>) {
    super()
    this.files = files
  }

  protected async read(path: string): Promise<unknown> {
    if (!(path in this.files)) throw new NotFoundError(path)
    // Copy so screens cannot mutate the shared fixture objects.
    return structuredClone(this.files[path])
  }
}

/** Final-phase client over the S1 backend (same shapes over HTTP). Not used in the static MVP. */
export class ApiClient extends BundleClient {
  readonly mode = 'api' as const
  private readonly base: string

  constructor(base: string) {
    super()
    this.base = base.replace(/\/$/, '')
  }

  protected read(path: string): Promise<unknown> {
    return Promise.reject(new Error(`ApiClient (${this.base}) hali ulanmagan: ${path}`))
  }
}

/**
 * Pick the client: VITE_DATA=fixtures forces fixtures, VITE_DATA=static forces the bundle,
 * default "auto" uses the bundle when manifest.json is served and falls back to fixtures.
 */
export async function createClient(): Promise<DataClient> {
  const wanted = (import.meta.env.VITE_DATA as string | undefined) ?? 'auto'
  if (wanted !== 'fixtures') {
    const client = new StaticClient()
    try {
      await client.manifest()
      return client
    } catch (e) {
      if (wanted === 'static') throw e
    }
  }
  const { buildFixtureFiles } = await import('../fixtures')
  return new FixtureClient(buildFixtureFiles())
}
