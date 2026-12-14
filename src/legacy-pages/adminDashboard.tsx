 "use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import {
  hydrateOpportunities,
  isOpportunityExpired,
  loadOpportunities,
  saveOpportunities
} from "../Data/opportunities.js";
import { hydrateOpportunityReports, loadOpportunityReports, saveOpportunityReports } from "../Data/opportunityReports.js";
import { hydrateOrganizationReports, loadOrganizationReports, saveOrganizationReports } from "../Data/organizationReports.js";
import { hydrateDriveRequests, loadDriveRequests, saveDriveRequests } from "../Data/driveRequests.js";
import { hydrateVerificationRequests, loadVerificationRequests, saveVerificationRequests } from "../Data/verificationRequests.js";
import NotificationCenter from "../components/NotificationCenter";
import { Link } from "../next-router-compat";

function hasAdminSession() {
  try {
    const token = sessionStorage.getItem("campusxcompany.token");
    if (!token) return false;
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role === "admin" && (!payload.exp || payload.exp * 1000 > Date.now());
  } catch {
    return false;
  }
}

function groupReports(reports, keyFor) {
  const groups = new Map();
  reports.forEach((report) => {
    const key = keyFor(report);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(report);
  });
  return [...groups.values()].map((items) => ({ ...items[0], reportIds: items.map((item) => item.id), reportCount: items.length, reports: items }));
}

