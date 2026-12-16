import { request } from "../../request";

export const deleteStudentPassport = (passportId) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}`, {
    method: "DELETE"
  });
