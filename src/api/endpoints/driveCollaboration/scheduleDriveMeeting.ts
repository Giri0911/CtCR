import { request } from "../../request";

export const scheduleDriveMeeting = (driveRequestId, meeting) =>
  request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/meetings`, {
    method: "POST",
    body: JSON.stringify(meeting)
  });
