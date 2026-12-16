import { request } from "../../request";

export const addDriveRecruitmentRound = (driveRequestId, round) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds`, {
    method: "POST",
    body: JSON.stringify(round)
  });
