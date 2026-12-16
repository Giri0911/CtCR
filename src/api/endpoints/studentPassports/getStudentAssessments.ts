import { request } from "../../request";

export const getStudentAssessments = (passportId) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/assessments`);
