import { request } from "../../request";

export const createFacultyIndustryCollaboration = (collaboration) =>
  request("/api/faculty-industry-collaborations", {
    method: "POST",
    body: JSON.stringify(collaboration)
  });
