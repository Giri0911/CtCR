import { request } from "../../request";

export const submitDriveReview = (driveRequestId, payload) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/review`, {
    method: "POST",
    body: JSON.stringify(payload)
  });
