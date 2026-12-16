import { request } from "../../request";

export const expressIndustryProjectInterest = (projectId, interest) =>
  request(`/api/industry-projects/${encodeURIComponent(projectId)}/interests`, {
    method: "POST",
    body: JSON.stringify(interest)
  });
