const configuredApiUrl = globalThis.process?.env?.NEXT_PUBLIC_API_URL;
const API_URL = (configuredApiUrl || "http://localhost:5000").replace(/\/$/, "");

async function request(path, options = {}) {
  const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("campusxcompany.token") : null;
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      },
      ...options
    });
  } catch {
    throw new Error("Unable to connect to the CampusXCompany API. Start the server with `cd server; npm start` and try again.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "The server request failed.");
  return body;
}

function storeToken(result) {
  if (result.token && typeof sessionStorage !== "undefined") {
    sessionStorage.setItem("campusxcompany.token", result.token);
    if (result.email) sessionStorage.setItem("campusxcompany.email", result.email);
  }
  return result;
}

export const api = {
  register: (payload) => request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }).then(storeToken),
  login: (payload) => request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }).then(storeToken),
  requestPasswordReset: (email) =>
    request("/api/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email })
    }),
  resetPassword: (payload) =>
    request("/api/auth/password-reset", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  logout: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("campusxcompany.token");
      sessionStorage.removeItem("campusxcompany.email");
    }
  },
  changePassword: (payload) =>
    request("/api/auth/change-password", { method: "POST", body: JSON.stringify(payload) }),
  getPlatformSummary: () => request("/api/platform-summary"),
  getProfile: (type, email) => request(`/api/profiles/${type}/${encodeURIComponent(email)}`),
  updateProfile: (type, email, payload) =>
    request(`/api/profiles/${type}/${encodeURIComponent(email)}`, { method: "PUT", body: JSON.stringify(payload) }),
  getCollection: (resource) => request(`/api/data/${resource}`),
  saveCollection: (resource, items) =>
    request(`/api/data/${resource}`, { method: "PUT", body: JSON.stringify(items) }),
  getCompanyReviews: () => request("/api/company-reviews"),
  submitDriveReview: (driveRequestId, payload) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/review`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getDriveCollaboration: (driveRequestId) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/collaboration`),
  sendDriveMessage: (driveRequestId, message) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ message })
    }),
  scheduleDriveMeeting: (driveRequestId, meeting) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/meetings`, {
      method: "POST",
      body: JSON.stringify(meeting)
    }),
  getDriveRecruitmentRounds: (driveRequestId) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment`),
  addDriveRecruitmentRound: (driveRequestId, round) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds`, {
      method: "POST",
      body: JSON.stringify(round)
    }),
  updateDriveRecruitmentRound: (driveRequestId, roundId, round) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds/${encodeURIComponent(roundId)}`, {
      method: "PUT",
      body: JSON.stringify(round)
    }),
  getIndustryEvents: () => request("/api/events"),
  createIndustryEvent: (event) =>
    request("/api/events", { method: "POST", body: JSON.stringify(event) }),
  updateIndustryEvent: (eventId, event) =>
    request(`/api/events/${encodeURIComponent(eventId)}`, {
      method: "PUT",
      body: JSON.stringify(event)
    }),
  registerForIndustryEvent: (eventId, studentCount) =>
    request(`/api/events/${encodeURIComponent(eventId)}/registrations`, {
      method: "POST",
      body: JSON.stringify({ studentCount })
    }),
  getIndustryEventRegistrations: (eventId) =>
    request(`/api/events/${encodeURIComponent(eventId)}/registrations`),
  recordIndustryEventAttendance: (eventId, registrationId, attendanceCount) =>
    request(`/api/events/${encodeURIComponent(eventId)}/registrations/${encodeURIComponent(registrationId)}`, {
      method: "PUT",
      body: JSON.stringify({ attendanceCount })
    }),
  getHackathonSubmissions: (eventId) =>
    request(`/api/events/${encodeURIComponent(eventId)}/submissions`),
  submitHackathonProject: (eventId, project) =>
    request(`/api/events/${encodeURIComponent(eventId)}/submissions`, {
      method: "POST",
      body: JSON.stringify(project)
    }),
  updateHackathonEvaluation: (eventId, submissionId, evaluation) =>
    request(`/api/events/${encodeURIComponent(eventId)}/submissions/${encodeURIComponent(submissionId)}`, {
      method: "PUT",
      body: JSON.stringify(evaluation)
    }),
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
    request(`/api/student-passports/${encodeURIComponent(passportId)}/certificates/${encodeURIComponent(certificateId)}`, {
      method: "DELETE"
    }),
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
    request(`/api/student-passports/${encodeURIComponent(passportId)}/career-insights`),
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
    }),
  getIndustryMentors: () => request("/api/mentors"),
  registerIndustryMentor: (mentor) =>
    request("/api/mentors", { method: "POST", body: JSON.stringify(mentor) }),
  updateIndustryMentorStatus: (mentorId, isActive) =>
    request(`/api/mentors/${encodeURIComponent(mentorId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ isActive })
    }),
  getMentorshipRequests: () => request("/api/mentorship-requests"),
  requestIndustryMentor: (mentorId, requestDetails) =>
    request(`/api/mentors/${encodeURIComponent(mentorId)}/requests`, {
      method: "POST",
      body: JSON.stringify(requestDetails)
    }),
  updateMentorshipRequestStatus: (requestId, status) =>
    request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    }),
  getMentorshipSessions: (requestId) =>
    request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/sessions`),
  scheduleMentorshipSession: (requestId, session) =>
    request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/sessions`, {
      method: "POST",
      body: JSON.stringify(session)
    }),
  submitMentorshipFeedback: (sessionId, feedback) =>
    request(`/api/mentorship-sessions/${encodeURIComponent(sessionId)}/feedback`, {
      method: "PUT",
      body: JSON.stringify({ feedback })
    }),
  getDigitalMous: () => request("/api/mous"),
  createDigitalMou: (mou) => request("/api/mous", { method: "POST", body: JSON.stringify(mou) }),
  updateDigitalMouStatus: (mouId, status) =>
    request(`/api/mous/${encodeURIComponent(mouId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    }),
  renewDigitalMou: (mouId, endDate) =>
    request(`/api/mous/${encodeURIComponent(mouId)}/renew`, {
      method: "PUT",
      body: JSON.stringify({ endDate })
    }),
  getRecruitmentAnalytics: () => request("/api/recruitment-analytics"),
  getSavedOpportunities: (email) =>
    request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`),
  saveSavedOpportunities: (email, ids) =>
    request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`, {
      method: "PUT",
      body: JSON.stringify(ids)
    }),
  saveNotificationPreferences: (scope, payload) =>
    request(`/api/data/notifications/${encodeURIComponent(scope)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    })
};
