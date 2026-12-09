import { request } from "./request.js";

export const companyReviewsApi = {
  getCompanyReviews: () => request("/api/company-reviews"),
  submitDriveReview: (driveRequestId, payload) =>
    request(`/api/drive-requests/${encodeURIComponent(driveRequestId)}/review`, {
      method: "POST",
      body: JSON.stringify(payload)
    })
};
