import { request } from "../../request";

export const getDriveCollaboration = (driveRequestId) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/collaboration`);
