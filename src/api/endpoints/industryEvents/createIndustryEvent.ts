import { request } from "../../request";

export const createIndustryEvent = (event) =>
  request("/api/events", { method: "POST", body: JSON.stringify(event) });
