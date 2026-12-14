 "use client";

import { useEffect, useState } from "react";
import { Link, LogoutLink, useSearchParams } from "../next-router-compat";
import {
  hydrateOpportunities,
  isOpportunityActive,
  isOpportunityExpired,
  isInternshipOpportunity,
  OPPORTUNITY_TYPES
} from "../Data/opportunities.js";
import { saveOpportunityReports } from "../Data/opportunityReports.js";
import { getCollegeProgramNames, matchOpportunityToCollege } from "../Data/recommendations.js";
import { useHydrationReady } from "../hooks/useHydrationReady.js";
import { CollegePortalSidebar } from "../components/CollegePortalLayout";
import NotificationCenter from "../components/NotificationCenter";
import { api } from "../api/client.js";

const SAVED_OPPORTUNITIES_KEY = "savedOpportunities";

function createReportId() {
  return Date.now();
}

function loadReporterProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem("collegeProfile") || "{}");
    return {
      name: typeof profile.name === "string" ? profile.name.trim() : "",
      email: typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "",
      programEnrollments: Array.isArray(profile.programEnrollments) ? profile.programEnrollments : [],
      academicPrograms: typeof profile.academicPrograms === "string" ? profile.academicPrograms : ""
    };
  } catch {
    return { name: "", email: "", programEnrollments: [], academicPrograms: "" };
  }
}

function loadCompanyName() {
  try {
    const profile = JSON.parse(localStorage.getItem("companyProfile") || "{}");
    return typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim()
      : "Company workspace";
  } catch {
    return "Company workspace";
  }
}

function OpportunityProgramFit({ match }) {
  if (!match || match.score <= 0) return null;
  return (
    <div className="opportunity-program-fit">
      <strong>{match.score}% program match</strong>
      <span>
        {match.matchedProgram}
        {match.signals.length > 0 ? ` · ${match.signals.join(", ")}` : ""}
      </span>
    </div>
  );
}

