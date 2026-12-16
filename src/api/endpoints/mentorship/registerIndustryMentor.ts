import { request } from "../../request";

export const registerIndustryMentor = (mentor) =>
  request("/api/mentors", { method: "POST", body: JSON.stringify(mentor) });
