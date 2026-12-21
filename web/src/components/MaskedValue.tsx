import { useRef, useState } from 'react'
import type { Property } from '../types/contract'
import { uz } from '../i18n/uz'
import { canUnmask } from '../state/roles'
import { useSession, writeAudit } from '../state/store'
import { UnmaskDialog } from './UnmaskDialog'

/**
 * Shows Property.value (already masked by the exporter). Sensitive values can be revealed
 * only by roles with need-to-know, only after a purpose, and every reveal is audited.
 * The reveal lives in component state: leaving the page masks the value again.
 */
export function MaskedValue({
  objectId,
  prop,
  shown,
  setShown,
}: {
  objectId: string
  prop: Property
  shown: boolean
  setShown: (v: boolean) => void
}) {
  const role = useSession((s) => s.role)
  const [asking, setAsking] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  if (!prop.sensitive || !prop.rawValue) return <span>{prop.value}</span>

  const allowed = role !== null && canUnmask(role)
  const close = () => {
    setAsking(false)
    trigger.current?.focus()
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={shown ? 'num font-medium text-gold' : 'num tracking-wide'}>{shown ? prop.rawValue : prop.value}</span>
      <span className="rounded-[3px] border border-gold/40 px-1 text-[11px] leading-4 text-gold">{uz.object.sensitive}</span>
      {allowed ? (
        <button
          ref={trigger}
          type="button"
          className="text-[13px] text-dim underline decoration-line underline-offset-4 hover:text-text"
          onClick={() => (shown ? setShown(false) : setAsking(true))}
        >
          {shown ? uz.object.hide : uz.object.show}
        </button>
      ) : (
        <span className="text-[12px] text-faint">{uz.object.deniedForRole(role ? uz.roles[role].name : '')}</span>
      )}
      {asking && (
        <UnmaskDialog
          fieldLabel={prop.label}
          onCancel={close}
          onConfirm={(purpose) => {
            writeAudit('unmask', `${objectId}#${prop.key}`, purpose)
            setShown(true)
            close()
          }}
        />
      )}
    </span>
  )
}
