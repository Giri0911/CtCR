import { request } from "../../request";

export const renewDigitalMou = (mouId, endDate) =>
  request(`/api/mous/${encodeURIComponent(mouId)}/renew`, {
    method: "PUT",
    body: JSON.stringify({ endDate })
  });
