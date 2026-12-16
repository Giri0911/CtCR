import * as endpointRequests from "./endpoints";

export const api = {
  ...endpointRequests,
  logout: () => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("campusxcompany.token");
      sessionStorage.removeItem("campusxcompany.email");
    }
  }
};
