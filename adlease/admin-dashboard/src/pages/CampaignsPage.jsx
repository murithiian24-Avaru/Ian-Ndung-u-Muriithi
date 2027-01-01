import React, { useEffect, useState } from 'react'
import { Plus, PlayCircle, PauseCircle, StopCircle, CheckCircle, XCircle } from 'lucide-react'
import { adminApi } from '../api'

const emptyForm = {
  name: '',
  advertiserName: '',
  description: '',
  mediaUrl: '',
  thumbnailUrl: '',
  durationSeconds: 30,
  status: 'draft',
  startAt: '',
  endAt: '',
}

// datetime-local values arrive as "YYYY-MM-DDTHH:MM" — convert to millis.
function toMillis(v) {
  if (!v) return undefined
  const ms = new Date(v).getTime()
  return isNaN(ms) ? undefined : ms
}

function toLocal(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatTs(ms) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString()
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    try {
      const data = await adminApi.listCampaigns()
      setCampaigns(data.campaigns)
    } catch (e) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await adminApi.saveCampaign({
        id: editId || undefined,
        name: form.name,
        advertiserName: form.advertiserName,
        description: form.description || undefined,
        mediaUrl: form.mediaUrl,
        thumbnailUrl: form.thumbnailUrl || undefined,
        durationSeconds: form.durationSeconds,
        status: form.status,
        startAt: toMillis(form.startAt),
        endAt: toMillis(form.endAt),
      })
      setForm(emptyForm)
      setEditId(null)
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(campaign, status) {
    setError('')
    try {
      await adminApi.saveCampaign({
        id: campaign.id,
        name: campaign.name,
        advertiserName: campaign.advertiserName,
        description: campaign.description,
        mediaUrl: campaign.mediaUrl,
        thumbnailUrl: campaign.thumbnailUrl,
        durationSeconds: campaign.durationSeconds,
        status,
        startAt: campaign.startAt,
        endAt: campaign.endAt,
      })
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function moderate(campaign, decision) {
    setError('')
    setNotice('')
    const moderationReason = decision === 'reject'
      ? window.prompt('Rejection reason (visible to moderators):', '') || undefined
      : undefined
    try {
      await adminApi.moderateCampaign(campaign.id, decision, moderationReason)
      setNotice(`"${campaign.name}" ${decision === 'approve' ? 'approved and activated' : 'rejected'}.`)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  function edit(campaign) {
    setForm({
      name: campaign.name,
      advertiserName: campaign.advertiserName,
      description: campaign.description || '',
      mediaUrl: campaign.mediaUrl,
      thumbnailUrl: campaign.thumbnailUrl || '',
      durationSeconds: campaign.durationSeconds,
      status: campaign.status,
      startAt: toLocal(campaign.startAt),
      endAt: toLocal(campaign.endAt),
    })
    setEditId(campaign.id)
    setShowForm(true)
  }

  if (!campaigns && !error) return <div className="p-8 text-gray-500">Loading…</div>

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Campaigns</h1>
          <p className="text-gray-500 mt-1">
            Non-incentivized advertising. Campaigns pending review must be
            approved before they run; schedules gate when an active campaign
            is servable. Impressions are tracked for reporting only.
          </p>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); setEditId(null); setForm(emptyForm) }}
          className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl hover:bg-blue-700 font-medium"
        >
          <Plus className="w-5 h-5" /> New Campaign
        </button>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">{error}</div>
      )}
      {notice && (
        <div className="mb-6 bg-green-50 border border-green-200 text-green-800 rounded-xl p-4">{notice}</div>
      )}

      {showForm && (
        <form onSubmit={save} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
          <h3 className="text-lg font-semibold mb-4">{editId ? 'Edit campaign' : 'New campaign'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              required placeholder="Campaign name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <input
              required placeholder="Advertiser name" value={form.advertiserName}
              onChange={(e) => setForm({ ...form, advertiserName: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <input
              required type="url" placeholder="Media URL (https://…)" value={form.mediaUrl}
              onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <input
              type="url" placeholder="Thumbnail URL (optional)" value={form.thumbnailUrl}
              onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <textarea
              placeholder="Campaign description (optional)" value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none md:col-span-2"
              rows={2}
            />
            <input
              required type="number" min="1" max="600" placeholder="Duration (seconds)"
              value={form.durationSeconds}
              onChange={(e) => setForm({ ...form, durationSeconds: Number(e.target.value) })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="draft">draft (hidden from customers)</option>
              <option value="pendingReview">pendingReview (awaiting moderation)</option>
              <option value="active">active (visible in the app)</option>
              <option value="paused">paused</option>
              <option value="ended">ended</option>
              <option value="rejected">rejected</option>
            </select>
            <label className="text-sm text-gray-600">
              Starts at (optional)
              <input
                type="datetime-local" value={form.startAt}
                onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                className="mt-1 w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </label>
            <label className="text-sm text-gray-600">
              Ends at (optional)
              <input
                type="datetime-local" value={form.endAt}
                onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                className="mt-1 w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </label>
          </div>
          <div className="flex gap-3 mt-4">
            <button
              type="submit" disabled={busy}
              className="bg-blue-600 text-white px-6 py-2 rounded-xl hover:bg-blue-700 font-medium disabled:opacity-60"
            >
              {busy ? 'Saving…' : 'Save campaign'}
            </button>
            <button
              type="button" onClick={() => { setShowForm(false); setEditId(null) }}
              className="px-6 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
        {!campaigns || campaigns.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No campaigns yet. Create the first one above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Campaign</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Advertiser</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Schedule</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Impressions</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Status</th>
                  <th className="text-left p-4 text-sm font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                          <PlayCircle className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-medium text-sm">{c.name}</p>
                          <p className="text-xs text-gray-400 max-w-xs truncate">{c.mediaUrl}</p>
                          {c.moderationReason && (
                            <p className="text-xs text-red-500">Rejected: {c.moderationReason}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-gray-600">{c.advertiserName}</td>
                    <td className="p-4 text-xs text-gray-500">
                      <div>{formatTs(c.startAt)} →</div>
                      <div>{formatTs(c.endAt)}</div>
                    </td>
                    <td className="p-4 text-sm font-semibold">{(c.impressionCount ?? 0).toLocaleString()}</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        c.status === 'active' ? 'bg-green-100 text-green-700'
                        : c.status === 'paused' ? 'bg-yellow-100 text-yellow-700'
                        : c.status === 'pendingReview' ? 'bg-purple-100 text-purple-700'
                        : c.status === 'rejected' ? 'bg-red-100 text-red-700'
                        : 'bg-gray-100 text-gray-700'
                      }`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        {c.status === 'pendingReview' && (
                          <>
                            <button onClick={() => moderate(c, 'approve')} title="Approve"
                              className="p-1.5 hover:bg-green-50 rounded-lg">
                              <CheckCircle className="w-4 h-4 text-green-600" />
                            </button>
                            <button onClick={() => moderate(c, 'reject')} title="Reject"
                              className="p-1.5 hover:bg-red-50 rounded-lg">
                              <XCircle className="w-4 h-4 text-red-600" />
                            </button>
                          </>
                        )}
                        {c.status !== 'active' && c.status !== 'pendingReview' && (
                          <button onClick={() => setStatus(c, 'active')} title="Activate"
                            className="p-1.5 hover:bg-green-50 rounded-lg">
                            <PlayCircle className="w-4 h-4 text-green-600" />
                          </button>
                        )}
                        {c.status === 'active' && (
                          <button onClick={() => setStatus(c, 'paused')} title="Pause"
                            className="p-1.5 hover:bg-yellow-50 rounded-lg">
                            <PauseCircle className="w-4 h-4 text-yellow-600" />
                          </button>
                        )}
                        {c.status !== 'ended' && (
                          <button onClick={() => setStatus(c, 'ended')} title="End"
                            className="p-1.5 hover:bg-red-50 rounded-lg">
                            <StopCircle className="w-4 h-4 text-red-600" />
                          </button>
                        )}
                        <button onClick={() => edit(c)}
                          className="px-3 py-1.5 text-sm text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 font-medium">
                          Edit
                        </button>
                      </div>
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
