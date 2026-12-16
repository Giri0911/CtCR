import { request } from "../../request";

export const updateIndustryEvent = (eventId, event) =>
  request(`/api/events/${encodeURIComponent(eventId)}`, {
    method: "PUT",
    body: JSON.stringify(event)
  });
