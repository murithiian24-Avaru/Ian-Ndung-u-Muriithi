import React, { useEffect, useState } from 'react'
import { Hourglass, Megaphone, Handshake } from 'lucide-react'
import { adminApi } from '../api'

const tabs = [
  { id: 'waitlist', label: 'Waitlist', icon: Hourglass },
  { id: 'advertiser', label: 'Advertiser enquiries', icon: Megaphone },
  { id: 'partner', label: 'Partner enquiries', icon: Handshake },
]

const enquiryStatuses = ['new', 'contacted', 'qualified', 'closed']

function formatTs(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  return isNaN(d) ? '—' : d.toLocaleString()
}

export default function GrowthPage() {
  const [tab, setTab] = useState('waitlist')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  async function load(activeTab = tab) {
    setRows(null)
    setError('')
    try {
      if (activeTab === 'waitlist') {
        const data = await adminApi.listWaitlist()
        setRows(data.entries || [])
      } else {
        const data = await adminApi.listEnquiries(activeTab)
        setRows(data.enquiries || [])
      }
    } catch (e) {
      setError(e.message)
      setRows([])
    }
  }

  useEffect(() => { load(tab) }, [tab])

  async function setEnquiryStatus(id, status) {
    setBusyId(id)
    try {
      await adminApi.updateEnquiryStatus(tab, id, status)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-gray-900">Growth & Enquiries</h1>
      <p className="text-gray-500 mt-1 mb-6">
        Early-access waitlist and inbound advertiser/partner enquiries.
      </p>

      <div className="flex gap-2 mb-6">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium ${
              tab === id
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
        {!rows ? (
          <p className="p-6 text-sm text-gray-400">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">Nothing here yet.</p>
        ) : tab === 'waitlist' ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Name</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Email</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Phone</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Interest</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Registered</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4 text-sm font-medium">{r.fullName}</td>
                    <td className="p-4 text-sm text-gray-600">{r.email}</td>
                    <td className="p-4 text-sm text-gray-600">{r.phoneNumber || '—'}</td>
                    <td className="p-4"><span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">{r.interest}</span></td>
                    <td className="p-4 text-sm text-gray-500">{formatTs(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Company</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Contact</th>
                  {tab === 'partner' && <th className="text-left p-4 text-sm font-semibold text-gray-600">Type</th>}
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Received</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4">
                      <p className="text-sm font-medium">{r.companyName}</p>
                      {r.notes && <p className="text-xs text-gray-400 max-w-xs truncate">{r.notes}</p>}
                    </td>
                    <td className="p-4 text-sm text-gray-600">
                      {r.contactName}<br />
                      <span className="text-xs text-gray-400">{r.email}</span>
                      {r.phoneNumber && <><br /><span className="text-xs text-gray-400">{r.phoneNumber}</span></>}
                    </td>
                    {tab === 'partner' && (
                      <td className="p-4 text-sm text-gray-600">{r.partnershipType}</td>
                    )}
                    <td className="p-4 text-sm text-gray-500">{formatTs(r.createdAt)}</td>
                    <td className="p-4">
                      <select
                        value={r.status || 'new'}
                        disabled={busyId === r.id}
                        onChange={(e) => setEnquiryStatus(r.id, e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60"
                      >
                        {enquiryStatuses.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
