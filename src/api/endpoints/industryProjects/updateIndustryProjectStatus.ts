import { request } from "../../request";

export const updateIndustryProjectStatus = (projectId, status) =>
  request(`/api/industry-projects/${encodeURIComponent(projectId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
