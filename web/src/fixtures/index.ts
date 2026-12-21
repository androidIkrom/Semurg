// Contract-shaped fixtures, used only until the exporter bundle is connected.
// All people, numbers and plates are invented (synthetic). PINFL-like ids start with 0.
import type {
  Alert,
  AuditEntry,
  CaseSummary,
  District,
  EntityResolutionStats,
  Link,
  LinkType,
  Manifest,
  ObjectType,
  OntologyObject,
  Property,
  Provenance,
  Region,
  Scenario,
  SearchHit,
  SourceId,
  SourceInfo,
  TimelineEvent,
  WatchItem,
} from '../types/contract'
import { normalize, termKey } from '../lib/normalize'
import { shardOf } from '../lib/shard'

const SHARDS = 64

const regions: Region[] = [
  { id: 'toshkent-sh', name: 'Toşkent şahri', population: 3_095_000, center: [41.311, 69.279] },
  { id: 'qoraqalpogiston', name: 'Qoraqalpoğiston Respublikasi', population: 2_000_000, center: [42.46, 59.61] },
  { id: 'andijon', name: 'Andijon viloyati', population: 3_300_000, center: [40.78, 72.34] },
  { id: 'buxoro', name: 'Buxoro viloyati', population: 2_000_000, center: [39.77, 64.42] },
  { id: 'jizzax', name: 'Jizzax viloyati', population: 1_500_000, center: [40.12, 67.84] },
  { id: 'qashqadaryo', name: 'Qaşqadaryo viloyati', population: 3_500_000, center: [38.86, 65.79] },
  { id: 'navoiy', name: 'Navoiy viloyati', population: 1_100_000, center: [40.1, 65.38] },
  { id: 'namangan', name: 'Namangan viloyati', population: 3_000_000, center: [41.0, 71.67] },
  { id: 'samarqand', name: 'Samarqand viloyati', population: 4_200_000, center: [39.65, 66.96] },
  { id: 'surxondaryo', name: 'Surxondaryo viloyati', population: 2_900_000, center: [37.22, 67.28] },
  { id: 'sirdaryo', name: 'Sirdaryo viloyati', population: 900_000, center: [40.49, 68.78] },
  { id: 'toshkent-v', name: 'Toşkent viloyati', population: 3_000_000, center: [41.0, 69.6] },
  { id: 'fargona', name: 'Farğona viloyati', population: 4_000_000, center: [40.39, 71.78] },
  { id: 'xorazm', name: 'Xorazm viloyati', population: 1_950_000, center: [41.55, 60.63] },
]

const districts: District[] = [
  { id: 'toshkent-sh:olmazor', regionId: 'toshkent-sh', name: 'Olmazor tumani', population: 410_000, center: [41.352, 69.218] },
  { id: 'toshkent-sh:cilonzor', regionId: 'toshkent-sh', name: 'Çilonzor tumani', population: 260_000, center: [41.276, 69.204] },
  { id: 'toshkent-sh:yunusobod', regionId: 'toshkent-sh', name: 'Yunusobod tumani', population: 360_000, center: [41.366, 69.287] },
]

const P = (source: SourceId, recordId: string, field?: string, rawValue?: string, seenAt?: string): Provenance => ({
  source,
  recordId,
  ...(field ? { field } : {}),
  ...(rawValue ? { rawValue } : {}),
  ...(seenAt ? { seenAt } : {}),
})

const prop = (key: string, label: string, value: string, provenance: Provenance[], raw?: string): Property => ({
  key,
  label,
  value,
  provenance,
  ...(raw ? { sensitive: true, rawValue: raw } : {}),
})

