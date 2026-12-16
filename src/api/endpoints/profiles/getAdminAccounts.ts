import { request } from "../../request";

export const getAdminAccounts = () => request("/api/admin/accounts");
