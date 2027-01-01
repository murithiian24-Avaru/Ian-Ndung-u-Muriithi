import React, { useState } from 'react'
import { AuthProvider, useAuth } from './AuthContext'
import Sidebar from './components/Sidebar'
import SignInPage from './pages/SignInPage'
import Dashboard from './pages/Dashboard'
import UsersPage from './pages/UsersPage'
import CampaignsPage from './pages/CampaignsPage'
import VerificationPage from './pages/VerificationPage'
import AnalyticsPage from './pages/AnalyticsPage'
import WithdrawalsPage from './pages/WithdrawalsPage'
import GrowthPage from './pages/GrowthPage'
import ActivityPage from './pages/ActivityPage'
import { WITHDRAWALS_ENABLED } from './features'

const pages = {
  dashboard: Dashboard,
  users: UsersPage,
  campaigns: CampaignsPage,
  growth: GrowthPage,
  activity: ActivityPage,
  verification: VerificationPage,
  ...(WITHDRAWALS_ENABLED ? { withdrawals: WithdrawalsPage } : {}),
  analytics: AnalyticsPage,
}

function Shell() {
  const { user, isAdmin, loading } = useAuth()
  const [currentPage, setCurrentPage] = useState('dashboard')
  const PageComponent = pages[currentPage] || Dashboard

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading…</div>
      </div>
    )
  }
  if (!user) return <SignInPage />
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-md text-center">
          <h2 className="text-xl font-bold text-gray-900 mb-2">No admin access</h2>
          <p className="text-sm text-gray-600">
            {user.email} is signed in but does not hold the administrator role.
            Admin rights are granted through the Firebase project, never from
            this dashboard.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar currentPage={currentPage} onNavigate={setCurrentPage} />
      <main className="flex-1 overflow-auto">
        <PageComponent />
      </main>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  )
}
