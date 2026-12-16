import { request } from "../../request";

export const reviewAdminVerification = (id, payload) =>
  request(`/api/admin/verifications/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
