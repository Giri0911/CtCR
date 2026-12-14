"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

function MarketDemandTrends() {
  const [demand, setDemand] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    api.getMarketDemand()
      .then((result) => {
        if (current) {
          setDemand(result);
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

  return (
    <div className="market-demand-panel">
      <div className="market-demand-heading">
        <div>
          <p>INDUSTRY TREND ANALYSIS</p>
          <h3>Company demand and industry trends</h3>
          <span>
            Aggregated from verified opportunities and company-reported hiring departments.
            Emerging skills compare the last 90 days with the previous 90 days.
          </span>
        </div>
      </div>
      {error && <p className="recruitment-analytics-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="recruitment-analytics-empty">Loading market demand trends...</p>
      ) : demand ? (
        <>
          <div className="market-demand-kpis">
            <article><span>Open listings</span><strong>{demand.summary.activeListings}</strong></article>
            <article><span>Total openings</span><strong>{demand.summary.activeOpenings}</strong></article>
            <article><span>Job listings</span><strong>{demand.summary.activeJobs}</strong></article>
            <article><span>Internship listings</span><strong>{demand.summary.activeInternships}</strong></article>
            <article><span>Part-time listings</span><strong>{demand.summary.activePartTime}</strong></article>
            <article><span>Freelance listings</span><strong>{demand.summary.activeFreelance}</strong></article>
          </div>
          <div className="market-demand-grid">
            <article>
              <h4>Most requested roles</h4>
              {demand.roles.length === 0 ? (
                <p className="recruitment-analytics-empty">No verified open roles yet.</p>
              ) : (
                <div className="market-demand-list">
                  {demand.roles.map((role) => (
                    <div className="market-demand-item" key={`${role.type}-${role.name}`}>
                      <strong>{role.name}</strong>
                      <span>{role.type} · {role.openings} opening{role.openings === 1 ? "" : "s"}</span>
                      <small>{role.listings} verified listing{role.listings === 1 ? "" : "s"}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
            <article>
              <h4>Hiring by industry</h4>
              {demand.industries.length === 0 ? (
                <p className="recruitment-analytics-empty">No industry demand data yet.</p>
              ) : (
                <div className="market-demand-list">
                  {demand.industries.map((industry) => (
                    <div className="market-demand-item" key={industry.name}>
                      <strong>{industry.name}</strong>
                      <span>{industry.openings} opening{industry.openings === 1 ? "" : "s"}</span>
                      <small>{industry.listings} verified listing{industry.listings === 1 ? "" : "s"}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
            <article>
              <h4>Most requested skills</h4>
              {demand.topSkills.length === 0 ? (
                <p className="recruitment-analytics-empty">No verified open listings include skill data yet.</p>
              ) : (
                <div className="market-demand-list">
                  {demand.topSkills.map((skill) => (
                    <div className="market-demand-item" key={skill.name}>
                      <strong>{skill.name}</strong>
                      <span>{skill.listings} active listing{skill.listings === 1 ? "" : "s"}</span>
                    </div>
                  ))}
                </div>
              )}
              <h4 className="market-demand-secondary-heading">Skills gaining demand</h4>
              {demand.emergingSkills.length === 0 ? (
                <p className="recruitment-analytics-empty">Not enough recent posting history to identify rising skills.</p>
              ) : (
                <div className="market-demand-list">
                  {demand.emergingSkills.map((skill) => (
                    <div className="market-demand-item" key={skill.name}>
                      <strong>{skill.name}</strong>
                      <span>
                        {skill.isNew
                          ? "New in the last 90 days"
                          : `+${skill.changePercent}% vs previous 90 days`}
                      </span>
                      <small>{skill.activeListings} active listing{skill.activeListings === 1 ? "" : "s"}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
            <article>
              <h4>Company-reported hiring departments</h4>
              {demand.hiringDepartments.length === 0 ? (
                <p className="recruitment-analytics-empty">Companies have not added hiring departments yet.</p>
              ) : (
                <div className="market-demand-list">
                  {demand.hiringDepartments.map((department) => (
                    <div className="market-demand-item" key={department.name}>
                      <strong>{department.name}</strong>
                      <span>{department.companies} hiring compan{department.companies === 1 ? "y" : "ies"}</span>
                      <small>{department.listings} verified listing{department.listings === 1 ? "" : "s"}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        </>
      ) : null}
    </div>
  );
}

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
            ? "All-time college totals for accepted drives and internships. Market demand below shows active listings; emerging skills compare recent 90-day periods."
            : "All-time company totals for accepted drives and internships. Market demand below shows active listings; emerging skills compare recent 90-day periods."}</span>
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
              <h3>Program-wise internships</h3>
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
      <MarketDemandTrends />
    </section>
  );
}

export default RecruitmentAnalyticsDashboard;
