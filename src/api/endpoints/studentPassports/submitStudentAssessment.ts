import { request } from "../../request";

export const submitStudentAssessment = (passportId, attempt) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/assessments`, {
    method: "POST",
    body: JSON.stringify(attempt)
  });
