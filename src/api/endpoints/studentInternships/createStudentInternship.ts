import { request } from "../../request";

export const createStudentInternship = (passportId, internship) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/internships`, {
    method: "POST",
    body: JSON.stringify(internship)
  });
