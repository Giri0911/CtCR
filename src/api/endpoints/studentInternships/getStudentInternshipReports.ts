import { request } from "../../request";

export const getStudentInternshipReports = (internshipId) =>
  request(`/api/student-internships/${encodeURIComponent(internshipId)}/reports`);
