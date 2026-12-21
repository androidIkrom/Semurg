import { useState } from 'react'
import { uz } from '../i18n/uz'
import { useQuery } from '../data/hooks'
import { formatDateTime, formatNumber } from '../lib/format'
import { SourceBadge } from '../components/Badges'
import { ObjectChips } from '../components/ObjectChips'
import { TypeIcon } from '../components/TypeIcon'
import { ErrorState, Loading, PageHeader } from '../components/States'

export function Integration() {
  const sources = useQuery('sources', (c) => c.sources())
  const er = useQuery('er', (c) => c.erStats())
  const [open, setOpen] = useState<string | null>(null)

  return (
    <>
      <PageHeader title={uz.integration.title} lead={uz.integration.lead} />
      <section aria-labelledby="src">
        <h2 id="src" className="mb-3 text-xl">
          {uz.integration.sources}
        </h2>
        {sources.status === 'loading' ? (
          <Loading />
        ) : sources.status === 'error' ? (
          <ErrorState error={sources.error} onRetry={sources.reload} />
        ) : (
          <div className="overflow-x-auto rounded-md border border-line-soft">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-deck text-left text-dim">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {uz.common.source}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {uz.integration.agency}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {uz.integration.records}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {uz.integration.lastSync}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {uz.integration.fields}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sources.data.map((s) => (
                  <tr key={s.id} className="border-t border-line-soft align-top">
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <SourceBadge source={s.id} compact title={s.name} />
                        {s.name}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-dim">{s.agency}</td>
                    <td className="num px-3 py-2 text-right">{formatNumber(s.records)}</td>
                    <td className="num px-3 py-2 whitespace-nowrap text-dim">{formatDateTime(s.lastSync)}</td>
                    <td className="px-3 py-2">
                      <button type="button" className="text-dim underline decoration-line underline-offset-4 hover:text-text" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                        {uz.common.count(s.fields.length)}
                      </button>
                      {open === s.id && (
                        <table className="mt-2 border-collapse text-[13px]">
                          <thead>
                            <tr className="text-faint">
                              <th scope="col" className="pr-4 text-left font-normal">
                                {uz.integration.fieldSource}
                              </th>
                              <th scope="col" className="text-left font-normal">
                                {uz.integration.fieldOntology}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {s.fields.map((f) => (
                              <tr key={f.source + f.ontology}>
                                <td className="num pr-4 text-dim">{f.source}</td>
                                <td className="num">{f.ontology}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="er" className="mt-10">
        <h2 id="er" className="text-xl">
          {uz.integration.er}
        </h2>
        <p className="mt-1 max-w-3xl text-dim">{uz.integration.erLead}</p>
        {er.status === 'loading' ? (
          <Loading />
        ) : er.status === 'error' ? (
          <ErrorState error={er.error} onRetry={er.reload} />
        ) : (
          <div className="mt-4 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <div className="flex items-end gap-4">
                <div>
                  <div className="text-sm text-dim">{uz.integration.recordsIn}</div>
                  <div className="num font-cond text-[34px] leading-none font-semibold">{formatNumber(er.data.recordsIn)}</div>
                </div>
                <svg width="40" height="20" viewBox="0 0 40 20" aria-hidden="true" className="mb-2 text-gold">
                  <path d="M2 10h34M28 3l8 7-8 7" fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
                <div>
                  <div className="text-sm text-dim">{uz.integration.objectsOut}</div>
                  <div className="num font-cond text-[34px] leading-none font-semibold text-gold">{formatNumber(er.data.objectsOut)}</div>
                </div>
              </div>
              <h3 className="mt-6 mb-2 font-sans text-sm font-medium text-dim">{uz.integration.byType}</h3>
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {er.data.byType.map((t) => (
                    <tr key={t.type} className="border-t border-line-soft">
                      <td className="py-1.5">
                        <span className="inline-flex items-center gap-2">
                          <TypeIcon type={t.type} className="text-dim" />
                          {uz.types[t.type]?.many ?? t.type}
                        </span>
                      </td>
                      <td className="num py-1.5 text-right text-dim">{formatNumber(t.recordsIn)}</td>
                      <td className="num py-1.5 text-right">{formatNumber(t.objectsOut)}</td>
                      <td className="py-1.5 pl-3 text-right text-[12px] text-faint">
                        {t.objectsOut > 0 && t.recordsIn / t.objectsOut >= 1.05 ? uz.integration.ratio(Math.round((t.recordsIn / t.objectsOut) * 10) / 10) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="mb-2 font-sans text-sm font-medium text-dim">{uz.integration.examples}</h3>
              <ul className="m-0 list-none space-y-4 p-0">
                {er.data.examples.slice(0, 6).map((ex) => (
                  <li key={ex.objectId} className="rounded-md border border-line-soft bg-panel/60 p-3">
                    <ObjectChips ids={[ex.objectId]} />
                    <ul className="m-0 mt-2 list-none space-y-1 p-0">
                      {ex.variants.map((v, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                          <SourceBadge source={v.source} />
                          <span>«{v.rawValue}»</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
