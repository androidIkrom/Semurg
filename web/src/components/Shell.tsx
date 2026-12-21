import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { uz } from '../i18n/uz'
import { useClient, useQuery } from '../data/hooks'
import { useSession } from '../state/store'
import { formatDateTime } from '../lib/format'
import { searchRoute } from '../lib/routes'
import { AiDrawer } from './AiDrawer'
import type { RoleId } from '../state/roles'

interface NavItem {
  to: string
  label: string
  end?: boolean
  roles?: RoleId[]
}

// Nav follows the four verbs, in the order the product uses everywhere.
const GROUPS: { verb: string; items: NavItem[] }[] = [
  {
    verb: uz.nav.verbs[0],
    items: [
      { to: '/qidiruv', label: uz.nav.search },
      { to: '/xarita', label: uz.nav.map },
      { to: '/video-qidiruv', label: uz.nav.video, roles: ['tergovchi', 'tahlilchi'] },
    ],
  },
  { verb: uz.nav.verbs[1], items: [{ to: '/graf', label: uz.nav.graph }, { to: '/ishlar', label: uz.nav.cases }] },
  { verb: uz.nav.verbs[2], items: [{ to: '/ogohlantirishlar', label: uz.nav.alerts }] },
  { verb: uz.nav.verbs[3], items: [{ to: '/prognoz', label: uz.nav.forecast }] },
]
const SYSTEM: NavItem[] = [
  { to: '/integratsiya', label: uz.nav.integration },
  { to: '/audit', label: uz.nav.audit },
]

export function SyntheticBanner({ text = uz.app.banner }: { text?: string }) {
  return (
    <div className="synthetic-band border-b border-gold/40 px-4 py-1 text-center font-cond text-[13px] font-semibold tracking-[0.06em] text-gold" role="note">
      {text}
    </div>
  )
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-4 pt-4 pb-5 text-text no-underline">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M4 20c5-1 8-5 12-12 1 5 4 9 12 10-5 1-9 2-12 7-3-4-7-5-12-5z" fill="var(--color-gold)" />
      </svg>
      <span>
        <span className="block font-cond text-[21px] leading-none font-semibold">{uz.app.name}</span>
        <span className="mt-1 block text-[11px] leading-tight text-faint">{uz.app.tagline}</span>
      </span>
    </Link>
  )
}

function NavEntry({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `relative block rounded-md py-1.5 pr-2 pl-3 text-[14px] no-underline ${
          isActive ? 'bg-raised font-medium text-text before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded before:bg-gold' : 'text-dim hover:bg-deck hover:text-text'
        }`
      }
    >
      {item.label}
    </NavLink>
  )
}

function Nav({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const role = useSession((s) => s.role)
  return (
    <nav
      aria-label={uz.nav.label}
      className={`${open ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-40 w-60 overflow-y-auto border-r border-line-soft bg-deck lg:static lg:block lg:h-full lg:shrink-0`}
    >
      <Brand />
      <div className="px-2">
        <NavEntry item={{ to: '/', label: uz.nav.dashboard, end: true }} onNavigate={onNavigate} />
      </div>
      <ol className="m-0 mt-4 list-none space-y-4 p-0 px-2">
        {GROUPS.map((g, i) => (
          <li key={g.verb}>
            <div className="mb-1 flex items-baseline gap-2 px-3 font-cond text-[13px] font-semibold text-faint">
              <span className="num text-gold/80">{i + 1}</span>
              {g.verb}
            </div>
            {g.items.filter((it) => !it.roles || (role && it.roles.includes(role))).map((it) => (
              <NavEntry key={it.to} item={it} onNavigate={onNavigate} />
            ))}
          </li>
        ))}
      </ol>
      <div className="mt-6 border-t border-line-soft px-2 pt-3 pb-6">
        <div className="mb-1 px-3 font-cond text-[13px] font-semibold text-faint">{uz.nav.system}</div>
        {SYSTEM.map((it) => (
          <NavEntry key={it.to} item={it} onNavigate={onNavigate} />
        ))}
        <Link to="/haqida" onClick={onNavigate} className="mt-4 block px-3 text-[13px] text-faint no-underline hover:text-text">
          {uz.nav.about}
        </Link>
      </div>
    </nav>
  )
}

function TopSearch() {
  const navigate = useNavigate()
  const location = useLocation()
  const current = location.pathname === '/qidiruv' ? (new URLSearchParams(location.search).get('q') ?? '') : ''
  const [draft, setDraft] = useState<{ base: string; value: string }>({ base: current, value: current })
  // Follow the URL when it changes from elsewhere (e.g. a scenario link).
  const value = draft.base === current ? draft.value : current
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim()) navigate(searchRoute(value.trim()))
  }
  return (
    <form role="search" onSubmit={submit} className="flex min-w-0 flex-1 items-center">
      <label htmlFor="top-search" className="sr-only">
        {uz.top.searchLabel}
      </label>
      <input
        id="top-search"
        type="search"
        className="field max-w-xl"
        placeholder={uz.top.searchPlaceholder}
        value={value}
        onChange={(e) => setDraft({ base: current, value: e.target.value })}
        autoComplete="off"
      />
      <button type="submit" className="btn ml-2 hidden sm:inline-flex">
        {uz.top.searchSubmit}
      </button>
    </form>
  )
}

