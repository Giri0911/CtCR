import { request, storeToken } from "../../request";

export const adminLogin = (payload) =>
  request("/api/auth/admin/login", { method: "POST", body: JSON.stringify(payload) }).then(storeToken);
