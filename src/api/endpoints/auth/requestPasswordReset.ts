import { request } from "../../request";

export const requestPasswordReset = (email) =>
  request("/api/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email })
  });
