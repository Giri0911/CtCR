import { request } from "../../request";

export const getStudentCareerInsights = (passportId) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/career-insights`);
