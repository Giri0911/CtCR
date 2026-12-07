"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

function RecruitmentAnalyticsDashboard({ accountType }) {
  const [analytics, setAnalytics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const isCollege = accountType === "college";

  useEffect(() => {
    let current = true;
    api.getRecruitmentAnalytics()
      .then((result) => {
        if (current) {
          setAnalytics(result);
          setError("");
        }
      })
      .catch((loadError) => {
        if (current) setError(loadError.message);
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });
    return () => { current = false; };
  }, []);

  const selectionRate = analytics?.candidateCount
    ? Math.round((analytics.selectedCount / analytics.candidateCount) * 100)
    : 0;

  return (
    <section className="recruitment-analytics" id="recruitment-analytics">
      <div className="recruitment-analytics-heading">
        <div>
          <p>PLACEMENT INTELLIGENCE</p>
          <h2>Recruitment analytics</h2>
          <span>{isCollege
            ? "Monitor campus drive participation, placements, departments, and company engagement."
            : "Measure campus drive participation, internship engagement, and placement outcomes."}</span>
        </div>
      </div>
      {error && <p className="recruitment-analytics-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="recruitment-analytics-empty">Loading recruitment analytics...</p>
      ) : analytics ? (
        <>
          <div className="recruitment-analytics-kpis">
            <article>
              <span>Accepted drives</span>
              <strong>{analytics.acceptedDrives}</strong>
              <small>{analytics.expectedStudents} expected participants</small>
            </article>
            <article>
              <span>Recruitment candidates</span>
              <strong>{analytics.candidateCount}</strong>
              <small>{analytics.completedRounds} completed rounds</small>
            </article>
            <article>
              <span>Selected candidates</span>
              <strong>{analytics.selectedCount}</strong>
              <small>{selectionRate}% selection rate</small>
            </article>
            <article>
              <span>Internships</span>
              <strong>{analytics.internships}</strong>
              <small>{analytics.completedInternships} completed</small>
            </article>
          </div>
          <div className="recruitment-analytics-grid">
            <article>
              <h3>Department-wise participation</h3>
              {analytics.departments.length === 0 ? (
                <p className="recruitment-analytics-empty">No department data reported yet.</p>
              ) : (
                <div className="recruitment-analytics-bars">
                  {analytics.departments.map((department) => (
                    <div key={department.name}>
                      <span>{department.name}</span>
                      <strong>{department.internships}</strong>
                      <div><i style={{ width: `${department.percentage}%` }} /></div>
                    </div>
                  ))}
                </div>
              )}
            </article>
            <article>
              <h3>{isCollege ? "Company engagement" : "College engagement"}</h3>
              {analytics.organizations.length === 0 ? (
                <p className="recruitment-analytics-empty">No accepted engagement records yet.</p>
              ) : (
                <div className="recruitment-organization-list">
                  {analytics.organizations.map((organization) => (
                    <div key={organization.name}>
                      <span>{organization.name}</span>
                      <strong>{organization.drives} drive{organization.drives === 1 ? "" : "s"}</strong>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        </>
      ) : null}
    </section>
  );
}

export default RecruitmentAnalyticsDashboard;
