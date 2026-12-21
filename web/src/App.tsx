import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from './state/store'
import { Shell } from './components/Shell'
import { Login } from './routes/Login'
import { Dashboard } from './routes/Dashboard'
import { Search } from './routes/Search'
import { ObjectCard } from './routes/ObjectCard'
import { Cases } from './routes/Cases'
import { CaseDetail } from './routes/CaseDetail'
import { Loading } from './components/States'
import { Timeline } from './routes/Timeline'
import { Alerts } from './routes/Alerts'
import { Integration } from './routes/Integration'
import { Audit } from './routes/Audit'
import { Landing } from './routes/Landing'

const Graph = lazy(() => import('./routes/Graph').then((m) => ({ default: m.Graph })))
const MapView = lazy(() => import('./routes/MapView').then((m) => ({ default: m.MapView })))
const VideoSearch = lazy(() => import('./routes/VideoSearch').then((m) => ({ default: m.VideoSearch })))
const Forecast = lazy(() => import('./routes/Forecast').then((m) => ({ default: m.Forecast })))

const page = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>

function RequireRole({ children }: { children: ReactNode }) {
  const role = useSession((s) => s.role)
  const location = useLocation()
  // The public front page: "/" without a session is the landing, not the sign-in.
  if (!role && location.pathname === '/') return <Landing />
  if (!role) return <Navigate to="/kirish" replace state={{ from: location.pathname + location.search }} />
  return children
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/kirish" element={<Login />} />
      <Route path="/haqida" element={<Landing />} />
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
        <Route path="xarita" element={page(<MapView />)} />
        <Route path="vaqt/:type/:id" element={<Timeline />} />
        <Route path="ogohlantirishlar" element={<Alerts />} />
        <Route path="prognoz" element={page(<Forecast />)} />
        <Route path="video-qidiruv" element={page(<VideoSearch />)} />
        <Route path="ishlar" element={<Cases />} />
        <Route path="ishlar/:id" element={<CaseDetail />} />
        <Route path="integratsiya" element={<Integration />} />
        <Route path="audit" element={<Audit />} />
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
