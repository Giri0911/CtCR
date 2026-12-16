import { request } from "../../request";

export const updateStudentInternshipStatus = (internshipId, status) =>
  request(`/api/student-internships/${encodeURIComponent(internshipId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
