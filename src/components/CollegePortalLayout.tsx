 "use client";

import { Link, LogoutLink, useLocation, useSearchParams } from "../next-router-compat";
import { useEffect, useState } from "react";
import NotificationCenter from "./NotificationCenter";

function loadCollegeName() {
  try {
    const profile = JSON.parse(localStorage.getItem("collegeProfile") || "{}");
    return typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim()
      : "College Admin";
  } catch {
    return "College Admin";
  }
}

export function CollegePortalSidebar() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isDashboard = location.pathname === "/college" && !location.hash;
  const isDirectory = location.pathname === "/college/companies";
  const isDriveRequests = location.pathname === "/college" && location.hash === "#drive-requests";
  const isListingReports = location.pathname === "/college" && location.hash === "#listing-reports";
  const isCompanyReports = location.pathname === "/college" && location.hash === "#company-reports";
  const isProfile = location.pathname === "/college/college-profile" || location.hash === "#college-profile";
  const isApplications = location.pathname === "/college/applications";
  const isCertificateVerification = location.pathname === "/verify-certificate";
  const isAccountSecurity = location.pathname === "/account";
  const isSaved = searchParams.get("saved") === "true";
  const opportunityType = searchParams.get("type");
  const isJobs = location.pathname === "/opportunities" && opportunityType === "Job";
  const isInternships = location.pathname === "/opportunities" && opportunityType === "Internship";
  const isAllOpportunities = location.pathname === "/opportunities" && !isJobs && !isInternships && !isSaved;
  const isStudentPassports = location.hash === "#student-passports";
  const isStudentInternships = location.hash === "#student-internships";
  const isMentorship = location.hash === "#industry-mentorship";
  const isFacultyCollaboration = location.hash === "#faculty-collaboration";
  const isIndustryProjects = location.hash === "#industry-projects";
  const isIndustryEvents = location.hash === "#industry-events";
  const isDigitalMous = location.hash === "#digital-mous";
  const isRecruitmentAnalytics = location.hash === "#recruitment-analytics";
  const isCollaborationFeature = isStudentPassports || isStudentInternships || isMentorship ||
    isFacultyCollaboration || isIndustryProjects || isIndustryEvents || isDigitalMous || isRecruitmentAnalytics;

  return (
    <aside className="sidebar">
      <div className="dashboard-logo">
        Campus<span>XCompany</span>
      </div>
      <nav className="college-sidebar-nav" aria-label="College navigation">
        <p className="menu-title">MAIN MENU</p>
        <Link className={isDashboard ? "active-menu" : ""} to="/college">Dashboard</Link>
        <Link className={isDirectory ? "active-menu" : ""} to="/college/companies">Discover Companies</Link>
        <Link className={isAllOpportunities ? "active-menu" : ""} to="/opportunities">All Opportunities</Link>
        <Link className={isJobs ? "active-menu" : ""} to="/opportunities?type=Job">Job Vacancies</Link>
        <Link className={isInternships ? "active-menu" : ""} to="/opportunities?type=Internship">Browse internships</Link>
        <Link className={isSaved ? "active-menu" : ""} to="/opportunities?saved=true">Saved Opportunities</Link>
        <Link className={isApplications ? "active-menu" : ""} to="/college/applications">Application Tracking</Link>
        <Link className={isDriveRequests ? "active-menu" : ""} to="/college#drive-requests">Drive Requests</Link>
        <Link className={isListingReports ? "active-menu" : ""} to="/college#listing-reports">My Listing Reports</Link>
        <Link className={isCompanyReports ? "active-menu" : ""} to="/college#company-reports">Report a Company</Link>
        <details className="college-sidebar-features" open={isCollaborationFeature}>
          <summary className="menu-title">COLLABORATION TOOLS</summary>
          <div className="college-sidebar-feature-links">
        <Link className={isStudentPassports ? "active-menu" : ""} to="/college#student-passports">Student Passports</Link>
        <Link className={isStudentInternships ? "active-menu" : ""} to="/college#student-internships">Internship tracking</Link>
        <Link className={isMentorship ? "active-menu" : ""} to="/college#industry-mentorship">Mentorship</Link>
        <Link className={isFacultyCollaboration ? "active-menu" : ""} to="/college#faculty-collaboration">Faculty–Industry Collaboration</Link>
        <Link className={isIndustryProjects ? "active-menu" : ""} to="/college#industry-projects">Industry Projects</Link>
        <Link className={isIndustryEvents ? "active-menu" : ""} to="/college#industry-events">Events & Workshops</Link>
        <Link className={isDigitalMous ? "active-menu" : ""} to="/college#digital-mous">Digital MoUs</Link>
        <Link className={isRecruitmentAnalytics ? "active-menu" : ""} to="/college#recruitment-analytics">Recruitment Analytics</Link>
          </div>
        </details>
        <Link className={isCertificateVerification ? "active-menu" : ""} to="/verify-certificate">Verify Certificate</Link>
        <p className="menu-title">ACCOUNT</p>
        <Link className={isProfile ? "active-menu" : ""} to="/college/college-profile">College Profile</Link>
        <Link className={isAccountSecurity ? "active-menu" : ""} to="/account">Account Security</Link>
        <LogoutLink>Logout</LogoutLink>
      </nav>
    </aside>
  );
}

function CollegePortalLayout({
  eyebrow = "COLLEGE PLACEMENT PORTAL",
  title,
  description,
  notifications = [],
  children,
  contentClassName = ""
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  notifications?: any[];
  children: React.ReactNode;
  contentClassName?: string;
}) {
  const [collegeName, setCollegeName] = useState("College Admin");

  useEffect(() => {
    setCollegeName(loadCollegeName());
  }, []);

  return (
    <div className="college-dashboard">
      <CollegePortalSidebar />
      <main className={`dashboard-main college-page-main ${contentClassName}`}>
        <header className="dashboard-header college-page-header">
          <div>
            <p className="welcome-text">{eyebrow}</p>
            <h1>{title}</h1>
            {description && <p className="college-page-description">{description}</p>}
          </div>
          <NotificationCenter notifications={notifications} scope="college" />
          <div className="college-user">
            <div className="college-avatar">{collegeName.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{collegeName}</strong>
              <small>Placement Officer</small>
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

export default CollegePortalLayout;
