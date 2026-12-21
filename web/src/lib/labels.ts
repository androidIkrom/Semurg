import type { CrimeType } from '../types/contract'
import { uz } from '../i18n/uz'

/** Crime label from manifest.crimeTypes, falling back to the built-in Uzbek label. */
export function crimeLabel(labels: Map<string, string>, t: CrimeType) {
  return labels.get(t) ?? uz.crime[t] ?? t
}
