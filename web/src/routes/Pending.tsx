import { Link } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { PageHeader } from '../components/States'

export function Pending({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={uz.pending.title(title)} lead={uz.pending.lead} />
      <Link to="/qidiruv" className="btn">
        {uz.pending.toSearch}
      </Link>
    </>
  )
}
