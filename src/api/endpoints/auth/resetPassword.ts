import { request } from "../../request";

export const resetPassword = (payload) =>
  request("/api/auth/password-reset", {
    method: "POST",
    body: JSON.stringify(payload)
  });
