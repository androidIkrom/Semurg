import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { uz } from './i18n/uz'
import { useSession } from './state/store'
import { Shell } from './components/Shell'
import { Login } from './routes/Login'
import { Dashboard } from './routes/Dashboard'
import { Search } from './routes/Search'
import { ObjectCard } from './routes/ObjectCard'
import { Pending } from './routes/Pending'
import { Cases } from './routes/Cases'
import { CaseDetail } from './routes/CaseDetail'
import { Loading } from './components/States'

const Graph = lazy(() => import('./routes/Graph').then((m) => ({ default: m.Graph })))

const page = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>

function RequireRole({ children }: { children: ReactNode }) {
  const role = useSession((s) => s.role)
  const location = useLocation()
  if (!role) return <Navigate to="/kirish" replace state={{ from: location.pathname + location.search }} />
  return children
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/kirish" element={<Login />} />
      <Route
        element={
          <RequireRole>
            <Shell />
          </RequireRole>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="qidiruv" element={<Search />} />
        <Route path="obyekt/:type/:id" element={<ObjectCard />} />
        <Route path="graf" element={page(<Graph />)} />
        <Route path="xarita" element={<Pending title={uz.nav.map} />} />
        <Route path="vaqt/:type/:id" element={<Pending title="Vaqt çiziği" />} />
        <Route path="ogohlantirishlar" element={<Pending title={uz.nav.alerts} />} />
        <Route path="prognoz" element={<Pending title={uz.nav.forecast} />} />
        <Route path="ishlar" element={<Cases />} />
        <Route path="ishlar/:id" element={<CaseDetail />} />
        <Route path="integratsiya" element={<Pending title={uz.nav.integration} />} />
        <Route path="audit" element={<Pending title={uz.nav.audit} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  )
}
