import { request, storeToken } from "../../request";

export const register = (payload) =>
  request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }).then(storeToken);
