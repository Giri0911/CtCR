import { request } from "../../request";

export const submitMentorshipFeedback = (sessionId, feedback) =>
  request(`/api/mentorship-sessions/${encodeURIComponent(sessionId)}/feedback`, {
    method: "PUT",
    body: JSON.stringify({ feedback })
  });
