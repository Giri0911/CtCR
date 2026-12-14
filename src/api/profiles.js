import { request } from "./request.js";

export const profilesApi = {
  getPlatformSummary: () => request("/api/platform-summary"),
  getProfile: (type, email) =>
    request(`/api/profiles/${type}/${encodeURIComponent(email)}`),
  updateProfile: (type, email, payload) =>
    request(`/api/profiles/${type}/${encodeURIComponent(email)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    }),
  getCollection: (resource) => request(`/api/data/${resource}`),
  saveCollection: (resource, items) =>
    request(`/api/data/${resource}`, {
      method: "PUT",
      body: JSON.stringify(items)
    }),
  getAdminAccounts: () => request("/api/admin/accounts"),
  updateAdminAccountStatus: (id, payload) => request(`/api/admin/accounts/${id}/status`, {
    method: "PUT",
    body: JSON.stringify(payload)
  }),
  reviewAdminVerification: (id, payload) => request(`/api/admin/verifications/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  }),
  getAdminAuditLog: (limit = 100) => request(`/api/admin/audit-log?limit=${limit}`),
  recordAdminAction: (payload) => request("/api/admin/audit-log", {
    method: "POST",
    body: JSON.stringify(payload)
  }),
  sendAdminNotification: (payload) => request("/api/admin/notifications", {
    method: "POST",
    body: JSON.stringify(payload)
  }),
  getUserNotifications: () => request("/api/notifications"),
  getOrganizationReviewData: () => request("/api/organization/review-data"),
  getCollegeCompanyDirectory: () => request("/api/college/company-directory"),
  updateCompanyDriveRequest: (id, status) => request(`/api/drive-requests/${encodeURIComponent(id)}/company-response`, {
    method: "PUT",
    body: JSON.stringify({ status })
  })
};
