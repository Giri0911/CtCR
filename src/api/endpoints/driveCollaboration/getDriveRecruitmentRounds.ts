import { request } from "../../request";

export const getDriveRecruitmentRounds = (driveRequestId) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment`);
