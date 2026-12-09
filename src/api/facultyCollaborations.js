import { request } from "./request.js";

export const facultyCollaborationsApi = {
  getFacultyIndustryCollaborations: () => request("/api/faculty-industry-collaborations"),
  createFacultyIndustryCollaboration: (collaboration) =>
    request("/api/faculty-industry-collaborations", {
      method: "POST",
      body: JSON.stringify(collaboration)
    }),
  respondToFacultyIndustryCollaboration: (collaborationId, message) =>
    request(`/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/responses`, {
      method: "POST",
      body: JSON.stringify({ message })
    }),
  updateFacultyIndustryCollaborationResponse: (collaborationId, responseId, status) =>
    request(
      `/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/responses/${encodeURIComponent(responseId)}`,
      { method: "PUT", body: JSON.stringify({ status }) }
    ),
  updateFacultyIndustryCollaborationStatus: (collaborationId, status) =>
    request(`/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    })
};
