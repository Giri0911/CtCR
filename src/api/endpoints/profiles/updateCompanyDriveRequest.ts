import { request } from "../../request";

export const updateCompanyDriveRequest = (id, status) =>
  request(`/api/drive-requests/${encodeURIComponent(id)}/company-response`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
