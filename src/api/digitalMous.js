import { request } from "./request.js";

export const digitalMousApi = {
  getDigitalMous: () => request("/api/mous"),
  createDigitalMou: (mou) =>
    request("/api/mous", { method: "POST", body: JSON.stringify(mou) }),
  updateDigitalMouStatus: (mouId, status) =>
    request(`/api/mous/${encodeURIComponent(mouId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    }),
  renewDigitalMou: (mouId, endDate) =>
    request(`/api/mous/${encodeURIComponent(mouId)}/renew`, {
      method: "PUT",
      body: JSON.stringify({ endDate })
    })
};
