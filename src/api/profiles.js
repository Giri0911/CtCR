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
    })
};
