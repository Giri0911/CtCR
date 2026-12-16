import { request } from "../../request";

export const updateAdminAccountStatus = (id, payload) =>
  request(`/api/admin/accounts/${id}/status`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
