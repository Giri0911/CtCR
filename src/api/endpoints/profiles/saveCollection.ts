import { request } from "../../request";

export const saveCollection = (resource, items) =>
  request(`/api/data/${resource}`, {
    method: "PUT",
    body: JSON.stringify(items)
  });
