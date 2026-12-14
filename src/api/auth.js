import { request, storeToken } from "./request.js";

export const authApi = {
  register: (payload) =>
    request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }).then(storeToken),
  login: (payload) =>
    request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }).then(storeToken),
  adminLogin: (payload) =>
    request("/api/auth/admin/login", { method: "POST", body: JSON.stringify(payload) }).then(storeToken),
  requestPasswordReset: (email) =>
    request("/api/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email })
    }),
  resetPassword: (payload) =>
    request("/api/auth/password-reset", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  logout: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("campusxcompany.token");
      sessionStorage.removeItem("campusxcompany.email");
    }
  },
  changePassword: (payload) =>
    request("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload)
    })
};
