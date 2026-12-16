import { request } from "../../request";

export const getUserNotifications = () => request("/api/notifications");
