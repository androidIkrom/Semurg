// Rule-based assistant (MVP). Every answer names the objects it used, so the user can check it.
import type { DataClient } from '../data/client'
import type { CrimeType, ObjectType } from '../types/contract'
import { uz } from '../i18n/uz'
import { normalize, queryTokens } from './normalize'
import { caseRoute } from './routes'
import { formatNumber } from './format'
import { linkLabel } from './links'

export interface AnswerRef {
  id: string
  type: ObjectType | 'route'
  label: string
  route?: string
}

export interface Answer {
  text: string
  refs: AnswerRef[]
}

// Stems of crime words after normalize(): the first that matches wins, so specific ones come first.
const CRIME_STEMS: [CrimeType, (t: string[]) => boolean][] = [
  ['vehicle_theft', (t) => t.some((w) => w.startsWith('avtomobil') || w.startsWith('mosin')) && t.some((w) => w.startsWith('ogirl'))],
  ['street_theft', (t) => t.some((w) => w.startsWith('koca')) && t.some((w) => w.startsWith('ogirl'))],
  ['cyber_fraud', (t) => t.some((w) => w.startsWith('kiber'))],
  ['fraud', (t) => t.some((w) => w.startsWith('firib'))],
  ['robbery', (t) => t.some((w) => w.startsWith('talon'))],
  ['theft', (t) => t.some((w) => w.startsWith('ogirl'))],
  ['assault', (t) => t.some((w) => w.startsWith('sikast') || w.startsWith('badan'))],
  ['drugs', (t) => t.some((w) => w.startsWith('giyoh'))],
  ['hooliganism', (t) => t.some((w) => w.startsWith('bezori'))],
  ['domestic', (t) => t.some((w) => w.startsWith('oilaviy') || w.startsWith('zoravon'))],
]
export function crimeOf(tokens: string[]): CrimeType | null {
  return CRIME_STEMS.find(([, test]) => test(tokens))?.[0] ?? null
}

const prevMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number]
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`
}
const yearBefore = (m: string) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`

/** "Olmazor tumanida ötgan oydagi öğirliklar": a district, a crime type and a month. */
async function districtCrimes(client: DataClient, tokens: string[]): Promise<Answer | null> {
  const crime = crimeOf(tokens)
  if (!crime) return null
  const districts = await client.districts()
  // The district's own word ("olmazor") must start one of the tokens ("olmazor", "olmazorda", "olmazordagi").
  const district = districts.find((d) => {
    const stem = normalize(d.name.split(/\s+/)[0] ?? '')
    return stem.length >= 4 && tokens.some((t) => t.startsWith(stem))
  })
  if (!district) return null
  const manifest = await client.manifest()
  const lastData = manifest.months.last
  // "ötgan oy" is the month before the export; with no period named, the last month with data.
  const month = tokens.some((t) => t.startsWith('otgan')) && tokens.some((t) => t === 'oy' || t.startsWith('oyda') || t.startsWith('oyi')) ? prevMonth(manifest.generatedAt.slice(0, 7)) : lastData
  const fc = await client.forecastDistricts(district.regionId)
  const f = fc.find((x) => x.scopeId === district.id && x.crimeType === crime)
  const label = manifest.crimeTypes.find((c) => c.id === crime)?.label ?? uz.crime[crime]
  const value = f?.history.find((p) => p.month === month)?.value
  if (value === undefined) return { text: `${district.name}, ${month}: ${label.toLowerCase()} böyiça maʼlumot yöq.`, refs: [] }
  const before = f?.history.find((p) => p.month === yearBefore(month))?.value
  const next = f?.forecast[0]
  const incidents = (await client.incidents(district.regionId)).filter((i) => i.districtId === district.id && i.crimeType === crime && i.at.startsWith(month) && i.caseId)
  const parts = [`${district.name}, ${month}: ${formatNumber(value)} ta ${label.toLowerCase()}.`]
  if (before !== undefined) parts.push(`Ötgan yilning şu oyida ${formatNumber(before)} ta edi.`)
  if (next) parts.push(`Prognoz, ${next.month}: ${formatNumber(next.value)} ta.`)
  return {
    text: parts.join(' '),
    refs: [
      { id: district.id, type: 'route', label: `Prognoz: ${district.name}`, route: `/prognoz?scope=district&id=${encodeURIComponent(district.id)}&type=${crime}` },
      ...incidents.slice(0, 10).map((i) => ({ id: i.caseId!, type: 'case' as const, label: i.caseId!.replace(/^case:/, ''), route: caseRoute(i.caseId!) })),
    ],
  }
}

const LINK_WORDS = new Set(['kim', 'bilan', 'bogliq', 'boglangan', 'aloqa', 'aloqasi', 'aloqalari', 'kimlar'])

export async function ask(client: DataClient, question: string): Promise<Answer> {
  const tokens = queryTokens(question)
  if (tokens.length === 0) return { text: uz.assistant.noIntent, refs: [] }

  // "qaysi mahallalar qizil"
  if (tokens.includes('qizil') && tokens.some((t) => t.startsWith('mahalla'))) {
    const risk = await client.risk().catch(() => [])
    const red = risk.filter((r) => r.category === 'red')
    if (red.length === 0) return { text: 'Hozir qizil toifadagi mahalla yöq.', refs: [] }
    const top = red.slice(0, 8)
    return {
      text: `${red.length} ta mahalla qizil toifada. Eng yuqori xavf: ${top
        .slice(0, 3)
        .map((r) => `${r.name} (${r.score})`)
        .join(', ')}.`,
      refs: top.map((r) => ({ id: r.mahallaId, type: 'mahalla', label: `${r.name}: ${r.score}` })),
    }
  }

  const crimes = await districtCrimes(client, tokens)
  if (crimes) return crimes

  // "<name> kim bilan boğliq"
  if (tokens.some((t) => LINK_WORDS.has(t))) {
    const name = question
      .split(/\s+/)
      .filter((w) => !LINK_WORDS.has(queryTokens(w)[0] ?? ''))
      .join(' ')
    const hits = name.trim() ? await client.search(name) : []
    const who = hits[0]
    if (!who) return { text: `"${name}" böyiça obyekt topilmadi.`, refs: [] }
    const links = await client.links(who.id)
    if (links.length === 0) return { text: `${who.label}: boğlanişlar yöq.`, refs: [{ id: who.id, type: who.type, label: who.label }] }
    const byType = new Map<string, number>()
    for (const l of links) byType.set(linkLabel(l), (byType.get(linkLabel(l)) ?? 0) + 1)
    const summary = [...byType.entries()].map(([t, n]) => `${t}: ${n}`).join('; ')
    return {
      text: `${who.label} ${links.length} ta obyekt bilan boğliq (${summary}).`,
      refs: [{ id: who.id, type: who.type, label: who.label }, ...links.slice(0, 12).map((l) => ({ id: l.to, type: l.toType, label: l.toLabel }))],
    }
  }

  // Fallback: treat the question as a search.
  const hits = await client.search(question, { limit: 10 })
  if (hits.length > 0) {
    return { text: uz.assistant.found(hits.length), refs: hits.map((h) => ({ id: h.id, type: h.type, label: h.label })) }
  }
  return { text: uz.assistant.noIntent, refs: [] }
}
