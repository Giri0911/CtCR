import { request } from "../../request";

export const createStudentPassport = (passport) =>
  request("/api/student-passports", { method: "POST", body: JSON.stringify(passport) });
