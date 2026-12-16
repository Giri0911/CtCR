import { request } from "../../request";

export const getFacultyIndustryCollaborations = () =>
  request("/api/faculty-industry-collaborations");
