import { request } from "../../request";

export const deleteStudentCertificate = (passportId, certificateId) =>
  request(
    `/api/student-passports/${encodeURIComponent(passportId)}/certificates/${encodeURIComponent(certificateId)}`,
    { method: "DELETE" }
  );
