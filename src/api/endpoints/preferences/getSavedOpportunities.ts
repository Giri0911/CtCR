import { request } from "../../request";

export const getSavedOpportunities = (email) =>
  request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`);
