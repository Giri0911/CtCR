import { request } from "../../request";

export const registerForIndustryEvent = (eventId, studentCount) =>
  request(`/api/events/${encodeURIComponent(eventId)}/registrations`, {
    method: "POST",
    body: JSON.stringify({ studentCount })
  });
