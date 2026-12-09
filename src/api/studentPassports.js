import { request } from "./request.js";

export const studentPassportsApi = {
  getStudentPassports: () => request("/api/student-passports"),
  createStudentPassport: (passport) =>
    request("/api/student-passports", { method: "POST", body: JSON.stringify(passport) }),
  updateStudentPassport: (passportId, passport) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}`, {
      method: "PUT",
      body: JSON.stringify(passport)
    }),
  deleteStudentPassport: (passportId) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}`, { method: "DELETE" }),
  getStudentCertificates: (passportId) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/certificates`),
  addStudentCertificate: (passportId, certificate) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/certificates`, {
      method: "POST",
      body: JSON.stringify(certificate)
    }),
  deleteStudentCertificate: (passportId, certificateId) =>
    request(
      `/api/student-passports/${encodeURIComponent(passportId)}/certificates/${encodeURIComponent(certificateId)}`,
      { method: "DELETE" }
    ),
  getPublicStudentPassport: (code) =>
    request(`/api/student-passports/public/${encodeURIComponent(code)}`),
  verifyStudentCertificate: (code) =>
    request(`/api/student-certificates/verify/${encodeURIComponent(code)}`),
  getStudentAssessments: (passportId) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/assessments`),
  submitStudentAssessment: (passportId, attempt) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/assessments`, {
      method: "POST",
      body: JSON.stringify(attempt)
    }),
  getStudentCareerInsights: (passportId) =>
    request(`/api/student-passports/${encodeURIComponent(passportId)}/career-insights`)
};
