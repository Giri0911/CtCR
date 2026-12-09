import { request } from "./request.js";

export const studentInternshipsApi = {
  getStudentInternships: () => request("/api/student-internships"),
  createStudentInternship: (passportId, internship) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/internships`, {
      method: "POST",
      body: JSON.stringify(internship)
    }),
  getStudentInternshipReports: (internshipId) =>
    request(`/api/student-internships/${encodeURIComponent(internshipId)}/reports`),
  submitStudentInternshipReport: (internshipId, report) =>
    request(`/api/student-internships/${encodeURIComponent(internshipId)}/reports`, {
      method: "POST",
      body: JSON.stringify(report)
    }),
  updateStudentInternshipStatus: (internshipId, status) =>
    request(`/api/student-internships/${encodeURIComponent(internshipId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    })
};
