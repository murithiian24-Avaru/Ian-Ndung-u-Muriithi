import { httpsCallable } from 'firebase/functions'
import { functions } from './firebase'

// Thin wrapper over the admin-facing Cloud Functions. Every one of these
// checks the caller's live admin custom claim server-side — a revoked role
// fails immediately, and non-admin callers get permission-denied.
export async function call(name, data = {}) {
  const result = await httpsCallable(functions, name)(data)
  return result.data
}

export const adminApi = {
  listUsers: (startAfter) => call('adminListUsers', startAfter ? { startAfter } : {}),
  setUserStatus: (uid, status) => call('adminSetUserStatus', { uid, status }),
  listVerificationCases: (status = 'pending') => call('adminListVerificationCases', { status }),
  dashboardStats: () => call('adminDashboardStats'),
  listCampaigns: () => call('listCampaigns'),
  saveCampaign: (campaign) => call('saveCampaign', campaign),
  moderateCampaign: (id, decision, moderationReason) =>
    call('moderateCampaign', { id, decision, moderationReason }),
  listWaitlist: () => call('adminListWaitlist'),
  listEnquiries: (kind) => call('adminListEnquiries', { kind }),
  updateEnquiryStatus: (kind, id, status) =>
    call('adminUpdateEnquiryStatus', { kind, id, status }),
  listActivity: (startAfter) =>
    call('adminListActivity', startAfter ? { startAfter } : {}),
}
