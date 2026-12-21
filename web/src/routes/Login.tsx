import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { ROLES, type RoleId } from '../state/roles'
import { setRole, useSession } from '../state/store'
import { SyntheticBanner } from '../components/Shell'

export function Login() {
  const current = useSession((s) => s.role)
  const [pick, setPick] = useState<RoleId>(current ?? 'tergovchi')
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'

  return (
    <div className="flex min-h-screen flex-col">
      <SyntheticBanner />
      <main id="main" className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-10 px-6 py-12 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <svg width="56" height="56" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M4 20c5-1 8-5 12-12 1 5 4 9 12 10-5 1-9 2-12 7-3-4-7-5-12-5z" fill="var(--color-gold)" />
          </svg>
          <h1 className="mt-4 text-[44px] leading-none">{uz.app.name}</h1>
          <p className="mt-2 text-lg text-dim">{uz.app.tagline}</p>
          <ol className="mt-8 list-none space-y-1 p-0 font-cond text-[17px] text-dim">
            {uz.nav.verbs.map((v, i) => (
              <li key={v}>
                <span className="num mr-3 text-gold">{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
        </div>
        <form
          className="rounded-lg border border-line bg-panel p-6"
          onSubmit={(e) => {
            e.preventDefault()
            setRole(pick)
            navigate(from === '/kirish' ? '/' : from, { replace: true })
          }}
        >
          <h2 className="text-2xl">{uz.login.title}</h2>
          <p className="mt-1 text-sm text-dim">{uz.login.lead}</p>
          <fieldset className="mt-5 grid gap-2 border-0 p-0">
            <legend className="sr-only">{uz.top.role}</legend>
            {ROLES.map((r) => (
              <label
                key={r}
                className={`flex cursor-pointer gap-3 rounded-md border p-3 ${pick === r ? 'border-gold bg-raised' : 'border-line-soft hover:border-line'}`}
              >
                <input type="radio" name="role" value={r} checked={pick === r} onChange={() => setPick(r)} className="mt-1 accent-[var(--color-gold)]" />
                <span>
                  <span className="block font-medium">
                    {uz.roles[r].name}
                    {current === r && <span className="ml-2 text-[12px] font-normal text-gold">{uz.login.current}</span>}
                  </span>
                  <span className="block text-sm text-dim">{uz.roles[r].about}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="btn btn-primary mt-5 w-full justify-center py-2">
            {uz.login.submit(uz.roles[pick].name)}
          </button>
        </form>
      </main>
    </div>
  )
}
