import { request, storeToken } from "../../request";

export const login = (payload) =>
  request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }).then(storeToken);
