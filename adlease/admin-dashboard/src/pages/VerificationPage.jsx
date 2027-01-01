import React, { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { adminApi } from '../api'

export default function VerificationPage() {
  const [cases, setCases] = useState(null)
  const [status, setStatus] = useState('pending')
  const [error, setError] = useState('')

  useEffect(() => {
    setCases(null)
    adminApi
      .listVerificationCases(status)
      .then((d) => setCases(d.cases))
      .catch((e) => setError(e.message))
  }, [status])

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Verification Queue</h1>
          <p className="text-gray-500 mt-1">
            Customer verification requests. Decisions require a reviewer role with
            multi-factor authentication and are made through the backend — this
            page is read-only.
          </p>
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
        >
          <option value="pending">pending</option>
          <option value="approved">approved</option>
          <option value="rejected">rejected</option>
        </select>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
        {!cases ? (
          <p className="p-6 text-sm text-gray-500">Loading…</p>
        ) : cases.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldCheck className="w-10 h-10 text-green-500 mx-auto mb-3" />
            <p className="text-sm text-gray-500">No {status} verification cases.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Applicant</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Phone</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Country</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.caseId} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4">
                      <p className="font-medium text-sm">{c.profileSnapshot?.fullName || c.uid}</p>
                      <p className="text-xs text-gray-400">{c.uid}</p>
                    </td>
                    <td className="p-4 text-sm text-gray-600">{c.profileSnapshot?.phoneNumber}</td>
                    <td className="p-4 text-sm text-gray-600">{c.profileSnapshot?.country}</td>
                    <td className="p-4 text-sm text-gray-600">
                      {c.createdAt ? new Date(c.createdAt).toLocaleString() : '—'}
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
