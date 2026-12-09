import { request } from "./request.js";

export const mentorshipApi = {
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
    })
};
