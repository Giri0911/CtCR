import { request } from "../../request";

export const updateMentorshipRequestStatus = (requestId, status) =>
  request(`/api/mentorship-requests/${encodeURIComponent(requestId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
