import { request } from "../../request";

export const saveNotificationPreferences = (scope, payload) =>
  request(`/api/data/notifications/${encodeURIComponent(scope)}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
