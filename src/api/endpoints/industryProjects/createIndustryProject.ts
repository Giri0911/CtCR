import { request } from "../../request";

export const createIndustryProject = (project) =>
  request("/api/industry-projects", { method: "POST", body: JSON.stringify(project) });
