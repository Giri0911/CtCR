import { authApi } from "./auth.js";
import { applicationsApi } from "./applications.js";
import { analyticsApi } from "./analytics.js";
import { companyReviewsApi } from "./companyReviews.js";
import { digitalMousApi } from "./digitalMous.js";
import { driveCollaborationApi } from "./driveCollaboration.js";
import { facultyCollaborationsApi } from "./facultyCollaborations.js";
import { industryEventsApi } from "./industryEvents.js";
import { industryProjectsApi } from "./industryProjects.js";
import { mentorshipApi } from "./mentorship.js";
import { preferencesApi } from "./preferences.js";
import { profilesApi } from "./profiles.js";
import { studentInternshipsApi } from "./studentInternships.js";
import { studentPassportsApi } from "./studentPassports.js";

export const api = {
  ...authApi,
  ...applicationsApi,
  ...analyticsApi,
  ...companyReviewsApi,
  ...digitalMousApi,
  ...driveCollaborationApi,
  ...facultyCollaborationsApi,
  ...industryEventsApi,
  ...industryProjectsApi,
  ...mentorshipApi,
  ...preferencesApi,
  ...profilesApi,
  ...studentInternshipsApi,
  ...studentPassportsApi
};
