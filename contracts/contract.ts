// Semurg data contract v1 (2026-12-21). Owner: coordinator.
// S1 (platform) produces exactly these shapes, both in the static bundle and in the API.
// S2 (web) consumes only these shapes. A change goes through the coordinator first.
//
// Static bundle root: web/public/data/  (generated, gitignored; built in CI by
//   `python -m semurg.export --out web/public/data`)
// All JSON is UTF-8, no BOM. Dates: ISO 8601 strings; months: "YYYY-MM".
// Compression: objects/<shard>, links/<shard>, events/<shard>, search/<key>, forecast/mahallas/<districtId> and risk/mahallas are stored gzipped as
//   `.json.gz` at every scale (deterministic: gzip mtime 0, no file name). Readers fetch the bytes, check the gzip
//   magic 1f 8b, and if present decompress with DecompressionStream("gzip"); if a server already decoded them
//   (no magic), parse as is. Every other file stays plain `.json` / `.geojson`.
// Budgets: --scale full = full sizes in docs/product/semurg-spec.md (100,000 persons); compressed bundle at most
//   250 MB, every single file at most 5 MB compressed; export under 10 minutes and under 2.5 GB RAM.
// Shard of an id: fnv1a32 over the UTF-8 bytes of the full id string ("person:0012345"),
//   offset 2166136261, prime 16777619, unsigned 32-bit, then % manifest.shards (64).
// Routes take the full object id: /obyekt/case/case:A1 (URL-encode it).
//
// Files:
//   manifest.json                         Manifest
//   admin/regions.json                    Region[]
//   admin/districts.json                  District[]
//   admin/mahallas/<regionId>.json        Mahalla[]
//   geo/regions.geojson                   FeatureCollection, properties.id = Region.id
//   geo/districts.geojson                 FeatureCollection, properties.id = District.id
//   sources.json                          SourceInfo[]
//   er_stats.json                         EntityResolutionStats
//   objects/<shard>.json.gz                Record<id, OntologyObject>
//   links/<shard>.json.gz                  Record<id, Link[]>        (both directions stored)
//   events/<shard>.json.gz                 Record<id, TimelineEvent[]> (sorted by time asc)
//   search/<key>.json.gz                   SearchHit[]  key = searchKey(first 2 normalized chars)
//   cases/index.json                      CaseSummary[]  recent cases only: opened in the last 90 days, plus every case
//                                         with linkedCaseIds, plus scenario cases (under 2 MB)
//   cases/regions/<regionId>.json         CaseSummary[]  every case of that region (loaded when the list filters by region)
//   incidents/<regionId>.json             Incident[]   (map points)
//   stats/national.json                   SeriesSet
//   stats/regions/<regionId>.json         SeriesSet
//   forecast/regions.json                 Forecast[]  (one per region x crime type)
//   forecast/districts/<regionId>.json    Forecast[]
//   forecast/mahallas/<districtId>.json.gz Forecast[]  (gzipped, same rule as objects)
//   risk/mahallas.json.gz                 MahallaRisk[] (every mahalla, sorted by score desc; gzipped)
//   causes.json                           CauseEntry[]
//   alerts.json                           Alert[]
//   watchlist.json                        WatchItem[]
//   scenarios.json                        Scenario[]  (demo entry points)
//   audit_seed.json                       AuditEntry[] (seed history; the web appends locally)
//
// Normalization for search (both sides must use the same function):
//   lowercase; map 1995 and 2026 alphabets together (o' oʻ o‘ ö -> o, g' gʻ g‘ ğ -> g, sh ş -> s,
//   ch ç -> c, ʼ ' ` removed); transliterate Cyrillic to Latin first (ш->sh, ч->ch, ў->o', ғ->g', қ->q, ҳ->h, ...);
//   strip spaces and punctuation from phones, plates and cards.
//   searchKey(s): see `_searchKey` in contracts/normalize_cases.json (text: first 2 chars; digits: 998 stripped from
//   12-digit phones, cards key on the first 8 digits, other numbers on the first 4).
//   manifest.shards is 64 for --scale small and may be 128 for --scale full: readers must use manifest.shards, never a constant.
//   S1 ships the reference implementation in platform/semurg/normalize.py; S2 ports it to
//   web/src/lib/normalize.ts and both run the shared cases in contracts/normalize_cases.json.

