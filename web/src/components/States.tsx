import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'

export function Loading({ label = uz.common.loading }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-dim">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-gold" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-6 rounded-md border border-risk-red/50 bg-risk-red/10 p-4">
      <p className="m-0">{uz.common.error(error.message)}</p>
      {onRetry && (
        <button type="button" className="btn mt-3" onClick={onRetry}>
          {uz.common.retry}
        </button>
      )}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="my-6 rounded-md border border-dashed border-line p-5 text-dim">{children}</div>
}

export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
      <div className="max-w-3xl">
        <h1 className="text-[28px] leading-tight">{title}</h1>
        {lead && <p className="mt-1 mb-0 text-dim">{lead}</p>}
      </div>
      {children}
    </header>
  )
}

/** An id that is not in the bundle: say so and lead back to search. */
export function NotFound({ id }: { id: string }) {
  return (
    <section aria-labelledby="nf" className="max-w-2xl">
      <h1 id="nf" className="text-[28px]">
        {uz.object.notFound}
      </h1>
      <p className="text-dim">{uz.object.notFoundLead(id)}</p>
      <Link to="/qidiruv" className="btn no-underline">
        {uz.nav.search}
      </Link>
    </section>
  )
}
