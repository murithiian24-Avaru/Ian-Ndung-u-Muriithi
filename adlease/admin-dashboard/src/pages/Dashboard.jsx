import React, { useEffect, useState } from 'react'
import { Users, PlayCircle, Megaphone, ShieldCheck, Eye } from 'lucide-react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import StatCard from '../components/StatCard'
import { adminApi } from '../api'

const STATUS_COLORS = {
  active: '#43A047',
  pending: '#FFB300',
  suspended: '#E53935',
  draft: '#9E9E9E',
  paused: '#FB8C00',
  ended: '#5C6BC0',
  unknown: '#BDBDBD',
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adminApi.dashboardStats().then(setStats).catch((e) => setError(e.message))
  }, [])

  if (error) {
    return (
      <div className="p-8">
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">
          Could not load dashboard statistics: {error}
        </div>
      </div>
    )
  }
  if (!stats) return <div className="p-8 text-gray-500">Loading…</div>

  const usersByStatus = Object.entries(stats.usersByStatus).map(([name, value]) => ({
    name, value, color: STATUS_COLORS[name] || STATUS_COLORS.unknown,
  }))
  const campaignsByStatus = Object.entries(stats.campaignsByStatus).map(([name, value]) => ({
    name, value, color: STATUS_COLORS[name] || STATUS_COLORS.unknown,
  }))

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">Live platform overview from the AdLease backend.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard title="Total Users" value={stats.totalUsers.toLocaleString()} icon={Users} color="blue" />
        <StatCard title="Pending Verifications" value={stats.pendingVerificationCases.toLocaleString()} icon={ShieldCheck} color="orange" />
        <StatCard title="Campaigns" value={stats.totalCampaigns.toLocaleString()} icon={Megaphone} color="purple" />
        <StatCard title="Impressions (24h)" value={stats.impressionsLast24h.toLocaleString()} icon={Eye} color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BreakdownCard title="Users by account status" data={usersByStatus} empty="No users yet." />
        <BreakdownCard title="Campaigns by status" data={campaignsByStatus} empty="No campaigns yet." />
      </div>

      <div className="mt-6 bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <p className="text-sm text-gray-600">
          Total recorded ad impressions: <span className="font-semibold">{stats.totalImpressions.toLocaleString()}</span>.
          AdLease is an advertisers-first platform: impressions are reported to advertisers
          and never pay viewers.
        </p>
      </div>
    </div>
  )
}

function BreakdownCard({ title, data, empty }) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold mb-4">{title}</h3>
      {data.length === 0 ? (
        <p className="text-sm text-gray-400">{empty}</p>
      ) : (
        <div className="flex items-center gap-8">
          <ResponsiveContainer width="50%" height={180}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value">
                {data.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-2">
            {data.map((item) => (
              <div key={item.name} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="text-sm text-gray-600 capitalize">{item.name}</span>
                <span className="text-sm font-semibold ml-auto">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
