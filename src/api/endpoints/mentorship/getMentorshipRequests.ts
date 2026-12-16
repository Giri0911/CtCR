import { request } from "../../request";

export const getMentorshipRequests = () => request("/api/mentorship-requests");
