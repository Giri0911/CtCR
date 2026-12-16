import { request } from "../../request";

export const updateFacultyIndustryCollaborationStatus = (collaborationId, status) =>
  request(`/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
