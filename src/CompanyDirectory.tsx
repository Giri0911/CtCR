 "use client";

import { useEffect, useState } from "react";
import {
  defaultOpportunities,
  hydrateOpportunities,
  isOpportunityActive,
  isInternshipOpportunity
} from "./Data/opportunities.js";
import { loadDriveRequests, saveDriveRequests } from "./Data/driveRequests.js";
import { saveOrganizationReports } from "./Data/organizationReports.js";
import { api } from "./api/client.js";
import CollegePortalLayout from "./components/CollegePortalLayout";

const today = new Date();
today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
const MIN_DRIVE_DATE = today.toISOString().slice(0, 10);

function loadCollegeReporter() {
  try {
    const profile = JSON.parse(localStorage.getItem("collegeProfile") || "{}");
    return typeof profile.name === "string" ? profile.name.trim() : "";
  } catch {
    return "";
  }
}

function CompanyDirectory() {

  const companies = [
    {
      id: 1,
      name: "TechNova Technologies",
      industry: "Software & Technology",
      location: "Guntur",
      distance: "4.2 km",
      verified: true,
      description:
        "Software company providing web, mobile and cloud solutions."
    },
    {
      id: 2,
      name: "CloudSoft Solutions",
      industry: "Software",
      location: "Vijayawada",
      distance: "32 km",
      verified: true,
      description:
        "Technology company working on cloud and enterprise applications."
    },
    {
      id: 3,
      name: "DataVision Analytics",
      industry: "Data & Analytics",
      location: "Guntur",
      distance: "7.8 km",
      verified: true,
      description:
        "Data analytics company helping businesses make data-driven decisions."
    },
    {
      id: 4,
      name: "DigitalEdge Systems",
      industry: "IT Services",
      location: "Amaravati",
      distance: "25 km",
      verified: false,
      description:
        "IT services company providing digital transformation solutions."
    },
    {
      id: 5,
      name: "Innovate Labs",
      industry: "Software",
      location: "Guntur",
      distance: "9.5 km",
      verified: true,
      description:
        "Product development company focused on modern software solutions."
    },
    {
      id: 6,
      name: "NextGen Technologies",
      industry: "Technology",
      location: "Vijayawada",
      distance: "38 km",
      verified: true,
      description:
        "Technology company working with AI, cloud and web technologies."
    }
  ];

  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("All Locations");
  const [industry, setIndustry] = useState("All Industries");
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [comparisonCompanyIds, setComparisonCompanyIds] = useState([]);
  const [showCompanyComparison, setShowCompanyComparison] = useState(false);
  const [comparisonFeedback, setComparisonFeedback] = useState("");
  const [organizationReports, setOrganizationReports] = useState([]);
  const [opportunities, setOpportunities] = useState(defaultOpportunities);
  const [driveRequests, setDriveRequests] = useState([]);
  const [companyReviews, setCompanyReviews] = useState([]);
  const [reviewsLoadError, setReviewsLoadError] = useState("");
  const reporterName = loadCollegeReporter();
  useEffect(() => {
    let current = true;
    const refreshDirectoryData = async () => {
      try {
        const [nextOpportunities, reviewData] = await Promise.all([
          hydrateOpportunities(),
          api.getOrganizationReviewData()
        ]);
        if (!current) return;
        setOrganizationReports(reviewData.organizationReports);
        setOpportunities(nextOpportunities);
        setDriveRequests(reviewData.driveRequests);
      } catch (error) {
        console.error("Unable to hydrate directory data.", error);
      }
    };
    void refreshDirectoryData();
    const timer = window.setInterval(refreshDirectoryData, 30_000);
    return () => { current = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    api.getCompanyReviews()
      .then(setCompanyReviews)
      .catch((error) => {
        console.error("Unable to load company reviews.", error);
        setReviewsLoadError(error.message);
      });
  }, []);
  const [reportFeedback, setReportFeedback] = useState("");
  const [reportingCompanyId, setReportingCompanyId] = useState(null);
  const [driveRequestCompanyId, setDriveRequestCompanyId] = useState(null);
  const [driveRequestFeedback, setDriveRequestFeedback] = useState("");
  const [reviewTarget, setReviewTarget] = useState("");
  const [reviewFeedback, setReviewFeedback] = useState("");
  const getCompanyRatingSummary = (companyName) => {
    const reviews = companyReviews.filter((review) => review.company === companyName);
    if (reviews.length === 0) return null;
    const average = reviews.reduce((total, review) => total + Number(review.rating), 0) / reviews.length;
    return { average, count: reviews.length };
  };
  const selectedCompanyReviews = selectedCompany
    ? companyReviews.filter((review) => review.company === selectedCompany.name)
    : [];
  const selectedCompanyRatingSummary = selectedCompany
    ? getCompanyRatingSummary(selectedCompany.name)
    : null;
  const eligibleDriveRequests = selectedCompany
    ? driveRequests.filter((request) =>
        request.company === selectedCompany.name &&
        request.college === reporterName &&
        request.status === "accepted" &&
        (request.adminStatus || "approved") === "approved" &&
        request.date &&
        request.date <= MIN_DRIVE_DATE
      )
    : [];

  const submitDriveReview = async (event) => {
    event.preventDefault();
    if (!reviewTarget) return;
    const formData = new FormData(event.currentTarget);
    try {
      const review = await api.submitDriveReview(reviewTarget, {
        rating: Number(formData.get("rating")),
        feedback: String(formData.get("feedback") || "").trim()
      });
      setCompanyReviews((current) => [review, ...current]);
      setReviewTarget("");
      setReviewFeedback("Your verified collaboration review has been submitted.");
    } catch (error) {
      setReviewFeedback(error.message);
    }
  };

  const hasPendingReport = (companyName) => organizationReports.some((report) =>
    report.organizationName === companyName &&
    report.reportedBy === (reporterName || "College representative") &&
    report.status === "pending"
  );
  const getActiveVerifiedOpportunities = (companyName) => opportunities.filter(
    (item) =>
      item.company === companyName &&
      item.verified &&
      isOpportunityActive(item)
  );
  const selectedOpportunities = selectedCompany
    ? getActiveVerifiedOpportunities(selectedCompany.name)
    : [];
  const selectedComparisonCompanies = comparisonCompanyIds
    .map((companyId) => companies.find((company) => company.id === companyId))
    .filter(Boolean);

  const toggleCompanyComparison = (companyId) => {
    setComparisonFeedback("");
    if (comparisonCompanyIds.includes(companyId)) {
      const nextCompanyIds = comparisonCompanyIds.filter((id) => id !== companyId);
      setComparisonCompanyIds(nextCompanyIds);
      if (nextCompanyIds.length < 2) setShowCompanyComparison(false);
      return;
    }
    if (comparisonCompanyIds.length >= 3) {
      setComparisonFeedback("Compare up to three companies at a time.");
      return;
    }
    setComparisonCompanyIds([...comparisonCompanyIds, companyId]);
  };

  const filteredCompanies = companies.filter((company) => {

    const matchesSearch =
      company.name.toLowerCase().includes(search.toLowerCase()) ||
      company.industry.toLowerCase().includes(search.toLowerCase());

    const matchesLocation =
      location === "All Locations" ||
      company.location === location;

    const matchesIndustry =
      industry === "All Industries" ||
      company.industry === industry;

    return (
      matchesSearch &&
      matchesLocation &&
      matchesIndustry
    );
  });

  const submitOrganizationReport = (event) => {
    event.preventDefault();
    if (!selectedCompany) return;
    const formData = new FormData(event.currentTarget);
    const report = {
      id: Date.now(),
      organizationName: selectedCompany.name,
      organizationLocation: selectedCompany.location,
      reportedBy: reporterName || "College representative",
      reason: String(formData.get("reason") || ""),
      details: String(formData.get("details") || "").trim(),
      status: "pending",
      reportedAt: new Date().toISOString()
    };
    const updatedReports = [...organizationReports, report];
    saveOrganizationReports(updatedReports);
    setOrganizationReports(updatedReports);
    setReportingCompanyId(null);
    setReportFeedback("Your report has been sent to the CampusXCompany review team.");
  };

  const submitDriveRequest = (event) => {
    event.preventDefault();
    if (!selectedCompany) return;
    const formData = new FormData(event.currentTarget);
    const request = {
      id: Date.now(),
      company: selectedCompany.name,
      college: String(formData.get("collegeName") || "").trim(),
      date: String(formData.get("driveDate") || ""),
      students: Number(formData.get("students")),
      message: String(formData.get("message") || "").trim(),
      adminStatus: "pending",
      status: "pending",
      createdAt: new Date().toISOString()
    };
    const updatedRequests = [...loadDriveRequests(), request];
    saveDriveRequests(updatedRequests);
    setDriveRequests(updatedRequests);
    setDriveRequestCompanyId(null);
    setDriveRequestFeedback(`Drive request sent for ${selectedCompany.name}. It will be forwarded after admin review.`);
  };

  return (
    <CollegePortalLayout
      title="Discover companies"
      description="Find employers, explore opportunities, and request campus recruitment drives."
      notifications={driveRequests
        .filter((request) => !reporterName || request.college === reporterName)
        .map((request) => ({
          id: `drive-${request.id}`,
          title: request.adminStatus === "rejected"
            ? "Drive request rejected by admin"
            : request.adminStatus === "pending"
              ? "Drive request awaiting admin review"
              : request.status === "accepted"
                ? "Drive request accepted"
                : request.status === "rejected"
                  ? "Drive request declined"
                  : "Drive request sent",
          message: `${request.company} · ${request.date}`,
          tone: request.adminStatus === "rejected" || request.status === "rejected" ? "warning" : "info",
          to: "/college#drive-requests"
        }))}
      contentClassName="college-directory-main"
    >
      <div className="directory-page college-directory-content">
        <div className="directory-location">
          📍 <strong>Guntur</strong>
          <span>Your college location</span>
        </div>

      {/* Search */}

      <div className="directory-search">

        <div className="directory-search-box">

          🔍

          <input
            type="text"
            placeholder="Search companies or industries..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

        </div>

        <select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        >
          <option>All Locations</option>
          <option>Guntur</option>
          <option>Vijayawada</option>
          <option>Amaravati</option>
        </select>

        <select
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
        >
          <option>All Industries</option>
          <option>Software & Technology</option>
          <option>Software</option>
          <option>Data & Analytics</option>
          <option>IT Services</option>
          <option>Technology</option>
        </select>

      </div>

      {/* Results */}

      <div className="directory-result-heading">

        <div>
          <h2>
            Companies Near Your College
          </h2>

          <p>
            {filteredCompanies.length} companies found
          </p>
        </div>

        <span className="directory-info">
          Companies are sorted by relevance
        </span>

      </div>

      <section className="company-comparison-controls" aria-label="Company comparison">
        <p>Select 2 or 3 companies to compare verification, location, industries, and active listings.</p>
        <div>
          <span>{selectedComparisonCompanies.length} of 3 selected</span>
          <button
            type="button"
            onClick={() => setShowCompanyComparison((current) => !current)}
            disabled={selectedComparisonCompanies.length < 2}
          >
            {showCompanyComparison ? "Hide comparison" : "Compare selected"}
          </button>
          <button
            type="button"
            onClick={() => {
              setComparisonCompanyIds([]);
              setShowCompanyComparison(false);
              setComparisonFeedback("");
            }}
            disabled={selectedComparisonCompanies.length === 0}
          >
            Clear
          </button>
        </div>
        {comparisonFeedback && <span className="company-comparison-feedback" role="status">{comparisonFeedback}</span>}
      </section>

      {showCompanyComparison && selectedComparisonCompanies.length >= 2 && (
        <section className="company-comparison-panel" aria-labelledby="company-comparison-title">
          <h2 id="company-comparison-title">Company comparison</h2>
          <div className="company-comparison-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Compare</th>
                  {selectedComparisonCompanies.map((company) => (
                    <th scope="col" key={company.id}>{company.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Industry</th>
                  {selectedComparisonCompanies.map((company) => <td key={company.id}>{company.industry}</td>)}
                </tr>
                <tr>
                  <th scope="row">Location</th>
                  {selectedComparisonCompanies.map((company) => (
                    <td key={company.id}>{company.location} · {company.distance}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Verification</th>
                  {selectedComparisonCompanies.map((company) => (
                    <td key={company.id}>
                      <span className={company.verified ? "directory-verified" : "directory-pending"}>
                        {company.verified ? "Verified" : "Under review"}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">College reviews</th>
                  {selectedComparisonCompanies.map((company) => {
                    const summary = getCompanyRatingSummary(company.name);
                    return (
                      <td key={company.id}>
                        {summary ? `${summary.average.toFixed(1)} / 5 · ${summary.count} reviews` : "No verified reviews"}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">Jobs &amp; flexible listings</th>
                  {selectedComparisonCompanies.map((company) => (
                    <td key={company.id}>
                      {getActiveVerifiedOpportunities(company.name)
                        .filter((item) => !isInternshipOpportunity(item.type))
                        .length}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Active internships</th>
                  {selectedComparisonCompanies.map((company) => (
                    <td key={company.id}>
                      {getActiveVerifiedOpportunities(company.name)
                        .filter((item) => item.type === "Internship")
                        .length}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Available opportunities</th>
                  {selectedComparisonCompanies.map((company) => {
                    const activeListings = getActiveVerifiedOpportunities(company.name);
                    return (
                      <td key={company.id}>
                        {activeListings.length > 0 ? (
                          <ul>
                            {activeListings.map((item) => (
                              <li key={item.id}>{item.type}: {item.title}</li>
                            ))}
                          </ul>
                        ) : "No active verified listings"}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Company Cards */}

      {filteredCompanies.length > 0 ? (

        <div className="directory-grid">

          {filteredCompanies.map((company) => (

            <div
              className="directory-card"
              key={company.id}
            >

              <div className="directory-card-top">

                <div className="directory-company-logo">
                  {company.name.charAt(0)}
                </div>

                {company.verified ? (

                  <span className="directory-verified">
                    ✓ Verified
                  </span>

                ) : (

                  <span className="directory-pending">
                    Under Review
                  </span>

                )}

              </div>

              <h3>
                {company.name}
              </h3>

              <p className="directory-industry">
                {company.industry}
              </p>

              <p className="directory-description">
                {company.description}
              </p>

              {(() => {
                const summary = getCompanyRatingSummary(company.name);
                return (
                  <p className="company-rating-summary">
                    {summary
                      ? `★ ${summary.average.toFixed(1)} / 5 · ${summary.count} verified ${summary.count === 1 ? "review" : "reviews"}`
                      : "No verified collaboration reviews yet"}
                  </p>
                );
              })()}

              <div className="directory-location-row">

                <span>
                  📍 {company.location}
                </span>

                <span>
                  {company.distance}
                </span>

              </div>

              <div className="directory-opportunities">

                <div>
                  <strong>
                    {getActiveVerifiedOpportunities(company.name).filter((item) => !isInternshipOpportunity(item.type)).length}
                  </strong>
                  <span>Jobs &amp; flexible</span>
                </div>

                <div>
                  <strong>
                    {getActiveVerifiedOpportunities(company.name).filter((item) => item.type === "Internship").length}
                  </strong>
                  <span>Internships</span>
                </div>

              </div>

              <div className="directory-card-actions">
                <button
                  className="directory-compare-button"
                  type="button"
                  aria-pressed={comparisonCompanyIds.includes(company.id)}
                  onClick={() => toggleCompanyComparison(company.id)}
                >
                  {comparisonCompanyIds.includes(company.id) ? "Selected to compare" : "Compare"}
                </button>
                <button
                  className="view-company-btn"
                  type="button"
                  onClick={() => {
                    setReportFeedback("");
                    setReportingCompanyId(null);
                    setDriveRequestFeedback("");
                    setDriveRequestCompanyId(null);
                    setReviewTarget("");
                    setReviewFeedback("");
                    setSelectedCompany(company);
                  }}
                >
                  View Company
                </button>
                <button
                  className="request-drive-button"
                  type="button"
                  onClick={() => {
                    setReportFeedback("");
                    setReportingCompanyId(null);
                    setDriveRequestFeedback("");
                    setDriveRequestCompanyId(company.id);
                    setReviewTarget("");
                    setReviewFeedback("");
                    setSelectedCompany(company);
                  }}
                >
                  Request Drive
                </button>
              </div>

            </div>

          ))}

        </div>

      ) : (

        <div className="directory-no-results">

          <h3>No companies found</h3>

          <p>
            Try changing your search or filters.
          </p>

        </div>

      )}

      {/* Company Details Modal */}

      {selectedCompany && (

        <div
          className="company-modal-overlay"
          onClick={() => {
            setSelectedCompany(null);
            setReportingCompanyId(null);
            setDriveRequestCompanyId(null);
            setReviewTarget("");
          }}
        >

          <div
            className="company-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              className="modal-close"
              aria-label="Close company details"
              onClick={() => {
                setSelectedCompany(null);
                setReportingCompanyId(null);
                setDriveRequestCompanyId(null);
                setReviewTarget("");
              }}
            >
              ×
            </button>

            <div className="modal-company-header">

              <div className="modal-company-logo">
                {selectedCompany.name.charAt(0)}
              </div>

              <div>

                <div className="modal-title-row">

                  <h2>
                    {selectedCompany.name}
                  </h2>

                  {selectedCompany.verified && (
                    <span className="directory-verified">
                      ✓ Verified
                    </span>
                  )}

                </div>

                <p>
                  {selectedCompany.industry}
                </p>

                <small>
                  📍 {selectedCompany.location}
                </small>

              </div>

            </div>

            <div className="modal-divider" />

            <h3>About the Company</h3>

            <p className="modal-description">
              {selectedCompany.description}
            </p>

            <div className="modal-stats">

              <div>
                <strong>
                  {selectedOpportunities.filter((item) => !isInternshipOpportunity(item.type)).length}
                </strong>
                <span>Jobs &amp; flexible listings</span>
              </div>

              <div>
                <strong>
                  {selectedOpportunities.filter((item) => item.type === "Internship").length}
                </strong>
                <span>Internships</span>
              </div>

              <div>
                <strong>{selectedCompany.distance}</strong>
                <span>Distance</span>
              </div>

            </div>

            <section className="company-reputation" aria-labelledby="company-reputation-title">
              <div className="company-reputation-heading">
                <div>
                  <h3 id="company-reputation-title">Verified collaboration reviews</h3>
                  <p>Only colleges with an accepted, completed campus drive can submit a review.</p>
                </div>
                {selectedCompanyRatingSummary && (
                  <strong>
                    {selectedCompanyRatingSummary.average.toFixed(1)} / 5
                    <span>{selectedCompanyRatingSummary.count} reviews</span>
                  </strong>
                )}
              </div>
              {reviewsLoadError && (
                <p className="company-review-message error" role="alert">
                  Reviews are temporarily unavailable: {reviewsLoadError}
                </p>
              )}
              {selectedCompanyReviews.length > 0 ? (
                <div className="company-review-list">
                  {selectedCompanyReviews.slice(0, 5).map((review) => (
                    <article className="company-review" key={review.driveRequestId}>
                      <div>
                        <strong>{review.college}</strong>
                        <span>{"★".repeat(Number(review.rating))}{"☆".repeat(5 - Number(review.rating))} · {Number(review.rating)} / 5</span>
                      </div>
                      {review.feedback && <p>{review.feedback}</p>}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="company-review-empty">No completed-drive reviews yet.</p>
              )}
              {eligibleDriveRequests.length > 0 && (
                <div className="company-review-eligibility">
                  <h4>Your completed campus drives</h4>
                  {eligibleDriveRequests.map((request) => {
                    const existingReview = selectedCompanyReviews.find(
                      (review) => String(review.driveRequestId) === String(request.id)
                    );
                    return (
                      <div className="company-review-drive" key={request.id}>
                        <span>{request.date} · {request.students} expected students</span>
                        {existingReview ? (
                          <strong>Review submitted</strong>
                        ) : reviewTarget === String(request.id) ? (
                          <form onSubmit={submitDriveReview}>
                            <label>
                              Your rating
                              <select name="rating" defaultValue="" required>
                                <option value="" disabled>Select 1–5</option>
                                <option value="5">5 — Excellent</option>
                                <option value="4">4 — Good</option>
                                <option value="3">3 — Okay</option>
                                <option value="2">2 — Poor</option>
                                <option value="1">1 — Very poor</option>
                              </select>
                            </label>
                            <label>
                              Feedback <span>(optional)</span>
                              <textarea name="feedback" rows={3} maxLength={1000} />
                            </label>
                            <div>
                              <button type="submit">Submit review</button>
                              <button type="button" onClick={() => setReviewTarget("")}>Cancel</button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewFeedback("");
                              setReviewTarget(String(request.id));
                            }}
                          >
                            Leave a review
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {reviewFeedback && <p className="company-review-message" role="status">{reviewFeedback}</p>}
            </section>

            <div className="modal-opportunities">

              <h3>
                Current Opportunities
              </h3>

              {selectedOpportunities.length ? (
                selectedOpportunities.map((item) => (
                  <div className="modal-opportunity" key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <small>
                        {!isInternshipOpportunity(item.type)
                          ? `${item.mode} · ${item.openings} openings`
                          : `${item.duration} · ${item.mode}`}
                      </small>
                    </div>
                    <span className={isInternshipOpportunity(item.type) ? "internship-badge" : "job-badge"}>
                      {item.type}
                    </span>
                  </div>
                ))
              ) : (
                <p>No verified opportunities currently available.</p>
              )}

            </div>

            <section className="directory-drive-request" aria-labelledby="directory-drive-title">
              <h3 id="directory-drive-title">Request a campus drive</h3>
              <p>Invite {selectedCompany.name} to meet students at your college.</p>
              {driveRequestFeedback ? (
                <p className="directory-drive-feedback" role="status">{driveRequestFeedback}</p>
              ) : driveRequestCompanyId === selectedCompany.id ? (
                <form className="directory-drive-form" onSubmit={submitDriveRequest}>
                  <label htmlFor="directory-drive-college">College name</label>
                  <input
                    id="directory-drive-college"
                    name="collegeName"
                    defaultValue={loadCollegeReporter()}
                    placeholder="Enter your college name"
                    required
                  />
                  <label htmlFor="directory-drive-date">Preferred drive date</label>
                  <input
                    id="directory-drive-date"
                    name="driveDate"
                    type="date"
                    min={MIN_DRIVE_DATE}
                    required
                  />
                  <label htmlFor="directory-drive-students">Expected students</label>
                  <input
                    id="directory-drive-students"
                    name="students"
                    type="number"
                    min={1}
                    placeholder="e.g. 120"
                    required
                  />
                  <label htmlFor="directory-drive-message">Message for the company <span>(optional)</span></label>
                  <textarea
                    id="directory-drive-message"
                    name="message"
                    rows={3}
                    maxLength={500}
                    placeholder="Share roles, skills, or other drive details."
                  />
                  <div className="directory-drive-actions">
                    <button type="submit">Send drive request</button>
                    <button type="button" onClick={() => setDriveRequestCompanyId(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <button
                  className="directory-drive-trigger"
                  type="button"
                  onClick={() => setDriveRequestCompanyId(selectedCompany.id)}
                >
                  Request Drive
                </button>
              )}
            </section>

            <section className="organization-report-section" aria-labelledby="organization-report-title">
              <h3 id="organization-report-title">Report this organization</h3>
              <p>If you have concerns about this organization, share them with our review team.</p>
              {reportFeedback ? (
                <p className="organization-report-feedback" role="status">{reportFeedback}</p>
              ) : hasPendingReport(selectedCompany.name) ? (
                <p className="organization-report-feedback" role="status">Your report for this organization is awaiting review.</p>
              ) : reportingCompanyId === selectedCompany.id ? (
                <form className="organization-report-form" onSubmit={submitOrganizationReport}>
                  <label htmlFor="organization-report-reason">Reason for reporting</label>
                  <select id="organization-report-reason" name="reason" defaultValue="" required>
                    <option value="" disabled>Select a reason</option>
                    <option>Misleading or false organization information</option>
                    <option>Unprofessional or inappropriate conduct</option>
                    <option>Suspicious or potentially fraudulent activity</option>
                    <option>Repeatedly unresponsive or poor communication</option>
                    <option>Other concern</option>
                  </select>
                  <label htmlFor="organization-report-details">What happened?</label>
                  <textarea
                    id="organization-report-details"
                    name="details"
                    rows={3}
                    maxLength={1000}
                    placeholder="Describe your concern so the review team can investigate."
                    required
                  />
                  <div className="organization-report-actions">
                    <button type="submit">Submit report</button>
                    <button type="button" onClick={() => setReportingCompanyId(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <button
                  className="organization-report-trigger"
                  type="button"
                  onClick={() => {
                    setReportFeedback("");
                    setReportingCompanyId(selectedCompany.id);
                  }}
                >
                  Report organization
                </button>
              )}
            </section>

          </div>

        </div>

      )}

      </div>
    </CollegePortalLayout>
  );
}

export default CompanyDirectory;
