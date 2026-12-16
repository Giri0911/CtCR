import { request } from "../../request";

export const submitHackathonProject = (eventId, project) =>
  request(`/api/events/${encodeURIComponent(eventId)}/submissions`, {
    method: "POST",
    body: JSON.stringify(project)
  });
