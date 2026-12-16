import { request } from "../../request";

export const getApplications = () => request("/api/applications");
