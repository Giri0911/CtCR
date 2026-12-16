import { request } from "../../request";

export const updateDigitalMouStatus = (mouId, status) =>
  request(`/api/mous/${encodeURIComponent(mouId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
