import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useClient } from '../data/hooks'
import { ask, type Answer } from '../lib/assistant'
import { objectRoute } from '../lib/routes'
import { TypeIcon } from './TypeIcon'

interface Turn {
  q: string
  a?: Answer
  error?: string
}

export function AiDrawer({ onClose }: { onClose: () => void }) {
  const client = useClient()
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])

  const run = (q: string) => {
    const question = q.trim()
    if (!question) return
    setDraft('')
    setTurns((t) => [...t, { q: question }])
    ask(client, question).then(
      (a) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x))),
      (e: unknown) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: String(e) } : x))),
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(draft)
  }

  return (
    <aside
      id="ai-drawer"
      aria-label={uz.assistant.title}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-line bg-deck shadow-2xl xl:static xl:h-full xl:shadow-none"
    >
      <div className="flex items-start justify-between gap-2 border-b border-line-soft px-4 py-3">
        <div>
          <h2 className="text-lg">{uz.assistant.title}</h2>
          <span className="text-[12px] text-gold">{uz.assistant.mvp}</span>
        </div>
        <button type="button" className="btn px-2 py-1 text-[13px]" onClick={onClose}>
          {uz.common.close}
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {turns.length === 0 && (
          <>
            <p className="mt-0 mb-3 text-sm text-dim">{uz.assistant.lead}</p>
            <ul className="m-0 list-none space-y-2 p-0">
              {uz.assistant.examples.map((ex) => (
                <li key={ex}>
                  <button type="button" className="w-full rounded-md border border-line-soft px-3 py-2 text-left text-sm text-text hover:border-line" onClick={() => run(ex)}>
                    {ex}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="m-0 ml-8 rounded-md bg-raised px-3 py-2 text-sm">{t.q}</p>
            {t.error && <p className="m-0 text-sm text-risk-red">{t.error}</p>}
            {!t.a && !t.error && <p className="m-0 text-sm text-dim">{uz.common.loading}</p>}
            {t.a && (
              <div className="rounded-md border border-line-soft px-3 py-2 text-sm">
                <p className="m-0">{t.a.text}</p>
                {t.a.refs.length > 0 && (
                  <>
                    <p className="mt-2 mb-1 text-[12px] text-faint">{uz.assistant.usedObjects}</p>
                    <ul className="m-0 list-none space-y-1 p-0">
                      {t.a.refs.map((r) => (
                        <li key={r.id}>
                          <Link to={r.route ?? objectRoute(r.type, r.id)} className="inline-flex items-center gap-1.5 text-text">
                            {r.type !== 'route' && <TypeIcon type={r.type} size={14} className="text-dim" />}
                            {r.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-line-soft p-3">
        <label htmlFor="ai-q" className="sr-only">
          {uz.assistant.placeholder}
        </label>
        <input id="ai-q" ref={input} className="field" placeholder={uz.assistant.placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" className="btn btn-primary">
          {uz.assistant.ask}
        </button>
      </form>
    </aside>
  )
}
