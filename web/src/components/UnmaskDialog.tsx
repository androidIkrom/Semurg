import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { uz } from '../i18n/uz'

interface Props {
  fieldLabel: string
  title?: string
  onConfirm: (purpose: string) => void
  onCancel: () => void
}

/** Asks for the legal purpose (asos) before a sensitive value is shown. */
export function UnmaskDialog({ fieldLabel, title = uz.unmask.title, onConfirm, onCancel }: Props) {
  const [choice, setChoice] = useState(0)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const noteId = useId()
  const isOther = choice === uz.unmask.purposes.length - 1
  const noteOk = !isOther || note.trim().length >= 5

  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!noteOk) return
    const base = uz.unmask.purposes[choice] ?? ''
    onConfirm(note.trim() ? `${base}: ${note.trim()}` : base)
  }

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={submit}
        className="w-full max-w-md rounded-lg border border-line bg-panel p-5 shadow-2xl"
      >
        <h2 id={titleId} className="text-xl">
          {title}
        </h2>
        <p className="mt-1 text-sm text-dim">{uz.unmask.lead}</p>
        <p className="mt-3 mb-1 text-sm">
          <span className="text-dim">{uz.unmask.field}: </span>
          <strong className="font-medium">{fieldLabel}</strong>
        </p>
        <fieldset className="mt-3 border-0 p-0">
          <legend className="mb-2 text-sm font-medium">{uz.unmask.purpose}</legend>
          {uz.unmask.purposes.map((p, i) => (
            <label key={p} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 hover:bg-raised">
              <input
                ref={i === 0 ? first : undefined}
                type="radio"
                name="purpose"
                checked={choice === i}
                onChange={() => setChoice(i)}
                className="accent-[var(--color-gold)]"
              />
              {p}
            </label>
          ))}
        </fieldset>
        <label htmlFor={noteId} className="mt-3 block text-sm font-medium">
          {uz.unmask.note}
        </label>
        <input
          id={noteId}
          className="field mt-1"
          value={note}
          placeholder={uz.unmask.notePlaceholder}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={tried && !noteOk}
        />
        {tried && !noteOk && <p className="mt-1 mb-0 text-sm text-risk-red">{uz.unmask.noteRequired}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onCancel}>
            {uz.common.cancel}
          </button>
          <button type="submit" className="btn btn-primary">
            {uz.unmask.submit}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