const objects: OntologyObject[] = [
  {
    id: 'person:04120589000017',
    type: 'person',
    label: 'Şerzod Karimov',
    subtitle: '1989 y.t., Olmazor tumani, Qorasaroy mahallasi',
    sources: ['aholi', 'mobil', 'ishlar', 'avto'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:olmazor',
    geo: [41.356, 69.214],
    risk: { score: 82, reasons: ['3 ta işda gumondor', 'Umumiy telefon boşqa gumondor bilan', 'Avtomobili 3 ta hodisa joyida körilgan'] },
    properties: [
      prop('fullName', 'F.I.Ş.', 'Şerzod Karimov', [
        P('aholi', 'AH-7730144', 'FIO', 'KARIMOV SHERZOD BAXTIYOROVICH'),
        P('mobil', 'UCELL-55102', 'abonent', 'Каримов Шерзод'),
        P('ishlar', 'JI-2026-0412', 'gumondor', 'Karimov Şerzod'),
      ]),
      prop('pinfl', 'PINFL', '0412 **** **** 17', [P('aholi', 'AH-7730144', 'JSHSHIR', '04120589000017')], '04120589000017'),
      prop('birthDate', 'Tuğilgan sana', '1989-05-12', [P('aholi', 'AH-7730144', 'TUG_SANA', '12.05.1989')]),
      prop('address', 'Manzil', 'Olmazor t., Qorasaroy köç., 14-uy', [
        P('aholi', 'AH-7730144', 'PROPISKA', 'Olmazor tumani, Qorasaroy kochasi 14'),
      ]),
      prop('phone', 'Telefon', '+998 90 ***-**-67', [P('mobil', 'UCELL-55102', 'msisdn', '998901234567')], '+998 90 123-45-67'),
    ],
    mergedFrom: [
      P('aholi', 'AH-7730144', 'FIO', 'KARIMOV SHERZOD BAXTIYOROVICH', '2026-11-30T09:00:00+05:00'),
      P('mobil', 'UCELL-55102', 'abonent', 'Каримов Шерзод', '2026-12-20T23:10:00+05:00'),
      P('ishlar', 'JI-2026-0412', 'gumondor', 'Karimov Şerzod', '2026-10-03T11:40:00+05:00'),
      P('avto', 'YHXB-01-778812', 'egasi', 'Karimov Sherzod B.', '2025-04-18T10:00:00+05:00'),
    ],
  },
  {
    id: 'person:03070692000041',
    type: 'person',
    label: 'Ötkir Qodirov',
    subtitle: '1992 y.t., Çilonzor tumani',
    sources: ['aholi', 'mobil', 'ishlar'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:cilonzor',
    risk: { score: 67, reasons: ['2 ta işda gumondor', 'Şerzod Karimov bilan umumiy telefon'] },
    properties: [
      prop('fullName', 'F.I.Ş.', 'Ötkir Qodirov', [
        P('aholi', 'AH-6120933', 'FIO', "QODIROV O'TKIR SHAVKATOVICH"),
        P('ishlar', 'JI-2026-0519', 'gumondor', 'Qodirov Ötkir'),
      ]),
      prop('pinfl', 'PINFL', '0307 **** **** 41', [P('aholi', 'AH-6120933', 'JSHSHIR', '03070692000041')], '03070692000041'),
      prop('birthDate', 'Tuğilgan sana', '1992-06-07', [P('aholi', 'AH-6120933', 'TUG_SANA', '07.06.1992')]),
    ],
    mergedFrom: [
      P('aholi', 'AH-6120933', 'FIO', "QODIROV O'TKIR SHAVKATOVICH"),
      P('ishlar', 'JI-2026-0519', 'gumondor', 'Qodirov Ötkir'),
    ],
  },
  {
    id: 'person:02111190000063',
    type: 'person',
    label: 'Dilnoza Ergaşeva',
    subtitle: '1990 y.t., Yunusobod tumani',
    sources: ['aholi', 'ishlar'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:yunusobod',
    properties: [
      prop('fullName', 'F.I.Ş.', 'Dilnoza Ergaşeva', [
        P('aholi', 'AH-5521870', 'FIO', 'ERGASHEVA DILNOZA'),
        P('ishlar', 'JI-2026-0601', 'jabrlanuvchi', 'Эргашева Дилноза'),
      ]),
      prop('pinfl', 'PINFL', '0211 **** **** 63', [P('aholi', 'AH-5521870', 'JSHSHIR', '02111190000063')], '02111190000063'),
    ],
  },
  {
    id: 'phone:998901234567',
    type: 'phone',
    label: '+998 90 ***-**-67',
    subtitle: 'Ucell, 2023 yildan',
    sources: ['mobil', 'ishlar'],
    properties: [
      prop('msisdn', 'Raqam', '+998 90 ***-**-67', [P('mobil', 'UCELL-55102', 'msisdn', '998901234567')], '+998 90 123-45-67'),
      prop('operator', 'Operator', 'Ucell', [P('mobil', 'UCELL-55102', 'operator', 'UCELL')]),
    ],
  },
  {
    id: 'vehicle:01A123BC',
    type: 'vehicle',
    label: '01 A 123 BC',
    subtitle: 'Chevrolet Cobalt, oq, 2021',
    sources: ['avto', 'kamera'],
    properties: [
      prop('plate', 'Davlat raqami', '01 A 123 BC', [
        P('avto', 'YHXB-01-778812', 'gos_nomer', '01A123BC'),
        P('kamera', 'ANPR-TSH-0412', 'plate', '01 A 123 BC'),
      ]),
      prop('model', 'Rusumi', 'Chevrolet Cobalt', [P('avto', 'YHXB-01-778812', 'marka', 'CHEVROLET COBALT')]),
      prop('color', 'Rangi', 'Oq', [P('avto', 'YHXB-01-778812', 'rang', 'OQ')]),
    ],
  },
  {
    id: 'case:A1',
    type: 'case',
    label: '2026-0412 sonli iş',
    subtitle: 'Öğirlik, Olmazor tumani',
    sources: ['ishlar'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:olmazor',
    properties: [
      prop('number', 'Iş raqami', '2026-0412', [P('ishlar', 'JI-2026-0412', 'nomer', '2026/0412')]),
      prop('article', 'Modda', '169-modda 2-qism', [P('ishlar', 'JI-2026-0412', 'modda', '169-2')]),
      prop('openedAt', 'Oçilgan', '2026-10-03', [P('ishlar', 'JI-2026-0412', 'sana', '03.10.2026')]),
      prop('investigator', 'Tergovçi', 'A. Rasulov', [P('ishlar', 'JI-2026-0412', 'tergovchi', 'Rasulov A.')]),
    ],
  },
  {
    id: 'case:A2',
    type: 'case',
    label: '2026-0519 sonli iş',
    subtitle: 'Öğirlik, Çilonzor tumani',
    sources: ['ishlar'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:cilonzor',
    properties: [
      prop('number', 'Iş raqami', '2026-0519', [P('ishlar', 'JI-2026-0519', 'nomer', '2026/0519')]),
      prop('article', 'Modda', '169-modda 2-qism', [P('ishlar', 'JI-2026-0519', 'modda', '169-2')]),
    ],
  },
  {
    id: 'case:A3',
    type: 'case',
    label: '2026-0601 sonli iş',
    subtitle: 'Öğirlik, Yunusobod tumani',
    sources: ['ishlar'],
    regionId: 'toshkent-sh',
    districtId: 'toshkent-sh:yunusobod',
    properties: [
      prop('number', 'Iş raqami', '2026-0601', [P('ishlar', 'JI-2026-0601', 'nomer', '2026/0601')]),
      prop('article', 'Modda', '169-modda 3-qism', [P('ishlar', 'JI-2026-0601', 'modda', '169-3')]),
    ],
  },
  {
    id: 'camera:TSH-0412',
    type: 'camera',
    label: 'Kamera TSH-0412',
    subtitle: 'Qorasaroy köç. — Farobiy köç. çorrahasi',
    sources: ['kamera'],
    geo: [41.353, 69.219],
    properties: [prop('cameraId', 'Kamera', 'TSH-0412', [P('kamera', 'ANPR-TSH-0412', 'camera_id', 'TSH-0412')])],
  },
  {
    id: 'card:8600123456789012',
    type: 'card',
    label: '8600 **** **** 9012',
    subtitle: 'Uzcard',
    sources: ['bank', 'murojaat'],
    properties: [
      prop('pan', 'Karta raqami', '8600 **** **** 9012', [P('bank', 'TRX-88120', 'pan', '8600123456789012')], '8600 1234 5678 9012'),
    ],
  },
]

const byId = new Map(objects.map((o) => [o.id, o]))

let linkSeq = 0
const linkMap: Record<string, Link[]> = {}
function link(from: string, type: LinkType, to: string, weight: number, provenance: Provenance[], firstSeen?: string, lastSeen?: string) {
  const a = byId.get(from)
  const b = byId.get(to)
  if (!a || !b) throw new Error(`fixture link ${from} -> ${to}`)
  linkSeq += 1
  const id = `link:f${linkSeq}`
  const add = (x: OntologyObject, y: OntologyObject, dir: 'out' | 'in') => {
    ;(linkMap[x.id] ??= []).push({
      id: dir === 'out' ? id : `${id}:r`,
      from: x.id,
      to: y.id,
      type,
      dir,
      toType: y.type,
      toLabel: y.label,
      weight,
      provenance,
      ...(firstSeen ? { firstSeen } : {}),
      ...(lastSeen ? { lastSeen } : {}),
    })
  }
  add(a, b, 'out')
  add(b, a, 'in')
}

const SK = 'person:04120589000017'
const OQ = 'person:03070692000041'
const DE = 'person:02111190000063'
link(SK, 'uses_phone', 'phone:998901234567', 1, [P('mobil', 'UCELL-55102')], '2023-02-01T00:00:00+05:00', '2026-12-20T23:10:00+05:00')
link(OQ, 'uses_phone', 'phone:998901234567', 1, [P('ishlar', 'JI-2026-0519', 'telefon', '90 123 45 67')])
link(SK, 'owns', 'vehicle:01A123BC', 1, [P('avto', 'YHXB-01-778812')], '2025-04-18T10:00:00+05:00')
link(SK, 'suspect_in', 'case:A1', 1, [P('ishlar', 'JI-2026-0412')])
link(SK, 'suspect_in', 'case:A3', 1, [P('ishlar', 'JI-2026-0601')])
link(OQ, 'suspect_in', 'case:A2', 1, [P('ishlar', 'JI-2026-0519')])
link(DE, 'victim_in', 'case:A3', 1, [P('ishlar', 'JI-2026-0601')])
link('vehicle:01A123BC', 'seen_by', 'camera:TSH-0412', 14, [P('kamera', 'ANPR-TSH-0412')], '2026-09-01T08:00:00+05:00', '2026-12-20T22:41:00+05:00')
link(SK, 'holds_card', 'card:8600123456789012', 1, [P('bank', 'TRX-88120')])
link(SK, 'called', OQ, 37, [P('mobil', 'CDR-2026-12')], '2026-08-02T10:00:00+05:00', '2026-12-19T21:05:00+05:00')

const eventMap: Record<string, TimelineEvent[]> = {}
let evSeq = 0
function event(objectId: string, at: string, kind: string, title: string, source: SourceId, related: string[] = [], detail?: string, geo?: [number, number]) {
  evSeq += 1
  ;(eventMap[objectId] ??= []).push({
    id: `ev:f${evSeq}`,
    objectId,
    at,
    kind,
    title,
    source,
    related,
    ...(detail ? { detail } : {}),
    ...(geo ? { geo } : {}),
  })
}
event(SK, '2026-10-03T11:40:00+05:00', 'case_opened', '2026-0412 sonli iş oçildi, gumondor', 'ishlar', ['case:A1'])
event(SK, '2026-10-02T23:12:00+05:00', 'camera_pass', 'Avtomobili Olmazor hodisa joyi yaqinida körildi', 'kamera', ['vehicle:01A123BC', 'camera:TSH-0412'], undefined, [41.353, 69.219])
event(SK, '2026-11-14T20:05:00+05:00', 'call', 'Ötkir Qodirov bilan 6 daqiqa suhbat', 'mobil', [OQ, 'phone:998901234567'])
event(SK, '2026-11-28T15:30:00+05:00', 'transfer', '2 400 000 söm ötkazma qabul qildi', 'bank', ['card:8600123456789012'])
event(SK, '2026-12-02T09:15:00+05:00', 'case_opened', '2026-0601 sonli işda gumondor deb topildi', 'ishlar', ['case:A3'])
event(SK, '2026-12-20T22:41:00+05:00', 'camera_pass', 'Avtomobili TSH-0412 kamerasida körildi', 'kamera', ['vehicle:01A123BC', 'camera:TSH-0412'], undefined, [41.353, 69.219])
event('vehicle:01A123BC', '2026-10-02T23:12:00+05:00', 'camera_pass', 'TSH-0412 kamerasidan ötdi', 'kamera', ['camera:TSH-0412'], undefined, [41.353, 69.219])
event('vehicle:01A123BC', '2026-12-20T22:41:00+05:00', 'camera_pass', 'TSH-0412 kamerasidan ötdi', 'kamera', ['camera:TSH-0412'], undefined, [41.353, 69.219])
event('case:A1', '2026-10-03T11:40:00+05:00', 'case_opened', 'Iş oçildi', 'ishlar', [SK])
for (const list of Object.values(eventMap)) list.sort((a, b) => a.at.localeCompare(b.at))

function termsOf(o: OntologyObject): string[] {
  const raw = new Set<string>([o.label])
  for (const p of o.properties) {
    if (['fullName', 'plate', 'number', 'cameraId'].includes(p.key)) raw.add(p.value)
    if (p.rawValue) raw.add(p.rawValue)
    for (const pr of p.provenance) if (pr.rawValue && !p.sensitive) raw.add(pr.rawValue)
  }
  const terms = new Set<string>()
  for (const r of raw) {
    terms.add(normalize(r))
    for (const w of r.split(/\s+/)) if (normalize(w).length >= 2) terms.add(normalize(w))
  }
  // Index rule: 12-digit phones are indexed without the leading 998.
  return [...terms]
    .map((t) => (/^\d{12}$/.test(t) && t.startsWith('998') ? t.slice(3) : t))
    .filter((t) => t.length >= 2)
}

const sourceInfo: SourceInfo[] = (
  [
    ['aholi', 'Aholi reyestri', 'Adliya vazirligi / FHDYO', 100_000],
    ['avto', 'Avtotransport reyestri', 'IIV YHXB', 35_000],
    ['mobil', 'Mobil operatorlar', 'Operatorlar', 130_000],
    ['ishlar', 'Jinoiy işlar bazasi', 'IIV', 25_000],
    ['murojaat', 'Fuqarolar murojaatlari', 'IIV, 102', 15_000],
    ['kamera', 'Xavfsiz şahar (ANPR)', 'IIV', 400_000],
    ['bank', 'Bank ötkazmalari', 'Banklar', 150_000],
    ['chegara', 'Çegara kesişlari', 'Çegara xizmati', 20_000],
    ['mahalla', 'Mahallalar reyestri', 'Hokimliklar', 9_400],
  ] as [SourceId, string, string, number][]
).map(([id, name, agency, records]) => ({
  id,
  name,
  agency,
  records,
  lastSync: '2026-12-21T06:00:00+05:00',
  fields: [{ source: 'id', ontology: 'recordId' }],
}))

const cases: CaseSummary[] = [
  {
    id: 'case:A1', number: '2026-0412', crimeType: 'theft', article: '169-modda 2-qism', openedAt: '2026-10-03T11:40:00+05:00',
    status: 'open', regionId: 'toshkent-sh', districtId: 'toshkent-sh:olmazor', investigator: 'A. Rasulov', persons: 2,
    damageSoum: 18_500_000, linkedCaseIds: ['case:A2', 'case:A3'],
    linkEvidence: [
      { caseId: 'case:A2', via: ['phone:998901234567'], reason: 'Umumiy telefon raqami ikkala işdagi gumondorlarda' },
      { caseId: 'case:A3', via: ['vehicle:01A123BC'], reason: 'Bir avtomobil ikkala hodisa joyi yaqinida kameralarda körilgan' },
    ],
  },
  {
    id: 'case:A2', number: '2026-0519', crimeType: 'theft', article: '169-modda 2-qism', openedAt: '2026-11-01T10:00:00+05:00',
    status: 'open', regionId: 'toshkent-sh', districtId: 'toshkent-sh:cilonzor', investigator: 'M. Toşmatova', persons: 1,
    linkedCaseIds: ['case:A1'], linkEvidence: [{ caseId: 'case:A1', via: ['phone:998901234567'], reason: 'Umumiy telefon raqami' }],
  },
  {
    id: 'case:A3', number: '2026-0601', crimeType: 'theft', article: '169-modda 3-qism', openedAt: '2026-12-02T09:15:00+05:00',
    status: 'open', regionId: 'toshkent-sh', districtId: 'toshkent-sh:yunusobod', investigator: 'B. Nazarov', persons: 2,
    linkedCaseIds: ['case:A1'], linkEvidence: [{ caseId: 'case:A1', via: ['vehicle:01A123BC'], reason: 'Bir avtomobil kameralarda' }],
  },
]

const alerts: Alert[] = [
  {
    id: 'alert:f1', at: '2026-12-20T22:41:00+05:00', kind: 'watchlist_camera', severity: 'high',
    title: 'Qidiruvdagi avtomobil kamerada körildi', detail: '01 A 123 BC raqamli avtomobil TSH-0412 kamerasidan ötdi.',
    objectIds: ['vehicle:01A123BC', 'camera:TSH-0412'], regionId: 'toshkent-sh', districtId: 'toshkent-sh:olmazor',
  },
  {
    id: 'alert:f2', at: '2026-12-19T09:00:00+05:00', kind: 'linked_cases', severity: 'medium',
    title: 'Üç tumandagi işlar boğliq bölişi mumkin', detail: 'Umumiy telefon va bir avtomobil 3 ta işni boğlaydi.',
    objectIds: ['case:A1', 'case:A2', 'case:A3'], regionId: 'toshkent-sh',
  },
]

const watchlist: WatchItem[] = [
  { objectId: 'vehicle:01A123BC', reason: '2026-0412 sonli iş böyiça qidiruvda', addedAt: '2026-10-05T10:00:00+05:00', addedBy: 'A. Rasulov' },
]

const scenarios: Scenario[] = [
  { id: 'A', title: 'Bir guruh, üç tuman', summary: 'Üç tumandagi öğirliklar umumiy telefon va avtomobil orqali bitta guruhga boğlanadi.', entryRoute: '/obyekt/case/case%3AA1', objectIds: ['case:A1', 'case:A2', 'case:A3'] },
  { id: 'B', title: 'Kiberfiribgarlik tarmoği', summary: 'Murojaatlardagi telefon va kartalar ikki kartaga tutaşadi.', entryRoute: '/qidiruv?q=8600', objectIds: ['card:8600123456789012'] },
  { id: 'C', title: 'Qidiruvdagi avtomobil', summary: 'Qidiruvdagi raqam Xavfsiz şahar kamerasida körildi.', entryRoute: '/obyekt/vehicle/vehicle%3A01A123BC', objectIds: ['vehicle:01A123BC'] },
  { id: 'D', title: 'Qizil mahalla', summary: 'Olmazordagi mahalla uçun köçadagi öğirlik prognozi çegaradan oşdi.', entryRoute: '/prognoz', objectIds: [] },
]

const auditSeed: AuditEntry[] = [
  { id: 'audit:s1', at: '2026-12-20T10:12:00+05:00', user: 'a.rasulov', role: 'tergovchi', action: 'view', target: 'case:A1' },
  { id: 'audit:s2', at: '2026-12-20T10:14:00+05:00', user: 'a.rasulov', role: 'tergovchi', action: 'unmask', target: 'person:04120589000017#pinfl', purpose: 'Jinoiy iş böyiça tergov harakati' },
]

const erStats: EntityResolutionStats = {
  recordsIn: 14,
  objectsOut: objects.length,
  byType: [{ type: 'person', recordsIn: 8, objectsOut: 3 }],
  examples: [
    {
      objectId: SK,
      variants: [
        { source: 'aholi', rawValue: 'KARIMOV SHERZOD BAXTIYOROVICH' },
        { source: 'mobil', rawValue: 'Каримов Шерзод' },
        { source: 'ishlar', rawValue: 'Karimov Şerzod' },
      ],
    },
  ],
}

export function buildFixtureFiles(): Record<string, unknown> {
  const counts: Partial<Record<ObjectType, number>> = {}
  for (const o of objects) counts[o.type] = (counts[o.type] ?? 0) + 1
  const manifest: Manifest = {
    version: '1',
    generatedAt: '2026-12-21T08:00:00+05:00',
    seed: 2026,
    synthetic: true,
    shards: SHARDS,
    counts: { ...counts, links: Object.values(linkMap).flat().length / 2, events: Object.values(eventMap).flat().length },
    months: { first: '2021-01', last: '2026-11' },
    forecastMonths: ['2026-12', '2027-01', '2027-02'],
    crimeTypes: [
      { id: 'theft', label: 'Öğirlik' },
      { id: 'street_theft', label: 'Köçadagi öğirlik' },
      { id: 'cyber_fraud', label: 'Kiberfiribgarlik' },
    ],
  }
  const files: Record<string, unknown> = {
    'manifest.json': manifest,
    'admin/regions.json': regions,
    'admin/districts.json': districts,
    'sources.json': sourceInfo,
    'er_stats.json': erStats,
    'cases/index.json': cases,
    'cases/regions/toshkent-sh.json': cases,
    'alerts.json': alerts,
    'watchlist.json': watchlist,
    'scenarios.json': scenarios,
    'audit_seed.json': auditSeed,
  }
  const put = (prefix: string, id: string, value: unknown) => {
    const path = `${prefix}/${shardOf(id, SHARDS)}.json`
    const shard = (files[path] ??= {}) as Record<string, unknown>
    shard[id] = value
  }
  for (const o of objects) put('objects', o.id, o)
  for (const [id, l] of Object.entries(linkMap)) put('links', id, l)
  for (const [id, e] of Object.entries(eventMap)) put('events', id, e)
  for (const o of objects) {
    const terms = termsOf(o)
    for (const k of new Set(terms.map(termKey))) {
      const hit: SearchHit = {
        id: o.id,
        type: o.type,
        label: o.label,
        terms: terms.filter((t) => termKey(t) === k),
        sources: o.sources,
        degree: linkMap[o.id]?.length ?? 0,
        ...(o.subtitle ? { subtitle: o.subtitle } : {}),
      }
      ;((files[`search/${k}.json`] ??= []) as SearchHit[]).push(hit)
    }
  }
  return files
}
