import { request } from "../../request";

export const getCollection = (resource) => request(`/api/data/${resource}`);
