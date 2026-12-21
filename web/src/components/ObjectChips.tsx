import { Link } from 'react-router-dom'
import type { ObjectType } from '../types/contract'
import { useQuery } from '../data/hooks'
import { objectRoute, typeOfId } from '../lib/routes'
import { TypeIcon } from './TypeIcon'

/** Links to objects by id, labelled from the bundle (falls back to the id key while loading). */
export function ObjectChips({ ids, max = 12 }: { ids: string[]; max?: number }) {
  const shown = ids.slice(0, max)
  const objs = useQuery(`chips:${shown.join(',')}`, (c) => c.objects(shown))
  const byId = new Map((objs.data ?? []).map((o) => [o.id, o]))
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {shown.map((id) => {
        const o = byId.get(id)
        const t = (o?.type ?? typeOfId(id)) as ObjectType
        return (
          <Link
            key={id}
            to={objectRoute(t, id)}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-line px-2 py-0.5 text-[13px] text-text no-underline hover:border-dim"
          >
            <TypeIcon type={t} size={14} className="text-dim" />
            {o?.label ?? id.slice(id.indexOf(':') + 1)}
          </Link>
        )
      })}
      {ids.length > max && <span className="text-[13px] text-faint">+{ids.length - max}</span>}
    </span>
  )
}
