import type { ObjectType } from '../types/contract'

export const objectRoute = (type: ObjectType | string, id: string) => `/obyekt/${type}/${encodeURIComponent(id)}`
export const timelineRoute = (type: ObjectType | string, id: string) => `/vaqt/${type}/${encodeURIComponent(id)}`
export const searchRoute = (q: string) => `/qidiruv?q=${encodeURIComponent(q)}`

/** Object type from a full id such as "person:0412...". */
export function typeOfId(id: string): string {
  const i = id.indexOf(':')
  return i > 0 ? id.slice(0, i) : ''
}
export const caseRoute = (id: string) => `/ishlar/${encodeURIComponent(id)}`
