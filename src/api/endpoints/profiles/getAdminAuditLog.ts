import { request } from "../../request";

export const getAdminAuditLog = (limit = 100) =>
  request(`/api/admin/audit-log?limit=${limit}`);
