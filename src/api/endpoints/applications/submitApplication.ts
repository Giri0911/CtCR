import { request } from "../../request";

export const submitApplication = (application) =>
  request("/api/applications", {
    method: "POST",
    body: JSON.stringify(application)
  });
