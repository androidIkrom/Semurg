export type RoleId = 'tergovchi' | 'tahlilchi' | 'rahbar' | 'auditor'

export const ROLES: RoleId[] = ['tergovchi', 'tahlilchi', 'rahbar', 'auditor']

/** Synthetic demo user per role; no real authentication in the MVP. */
export const DEMO_USER: Record<RoleId, string> = {
  tergovchi: 'tergovchi.demo',
  tahlilchi: 'tahlilchi.demo',
  rahbar: 'rahbar.demo',
  auditor: 'auditor.demo',
}

/** Need-to-know: only these roles may unmask a sensitive value, and only with a purpose. */
export function canUnmask(role: RoleId): boolean {
  return role === 'tergovchi' || role === 'rahbar'
}

export function isRole(value: unknown): value is RoleId {
  return typeof value === 'string' && (ROLES as string[]).includes(value)
}