export type Iso = string;   // "2026-12-21T10:20:00+05:00"
export type Month = string; // "2026-11"

export type ObjectType =
  | "person" | "vehicle" | "phone" | "card" | "address" | "mahalla"
  | "case" | "complaint" | "camera" | "event" | "organization";

export type SourceId =
  | "aholi" | "avto" | "mobil" | "ishlar" | "murojaat" | "kamera" | "bank" | "chegara" | "mahalla";

export type LinkType =
  | "owns" | "uses_phone" | "holds_card" | "lives_at" | "called" | "transferred"
  | "suspect_in" | "victim_in" | "witness_in" | "mentioned_in" | "seen_by"
  | "crossed_border" | "relative_of" | "co_located";

export type CrimeType =
  | "theft" | "street_theft" | "fraud" | "cyber_fraud" | "robbery" | "assault"
  | "drugs" | "vehicle_theft" | "hooliganism" | "domestic" | "other";

export type RiskCategory = "green" | "yellow" | "red"; // UI: yaşil, sariq, qizil

export interface Manifest {
  version: string;          // "1"
  generatedAt: Iso;
  seed: number;
  synthetic: true;
  shards: number;           // 64 (small) or 128 (full); always read it
  counts: Partial<Record<ObjectType, number>> & { links: number; events: number };
  months: { first: Month; last: Month };     // aggregate history range
  forecastMonths: Month[];                    // e.g. ["2026-12","2027-01","2027-02"]
  crimeTypes: { id: CrimeType; label: string }[]; // labels in Uzbek, 2026 alphabet
}

export interface Region   { id: string; name: string; population: number; center: [number, number] } // [lat, lon]
export interface District { id: string; regionId: string; name: string; population: number; center: [number, number] }
export interface Mahalla  {
  id: string; districtId: string; regionId: string; name: string;
  population: number; center: [number, number]; category: RiskCategory;
}

export interface Provenance {
  source: SourceId;
  recordId: string;          // id in the source system
  field?: string;            // source field name
  rawValue?: string;         // value as the source spelled it
  seenAt?: Iso;
}

export interface Property {
  key: string;               // "fullName", "birthDate", "plate", ...
  label: string;             // Uzbek label
  value: string;             // display value, already masked when sensitive
  sensitive?: boolean;       // PINFL, phone, card: UI requires a purpose to unmask
  rawValue?: string;         // unmasked value; present only in the static demo bundle
  provenance: Provenance[];
}

export interface OntologyObject {
  id: string;                // "person:0012345", "vehicle:01A123BC", ...  (type prefix + key)
  type: ObjectType;
  label: string;             // main display text
  subtitle?: string;         // e.g. birth year and mahalla
  properties: Property[];
  sources: SourceId[];
  mergedFrom?: Provenance[]; // records that entity resolution merged into this object
  geo?: [number, number];
  regionId?: string; districtId?: string; mahallaId?: string;
  risk?: { score: number; reasons: string[] }; // 0..100
}

export interface Link {
  id: string;
  from: string; to: string;  // object ids
  type: LinkType;
  dir: "out" | "in";        // "out": `from` is the subject of `type` (person owns vehicle).
                             // "in": reversed copy stored under the other end (vehicle <- owns <- person);
                             // its id = original id + ":r". UI labels by (type, dir): owns/out "egalik qiladi", owns/in "egasi".
  toType: ObjectType;        // type of `to`, for UI grouping without loading it
  toLabel: string;
  weight: number;            // count or strength
  firstSeen?: Iso; lastSeen?: Iso;
  provenance: Provenance[];
}

export interface TimelineEvent {
  id: string;
  objectId: string;
  at: Iso;
  kind: string;              // "camera_pass" | "call" | "transfer" | "case_opened" | "complaint" | "border" | ...
  title: string;             // Uzbek
  detail?: string;
  geo?: [number, number];
  related: string[];         // other object ids
  source: SourceId;
}

export interface SearchHit {
  id: string; type: ObjectType; label: string; subtitle?: string;
  terms: string[];           // normalized terms that match this object
  sources: SourceId[];
  score?: number;
  degree: number;            // number of links of the object
  caseLinks?: number;        // links to criminal cases, present when non-zero
}

