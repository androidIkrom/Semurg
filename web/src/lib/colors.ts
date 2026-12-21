import type { RiskCategory, SourceId } from '../types/contract'

export const SRC_VAR: Record<SourceId, string> = {
  aholi: 'var(--color-src-aholi)',
  avto: 'var(--color-src-avto)',
  mobil: 'var(--color-src-mobil)',
  ishlar: 'var(--color-src-ishlar)',
  murojaat: 'var(--color-src-murojaat)',
  kamera: 'var(--color-src-kamera)',
  bank: 'var(--color-src-bank)',
  chegara: 'var(--color-src-chegara)',
  mahalla: 'var(--color-src-mahalla)',
}

export const sourceColor = (s: SourceId) => SRC_VAR[s] ?? 'var(--color-dim)'

export const RISK_VAR: Record<RiskCategory, string> = {
  green: 'var(--color-risk-green)',
  yellow: 'var(--color-risk-yellow)',
  red: 'var(--color-risk-red)',
}

export const riskColor = (c: RiskCategory) => RISK_VAR[c]
