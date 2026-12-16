import { request } from "../../request";

export const updateIndustryMentorStatus = (mentorId, isActive) =>
  request(`/api/mentors/${encodeURIComponent(mentorId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ isActive })
  });
