import { formatDecimal } from '../lib/format'
import type { ObjectType, RiskCategory, SourceId } from '../types/contract'
import { uz } from '../i18n/uz'
import { TypeIcon } from './TypeIcon'
import { RISK_VAR, sourceColor } from '../lib/colors'


/** Source chip: a coloured square plus the source name; colour = which agency system. */
export function SourceBadge({ source, compact = false, title }: { source: SourceId; compact?: boolean; title?: string }) {
  const name = uz.sources[source] ?? source
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[4px] border border-line-soft bg-ink/60 px-1.5 py-px text-[12px] leading-5 text-dim"
      title={title ?? name}
    >
      <span className="size-2 shrink-0 rounded-[2px]" style={{ background: sourceColor(source) }} aria-hidden="true" />
      {compact ? <span className="sr-only">{name}</span> : name}
    </span>
  )
}

export function SourceStrip({ sources }: { sources: SourceId[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {sources.map((s) => (
        <SourceBadge key={s} source={s} />
      ))}
    </span>
  )
}

export function TypeBadge({ type, withLabel = true }: { type: ObjectType; withLabel?: boolean }) {
  const label = uz.types[type]?.one ?? type
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-dim" title={label}>
      <span className="grid size-6 place-items-center rounded-full border border-line bg-deck text-text">
        <TypeIcon type={type} size={14} />
      </span>
      {withLabel ? label : <span className="sr-only">{label}</span>}
    </span>
  )
}


export function RiskPill({ category }: { category: RiskCategory }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: RISK_VAR[category] }}>
      <span className="size-2.5 rounded-full" style={{ background: RISK_VAR[category] }} aria-hidden="true" />
      {uz.risk[category]}
    </span>
  )
}

/** 0..100 risk score as a short bar; red above 70, yellow above 40. */
export function ScoreBar({ score }: { score: number }) {
  const cat: RiskCategory = score >= 70 ? 'red' : score >= 40 ? 'yellow' : 'green'
  return (
    <span className="inline-flex items-center gap-2" title={`${uz.object.risk}: ${formatDecimal(score)}`}>
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line-soft">
        <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: RISK_VAR[cat] }} />
      </span>
      <span className="num font-cond text-sm font-semibold" style={{ color: RISK_VAR[cat] }}>
        {formatDecimal(score)}
      </span>
    </span>
  )
}
