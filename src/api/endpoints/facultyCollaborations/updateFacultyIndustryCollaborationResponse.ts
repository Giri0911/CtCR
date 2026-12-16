import { request } from "../../request";

export const updateFacultyIndustryCollaborationResponse = (collaborationId, responseId, status) =>
  request(
    `/api/faculty-industry-collaborations/${encodeURIComponent(collaborationId)}/responses/${encodeURIComponent(responseId)}`,
    { method: "PUT", body: JSON.stringify({ status }) }
  );
