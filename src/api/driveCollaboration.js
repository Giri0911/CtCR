import { request } from "./request.js";

export const driveCollaborationApi = {
  getDriveCollaboration: (driveRequestId) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/collaboration`),
  sendDriveMessage: (driveRequestId, message) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ message })
    }),
  scheduleDriveMeeting: (driveRequestId, meeting) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/meetings`, {
      method: "POST",
      body: JSON.stringify(meeting)
    }),
  getDriveRecruitmentRounds: (driveRequestId) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment`),
  addDriveRecruitmentRound: (driveRequestId, round) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds`, {
      method: "POST",
      body: JSON.stringify(round)
    }),
  updateDriveRecruitmentRound: (driveRequestId, roundId, round) =>
    request(
      `/api/drive-requests/${encodeURIComponent(driveRequestId)}/recruitment/rounds/${encodeURIComponent(roundId)}`,
      { method: "PUT", body: JSON.stringify(round) }
    )
};
