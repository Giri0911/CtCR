import { request } from "../../request";

export const getIndustryEventRegistrations = (eventId) =>
  request(`/api/events/${encodeURIComponent(eventId)}/registrations`);
