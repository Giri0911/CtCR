import { request } from "../../request";

export const respondToFacultyIndustryCollaboration = (collaborationId, message) =>
  request(`/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/responses`, {
    method: "POST",
    body: JSON.stringify({ message })
  });
