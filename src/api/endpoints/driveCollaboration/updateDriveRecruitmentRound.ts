import { request } from "../../request";

export const updateDriveRecruitmentRound = (driveRequestId, roundId, round) =>
  request(
    `/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds/${encodeURIComponent(roundId)}`,
    { method: "PUT", body: JSON.stringify(round) }
  );
