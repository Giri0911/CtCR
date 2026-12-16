import { request } from "../../request";

export const updateStudentPassport = (passportId, passport) =>
  request(`/api/student-passports/${encodeURIComponent(passportId)}`, {
    method: "PUT",
    body: JSON.stringify(passport)
  });
