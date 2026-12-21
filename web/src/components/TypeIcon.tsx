import type { ObjectType } from '../types/contract'
import { TYPE_PATHS as PATHS } from './typePaths'

export function TypeIcon({ type, size = 16, className = '' }: { type: ObjectType; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[type] ?? PATHS.event} />
    </svg>
  )
}
