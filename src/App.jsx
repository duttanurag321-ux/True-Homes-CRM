import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/AuthContext.jsx'
import { useScrollRestoration } from './lib/useScrollRestoration.js'
import { RefreshProvider } from './lib/RefreshContext.jsx'
import BottomNav from './components/BottomNav.jsx'
import PullToRefresh from './components/PullToRefresh.jsx'
import { SplashLoader } from './components/Loader.jsx'
import Login from './pages/Login.jsx'
import Home from './pages/Home.jsx'
import WorkQueue from './pages/WorkQueue.jsx'
import Pipeline from './pages/Pipeline.jsx'
import Leads from './pages/Leads.jsx'
import LeadDetail from './pages/LeadDetail.jsx'
import LeadForm from './pages/LeadForm.jsx'
import BulkUpload from './pages/BulkUpload.jsx'
import LeadPool from './pages/LeadPool.jsx'
import DailyReport from './pages/DailyReport.jsx'
import SVReport from './pages/SVReport.jsx'
import Settings from './pages/Settings.jsx'
import TeamPerformance from './pages/TeamPerformance.jsx'
import ActivityLog from './pages/ActivityLog.jsx'
import ForegroundToast from './components/ForegroundToast.jsx'
import OfflineBanner from './components/OfflineBanner.jsx'
import IosInstallHint from './components/IosInstallHint.jsx'
import { syncDeviceOnStart } from './lib/notifications.js'
import { useEffect } from 'react'
import { supabase } from './lib/supabase.js'
import { setPersisted } from './lib/usePersistedState.js'
import { LEAD_LIST_COLUMNS } from './lib/constants.js'

function ScrollRestoration() {
  useScrollRestoration()
  return null
}

function Protected({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <SplashLoader />
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  return children
}

export default function App() {
  const { user, profile } = useAuth()

  // Warm-up: fetch the Leads list in the background as soon as we know who is
  // signed in, so tapping the Leads tab opens instantly with data on screen.
  useEffect(() => {
    if (!user?.id || !profile) return
    let q = supabase.from('leads').select(LEAD_LIST_COLUMNS).order('created_at', { ascending: false })
    if (profile.role !== 'admin') q = q.eq('assigned_to', user.id)
    q.then(({ data }) => {
      if (data) setPersisted('leads:data', data)
    })
  }, [user?.id, profile?.role]) // eslint-disable-line react-hooks/exhaustive-deps

  // Quietly keeps this phone's notification registration fresh (max once a day, no-op if never enabled).
  useEffect(() => {
    if (user?.id) syncDeviceOnStart(user.id)
  }, [user?.id])

  return (
    <div className="min-h-screen">
      <ScrollRestoration />
      <IosInstallHint />
      {user && <ForegroundToast />}
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route
          path="/*"
          element={
            <Protected>
              <RefreshProvider>
                <PullToRefresh />
                <div id="page-shell" style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/work" element={<WorkQueue />} />
                    <Route path="/pipeline" element={<Pipeline />} />
                    <Route path="/leads" element={<Leads />} />
                    <Route path="/leads/new" element={<LeadForm />} />
                    <Route path="/leads/upload" element={<BulkUpload />} />
                    <Route path="/leads/pool" element={<LeadPool />} />
                    <Route path="/leads/:id" element={<LeadDetail />} />
                    <Route path="/leads/:id/edit" element={<LeadForm />} />
                    <Route path="/reports/daily" element={<DailyReport />} />
                    <Route path="/reports/sv" element={<SVReport />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/team" element={<TeamPerformance />} />
                    <Route path="/activity-log" element={<ActivityLog />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </div>
                <OfflineBanner />
                <BottomNav />
              </RefreshProvider>
            </Protected>
          }
        />
      </Routes>
    </div>
  )
}
