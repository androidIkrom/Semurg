// Rule-based assistant (MVP). Every answer names the objects it used, so the user can check it.
import type { DataClient } from '../data/client'
import type { ObjectType } from '../types/contract'
import { uz } from '../i18n/uz'
import { queryTokens } from './normalize'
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
