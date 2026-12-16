import { request } from "../../request";

export const updateHackathonEvaluation = (eventId, submissionId, evaluation) =>
  request(`/api/events/${encodeURIComponent(eventId)}/submissions/${encodeURIComponent(submissionId)}`, {
    method: "PUT",
    body: JSON.stringify(evaluation)
  });
