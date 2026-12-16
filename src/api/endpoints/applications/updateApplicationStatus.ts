import { request } from "../../request";

export const updateApplicationStatus = (applicationId, status) =>
  request(`/api/applications/${encodeURIComponent(applicationId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
