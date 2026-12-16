import { request } from "../../request";

export const getNotificationPreferences = (scope) =>
  request(`/api/data/notifications/${encodeURIComponent(scope)}`);
