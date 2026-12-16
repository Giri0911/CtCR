import { request } from "../../request";

export const submitStudentInternshipReport = (internshipId, report) =>
  request(`/api/student-internships/${encodeURIComponent(internshipId)}/reports`, {
    method: "POST",
    body: JSON.stringify(report)
  });
