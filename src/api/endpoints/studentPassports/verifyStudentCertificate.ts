import { request } from "../../request";

export const verifyStudentCertificate = (code) =>
  request(`/api/student-certificates/verify/${encodeURIComponent(code)}`);
