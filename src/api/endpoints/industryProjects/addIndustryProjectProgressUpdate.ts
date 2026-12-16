import { request } from "../../request";

export const addIndustryProjectProgressUpdate = (projectId, updateText) =>
  request(`/api/industry-projects/${encodeURIComponent(projectId)}/updates`, {
    method: "POST",
    body: JSON.stringify({ updateText })
  });
