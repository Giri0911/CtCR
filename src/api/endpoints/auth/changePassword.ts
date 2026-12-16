import { request } from "../../request";

export const changePassword = (payload) =>
  request("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload)
  });
