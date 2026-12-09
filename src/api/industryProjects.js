import { request } from "./request.js";

export const industryProjectsApi = {
  getIndustryProjects: () => request("/api/industry-projects"),
  createIndustryProject: (project) =>
    request("/api/industry-projects", { method: "POST", body: JSON.stringify(project) }),
  expressIndustryProjectInterest: (projectId, interest) =>
    request(`/api/industry-projects/${encodeURIComponent(projectId)}/interests`, {
      method: "POST",
      body: JSON.stringify(interest)
    }),
  updateIndustryProjectInterest: (projectId, interestId, status) =>
    request(`/api/industry-projects/${encodeURIComponent(projectId)}/interests/${encodeURIComponent(interestId)}`, {
      method: "PUT",
      body: JSON.stringify({ status })
    }),
  addIndustryProjectProgressUpdate: (projectId, updateText) =>
    request(`/api/industry-projects/${encodeURIComponent(projectId)}/updates`, {
      method: "POST",
      body: JSON.stringify({ updateText })
    }),
  completeIndustryProject: (projectId, summary) =>
    request(`/api/industry-projects/${encodeURIComponent(projectId)}/completion`, {
      method: "PUT",
      body: JSON.stringify({ summary })
    }),
  updateIndustryProjectStatus: (projectId, status) =>
    request(`/api/industry-projects/${encodeURIComponent(projectId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    })
};