function AlertsCount() {
  const acked = useSession((s) => s.ackedAlerts)
  const q = useQuery('alerts', (c) => c.alerts())
  if (q.status !== 'ready') return null
  const n = q.data.filter((a) => !acked.includes(a.id)).length
  return (
    <Link
      to="/ogohlantirishlar"
      className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-[13px] text-text no-underline hover:border-dim"
      title={uz.top.alerts(n)}
    >
      <span className={`size-2 rounded-full ${n > 0 ? 'bg-risk-red' : 'bg-faint'}`} aria-hidden="true" />
      <span className="num font-semibold">{n}</span>
      <span className="sr-only">{uz.top.alerts(n)}</span>
    </Link>
  )
}

function DataMode() {
  const client = useClient()
  const q = useQuery('manifest', (c) => c.manifest())
  if (client.mode === 'fixtures') {
    return (
      <span className="hidden rounded-md border border-dashed border-line px-2 py-1 text-[12px] text-dim xl:inline" title={uz.top.dataFixturesHint}>
        {uz.top.dataFixtures}
      </span>
    )
  }
  if (q.status !== 'ready') return null
  return <span className="hidden text-[12px] text-faint xl:inline">{uz.top.dataExport(formatDateTime(q.data.generatedAt))}</span>
}

export function Shell() {
  const role = useSession((s) => s.role)
  const [navOpen, setNavOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  // The main pane scrolls on its own (banner stays visible); start each screen at the top.
  useEffect(() => {
    main.current?.scrollTo?.(0, 0)
  }, [pathname])

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* The hash is the router's, so "#main" would navigate away: focus the pane instead. */}
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          main.current?.focus()
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-gold focus:px-3 focus:py-1 focus:text-ink">
        {uz.app.skipToContent}
      </a>
      <SyntheticBanner text={pathname === '/video-qidiruv' ? uz.app.bannerVideo : uz.app.banner} />
      <div className="flex min-h-0 flex-1">
        <Nav open={navOpen} onNavigate={() => setNavOpen(false)} />
        {navOpen && <div className="fixed inset-0 z-30 bg-ink/70 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" />}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center gap-3 border-b border-line-soft bg-ink px-4 py-2.5">
            <button type="button" className="btn px-2 lg:hidden" aria-label={uz.nav.label} aria-expanded={navOpen} onClick={() => setNavOpen((o) => !o)}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M2 4h14M2 9h14M2 14h14" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <TopSearch />
            <DataMode />
            <AlertsCount />
            {role && (
              <Link to="/kirish" className="rounded-md px-2 py-1 text-[13px] text-dim no-underline hover:text-text" title={uz.top.changeRole}>
                <span className="sr-only">{uz.top.role}: </span>
                {uz.roles[role].name}
              </Link>
            )}
            <button type="button" className={`btn ${aiOpen ? 'border-gold text-gold' : ''}`} aria-expanded={aiOpen} aria-controls="ai-drawer" onClick={() => setAiOpen((o) => !o)}>
              {uz.top.assistant}
            </button>
          </header>
          <div className="flex min-h-0 flex-1">
            <main ref={main} id="main" className="min-w-0 flex-1 overflow-y-auto px-5 py-6 lg:px-8" tabIndex={-1}>
              <Outlet />
            </main>
            {aiOpen && <AiDrawer onClose={() => setAiOpen(false)} />}
          </div>
        </div>
      </div>
    </div>
  )
}
