import { request } from "./request.js";

export const industryEventsApi = {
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
    })
};
