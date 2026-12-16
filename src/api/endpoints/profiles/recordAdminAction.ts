import { request } from "../../request";

export const recordAdminAction = (payload) =>
  request("/api/admin/audit-log", {
    method: "POST",
    body: JSON.stringify(payload)
  });
