import React, { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Eye } from 'lucide-react'
import { adminApi } from '../api'

export default function AnalyticsPage() {
  const [stats, setStats] = useState(null)
  const [campaigns, setCampaigns] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([adminApi.dashboardStats(), adminApi.listCampaigns()])
      .then(([s, c]) => {
        setStats(s)
        setCampaigns(c.campaigns)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) {
    return (
      <div className="p-8">
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">{error}</div>
      </div>
    )
  }
  if (!stats) return <div className="p-8 text-gray-500">Loading…</div>

  const impressions = campaigns
    .filter((c) => (c.impressionCount ?? 0) > 0)
    .sort((a, b) => b.impressionCount - a.impressionCount)
    .map((c) => ({ name: c.name, impressions: c.impressionCount }))

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-500 mt-1">
          Real metrics from the backend. Impressions measure ad views for
          advertisers — viewers are never paid.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Eye className="w-5 h-5 text-orange-500" /> Impressions by campaign
          </h3>
          {impressions.length === 0 ? (
            <p className="text-sm text-gray-400">No impressions recorded yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={impressions}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" stroke="#9ca3af" />
                <YAxis stroke="#9ca3af" allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="impressions" fill="#FFB300" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold mb-4">Totals</h3>
          <dl className="space-y-3 text-sm">
            <Row k="Total impressions" v={stats.totalImpressions} />
            <Row k="Impressions in last 24h" v={stats.impressionsLast24h} />
            <Row k="Total users" v={stats.totalUsers} />
            <Row k="Active users" v={stats.usersByStatus.active ?? 0} />
            <Row k="Active campaigns" v={stats.campaignsByStatus.active ?? 0} />
            <Row k="Pending verification cases" v={stats.pendingVerificationCases} />
          </dl>
        </div>
      </div>
    </div>
  )
}

function Row({ k, v }) {
  return (
    <div className="flex justify-between border-b border-gray-50 pb-2">
      <dt className="text-gray-600">{k}</dt>
      <dd className="font-semibold">{Number(v).toLocaleString()}</dd>
    </div>
  )
}
