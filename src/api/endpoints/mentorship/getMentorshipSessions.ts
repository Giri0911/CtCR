import { request } from "../../request";

export const getMentorshipSessions = (requestId) =>
  request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/sessions`);
