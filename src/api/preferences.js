import { request } from "./request.js";

export const preferencesApi = {
  getSavedOpportunities: (email) =>
    request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`),
  saveSavedOpportunities: (email, ids) =>
    request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`, {
      method: "PUT",
      body: JSON.stringify(ids)
    }),
  getNotificationPreferences: (scope) =>
    request(`/api/data/notifications/${encodeURIComponent(scope)}`),
  saveNotificationPreferences: (scope, payload) =>
    request(`/api/data/notifications/${encodeURIComponent(scope)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    })
};