function downloadCsv(rows, fileName) {
  if (!rows.length) return;
  const columns: string[] = [...new Set<string>(rows.flatMap((row) => Object.keys(row)))];
  const quote = (value) => {
    const text = String(value ?? "");
    const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const csv = [columns.map(quote).join(","), ...rows.map((row) => columns.map((key) => quote(row[key])).join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function AdminDashboard() {
  const [opportunities, setOpportunities] = useState(loadOpportunities);
  const [opportunityReports, setOpportunityReports] = useState(loadOpportunityReports);
  const [organizationReports, setOrganizationReports] = useState(loadOrganizationReports);
  const [driveRequests, setDriveRequests] = useState(loadDriveRequests);
  const [verificationRequests, setVerificationRequests] = useState(loadVerificationRequests);
  const [filter, setFilter] = useState("All");
  const [opportunitySearch, setOpportunitySearch] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("All");
  const [verificationSearch, setVerificationSearch] = useState("");
  const [reportFilter, setReportFilter] = useState("All");
  const [reportSearch, setReportSearch] = useState("");
  const [organizationReportFilter, setOrganizationReportFilter] = useState("All");
  const [organizationReportSearch, setOrganizationReportSearch] = useState("");
  const [isAdmin, setIsAdmin] = useState(hasAdminSession);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminLoginError, setAdminLoginError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [accountQuery, setAccountQuery] = useState("");
  const [auditLog, setAuditLog] = useState([]);
  const [adminLoadError, setAdminLoadError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [driveSearch, setDriveSearch] = useState("");
  const [driveStatusFilter, setDriveStatusFilter] = useState("All");
  const pageSize = 12;
  useEffect(() => { setIsAdmin(hasAdminSession()); }, []);
  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([
      hydrateOpportunities(),
      hydrateOpportunityReports(),
      hydrateOrganizationReports(),
      hydrateDriveRequests(),
      hydrateVerificationRequests()
    ]).then(([nextOpportunities, nextOpportunityReports, nextOrganizationReports, nextDriveRequests, nextVerificationRequests]) => {
      setOpportunities(nextOpportunities);
      setOpportunityReports(nextOpportunityReports);
      setOrganizationReports(nextOrganizationReports);
      setDriveRequests(nextDriveRequests);
      setVerificationRequests(nextVerificationRequests);
    }).catch((error) => console.error("Unable to hydrate admin data.", error));
  }, [isAdmin]);

  const signInAsAdmin = async (event) => {
    event.preventDefault();
    setAdminBusy(true);
    setAdminLoginError("");
    try {
      await api.adminLogin({ email: adminEmail.trim(), password: adminPassword });
      setAdminPassword("");
      setIsAdmin(true);
    } catch (error) {
      setAdminLoginError(error.message || "Unable to sign in as administrator.");
    } finally {
      setAdminBusy(false);
    }
  };

  const loadAdminAccounts = async () => {
    setAdminLoadError("");
    try { setAccounts(await api.getAdminAccounts()); }
    catch (error) { setAdminLoadError(error.message || "Unable to load accounts."); }
  };
  const loadAdminAuditLog = async () => {
    setAdminLoadError("");
    try { setAuditLog(await api.getAdminAuditLog()); }
    catch (error) { setAdminLoadError(error.message || "Unable to load the audit log."); }
  };
  const notifyOrganization = (organizationName, accountType, title, message, targetPath) => {
    if (!organizationName || !["college", "company"].includes(accountType)) return;
    api.sendAdminNotification({ organizationName, accountType, title, message, targetPath })
      .catch((error) => setAdminLoadError(error.message || "Could not notify the organization."));
  };
  const setAccountStatus = async (account) => {
    const nextStatus = account.status === "suspended" ? "active" : "suspended";
    const reason = window.prompt(`Reason for ${nextStatus === "active" ? "restoring" : "suspending"} ${account.organizationName}:`);
    if (reason === null) return;
    try {
      const updated = await api.updateAdminAccountStatus(account.id, { status: nextStatus, reason });
      setAccounts((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      setAdminLoadError(error.message || "Unable to update account status.");
    }
  };

  const verifyOpportunity = (id) => {
    const reason = window.prompt("Reason for verifying this opportunity:");
    if (reason === null) return;
    const updated = opportunities.map((item) =>
      item.id === id
        ? {
            ...item,
            verified: true,
            status: "verified"
          }
        : item
    );

    saveOpportunities(updated);
    setOpportunities(updated);
    const item = opportunities.find((entry) => entry.id === id);
    notifyOrganization(item?.company, "company", "Opportunity verified", `“${item?.title || "Your opportunity"}” has been approved and is visible to colleges.`, "/company");
    api.recordAdminAction({ action: "opportunity.verify", entityType: "opportunity", entityId: id, reason }).then(() => loadAdminAuditLog()).catch((error) => setAdminLoadError(error.message));
  };

  const rejectOpportunity = (id) => {
    const reason = window.prompt("Reason for rejecting this opportunity:");
    if (reason === null) return;
    const updated = opportunities.map((item) =>
      item.id === id
        ? {
            ...item,
            verified: false,
            status: "rejected"
          }
        : item
    );

    const withReason = updated.map((item) => item.id === id ? { ...item, reviewReason: reason } : item);
    saveOpportunities(withReason);
    setOpportunities(withReason);
    const item = opportunities.find((entry) => entry.id === id);
    notifyOrganization(item?.company, "company", "Opportunity needs updates", `“${item?.title || "Your opportunity"}” was not approved. Admin note: ${reason || "Please review the listing and update it."}`, "/company");
    api.recordAdminAction({ action: "opportunity.reject", entityType: "opportunity", entityId: id, reason }).then(() => loadAdminAuditLog()).catch((error) => setAdminLoadError(error.message));
  };

  const reviewOpportunityReport = (reportId, status) => {
    const reportIds = Array.isArray(reportId) ? reportId : [reportId];
    const report = opportunityReports.find((item) => reportIds.includes(item.id));
    if (!report) return;
    const reason = window.prompt(`Reason for ${status === "removed" ? "removing the listing" : "dismissing this report"}:`);
    if (reason === null) return;

    if (status === "removed") {
      const updatedOpportunities = opportunities.map((item) =>
        item.id === report.opportunityId
          ? { ...item, verified: false, status: "rejected" }
          : item
      );
      saveOpportunities(updatedOpportunities);
      setOpportunities(updatedOpportunities);
    }
    notifyOrganization(report.company, "company", status === "removed" ? "Opportunity removed after review" : "Opportunity report reviewed", status === "removed"
      ? `“${report.title || "Your opportunity"}” was removed after a report review. Admin note: ${reason || "Please contact support if you have questions."}`
      : `A report about “${report.title || "your opportunity"}” was dismissed.`, "/company");

    const updatedReports = opportunityReports.map((item) =>
      reportIds.includes(item.id)
        ? { ...item, status, reviewReason: reason, reviewedAt: new Date().toISOString() }
        : item
    );
    saveOpportunityReports(updatedReports);
    setOpportunityReports(updatedReports);
    api.recordAdminAction({ action: `listing-report.${status}`, entityType: "opportunity-report", entityId: reportIds.join(","), reason }).then(() => loadAdminAuditLog()).catch((error) => setAdminLoadError(error.message));
  };

  const reviewOrganizationReport = (reportId, status) => {
    const reportIds = Array.isArray(reportId) ? reportId : [reportId];
    const reason = window.prompt(`Reason for ${status === "dismissed" ? "dismissing" : "marking reviewed"} this organization report:`);
    if (reason === null) return;
    const updatedReports = organizationReports.map((report) =>
      reportIds.includes(report.id)
        ? { ...report, status, reviewReason: reason, reviewedAt: new Date().toISOString() }
        : report
    );
    saveOrganizationReports(updatedReports);
    setOrganizationReports(updatedReports);
    const reviewedReport = updatedReports.find((item) => reportIds.includes(item.id));
    notifyOrganization(reviewedReport?.organizationName, reviewedReport?.accountType || "company", "Organization report reviewed", `A report concerning your organization was reviewed. Admin note: ${reason || "No additional details were provided."}`, reviewedReport?.accountType === "college" ? "/college" : "/company");
    api.recordAdminAction({ action: `organization-report.${status}`, entityType: "organization-report", entityId: reportIds.join(","), reason }).then(() => loadAdminAuditLog()).catch((error) => setAdminLoadError(error.message));
  };

  const reviewDriveRequest = (id, adminStatus) => {
    const reason = window.prompt(`Reason for ${adminStatus === "approved" ? "approving" : "rejecting"} this drive request:`);
    if (reason === null) return;
    const updated = driveRequests.map((request) =>
      request.id === id ? { ...request, adminStatus, adminReviewReason: reason, reviewedAt: new Date().toISOString() } : request
    );
    saveDriveRequests(updated);
    setDriveRequests(updated);
    const request = driveRequests.find((item) => item.id === id);
    notifyOrganization(request?.college, "college", adminStatus === "approved" ? "Drive request approved" : "Drive request declined", `Your drive request for ${request?.company || "the company"} was ${adminStatus}. Admin note: ${reason || "No additional details were provided."}`, "/college");
    if (adminStatus === "approved") {
      notifyOrganization(request?.company, "company", "Drive request ready for review", `${request?.college || "A college"} requested a campus drive on ${request?.date || "a preferred date"}. The request is approved and ready for your response. Admin note: ${reason || "No additional details were provided."}`, "/company#drive-requests");
    }
    api.recordAdminAction({ action: `drive-request.${adminStatus}`, entityType: "drive-request", entityId: id, reason }).then(() => loadAdminAuditLog()).catch((error) => setAdminLoadError(error.message));
  };

  const reviewVerificationApplication = async (id, status) => {
    const application = verificationRequests.find((request) => request.id === id);
    if (!application) return;
    const reason = window.prompt(`Reason for ${status === "approved" ? "approving" : "rejecting"} this verification:`);
    if (reason === null) return;
    try {
      await api.reviewAdminVerification(id, { status, reason });
    } catch (error) {
      setAdminLoadError(error.message || "Unable to save verification decision.");
      return;
    }

    const updatedRequests = verificationRequests.map((request) =>
      request.id === id ? { ...request, status, reviewReason: reason, reviewedAt: new Date().toISOString() } : request
    );
    const profileKey = application.accountType === "college" ? "collegeProfile" : "companyProfile";

    try {
      const savedProfile = JSON.parse(localStorage.getItem(profileKey) || "{}");
      if (
        savedProfile.name === application.organizationName &&
        savedProfile.email?.toLowerCase() === application.contactEmail.toLowerCase()
      ) {
        localStorage.setItem(profileKey, JSON.stringify({
          ...savedProfile,
          verificationStatus: status === "approved" ? "verified" : "rejected"
        }));
      }
    } catch (error) {
      console.error("Unable to update the organization profile status.", error);
    }

    saveVerificationRequests(updatedRequests);
    setVerificationRequests(updatedRequests);
    void loadAdminAuditLog();
  };

  const filteredOpportunitiesByCategory =
    filter === "Drive Requests" || filter === "Organization Verification" || filter === "Reported Listings" || filter === "Organization Reports"
      ? []
      : filter === "Expired"
      ? opportunities.filter((item) => isOpportunityExpired(item))
      : filter === "Closed"
      ? opportunities.filter((item) => item.status === "closed")
      : filter === "All"
      ? opportunities
      : filter === "Pending"
      ? opportunities.filter(
          (item) =>
            item.verified === false &&
            !["rejected", "closed"].includes(item.status)
        )
      : filter === "Verified"
      ? opportunities.filter(
          (item) => item.verified === true
        )
      : filter === "Jobs"
      ? opportunities.filter(
          (item) => item.type === "Job"
        )
      : filter === "Flexible"
      ? opportunities.filter(
         (item) => item.type === "Part-Time" || item.type === "Freelance"
        )
      : opportunities.filter(
          (item) => item.type === "Internship"
        );
  const opportunityQuery = opportunitySearch.trim().toLowerCase();
  const filteredOpportunities = filteredOpportunitiesByCategory
    .filter((item) => !opportunityQuery || [
      item.title,
      item.company,
      item.location,
      item.mode,
      item.description,
      item.eligibility,
      item.salary,
      item.status,
      ...(Array.isArray(item.skills) ? item.skills : [])
    ].some((value) => String(value || "").toLowerCase().includes(opportunityQuery)))
    .sort((first, second) => {
      const firstPending = first.verified === false && !["rejected", "closed"].includes(first.status);
      const secondPending = second.verified === false && !["rejected", "closed"].includes(second.status);
      if (firstPending !== secondPending) return firstPending ? -1 : 1;
      return Number(second.id) - Number(first.id);
    });

  const total = opportunities.length;

  const pending = opportunities.filter(
    (item) =>
      item.verified === false &&
      !["rejected", "closed"].includes(item.status)
  ).length;

  const verified = opportunities.filter(
    (item) => item.verified === true
  ).length;

  const internships = opportunities.filter(
    (item) => item.type === "Internship"
  ).length;
  const expired = opportunities.filter((item) => isOpportunityExpired(item)).length;
  const closed = opportunities.filter((item) => item.status === "closed").length;

  const pendingDriveRequests = driveRequests.filter(
    (request) => request.adminStatus === "pending"
  ).length;
  const approvedDriveRequests = driveRequests.filter(
    (request) => (request.adminStatus || "approved") === "approved"
  ).length;
  const rejectedDriveRequests = driveRequests.filter(
    (request) => request.adminStatus === "rejected"
  ).length;
  const pendingVerificationRequests = verificationRequests.filter(
    (request) => request.status === "pending"
  ).length;
  const pendingOpportunityReports = opportunityReports.filter(
    (report) => report.status === "pending"
  ).length;
  const approvedVerificationRequests = verificationRequests.filter(
    (request) => request.status === "approved"
  ).length;
  const rejectedVerificationRequests = verificationRequests.filter(
    (request) => request.status === "rejected"
  ).length;
  const filteredVerificationRequests = verificationRequests.filter((request) => {
    const matchesStatus = verificationFilter === "All" || request.status === verificationFilter;
    const query = verificationSearch.trim().toLowerCase();
    const matchesSearch = !query || [
      request.organizationName,
      request.contactEmail,
      request.registrationNumber,
      request.location,
      request.accountType
    ].some((value) => value?.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const filteredOpportunityReports = opportunityReports.filter((report) => {
    const matchesStatus = reportFilter === "All" ||
      report.status === reportFilter;
    const query = reportSearch.trim().toLowerCase();
    const matchesSearch = !query || [
      report.title,
      report.company,
      report.reportedBy,
      report.reason,
      report.details
    ].some((value) => value?.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const pendingOrganizationReports = organizationReports.filter(
    (report) => report.status === "pending"
  ).length;
  const filteredOrganizationReports = organizationReports.filter((report) => {
    const matchesStatus = organizationReportFilter === "All" ||
      (organizationReportFilter === "Reviewed"
        ? report.status !== "pending"
        : report.status === organizationReportFilter);
    const query = organizationReportSearch.trim().toLowerCase();
    const matchesSearch = !query || [
      report.organizationName,
      report.organizationLocation,
      report.reportedBy,
      report.reason,
      report.details
    ].some((value) => value?.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const groupedOpportunityReports = groupReports(filteredOpportunityReports, (report) =>
    report.opportunityId != null ? `listing:${report.opportunityId}` : `listing:${String(report.company || "").toLowerCase()}:${String(report.title || "").toLowerCase()}`
  );
  const groupedOrganizationReports = groupReports(filteredOrganizationReports, (report) =>
    `organization:${String(report.accountType || "").toLowerCase()}:${String(report.organizationName || "").toLowerCase()}`
  );
  const filteredDriveRequests = driveRequests.filter((request) => {
    const status = request.adminStatus || "approved";
    const query = driveSearch.trim().toLowerCase();
    return (driveStatusFilter === "All" || status === driveStatusFilter) && (!query || [request.college, request.company, request.message, ...(request.departments || [])].some((value) => String(value || "").toLowerCase().includes(query)));
  });
  const filteredAccounts = accounts.filter((account) => !accountQuery || [account.organizationName, account.email, account.location, account.accountType, account.status].some((value) => String(value || "").toLowerCase().includes(accountQuery.trim().toLowerCase())));
  const activeQueue = filter === "Accounts" ? filteredAccounts
    : filter === "Audit Log" ? auditLog
      : filter === "Drive Requests" ? filteredDriveRequests
        : filter === "Organization Verification" ? filteredVerificationRequests
          : filter === "Reported Listings" ? groupedOpportunityReports
            : filter === "Organization Reports" ? groupedOrganizationReports
              : filteredOpportunities;
  const pageCount = Math.max(1, Math.ceil(activeQueue.length / pageSize));
  const exportRows = activeQueue.map((item) => {
    const row = { ...item };
    delete row.documents;
    delete row.reportIds;
    delete row.reports;
    return item.reports ? { ...row, reportCount: item.reports.length, reporters: item.reports.map((report) => report.reportedBy).filter(Boolean).join("; "), reasons: item.reports.map((report) => report.reason).join("; ") } : row;
  });
  const trendDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const records = [
      ...opportunities.map((item) => item.createdAt),
      ...opportunityReports.map((item) => item.reportedAt),
      ...organizationReports.map((item) => item.reportedAt),
      ...verificationRequests.map((item) => item.submittedAt),
      ...driveRequests.map((item) => item.createdAt)
    ];
    return { key, label: date.toLocaleDateString(undefined, { weekday: "short" }), count: records.filter((value) => {
      if (!value) return false;
      const recordDate = new Date(value);
      const recordKey = `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, "0")}-${String(recordDate.getDate()).padStart(2, "0")}`;
      return recordKey === key;
    }).length };
  });
  const maxTrendCount = Math.max(1, ...trendDays.map((day) => day.count));
  useEffect(() => { setCurrentPage(1); }, [filter, opportunitySearch, verificationSearch, verificationFilter, reportSearch, reportFilter, organizationReportSearch, organizationReportFilter, accountQuery, driveSearch, driveStatusFilter]);
  const adminNotifications = [
    ...(pendingVerificationRequests > 0 ? [{
      id: "pending-verification",
      title: "Organization verification queue",
      message: `${pendingVerificationRequests} application${pendingVerificationRequests === 1 ? " needs" : "s need"} review.`,
      tone: "warning"
    }] : []),
    ...(pendingDriveRequests > 0 ? [{
      id: "pending-drive-requests",
      title: "College drive requests",
      message: `${pendingDriveRequests} request${pendingDriveRequests === 1 ? " needs" : "s need"} admin review.`,
      tone: "info"
    }] : []),
    ...(pending > 0 ? [{
      id: "pending-opportunities",
      title: "Opportunity review",
      message: `${pending} opportunity${pending === 1 ? " needs" : "s need"} verification.`,
      tone: "info"
    }] : []),
    ...(pendingOpportunityReports > 0 ? [{
      id: "pending-opportunity-reports",
      title: "Reported listings",
      message: `${pendingOpportunityReports} listing${pendingOpportunityReports === 1 ? "" : "s"} need review.`,
      tone: "warning"
    }] : []),
    ...(pendingOrganizationReports > 0 ? [{
      id: "pending-organization-reports",
      title: "Organization reports",
      message: `${pendingOrganizationReports} report${pendingOrganizationReports === 1 ? "" : "s"} need review.`,
      tone: "warning"
    }] : [])
  ];
  const pageHeading = {
    All: "Opportunity Moderation",
    Pending: "Pending Review Queue",
    Verified: "Verified Opportunities",
    Jobs: "Job Listings",
    Flexible: "Part-time & Freelance Listings",
    Internships: "Internship Listings",
    Expired: "Expired Opportunities",
    Closed: "Closed Opportunities",
    "Drive Requests": "Drive Request Review",
    "Organization Verification": "Organization Verification",
    "Reported Listings": "Reported Listings",
    "Organization Reports": "Organization Reports"
  }[filter] || "Admin Workspace";
  const pageDescription = {
    All: "Monitor opportunity listings and keep the campus hiring marketplace reliable.",
    Pending: "Review new company listings and verify accurate, complete opportunities.",
    Verified: "Review currently verified job and internship listings.",
    Jobs: "Review job listings submitted by companies.",
    Flexible: "Review part-time and freelance listings submitted by companies.",
    Internships: "Review internship listings submitted by companies.",
    Expired: "Review listings that have passed their application deadline.",
    Closed: "Review company listings that have been closed or reopened.",
    "Drive Requests": "Review college requests before sending them to companies.",
    "Organization Verification": "Check organization credentials before marking an account genuine.",
    "Reported Listings": "Review concerns reported about job and internship listings.",
    "Organization Reports": "Review concerns reported about organizations in the company directory."
  }[filter] || "Review CampusXCompany activity.";

  if (!isAdmin) {
    return (
      <main className="auth-page login-page" id="main-content">
        <section className="login-panel" aria-labelledby="admin-login-heading">
          <div className="login-form-content">
            <p className="login-form-eyebrow">ADMINISTRATION</p>
            <h1 id="admin-login-heading">Administrator sign in</h1>
            <p className="login-form-intro">Use your configured admin credentials to open the moderation workspace.</p>
            <form className="login-form" onSubmit={signInAsAdmin}>
              <label htmlFor="admin-email">Admin email</label>
              <input id="admin-email" type="email" autoComplete="username" required value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} />
              <label htmlFor="admin-password">Password</label>
              <input id="admin-password" type="password" autoComplete="current-password" required value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} />
              {adminLoginError && <p className="login-error" role="alert">{adminLoginError}</p>}
              <button type="submit" disabled={adminBusy}>{adminBusy ? "Signing in…" : "Sign in to admin"}</button>
            </form>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="admin-dashboard">

      {/* Sidebar */}

      <aside className="admin-sidebar">

        <div className="admin-logo">
          <h2>CampusXCompany</h2>
          <p>Admin Panel</p>
        </div>

        <div className="admin-menu">

          <button
            type="button"
            className={filter === "All" ? "active" : ""}
            onClick={() => setFilter("All")}
          >
            All Opportunities
          </button>

          <button
            type="button"
            className={filter === "Pending" ? "active" : ""}
            onClick={() => setFilter("Pending")}
          >
            <span>Pending Review</span>
            {pending > 0 && <span className="admin-menu-count">{pending}</span>}
          </button>

          <button
            type="button"
            className={filter === "Verified" ? "active" : ""}
            onClick={() => setFilter("Verified")}
          >
            Verified
          </button>

          <button
            type="button"
            className={filter === "Jobs" ? "active" : ""}
            onClick={() => setFilter("Jobs")}
          >
            Jobs
          </button>

          <button
            type="button"
            className={filter === "Flexible" ? "active" : ""}
            onClick={() => setFilter("Flexible")}
          >
            Part-time &amp; Freelance
          </button>

          <button
            type="button"
            className={filter === "Internships" ? "active" : ""}
            onClick={() => setFilter("Internships")}
          >
            Internships
          </button>

          <button
            type="button"
            className={filter === "Expired" ? "active" : ""}
            onClick={() => setFilter("Expired")}
          >
            Expired Listings{expired > 0 ? ` (${expired})` : ""}
          </button>

          <button
            type="button"
            className={filter === "Closed" ? "active" : ""}
            onClick={() => setFilter("Closed")}
          >
            Closed Listings{closed > 0 ? ` (${closed})` : ""}
          </button>

          <button
            type="button"
            className={filter === "Drive Requests" ? "active" : ""}
            onClick={() => setFilter("Drive Requests")}
          >
            Drive Requests{pendingDriveRequests > 0 ? ` (${pendingDriveRequests})` : ""}
          </button>

          <button
            type="button"
            className={filter === "Organization Verification" ? "active" : ""}
            onClick={() => setFilter("Organization Verification")}
          >
            Organization Verification{pendingVerificationRequests > 0 ? ` (${pendingVerificationRequests})` : ""}
          </button>

          <button
            type="button"
            className={filter === "Reported Listings" ? "active" : ""}
            onClick={() => setFilter("Reported Listings")}
          >
            Reported Listings{pendingOpportunityReports > 0 ? ` (${pendingOpportunityReports})` : ""}
          </button>

          <button
            type="button"
            className={filter === "Organization Reports" ? "active" : ""}
            onClick={() => setFilter("Organization Reports")}
          >
            Organization Reports{pendingOrganizationReports > 0 ? ` (${pendingOrganizationReports})` : ""}
          </button>

          <button type="button" className={filter === "Accounts" ? "active" : ""} onClick={() => { setFilter("Accounts"); void loadAdminAccounts(); }}>
            Account Management
          </button>
          <button type="button" className={filter === "Audit Log" ? "active" : ""} onClick={() => { setFilter("Audit Log"); void loadAdminAuditLog(); }}>
            Audit Log
          </button>

        </div>

        <nav className="admin-portal-links" aria-label="Other CampusXCompany pages">
          <p>PORTALS</p>
          <Link to="/">Home</Link>
          <Link to="/college">College Portal</Link>
          <Link to="/company">Company Portal</Link>
          <Link to="/college/companies">Company Directory</Link>
          <Link to="/opportunities">Browse Opportunities</Link>
          <Link to="/student-passport">Public Student Passport</Link>
          <Link to="/verify-certificate">Verify Certificate</Link>
        </nav>

      </aside>

      {/* Main Content */}

      <main className="admin-main">

        <div className="admin-header">

          <div>
            <p>ADMINISTRATION</p>
            <h1>{pageHeading}</h1>
            <span>{pageDescription}</span>
          </div>

          <NotificationCenter notifications={adminNotifications} scope="admin" />
          <button type="button" className="reject-btn" onClick={() => { api.logout(); setIsAdmin(false); }}>Sign out</button>

        </div>

        {adminLoadError && <p className="login-error" role="alert">{adminLoadError} <button type="button" onClick={() => setAdminLoadError("")}>Dismiss</button></p>}

        {pending > 0 && filter !== "Pending" && (
          <section className="admin-review-banner" aria-label="Pending moderation queue">
            <div>
              <span className="admin-review-indicator" aria-hidden="true">!</span>
              <div>
                <strong>{pending} {pending === 1 ? "listing needs" : "listings need"} your review</strong>
                <p>New opportunities are prioritized at the top of the review queue.</p>
              </div>
            </div>
            <button type="button" onClick={() => setFilter("Pending")}>Open review queue <span aria-hidden="true">→</span></button>
          </section>
        )}

        {(pendingVerificationRequests + pendingDriveRequests + pendingOpportunityReports + pendingOrganizationReports) > 0 && (
          <section className="admin-reminders" aria-label="Admin reminders">
            <div className="admin-section-heading">
              <div>
                <h2>Reminders</h2>
                <p>Items waiting for admin action.</p>
              </div>
              <span>{pendingVerificationRequests + pendingDriveRequests + pendingOpportunityReports + pendingOrganizationReports} open</span>
            </div>
            <div className="admin-reminder-list">
              {([
                [pendingVerificationRequests, "Organization verification", "Organization Verification"],
                [pendingDriveRequests, "College drive requests", "Drive Requests"],
                [pendingOpportunityReports, "Reported listings", "Reported Listings"],
                [pendingOrganizationReports, "Organization reports", "Organization Reports"]
              ] as [number, string, string][]).filter(([count]) => count > 0).map(([count, label, nextFilter]) => (
                <button type="button" className="admin-reminder-item" key={label} onClick={() => setFilter(nextFilter)}>
                  <span className="admin-reminder-icon" aria-hidden="true">!</span>
                  <span><strong>{label}</strong><small>{count} awaiting review</small></span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {filter === "All" && (
          <section className="admin-activity-trend" aria-labelledby="admin-activity-title">
            <div className="admin-section-heading"><div><h2 id="admin-activity-title">Platform activity</h2><p>New listings, reports, verification requests, and drive requests over the last 7 days.</p></div><strong>{trendDays.reduce((sum, day) => sum + day.count, 0)} updates</strong></div>
            <div className="admin-trend-bars" role="list" aria-label="Daily activity for the last seven days">
              {trendDays.map((day) => <div className="admin-trend-day" role="listitem" key={day.key} aria-label={`${day.label}: ${day.count} updates`}><strong>{day.count}</strong><span className="admin-trend-track"><i style={{ height: `${Math.max(8, (day.count / maxTrendCount) * 100)}%` }} /></span><small>{day.label}</small></div>)}
            </div>
          </section>
        )}

        {/* Statistics */}

        {filter === "Accounts" ? (
          <div className="admin-stats"><div className="admin-stat"><span>Total accounts</span><strong>{accounts.length}</strong></div><div className="admin-stat"><span>Active</span><strong>{accounts.filter((account) => account.status === "active").length}</strong></div><div className="admin-stat"><span>Suspended</span><strong>{accounts.filter((account) => account.status === "suspended").length}</strong></div></div>
        ) : filter === "Audit Log" ? (
          <div className="admin-stats"><div className="admin-stat"><span>Recorded actions</span><strong>{auditLog.length}</strong></div></div>
        ) : filter === "Organization Verification" ? (
          <div className="admin-stats">
            <div className="admin-stat">
              <span>Total Applications</span>
              <strong>{verificationRequests.length}</strong>
            </div>
            <div className="admin-stat">
              <span>Awaiting Review</span>
              <strong>{pendingVerificationRequests}</strong>
            </div>
            <div className="admin-stat">
              <span>Verified</span>
              <strong>{approvedVerificationRequests}</strong>
            </div>
            <div className="admin-stat">
              <span>Not Verified</span>
              <strong>{rejectedVerificationRequests}</strong>
            </div>
          </div>
        ) : filter === "Organization Reports" ? (
          <div className="admin-stats">
            <div className="admin-stat">
              <span>Total Reports</span>
              <strong>{organizationReports.length}</strong>
            </div>
            <div className="admin-stat">
              <span>Awaiting Review</span>
              <strong>{pendingOrganizationReports}</strong>
            </div>
            <div className="admin-stat">
              <span>Reviewed</span>
              <strong>{organizationReports.filter((report) => report.status === "reviewed").length}</strong>
            </div>
            <div className="admin-stat">
              <span>Dismissed</span>
              <strong>{organizationReports.filter((report) => report.status === "dismissed").length}</strong>
            </div>
          </div>
        ) : filter === "Reported Listings" ? (
          <div className="admin-stats">
            <div className="admin-stat">
              <span>Total Reports</span>
              <strong>{opportunityReports.length}</strong>
            </div>
            <div className="admin-stat">
              <span>Awaiting Review</span>
              <strong>{pendingOpportunityReports}</strong>
            </div>
            <div className="admin-stat">
              <span>Listings Removed</span>
              <strong>{opportunityReports.filter((report) => report.status === "removed").length}</strong>
            </div>
            <div className="admin-stat">
              <span>Reports Dismissed</span>
              <strong>{opportunityReports.filter((report) => report.status === "dismissed").length}</strong>
            </div>
          </div>
        ) : filter === "Drive Requests" ? (
          <div className="admin-stats">
            <div className="admin-stat">
              <span>Total Requests</span>
              <strong>{driveRequests.length}</strong>
            </div>
            <div className="admin-stat">
              <span>Awaiting Review</span>
              <strong>{pendingDriveRequests}</strong>
            </div>
            <div className="admin-stat">
              <span>Sent to Companies</span>
              <strong>{approvedDriveRequests}</strong>
            </div>
            <div className="admin-stat">
              <span>Declined</span>
              <strong>{rejectedDriveRequests}</strong>
            </div>
          </div>
        ) : (
        <div className="admin-stats">

          <div className="admin-stat">
            <span>Total Opportunities</span>
            <strong>{total}</strong>
          </div>

          <div className="admin-stat">
            <span>Pending Review</span>
            <strong>{pending}</strong>
          </div>

          <div className="admin-stat">
            <span>Verified</span>
            <strong>{verified}</strong>
          </div>

          <div className="admin-stat">
            <span>Internships</span>
            <strong>{internships}</strong>
          </div>

          <div className="admin-stat">
            <span>Expired Listings</span>
            <strong>{expired}</strong>
          </div>
          <div className="admin-stat">
            <span>Closed Listings</span>
            <strong>{closed}</strong>
          </div>

        </div>
        )}

        {/* Opportunity List */}

        <div className="admin-section">

          <div className="admin-section-heading">
            <h2>
              {filter === "Accounts" || filter === "Audit Log" ? filter
                : filter === "Drive Requests"
                ? "College Drive Requests"
                : filter === "Organization Verification"
                  ? "Verification Applications"
                  : filter === "Organization Reports"
                    ? "Organization Reports"
                  : filter === "Reported Listings"
                    ? "Listing Reports"
                    : filter === "Expired"
                      ? "Expired Opportunities"
                      : filter === "Closed"
                        ? "Closed Opportunities"
                      : `${filter} Opportunities`}
            </h2>
            <span>
              {filter === "Accounts" ? `${accounts.length} accounts`
                : filter === "Audit Log" ? `${auditLog.length} recent actions`
                : filter === "Drive Requests"
                ? `${filteredDriveRequests.length} ${filteredDriveRequests.length === 1 ? "request" : "requests"}`
                : filter === "Organization Verification"
                  ? `${filteredVerificationRequests.length} ${filteredVerificationRequests.length === 1 ? "application" : "applications"}`
                  : filter === "Organization Reports"
                    ? `${groupedOrganizationReports.length} organization group${groupedOrganizationReports.length === 1 ? "" : "s"}`
                  : filter === "Reported Listings"
                    ? `${groupedOpportunityReports.length} listing group${groupedOpportunityReports.length === 1 ? "" : "s"}`
                  : `${filteredOpportunities.length} opportunities`}
            </span>
            <button type="button" className="verify-btn" onClick={() => downloadCsv(exportRows, `admin-${filter.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`)}>Export CSV</button>
          </div>

          {filter !== "Drive Requests" &&
            filter !== "Organization Verification" &&
            filter !== "Reported Listings" &&
            filter !== "Organization Reports" && filter !== "Accounts" && filter !== "Audit Log" && (
              <div className="admin-opportunity-search">
                <input
                  type="search"
                  value={opportunitySearch}
                  onChange={(event) => setOpportunitySearch(event.target.value)}
                  placeholder="Search opportunities, companies, skills..."
                  aria-label="Search opportunities"
                />
                {opportunitySearch && (
                  <button type="button" onClick={() => setOpportunitySearch("")}>Clear search</button>
                )}
              </div>
            )}

          {filter === "Accounts" ? (
            <>
              <div className="verification-review-controls"><input type="search" value={accountQuery} onChange={(event) => setAccountQuery(event.target.value)} placeholder="Search name, email, location..." aria-label="Search accounts" /><button type="button" onClick={() => void loadAdminAccounts()}>Refresh</button></div>
              {adminLoadError && <p className="login-error" role="alert">{adminLoadError}</p>}
              {filteredAccounts.length === 0 ? <div className="admin-empty"><h3>No accounts found</h3><p>Try another search.</p></div> : <div className="admin-opportunity-list">{filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((account) => <article className="admin-opportunity-card" key={account.id}><div className="admin-opportunity-info"><div className="admin-title-row"><h3>{account.organizationName}</h3><span className={`admin-drive-status admin-drive-${account.status}`}>{account.status}</span></div><p className="admin-company">{account.accountType} · {account.email}</p><div className="admin-details"><span>{account.location}</span><span>Joined {account.createdAt ? new Date(account.createdAt).toLocaleDateString() : "Date unavailable"}</span></div></div><div className="admin-actions"><button className={account.status === "suspended" ? "verify-btn" : "reject-btn"} onClick={() => void setAccountStatus(account)}>{account.status === "suspended" ? "Restore account" : "Suspend account"}</button></div></article>)}</div>}
            </>
          ) : filter === "Audit Log" ? (
            <>
              <div className="verification-review-controls"><button type="button" onClick={() => void loadAdminAuditLog()}>Refresh audit log</button></div>
              {adminLoadError && <p className="login-error" role="alert">{adminLoadError}</p>}
              {auditLog.length === 0 ? <div className="admin-empty"><h3>No recorded actions</h3><p>Account changes and moderation actions will appear here.</p></div> : <div className="admin-opportunity-list">{auditLog.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((entry) => <article className="admin-opportunity-card" key={entry.id}><div className="admin-opportunity-info"><div className="admin-title-row"><h3>{entry.action}</h3><span className="admin-drive-status">{entry.entityType}</span></div><p className="admin-company">{entry.adminEmail} · {entry.entityId || "—"}</p><div className="admin-details"><span>{entry.reason || "No reason supplied"}</span><span>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "Date unavailable"}</span></div></div></article>)}</div>}
            </>
          ) : filter === "Organization Reports" ? (
            <>
              <div className="verification-review-controls">
                <input
                  type="search"
                  value={organizationReportSearch}
                  onChange={(event) => setOrganizationReportSearch(event.target.value)}
                  placeholder="Search organizations, reporters, or concerns..."
                  aria-label="Search organization reports"
                />
                <select
                  value={organizationReportFilter}
                  onChange={(event) => setOrganizationReportFilter(event.target.value)}
                  aria-label="Filter organization reports by status"
                >
                  <option>All</option>
                  <option>pending</option>
                  <option>Reviewed</option>
                  <option>reviewed</option>
                  <option>dismissed</option>
                </select>
              </div>
              {filteredOrganizationReports.length === 0 ? (
                <div className="admin-empty">
                  <h3>{organizationReports.length === 0 ? "No organization reports" : "No matching reports"}</h3>
                  <p>{organizationReports.length === 0
                    ? "Reports submitted from the company directory will appear here for review."
                    : "Try changing your search or report status filter."}</p>
                </div>
              ) : (
                <div className="admin-opportunity-list">
                  {[...groupedOrganizationReports]
                    .sort((first, second) => {
                      const firstPending = first.reports.some((entry) => entry.status === "pending");
                      const secondPending = second.reports.some((entry) => entry.status === "pending");
                      if (firstPending && !secondPending) return -1;
                      if (secondPending && !firstPending) return 1;
                      return (second.reportedAt || "").localeCompare(first.reportedAt || "");
                    })
                    .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                    .map((report) => (
                      <article className="admin-opportunity-card admin-report-card" key={report.organizationName}>
                        <div className="admin-opportunity-info">
                          <div className="admin-title-row">
                            <h3>{report.organizationName}</h3>
                            <span className={`admin-drive-status admin-drive-${report.reports.some((entry) => entry.status === "pending") ? "pending" : report.status}`}>
                              {report.reports.some((entry) => entry.status === "pending") ? "Awaiting review" : report.status}
                            </span>
                          </div>
                          <p className="admin-company">{report.organizationLocation}</p>
                          <p className="admin-report-reporter">{report.reportCount} report{report.reportCount === 1 ? "" : "s"} grouped for this organization</p>
                          <div className="admin-details">
                            {report.reports.map((entry) => <span key={entry.id}>Reason: {entry.reason}{entry.reportedBy ? ` · ${entry.reportedBy}` : ""}</span>)}
                            <span>Reported: {report.reportedAt ? new Date(report.reportedAt).toLocaleString() : "Date unavailable"}</span>
                            <span>{report.details}</span>
                          </div>
                        </div>
                        {report.reports.some((entry) => entry.status === "pending") && (
                          <div className="admin-actions">
                            <button className="verify-btn" onClick={() => reviewOrganizationReport(report.reports.filter((entry) => entry.status === "pending").map((entry) => entry.id), "dismissed")}>
                              Dismiss
                            </button>
                            <button className="reject-btn" onClick={() => reviewOrganizationReport(report.reports.filter((entry) => entry.status === "pending").map((entry) => entry.id), "reviewed")}>
                              Mark reviewed
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                </div>
              )}
            </>
          ) : filter === "Reported Listings" ? (
            <>
              <div className="verification-review-controls">
                <input
                  type="search"
                  value={reportSearch}
                  onChange={(event) => setReportSearch(event.target.value)}
                  placeholder="Search listings, companies, or reports..."
                  aria-label="Search listing reports"
                />
                <select
                  value={reportFilter}
                  onChange={(event) => setReportFilter(event.target.value)}
                  aria-label="Filter listing reports by status"
                >
                  <option>All</option>
                  <option value="pending">Awaiting review</option>
                  <option value="removed">Listing removed</option>
                  <option value="dismissed">Report dismissed</option>
                  <option value="reviewed">Reviewed (legacy)</option>
                </select>
              </div>
              <div className="admin-report-summary" aria-label="Listing report totals">
                <div><span>Awaiting review</span><strong>{pendingOpportunityReports}</strong></div>
                <div><span>Listing removed</span><strong>{opportunityReports.filter((report) => report.status === "removed").length}</strong></div>
                <div><span>Dismissed</span><strong>{opportunityReports.filter((report) => report.status === "dismissed").length}</strong></div>
              </div>
            {filteredOpportunityReports.length === 0 ? (
              <div className="admin-empty">
                <h3>{opportunityReports.length === 0 ? "No listing reports" : "No matching reports"}</h3>
                <p>{opportunityReports.length === 0
                  ? "Reports submitted by colleges will appear here for review."
                  : "Try changing your search or report status filter."}</p>
              </div>
            ) : (
              <div className="admin-opportunity-list">
                {[...groupedOpportunityReports]
                  .sort((first, second) => {
                    const firstPending = first.reports.some((entry) => entry.status === "pending");
                    const secondPending = second.reports.some((entry) => entry.status === "pending");
                    if (firstPending && !secondPending) return -1;
                    if (secondPending && !firstPending) return 1;
                    return (second.reportedAt || "").localeCompare(first.reportedAt || "");
                  })
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((report) => (
                    <article className="admin-opportunity-card admin-report-card" key={report.opportunityId || `${report.company}-${report.title}`}>
                      <div className="admin-opportunity-info">
                        <div className="admin-title-row">
                          <h3>{report.title}</h3>
                          <span className={`admin-drive-status admin-drive-${report.reports.some((entry) => entry.status === "pending") ? "pending" : report.status}`}>
                            {report.reports.some((entry) => entry.status === "pending")
                              ? "Awaiting review"
                              : report.status === "removed"
                                ? "Listing removed"
                                : report.status === "dismissed"
                                  ? "Report dismissed"
                                  : "Reviewed"}
                          </span>
                        </div>
                        <p className="admin-company">
                          {report.company}{report.type ? ` · ${report.type}` : ""}
                          {report.opportunityId != null ? ` · Listing #${report.opportunityId}` : ""}
                        </p>
                        <p className="admin-report-reporter">{report.reportCount} report{report.reportCount === 1 ? "" : "s"} grouped for this listing</p>
                        <div className="admin-details">
                          {report.reports.map((entry) => <span key={entry.id}>Reason: {entry.reason}{entry.reportedBy ? ` · ${entry.reportedBy}` : ""}</span>)}
                          <span>Reported: {report.reportedAt ? new Date(report.reportedAt).toLocaleString() : "Date unavailable"}</span>
                          {report.details && <span>{report.details}</span>}
                        </div>
                      </div>
                      {report.reports.some((entry) => entry.status === "pending") && (
                        <div className="admin-actions">
                          <button className="verify-btn" onClick={() => reviewOpportunityReport(report.reports.filter((entry) => entry.status === "pending").map((entry) => entry.id), "dismissed")}>
                            Dismiss
                          </button>
                          <button className="reject-btn" onClick={() => reviewOpportunityReport(report.reports.filter((entry) => entry.status === "pending").map((entry) => entry.id), "removed")}>
                            Remove listing
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
              </div>
            )
            }
            </>
          ) : filter === "Organization Verification" ? (
            <>
              <div className="verification-review-controls">
                <input
                  type="search"
                  value={verificationSearch}
                  onChange={(event) => setVerificationSearch(event.target.value)}
                  placeholder="Search name, email, registration..."
                  aria-label="Search verification applications"
                />
                <select
                  value={verificationFilter}
                  onChange={(event) => setVerificationFilter(event.target.value)}
                  aria-label="Filter verification applications by status"
                >
                  <option value="All">All statuses</option>
                  <option value="pending">Pending review</option>
                  <option value="approved">Verified</option>
                  <option value="rejected">Not verified</option>
                </select>
              </div>
              {filteredVerificationRequests.length === 0 ? (
              <div className="admin-empty">
                <h3>{verificationRequests.length === 0 ? "No verification applications" : "No matching applications"}</h3>
                <p>{verificationRequests.length === 0
                  ? "Company and college verification requests will appear here."
                  : "Try changing your search or status filter."}</p>
              </div>
            ) : (
              <div className="admin-opportunity-list">
                {[...filteredVerificationRequests]
                  .sort((first, second) => {
                    if (first.status === "pending" && second.status !== "pending") return -1;
                    if (second.status === "pending" && first.status !== "pending") return 1;
                    return (second.submittedAt || "").localeCompare(first.submittedAt || "");
                  })
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((request) => (
                    <article className="admin-opportunity-card admin-verification-card" key={request.id}>
                      <div className="admin-opportunity-info">
                        <div className="admin-title-row">
                          <h3>{request.organizationName}</h3>
                          <span className={`admin-drive-status admin-drive-${request.status}`}>
                            {request.status === "approved" ? "Verified" : request.status === "rejected" ? "Not verified" : "Pending review"}
                          </span>
                        </div>
                        <p className="admin-company">
                          {request.accountType === "college" ? "College" : "Company"} · {request.contactEmail}
                        </p>
                        <div className="admin-details">
                          <span>Registration: {request.registrationNumber}</span>
                          {request.location && <span>Location: {request.location}</span>}
                          {request.website && <span>Website: {request.website}</span>}
                          <span>{request.note}</span>
                        </div>
                        {request.documents?.length > 0 && (
                          <div className="verification-review-documents">
                            <strong>Evidence documents</strong>
                            {request.documents.map((document, index) => (
                              <a
                                href={document.dataUrl}
                                download={document.name}
                                target="_blank"
                                rel="noreferrer"
                                key={`${document.name}-${index}`}
                              >
                                {document.name}
                                <small>{Math.max(1, Math.round(document.size / 1024))} KB · Open or download</small>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                      {request.status === "pending" ? (
                        <div className="admin-actions">
                          <button className="verify-btn" onClick={() => reviewVerificationApplication(request.id, "approved")}>
                            Mark genuine
                          </button>
                          <button className="reject-btn" onClick={() => reviewVerificationApplication(request.id, "rejected")}>
                            Not genuine
                          </button>
                        </div>
                      ) : (
                        <div className="admin-actions">
                          <span className={request.status === "approved" ? "verified-text" : "rejected-text"}>
                            {request.status === "approved" ? "Verified" : "Not verified"}
                          </span>
                        </div>
                      )}
                    </article>
                  ))}
              </div>
            )}
            </>
          ) : filter === "Drive Requests" ? (
            <>
            <div className="verification-review-controls">
              <input type="search" value={driveSearch} onChange={(event) => setDriveSearch(event.target.value)} placeholder="Search colleges, companies, messages..." aria-label="Search drive requests" />
              <select value={driveStatusFilter} onChange={(event) => setDriveStatusFilter(event.target.value)} aria-label="Filter drive requests by status"><option value="All">All statuses</option><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
            </div>
            {filteredDriveRequests.length === 0 ? (
              <div className="admin-empty">
                <h3>{driveRequests.length === 0 ? "No drive requests to review" : "No matching drive requests"}</h3>
                <p>{driveRequests.length === 0 ? "New requests from colleges will appear here." : "Try another search or status."}</p>
              </div>
            ) : (
              <div className="admin-opportunity-list">
                {[...filteredDriveRequests].sort((first, second) => {
                  if (first.adminStatus === "pending" && second.adminStatus !== "pending") return -1;
                  if (second.adminStatus === "pending" && first.adminStatus !== "pending") return 1;
                  return (second.createdAt || "").localeCompare(first.createdAt || "");
                }).slice((currentPage - 1) * pageSize, currentPage * pageSize).map((request) => {
                  const reviewStatus = request.adminStatus || "approved";
                  return (
                    <article className="admin-opportunity-card admin-drive-request-card" key={request.id}>
                      <div className="admin-opportunity-info">
                        <div className="admin-title-row">
                          <h3>{request.college}</h3>
                          <span className={`admin-drive-status admin-drive-${reviewStatus}`}>
                            {reviewStatus === "approved" ? "Sent to company" : reviewStatus}
                          </span>
                        </div>
                        <p className="admin-company">Request for {request.company}</p>
                        <div className="admin-details">
                          <span>Preferred date: {request.date}</span>
                          <span>{request.students} expected students</span>
                          {request.departments?.length > 0 && (
                            <span>Departments: {request.departments.join(", ")}</span>
                          )}
                          {request.message && <span>{request.message}</span>}
                        </div>
                        {reviewStatus === "approved" && (
                          <p className="admin-drive-company-status">
                            Company response: {request.status || "pending"}
                          </p>
                        )}
                      </div>
                      {reviewStatus === "pending" ? (
                        <div className="admin-actions">
                          <button className="verify-btn" onClick={() => reviewDriveRequest(request.id, "approved")}>
                            Approve
                          </button>
                          <button className="reject-btn" onClick={() => reviewDriveRequest(request.id, "rejected")}>
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="admin-actions">
                          <span className={reviewStatus === "approved" ? "verified-text" : "rejected-text"}>
                            {reviewStatus === "approved" ? "Cleared" : "Declined"}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
            </>
          ) : filteredOpportunities.length === 0 ? (

            <div className="admin-empty">
              <h3>No opportunities found</h3>
              <p>
                There are no opportunities in this category.
              </p>
            </div>

          ) : (

            <div className="admin-opportunity-list">

              {filteredOpportunities.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((item) => (

                <div
                  className="admin-opportunity-card"
                  key={item.id}
                >

                  <div className="admin-opportunity-info">

                    <div className="admin-title-row">

                      <h3>{item.title}</h3>

                      <span
                        className={item.type === "Internship" ? "internship-label" : "job-label"}
                      >
                        {item.type}
                      </span>

                    </div>

                    <p className="admin-company">
                      {item.company}
                    </p>

                    <div className="admin-details">

                      <span>📍 {item.location}</span>

                      <span>💼 {item.mode}</span>

                      <span>
                        👥 {item.openings} openings
                      </span>

                      {item.salary && (
                        <span>💰 {item.salary}</span>
                      )}

                      {item.stipend && (
                        <span>Stipend: {item.stipend}</span>
                      )}

                      {item.duration && (
                        <span>⏱ {item.duration}</span>
                      )}
                      {item.expiryDate && (
                        <span>Apply by {item.expiryDate}</span>
                      )}

                    </div>

                    <div className="admin-status">

                      {item.verified ? (

                        <span className="admin-verified">
                          ✓ Verified
                        </span>

                      ) : isOpportunityExpired(item) ? (
                        <span className="admin-rejected">
                          Expired
                        </span>

                      ) : item.status === "closed" ? (
                        <span className="admin-rejected">
                          Closed by company
                        </span>

                      ) : item.status === "rejected" ? (

                        <span className="admin-rejected">
                          ✕ Rejected
                        </span>

                      ) : (

                        <span className="admin-pending">
                          ● Under Review
                        </span>

                      )}

                    </div>

                  </div>

                  <div className="admin-actions">

                    {!item.verified &&
                      item.status !== "rejected" &&
                      item.status !== "closed" &&
                      !isOpportunityExpired(item) && (
                        <>
                          <button
                            className="verify-btn"
                            onClick={() =>
                              verifyOpportunity(item.id)
                            }
                          >
                            ✓ Verify
                          </button>

                          <button
                            className="reject-btn"
                            onClick={() =>
                              rejectOpportunity(item.id)
                            }
                          >
                            Reject
                          </button>
                        </>
                      )}

                    {item.verified && (
                      <span className="verified-text">
                        Verified
                      </span>
                    )}

                    {item.status === "rejected" && (
                      <span className="rejected-text">
                        Rejected
                      </span>
                    )}

                  </div>

                </div>

              ))}

            </div>

          )}

          {activeQueue.length > pageSize && (
            <nav className="admin-pagination" aria-label="Queue pages">
              <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, activeQueue.length)} of {activeQueue.length}</span>
              <div><button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => page - 1)}>Previous</button><span>Page {currentPage} of {pageCount}</span><button type="button" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)}>Next</button></div>
            </nav>
          )}

        </div>

      </main>

    </div>
  );
}

export default AdminDashboard;
