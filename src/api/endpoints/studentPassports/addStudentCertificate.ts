import { request } from "../../request";

export const addStudentCertificate = (passportId, certificate) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}/certificates`, {
    method: "POST",
    body: JSON.stringify(certificate)
  });
