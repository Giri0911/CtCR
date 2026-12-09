import { request } from "./request.js";

export const analyticsApi = {
  getRecruitmentAnalytics: () => request("/api/recruitment-analytics"),
  getMarketDemand: () => request("/api/market-demand")
};
