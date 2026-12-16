import { request } from "../../request";

export const recordIndustryEventAttendance = (eventId, registrationId, attendanceCount) =>
  request(`/api/events/${encodeURIComponent(eventId)}/registrations/${encodeURIComponent(registrationId)}`, {
    method: "PUT",
    body: JSON.stringify({ attendanceCount })
  });
