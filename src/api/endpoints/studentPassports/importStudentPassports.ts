import { request } from "../../request";

export const importStudentPassports = (students) =>
  request("/api/student-passports/import", {
    method: "POST",
    body: JSON.stringify({ students })
  });
