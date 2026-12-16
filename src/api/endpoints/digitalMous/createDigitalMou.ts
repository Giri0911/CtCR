import { request } from "../../request";

export const createDigitalMou = (mou) =>
  request("/api/mous", { method: "POST", body: JSON.stringify(mou) });
