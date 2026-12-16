import { request } from "../../request";

export const scheduleMentorshipSession = (requestId, session) =>
  request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/sessions`, {
    method: "POST",
    body: JSON.stringify(session)
  });
