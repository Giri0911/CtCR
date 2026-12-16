import { request } from "../../request";

export const sendDriveMessage = (driveRequestId, message) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ message })
  });
