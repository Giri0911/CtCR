import { request } from "./request.js";

export const applicationsApi = {
  getApplications: () => request("/api/applications"),
  submitApplication: (application) =>
    request("/api/applications", {
      method: "POST",
      body: JSON.stringify(application)
    }),
  updateApplicationStatus: (applicationId, status) =>
    request(`/api/applications/${encodeURIComponent(applicationId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    })
};
