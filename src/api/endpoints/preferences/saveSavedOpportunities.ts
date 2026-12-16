import { request } from "../../request";

export const saveSavedOpportunities = (email, ids) =>
  request(`/api/data/saved-opportunities/${encodeURIComponent(email)}`, {
    method: "PUT",
    body: JSON.stringify(ids)
  });
