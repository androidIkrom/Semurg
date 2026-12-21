import type { Link } from '../types/contract'
import { uz } from '../i18n/uz'

export function linkLabel(l: Pick<Link, 'type' | 'dir'>): string {
  return uz.links[l.type]?.[l.dir] ?? l.type
}

/** True for the reversed copy ("in", id ends with ":r"); the graph draws only originals. */
export function isReverseCopy(l: Pick<Link, 'id' | 'dir'>): boolean {
  return l.dir === 'in' && l.id.endsWith(':r')
}
