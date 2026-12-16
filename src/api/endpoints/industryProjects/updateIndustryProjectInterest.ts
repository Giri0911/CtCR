import { request } from "../../request";

export const updateIndustryProjectInterest = (projectId, interestId, status) =>
  request(`/api/industry-projects/${encodeURIComponent(projectId)}/interests/${encodeURIComponent(interestId)}`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