export interface CaseSummary {
  id: string;                // "case:..."
  number: string;            // case number as shown
  crimeType: CrimeType;
  article: string;           // Criminal Code article, e.g. "169-modda 2-qism"
  openedAt: Iso;
  status: "open" | "suspended" | "closed" | "court";
  regionId: string; districtId: string; mahallaId?: string;
  investigator: string;      // synthetic name
  persons: number;
  damageSoum?: number;
  linkedCaseIds: string[];   // suggested links found by Semurg
  linkEvidence: { caseId: string; via: string[]; reason: string }[]; // via = shared object ids
}

export interface Incident {
  id: string; caseId?: string; crimeType: CrimeType; at: Iso;
  geo: [number, number]; regionId: string; districtId: string; mahallaId?: string;
}

export interface Series { key: string; label: string; points: { month: Month; value: number }[] }
export interface SeriesSet { scope: string; total: Series; byType: Series[] }

export interface Forecast {
  scope: "region" | "district" | "mahalla";
  scopeId: string;
  crimeType: CrimeType | "all";
  history: { month: Month; value: number }[];            // last 24 months
  forecast: { month: Month; value: number; lo: number; hi: number }[];
  model: string;                                         // "poisson-seasonal-v1"
  baseline: string;                                      // "seasonal-naive"
  backtest: { metric: "MAE" | "MAPE"; model: number; baseline: number; months: number };
  changePct: number;                                     // next month vs same month last year
}

export interface MahallaRisk {
  mahallaId: string; districtId: string; regionId: string; name: string;
  category: RiskCategory; score: number;                 // 0..100
  drivers: { key: string; label: string; value: number }[];
  topCrimeType: CrimeType;
  recommendations: { text: string; agency: string }[];
}

export interface CauseEntry {
  id: string; caseId?: string; mahallaId?: string; districtId: string;
  cause: string; kind: "objective" | "subjective";
  agency: string; official: string;                      // synthetic
  measure: string; status: "planned" | "in_progress" | "done" | "overdue";
  dueDate: Iso;
}

export interface Alert {
  id: string; at: Iso;
  kind: "watchlist_camera" | "linked_cases" | "forecast_spike" | "new_complaint_match";
  severity: "low" | "medium" | "high";
  title: string; detail: string;                         // Uzbek
  objectIds: string[];                                   // evidence
  regionId?: string; districtId?: string; mahallaId?: string;
}

export interface WatchItem { objectId: string; reason: string; addedAt: Iso; addedBy: string }

export interface Scenario {
  id: "A" | "B" | "C" | "D";
  title: string; summary: string;                        // Uzbek
  entryRoute: string;                                    // e.g. "/obyekt/case/case:A1"
  objectIds: string[];
}

export interface SourceInfo {
  id: SourceId; name: string; agency: string;
  records: number; lastSync: Iso;
  fields: { source: string; ontology: string }[];        // field mapping
}

export interface EntityResolutionStats {
  recordsIn: number; objectsOut: number;
  byType: { type: ObjectType; recordsIn: number; objectsOut: number }[];
  examples: { objectId: string; variants: { source: SourceId; rawValue: string }[] }[];
}

export interface AuditEntry {
  id: string; at: Iso; user: string; role: string;
  action: "search" | "view" | "unmask" | "export" | "merge_cases" | "ack_alert" | "face_search";
  target: string; purpose?: string;
}

// Final phase API (backend/, S1): same shapes over HTTP.
//   GET  /api/manifest                         Manifest
//   GET  /api/search?q=&type=&limit=          SearchHit[]
//   GET  /api/objects/{id}                    OntologyObject
//   GET  /api/objects/{id}/links              Link[]
//   GET  /api/objects/{id}/events             TimelineEvent[]
//   GET  /api/graph/path?from=&to=&max=4      { nodes: string[]; links: Link[] }
//   GET  /api/cases                           CaseSummary[]
//   GET  /api/forecast?scope=&id=&type=       Forecast[]
//   GET  /api/risk/mahallas                   MahallaRisk[]
//   GET  /api/alerts                          Alert[]
//   POST /api/audit                           AuditEntry  -> 201
//   POST /api/assistant  { question }         { answer: string; objectIds: string[] }
