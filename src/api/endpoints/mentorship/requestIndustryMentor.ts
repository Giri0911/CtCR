import { request } from "../../request";

export const requestIndustryMentor = (mentorId, requestDetails) =>
  request(`/api/mentors/${encodeURIComponent(mentorId)}/requests`, {
    method: "POST",
    body: JSON.stringify(requestDetails)
  });
