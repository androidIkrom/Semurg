import type { ObjectType } from '../types/contract'

// One glyph per ontology type; shape, not colour, tells types apart (colour is for sources).
const PATHS: Record<ObjectType, string> = {
  person: 'M8 8.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4Zm-5 5.3c.4-2.4 2.4-3.8 5-3.8s4.6 1.4 5 3.8',
  vehicle: 'M2.5 10.5V8.3l1.4-3.2c.2-.5.7-.8 1.2-.8h5.8c.5 0 1 .3 1.2.8l1.4 3.2v2.2M2.5 10.5h11M4.5 12.5v-2m7 2v-2M2.5 8.3h11',
  phone: 'M5 1.8h6c.4 0 .7.3.7.7v11c0 .4-.3.7-.7.7H5a.7.7 0 0 1-.7-.7v-11c0-.4.3-.7.7-.7ZM7 12h2',
  card: 'M2 4.2h12v7.6H2zM2 6.6h12M4 9.8h3',
  address: 'M2.5 7.5 8 3l5.5 4.5M4 6.5v6.5h8V6.5M6.8 13v-3h2.4v3',
  mahalla: 'M1.8 13V8.2L4.6 6l2.8 2.2V13M8.6 13V5.6L11.4 3l2.8 2.6V13M1 13h14',
  case: 'M2 4.5c0-.4.3-.7.7-.7h3.5l1.3 1.4h5.8c.4 0 .7.3.7.7v6.9c0 .4-.3.7-.7.7H2.7a.7.7 0 0 1-.7-.7z',
  complaint: 'M2.5 3h11v7.5H7L4 13v-2.5H2.5z',
  camera: 'M2 5h8.5v6H2zM10.5 7.2 14 5.5v5l-3.5-1.7M4 3v2',
  event: 'M8 1.8v2.4M8 11.8v2.4M1.8 8h2.4M11.8 8h2.4M8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
  organization: 'M3 14V2.5h6.5V14M9.5 6H13v8M1.5 14h13M5 5h2M5 7.5h2M5 10h2',
}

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