function Opportunities() {
  const [searchParams, setSearchParams] = useSearchParams();
  const returnToCompanyDashboard = searchParams.get("from") === "company";
  const [opportunities, setOpportunities] = useState([]);
  const requestedType = searchParams.get("type");
  const type = OPPORTUNITY_TYPES.includes(requestedType) ? requestedType : "All";
  const savedOnly = !returnToCompanyDashboard && searchParams.get("saved") === "true";
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("All Locations");
  const [workMode, setWorkMode] = useState("All Work Modes");
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [availability, setAvailability] = useState("Active");
  const [sort, setSort] = useState("Newest");
  const [reportingOpportunityId, setReportingOpportunityId] = useState(null);
  const [reportFeedback, setReportFeedback] = useState({});
  const [reports, setReports] = useState([]);
  const [savedOpportunityIds, setSavedOpportunityIds] = useState([]);
  const [accountType, setAccountType] = useState("");
  const [studentPassports, setStudentPassports] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedPassportId, setSelectedPassportId] = useState("");
  const [applicationBusyId, setApplicationBusyId] = useState(null);
  const [applicationFeedback, setApplicationFeedback] = useState({});
  const recommendationsReady = useHydrationReady();
  const collegeReporter = loadReporterProfile();
  useEffect(() => {
    try {
      const token = sessionStorage.getItem("campusxcompany.token");
      const payload = token ? JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) : null;
      setAccountType(payload?.accountType || "");
    } catch {
      setAccountType("");
    }
  }, []);
  useEffect(() => {
    hydrateOpportunities()
      .then(setOpportunities)
      .catch((error) => console.error("Unable to hydrate opportunities data.", error));
    if (accountType === "college") {
      api.getOrganizationReviewData()
        .then((reviewData) => setReports(reviewData.opportunityReports))
        .catch((error) => console.error("Unable to load your report history.", error));
    }
  }, [accountType]);
  useEffect(() => {
    if (!collegeReporter.email) return;
    api.getSavedOpportunities(collegeReporter.email)
      .then((ids) => {
        localStorage.setItem(SAVED_OPPORTUNITIES_KEY, JSON.stringify(ids));
        setSavedOpportunityIds(ids);
      })
      .catch((error) => console.error("Unable to load saved opportunities.", error));
  }, [collegeReporter.email]);
  useEffect(() => {
    if (accountType !== "college") return;
    Promise.all([api.getStudentPassports(), api.getApplications()])
      .then(([passports, nextApplications]) => {
        setStudentPassports(passports);
        setApplications(nextApplications);
        if (passports.length) setSelectedPassportId(String(passports[0].id));
      })
      .catch((error) => console.error("Unable to load application details.", error));
  }, [accountType]);

  const submitStudentApplication = async (opportunity) => {
    if (!selectedPassportId) return;
    setApplicationBusyId(opportunity.id);
    setApplicationFeedback((current) => ({ ...current, [opportunity.id]: "" }));
    try {
      const application = await api.submitApplication({
        opportunityId: String(opportunity.id),
        studentPassportId: Number(selectedPassportId)
      });
      setApplications((current) => [application, ...current]);
      setApplicationFeedback((current) => ({ ...current, [opportunity.id]: `Application submitted for ${application.studentName || "this student"}.` }));
    } catch (error) {
      setApplicationFeedback((current) => ({ ...current, [opportunity.id]: error.message }));
    } finally {
      setApplicationBusyId(null);
    }
  };
  const isReportFromCurrentCollege = (report) => {
    if (collegeReporter.email && report.reporterEmail) {
      return report.reporterEmail.toLowerCase() === collegeReporter.email;
    }
    return report.reportedBy === (collegeReporter.name || "College representative");
  };

  const today = new Date();
  const isExpiringSoon = (item) => {
    if (!item.expiryDate || isOpportunityExpired(item, today)) return false;
    const daysRemaining = Math.ceil(
      (new Date(`${item.expiryDate}T23:59:59`).getTime() - today.getTime()) / 86_400_000
    );
    return daysRemaining <= 7;
  };

  const toggleSavedOpportunity = (opportunityId) => {
    const id = String(opportunityId);
    const nextSavedIds = savedOpportunityIds.includes(id)
      ? savedOpportunityIds.filter((savedId) => savedId !== id)
      : [...savedOpportunityIds, id];
    localStorage.setItem(SAVED_OPPORTUNITIES_KEY, JSON.stringify(nextSavedIds));
    if (collegeReporter.email) {
      api.saveSavedOpportunities(collegeReporter.email, nextSavedIds).catch((error) =>
        console.error("Unable to sync saved opportunities.", error)
      );
    }
    setSavedOpportunityIds(nextSavedIds);
  };

  const updateType = (nextType) => {
    setSearchParams((current) => {
      const nextParams = new URLSearchParams(current);
      if (nextType === "All") nextParams.delete("type");
      else nextParams.set("type", nextType);
      nextParams.delete("saved");
      return nextParams;
    });
  };

  const submitReport = (event, item) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const existingPendingReport = reports.some((report) =>
      String(report.opportunityId) === String(item.id) &&
      report.status === "pending" &&
      isReportFromCurrentCollege(report)
    );
    if (existingPendingReport) {
      setReportingOpportunityId(null);
      setReportFeedback((current) => ({
        ...current,
        [item.id]: "You already have a report for this listing awaiting review."
      }));
      return;
    }
    const report = {
      id: createReportId(),
      opportunityId: item.id,
      title: item.title,
      company: item.company,
      type: item.type,
      reportedBy: collegeReporter.name || "College representative",
      reporterEmail: collegeReporter.email,
      reason: formData.get("reason"),
      details: String(formData.get("details") || "").trim(),
      status: "pending",
      reportedAt: new Date().toISOString()
    };
    const updatedReports = [...reports, report];
    saveOpportunityReports(updatedReports);
    setReports(updatedReports);
    setReportingOpportunityId(null);
    setReportFeedback((current) => ({ ...current, [item.id]: "Thanks. This listing was sent to the review team." }));
  };

  const reportedOpportunityIds = new Set(
    reports
      .filter((report) =>
        report.status === "pending" &&
        isReportFromCurrentCollege(report)
      )
      .map((report) => String(report.opportunityId))
  );
  const hasCollegePrograms =
    recommendationsReady && getCollegeProgramNames(collegeReporter).length > 0;
  const opportunityMatches = new Map(
    opportunities.map((item) => [
      String(item.id),
      matchOpportunityToCollege(item, collegeReporter)
    ])
  );
  const locations = [...new Set(opportunities.map((item) => item.location).filter(Boolean))].sort();
  const workModes = [...new Set(opportunities.map((item) => item.mode).filter(Boolean))].sort();
  const filteredOpportunities = opportunities.filter((item) => {
    const matchesType = type === "All" || item.type === type;
    const matchesLocation = location === "All Locations" || item.location === location;
    const matchesWorkMode = workMode === "All Work Modes" || item.mode === workMode;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      `${item.title} ${item.company} ${item.location} ${item.description || ""} ${item.eligibility || ""} ${(item.skills || []).join(" ")}`.toLowerCase().includes(query);
    const matchesVerification =
      isOpportunityActive(item, today) && (!verifiedOnly || item.verified);
    const matchesSaved = !savedOnly || savedOpportunityIds.includes(String(item.id));
    const matchesAvailability =
      availability === "Expiring soon" ? isExpiringSoon(item) : !isOpportunityExpired(item, today);

    return matchesType && matchesLocation && matchesWorkMode && matchesSearch && matchesVerification && matchesSaved && matchesAvailability;
  }).sort((first, second) => {
    if (sort === "Best match") {
      const scoreDifference =
        (opportunityMatches.get(String(second.id))?.score || 0) -
        (opportunityMatches.get(String(first.id))?.score || 0);
      if (scoreDifference !== 0) return scoreDifference;
    }
    if (sort === "Closing soon") {
      return (first.expiryDate || "9999-12-31").localeCompare(second.expiryDate || "9999-12-31");
    }
    return Number(second.id) - Number(first.id);
  });
  const savedOpportunityCount = opportunities.filter((item) =>
    savedOpportunityIds.includes(String(item.id))
  ).length;
  const opportunityTabCount = (tabType) => opportunities.filter((item) =>
    (tabType === "All" || item.type === tabType) &&
    isOpportunityActive(item, today) &&
    (!verifiedOnly || item.verified)
  ).length;
  const companyDisplayName = returnToCompanyDashboard ? loadCompanyName() : "";
  const collegeDisplayName = collegeReporter.name || "College Admin";

  return (
    <div className={returnToCompanyDashboard ? "company-dashboard company-opportunities-workspace" : "college-dashboard"}>
      {returnToCompanyDashboard && (
        <aside className="company-sidebar">
          <div className="company-dashboard-logo">
            Campus<span>XCompany</span>
          </div>
          <nav className="company-sidebar-nav" aria-label="Company navigation">
            <p className="company-menu-title">MAIN MENU</p>
            <Link to="/company">Dashboard</Link>
            <Link to="/company#job-vacancies">Job Vacancies</Link>
            <Link to="/company#internships">Internships</Link>
            <Link to="/company#drive-requests">Drive Requests</Link>
            <p className="company-menu-title">LATEST FEATURES</p>
            <Link to="/company#student-passports">Student Talent</Link>
            <Link to="/company#student-internships">Internships</Link>
            <Link to="/company#industry-mentorship">Mentorship</Link>
            <Link to="/company#industry-events">Events & Workshops</Link>
            <Link to="/verify-certificate">Verify Certificate</Link>
            <p className="company-menu-title">ACCOUNT</p>
            <Link to="/company#company-profile">Company Profile</Link>
            <Link to="/account">Account security</Link>
            <LogoutLink>Logout</LogoutLink>
          </nav>
        </aside>
      )}
      {!returnToCompanyDashboard && <CollegePortalSidebar />}

      <main className={returnToCompanyDashboard ? "company-dashboard-main company-opportunities-main" : "dashboard-main college-page-main college-opportunities-main"}>
      <header className={returnToCompanyDashboard ? "company-header" : "dashboard-header college-page-header"}>
        <div>
          <p className={returnToCompanyDashboard ? undefined : "welcome-text"}>
            {returnToCompanyDashboard ? "EMPLOYER WORKSPACE" : "COLLEGE PLACEMENT PORTAL"}
          </p>
          <h1>{returnToCompanyDashboard ? "Browse opportunities" : "Opportunities"}</h1>
          <p>
            {returnToCompanyDashboard
              ? "Explore active jobs, internships, part-time roles, and freelance projects."
              : "Explore jobs, internships, part-time roles, freelance projects, and saved listings."}
          </p>
        </div>
        <NotificationCenter notifications={[]} scope={returnToCompanyDashboard ? "company" : "college"} />
        {returnToCompanyDashboard ? (
          <div className="company-user">
            <div className="company-avatar">{companyDisplayName.charAt(0).toUpperCase()}</div>
            <div><strong>{companyDisplayName}</strong><small>Company account</small></div>
          </div>
        ) : (
          <div className="college-user">
            <div className="college-avatar">{collegeDisplayName.charAt(0).toUpperCase()}</div>
            <div><strong>{collegeDisplayName}</strong><small>Placement Officer</small></div>
          </div>
        )}
      </header>

      {!returnToCompanyDashboard && (
        <nav className="college-opportunity-tabs" aria-label="Opportunity categories">
          <Link
            className={!savedOnly && type === "All" ? "active" : ""}
            aria-current={!savedOnly && type === "All" ? "page" : undefined}
            to="/opportunities"
          >
            All opportunities <span>{opportunityTabCount("All")}</span>
          </Link>
          <Link
            className={!savedOnly && type === "Job" ? "active" : ""}
            aria-current={!savedOnly && type === "Job" ? "page" : undefined}
            to="/opportunities?type=Job"
          >
            Job vacancies <span>{opportunityTabCount("Job")}</span>
          </Link>
          <Link
            className={!savedOnly && type === "Internship" ? "active" : ""}
            aria-current={!savedOnly && type === "Internship" ? "page" : undefined}
            to="/opportunities?type=Internship"
          >
            Internships <span>{opportunityTabCount("Internship")}</span>
          </Link>
          <Link
            className={!savedOnly && type === "Part-Time" ? "active" : ""}
            aria-current={!savedOnly && type === "Part-Time" ? "page" : undefined}
            to="/opportunities?type=Part-Time"
          >
            Part-time <span>{opportunityTabCount("Part-Time")}</span>
          </Link>
          <Link
            className={!savedOnly && type === "Freelance" ? "active" : ""}
            aria-current={!savedOnly && type === "Freelance" ? "page" : undefined}
            to="/opportunities?type=Freelance"
          >
            Freelance <span>{opportunityTabCount("Freelance")}</span>
          </Link>
          <Link
            className={savedOnly ? "active" : ""}
            aria-current={savedOnly ? "page" : undefined}
            to="/opportunities?saved=true"
          >
            Saved <span>{savedOpportunityCount}</span>
          </Link>
        </nav>
      )}

      <section className="opportunities-filters" aria-label="Filter opportunities">
        <input
          type="search"
          placeholder="Search roles or companies"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {returnToCompanyDashboard && (
          <select value={type} onChange={(event) => updateType(event.target.value)}>
            <option value="All">All types</option>
            {OPPORTUNITY_TYPES.map((opportunityType) => (
              <option key={opportunityType} value={opportunityType}>{opportunityType}</option>
            ))}
          </select>
        )}
        <select value={location} onChange={(event) => setLocation(event.target.value)}>
          <option>All Locations</option>
          {locations.map((itemLocation) => (
            <option key={itemLocation}>{itemLocation}</option>
          ))}
        </select>
        <select value={workMode} onChange={(event) => setWorkMode(event.target.value)} aria-label="Filter by work mode">
          <option>All Work Modes</option>
          {workModes.map((mode) => <option key={mode}>{mode}</option>)}
        </select>
        <select value={availability} onChange={(event) => setAvailability(event.target.value)} aria-label="Filter by deadline">
          <option>Active</option>
          <option>Expiring soon</option>
        </select>
        <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort opportunities">
          <option>Newest</option>
          <option>Closing soon</option>
          {!returnToCompanyDashboard && hasCollegePrograms && <option>Best match</option>}
        </select>
        <label>
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(event) => setVerifiedOnly(event.target.checked)}
          />
          Verified only
        </label>
      </section>

      {!returnToCompanyDashboard && (
        <aside className="program-match-note">
          {hasCollegePrograms ? (
            <>
              <strong>Course-based recommendations</strong>
              <span>Scores compare your saved programs with role titles, skills, eligibility, and descriptions. They are advisory keyword matches, not AI decisions.</span>
            </>
          ) : (
            <>
              <strong>Get program-fit recommendations</strong>
              <span>Add your courses in the <Link to="/college#college-profile">college profile</Link> to see match scores and sort by best fit.</span>
            </>
          )}
        </aside>
      )}

      <p className="opportunities-count">{filteredOpportunities.length} opportunities</p>
      {savedOpportunityIds.length > 0 && (
        <button
          className="clear-saved-opportunities"
          type="button"
          onClick={() => {
            localStorage.setItem(SAVED_OPPORTUNITIES_KEY, "[]");
            setSavedOpportunityIds([]);
          }}
        >
          Clear saved opportunities
        </button>
      )}

      {filteredOpportunities.length ? (
        <section className="opportunities-grid" aria-label="Available opportunities">
          {filteredOpportunities.map((item) => (
            <article className="opportunity-card" key={item.id}>
              <OpportunityProgramFit
                match={!returnToCompanyDashboard && hasCollegePrograms
                  ? opportunityMatches.get(String(item.id))
                  : null}
              />
              <div className="opportunity-card-heading">
                <span className={isInternshipOpportunity(item.type) ? "internship-label" : "job-label"}>
                  {item.type}
                </span>
                {item.verified && <span className="verified-badge">Verified</span>}
                <button
                  className={`save-opportunity-button${savedOpportunityIds.includes(String(item.id)) ? " is-saved" : ""}`}
                  type="button"
                  aria-label={`${savedOpportunityIds.includes(String(item.id)) ? "Remove saved" : "Save"} ${item.title}`}
                  aria-pressed={savedOpportunityIds.includes(String(item.id))}
                  onClick={() => toggleSavedOpportunity(item.id)}
                >
                  {savedOpportunityIds.includes(String(item.id)) ? "★" : "☆"}
                </button>
              </div>
              <h2>{item.title}</h2>
              <p className="opportunity-company">{item.company}</p>
              <dl>
                <div><dt>Location</dt><dd>{item.location}</dd></div>
                <div><dt>Work mode</dt><dd>{item.mode}</dd></div>
                <div>
                  <dt>{isInternshipOpportunity(item.type) ? "Duration" : "Openings"}</dt>
                  <dd>{isInternshipOpportunity(item.type) ? item.duration : item.openings}</dd>
                </div>
                {item.salary && (
                  <div>
                    <dt>{item.type === "Freelance" ? "Project rate" : item.type === "Part-Time" ? "Hourly / part-time pay" : "Salary"}</dt>
                    <dd>{item.salary}</dd>
                  </div>
                )}
                {item.stipend && <div><dt>Stipend</dt><dd>{item.stipend}</dd></div>}
                {item.expiryDate && <div><dt>Apply by</dt><dd>{item.expiryDate}</dd></div>}
              </dl>
              {item.description && <p className="opportunity-description">{item.description}</p>}
              {item.eligibility && <p className="opportunity-eligibility"><strong>Eligibility:</strong> {item.eligibility}</p>}
              {item.skills?.length > 0 && (
                <div className="opportunity-skills" aria-label="Required skills">
                  {item.skills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              )}
              {!item.verified && <p className="opportunity-review-status">Under review</p>}
              {!returnToCompanyDashboard && accountType === "college" && (
                <div className="opportunity-apply-actions">
                  {studentPassports.length ? (
                    <>
                      <label htmlFor={`apply-student-${item.id}`}>Apply for student</label>
                      <div className="opportunity-apply-controls">
                        <select
                          id={`apply-student-${item.id}`}
                          value={selectedPassportId}
                          onChange={(event) => setSelectedPassportId(event.target.value)}
                        >
                          {studentPassports.map((passport) => <option key={passport.id} value={passport.id}>{passport.studentName} · {passport.programName}</option>)}
                        </select>
                        {applications.some((application) =>
                          String(application.opportunityId) === String(item.id) &&
                          String(application.studentPassportId) === selectedPassportId
                        ) ? (
                          <span className="application-status status-submitted">Applied</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!item.verified || !isOpportunityActive(item, today) || applicationBusyId === item.id}
                            onClick={() => submitStudentApplication(item)}
                          >
                            {applicationBusyId === item.id ? "Submitting…" : "Submit application"}
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p>Add a student passport before applying. <Link to="/college#student-passports">Manage passports</Link></p>
                  )}
                  {applicationFeedback[item.id] && <p className="opportunity-apply-feedback" role="status">{applicationFeedback[item.id]}</p>}
                </div>
              )}
              <div className="opportunity-report-actions">
                {reportFeedback[item.id] ? (
                  <p className="opportunity-report-feedback" role="status">
                    {reportFeedback[item.id]}
                    {!returnToCompanyDashboard && <> <Link to="/college#listing-reports">Track report</Link></>}
                  </p>
                ) : reportedOpportunityIds.has(String(item.id)) ? (
                  <p className="opportunity-report-feedback">
                    Report awaiting review · <Link to="/college#listing-reports">Track report</Link>
                  </p>
                ) : (
                  <button
                    type="button"
                    className="report-opportunity-button"
                    onClick={() => setReportingOpportunityId(reportingOpportunityId === item.id ? null : item.id)}
                  >
                    Report listing
                  </button>
                )}
              </div>
              {reportingOpportunityId === item.id && (
                <form className="opportunity-report-form" onSubmit={(event) => submitReport(event, item)}>
                  <label htmlFor={`report-reason-${item.id}`}>Why are you reporting this listing?</label>
                  <select id={`report-reason-${item.id}`} name="reason" required defaultValue="">
                    <option value="" disabled>Select a reason</option>
                    <option>Misleading or inaccurate information</option>
                    <option>Expired or already filled</option>
                    <option>Suspicious company or scam</option>
                    <option>Duplicate listing</option>
                    <option>Other</option>
                  </select>
                  <textarea name="details" rows={2} maxLength={500} placeholder="Add helpful context (optional)" />
                  <div>
                    <button type="submit">Send report</button>
                    <button type="button" onClick={() => setReportingOpportunityId(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </section>
      ) : (
        <div className="opportunities-empty">
          <h2>
            {savedOnly
              ? "No saved opportunities yet"
              : type === "All"
                ? "No matching opportunities"
                : `No matching ${type.toLowerCase()} opportunities`}
          </h2>
          <p>
            {savedOnly
              ? "Save an opportunity with the star button and it will appear here."
              : "Try changing your search or filters. Active listings awaiting review may require turning off “Verified only” to include them."}
          </p>
          {savedOnly && <Link className="browse-opportunities-link" to="/opportunities">Browse all opportunities</Link>}
        </div>
      )}
      </main>
    </div>
  );
}

export default Opportunities;
