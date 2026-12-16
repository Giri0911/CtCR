import { request } from "../../request";

export const getProfile = (type, email) =>
  request(`/api/profiles/${type}/${encodeURIComponent(email)}`);
