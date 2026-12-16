import { request } from "../../request";

export const sendAdminNotification = (payload) =>
  request("/api/admin/notifications", {
    method: "POST",
    body: JSON.stringify(payload)
  });
