import { request } from "../../request";

export const updateProfile = (type, email, payload) =>
  request(`/api/profiles/${type}/${encodeURIComponent(email)}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
