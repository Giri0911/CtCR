import { request } from "../../request";

export const getStudentCertificates = (passportId) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/certificates`);
