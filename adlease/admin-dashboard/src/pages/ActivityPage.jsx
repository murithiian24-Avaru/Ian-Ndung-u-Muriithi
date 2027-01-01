import React, { useEffect, useState } from 'react'
import { adminApi } from '../api'

function formatTs(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d) ? '—' : d.toLocaleString()
}

// adminListActivity returns the adminAudit shape:
// {id, actorUid, action, kind, targetUid, campaignId, enquiryId, status, createdAt}
export default function ActivityPage() {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [exhausted, setExhausted] = useState(false)

  useEffect(() => {
    adminApi.listActivity()
      .then((d) => setEntries(d.entries || []))
      .catch((e) => {
        setError(e.message)
        setEntries([])
      })
  }, [])

  async function more() {
    if (!entries || entries.length === 0) return
    setLoadingMore(true)
    try {
      const last = entries[entries.length - 1]
      const data = await adminApi.listActivity(last.createdAt)
      const next = data.entries || []
      if (next.length === 0) setExhausted(true)
      else setEntries([...entries, ...next])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoadingMore(false)
    }
  }

  function target(e) {
    return e.campaignId || e.enquiryId || e.targetUid || '—'
  }

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-gray-900">Activity Log</h1>
      <p className="text-gray-500 mt-1 mb-6">
        Server-side record of administrative actions. Newest first.
      </p>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
        {!entries ? (
          <p className="p-6 text-sm text-gray-400">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No administrative activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">When</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Action</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Actor</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Target</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4 text-sm text-gray-500 whitespace-nowrap">{formatTs(e.createdAt)}</td>
                    <td className="p-4">
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                        {e.action}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-gray-600 font-mono text-xs">{e.actorUid}</td>
                    <td className="p-4 text-sm text-gray-600 font-mono text-xs">{target(e)}</td>
                    <td className="p-4 text-xs text-gray-500">
                      {e.status || e.kind || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {entries && entries.length > 0 && !exhausted && (
        <button
          onClick={more}
          disabled={loadingMore}
          className="mt-4 px-5 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
        >
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  )
}
