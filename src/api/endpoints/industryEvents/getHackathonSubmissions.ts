import { request } from "../../request";

export const getHackathonSubmissions = (eventId) =>
  request(`/api/events/${encodeURIComponent(eventId)}/submissions`);
