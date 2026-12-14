"use client";

import { useEffect, useState } from "react";
import { Link } from "../next-router-compat";
import { api } from "../api/client.js";
import CollegePortalLayout from "./CollegePortalLayout";

const companyStatuses = [
  ["reviewing", "Reviewing"],
  ["shortlisted", "Shortlisted"],
  ["rejected", "Rejected"],
  ["accepted", "Accepted"]
];

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

export default function OpportunityApplicationsPortal({ accountType }) {
  const isCompany = accountType === "company";
  const [applications, setApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;
    api.getApplications()
      .then((items) => { if (active) setApplications(items); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const updateStatus = async (application, status) => {
    setError("");
    setFeedback("");
    setSavingId(application.id);
    try {
      const updated = await api.updateApplicationStatus(application.id, status);
      setApplications((current) => current.map((item) =>
        item.id === application.id ? { ...item, ...updated } : item
      ));
      setFeedback("Application status updated.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingId(null);
    }
  };

  const applicationContent = (
    <section className={`applications-portal${isCompany ? "" : " college-applications-portal"}`} id={isCompany ? "applications" : "main-content"}>
      <header className="applications-portal-heading">
        <div>
          <p className="applications-eyebrow">RECRUITMENT</p>
          {isCompany ? <h1>Applications received</h1> : <h2>Submitted applications</h2>}
          <p>{isCompany
            ? "Review candidates from colleges and update their application status."
            : "Track the progress of students submitted by your college."}</p>
        </div>
        <span className="applications-count">{applications.length} {applications.length === 1 ? "application" : "applications"}</span>
      </header>

      {error && <p className="applications-message error" role="alert">{error}</p>}
      {feedback && <p className="applications-message" role="status">{feedback}</p>}
      {isLoading ? <p>Loading applications…</p> : applications.length === 0 ? (
        <div className="applications-empty">
          <h2>No applications yet</h2>
          <p>{isCompany
            ? "Applications for your opportunities will appear here."
            : "When your college applies for a student, their progress will appear here."}</p>
        </div>
      ) : (
        <div className="applications-list">
          {applications.map((application) => (
            <article className="application-card" key={application.id}>
              <div className="application-card-topline">
                <span className={`application-status status-${application.status}`}>{application.status.replaceAll("_", " ")}</span>
                <time dateTime={application.appliedAt}>Applied {formatDate(application.appliedAt)}</time>
              </div>
              <h2>{application.studentName}</h2>
              <p className="application-role">{application.opportunityTitle} · {application.opportunityType}</p>
              <dl className="application-details">
                <div><dt>College</dt><dd>{application.collegeName}</dd></div>
                <div><dt>Program</dt><dd>{application.programName} · Class of {application.graduationYear}</dd></div>
              </dl>
              {application.technicalSkills?.length > 0 && (
                <div className="application-skills" aria-label="Student skills">
                  {application.technicalSkills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              )}
              {isCompany && (
                <label className="application-status-control">
                  Update status
                  <select
                    value={application.status}
                    disabled={savingId === application.id}
                    onChange={(event) => updateStatus(application, event.target.value)}
                  >
                    <option value="submitted">Submitted</option>
                    {companyStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );

  if (!isCompany) {
    return (
      <CollegePortalLayout
        title="Application tracking"
        contentClassName="college-applications-main"
      >
        {applicationContent}
      </CollegePortalLayout>
    );
  }

  return (
    <main id="main-content">
      <nav className="applications-topbar" aria-label="Application navigation">
        <Link className="applications-brand" to="/">Campus<span>XCompany</span></Link>
        <Link className="applications-back-link" to="/company">Back to dashboard</Link>
      </nav>
      {applicationContent}
    </main>
  );
}
