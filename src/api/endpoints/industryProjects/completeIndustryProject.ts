import { request } from "../../request";

export const completeIndustryProject = (projectId, summary) =>
  request(`/api/industry-projects/${encodeURIComponent(projectId)}/completion`, {
    method: "PUT",
    body: JSON.stringify({ summary })
  });
