import { request } from "../../request";

export const getPublicStudentPassport = (code) =>
  request(`/api/student-passports/public/${encodeURIComponent(code)}`);
