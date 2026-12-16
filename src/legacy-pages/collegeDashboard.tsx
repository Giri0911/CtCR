 "use client";

import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "../next-router-compat";
import "../App.css";
import { loadDriveRequests, saveDriveRequests } from "../Data/driveRequests.js";
import { loadOpportunityReports } from "../Data/opportunityReports.js";
import { saveOrganizationReports } from "../Data/organizationReports.js";
import {
  hydrateOpportunities,
  isOpportunityActive,
  isInternshipOpportunity,
  loadOpportunities
} from "../Data/opportunities.js";
import { loadVerificationRequests, saveVerificationRequests } from "../Data/verificationRequests.js";
import { MAX_VERIFICATION_DOCUMENTS, MAX_VERIFICATION_DOCUMENT_SIZE, readVerificationDocument } from "../Data/verificationRequests.js";
import { getCollegeProgramNames, matchCompanyToCollege } from "../Data/recommendations.js";
import { useHydrationReady } from "../hooks/useHydrationReady.js";
import NotificationCenter from "../components/NotificationCenter";
import DriveRequestTimeline from "../components/DriveRequestTimeline";
import DriveCollaborationPanel from "../components/DriveCollaborationPanel";
import DriveRecruitmentTracker from "../components/DriveRecruitmentTracker";
import IndustryEventsPortal from "../components/IndustryEventsPortal";
import StudentTalentPortal from "../components/StudentTalentPortal";
import StudentInternshipsPortal from "../components/StudentInternshipsPortal";
import IndustryMentorshipPortal from "../components/IndustryMentorshipPortal";
import FacultyIndustryCollaborationPortal from "../components/FacultyIndustryCollaborationPortal";
import IndustryProjectsPortal from "../components/IndustryProjectsPortal";
import DigitalMouPortal from "../components/DigitalMouPortal";
import RecruitmentAnalyticsDashboard from "../components/RecruitmentAnalyticsDashboard";
import { CollegePortalSidebar } from "../components/CollegePortalLayout";
import OrganizationLocationMap from "../components/OrganizationLocationMap";
import { api } from "../api/client";

const emptyCollegeProfile = {
  name: "",
  email: "",
  location: "",
  tier: "Tier 2",
  geoLocation: "",
  phone: "",
  website: "",
  studentCount: "",
  facultyCount: "",
  programEnrollments: [],
  academicPrograms: "",
  placementServices: ""
};

const collegeProgramLevels = [
  "Undergraduate",
  "Postgraduate",
  "Diploma",
  "Doctoral",
  "Certificate / Other"
];

const driveRequestDepartments = [
  "Computer Science & IT",
  "Core Engineering",
  "Data Science & Analytics",
  "Product Management",
  "UX/UI & Design",
  "Finance & Accounting",
  "Sales & Marketing",
  "Human Resources",
  "Operations & Supply Chain",
  "Customer Support",
  "Other"
];

function loadCollegeProfile() {
  try {
    const savedProfile = localStorage.getItem("collegeProfile");
    if (!savedProfile) return emptyCollegeProfile;
    const profile = { ...emptyCollegeProfile, ...JSON.parse(savedProfile) };
    return {
      ...profile,
      programEnrollments: Array.isArray(profile.programEnrollments)
        ? profile.programEnrollments
        : []
    };
  } catch {
    return emptyCollegeProfile;
  }
}

function CollegeDashboard() {
  const location = useLocation();
  const showingProfile =
    location.hash === "#college-profile" || location.pathname === "/college/college-profile";
  const showingDriveRequests = location.hash === "#drive-requests";
  const showingCompanyReports = location.hash === "#company-reports";
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("All");
  const [type, setType] = useState("All");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [collegeName, setCollegeName] = useState(() => loadCollegeProfile().name);
  const [driveDate, setDriveDate] = useState("");
  const [expectedStudents, setExpectedStudents] = useState("");
  const [driveNote, setDriveNote] = useState("");
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [otherDepartment, setOtherDepartment] = useState("");
  const [driveRequests, setDriveRequests] = useState(loadDriveRequests);
  const [companies, setCompanies] = useState([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [companiesLoadError, setCompaniesLoadError] = useState("");
  const [opportunityReports, setOpportunityReports] = useState(loadOpportunityReports);
  const [organizationReports, setOrganizationReports] = useState([]);
  const [reportForm, setReportForm] = useState({ organizationName: "", reason: "Unprofessional conduct", details: "" });
  const [reportFeedback, setReportFeedback] = useState("");
  const [profile, setProfile] = useState(loadCollegeProfile);
  const [profileSaveError, setProfileSaveError] = useState("");
  const [requestFeedback, setRequestFeedback] = useState("");
  const initialProfileRef = useRef(profile);
  const nextProgramRowId = useRef(0);
  const recommendationsReady = useHydrationReady();

  useEffect(() => {
    const sessionEmail = sessionStorage.getItem("campusxcompany.email") || "";
    const initialProfile = {
      ...initialProfileRef.current,
      email: sessionEmail || initialProfileRef.current.email
    };
    if (!initialProfile.email) return;
    api.getProfile("college", initialProfile.email)
      .then((remoteProfile) => {
        const nextProfile = {
          ...initialProfile,
          name: remoteProfile.CollegeName,
          email: remoteProfile.Email,
          location: remoteProfile.Location,
          tier: remoteProfile.CollegeTier,
          geoLocation: remoteProfile.GeoLocation || "",
          phone: remoteProfile.Phone || "",
          website: remoteProfile.Website || "",
          studentCount: remoteProfile.StudentCount ?? "",
          facultyCount: remoteProfile.FacultyCount ?? "",
          programEnrollments: Array.isArray(remoteProfile.ProgramEnrollments)
            ? remoteProfile.ProgramEnrollments.map((program) => ({
                ...program,
                enrolledStudents: String(program.enrolledStudents ?? ""),
                annualIntake: program.annualIntake == null ? "" : String(program.annualIntake)
              }))
            : [],
          academicPrograms: remoteProfile.AcademicPrograms || "",
          placementServices: remoteProfile.PlacementServices || "",
          verificationStatus: remoteProfile.VerificationStatus
        };
        setProfile(nextProfile);
        setProfileForm(nextProfile);
        localStorage.setItem("collegeProfile", JSON.stringify(nextProfile));
      })
      .catch((error) => console.error("Unable to load the college profile.", error));
  }, []);

  useEffect(() => {
    let current = true;
    const refreshReviewData = async () => {
      try {
        const reviewData = await api.getOrganizationReviewData();
        if (!current) return;
        setDriveRequests(reviewData.driveRequests);
        setVerificationRequests(reviewData.verificationRequests);
        setOpportunityReports(reviewData.opportunityReports);
        setOrganizationReports(reviewData.organizationReports);
        localStorage.setItem("driveRequests", JSON.stringify(reviewData.driveRequests));
        localStorage.setItem("verificationRequests", JSON.stringify(reviewData.verificationRequests));
        localStorage.setItem("opportunityReports", JSON.stringify(reviewData.opportunityReports));
        localStorage.setItem("organizationReports", JSON.stringify(reviewData.organizationReports));
        setCollegeName((name) => name || profile.name || "");
      } catch (error) {
        console.error("Unable to load college review updates.", error);
      }
    };
    void refreshReviewData();
    const timer = window.setInterval(refreshReviewData, 30_000);
    return () => { current = false; window.clearInterval(timer); };
  }, [profile.name]);

  useEffect(() => {
    if (showingProfile) {
      setCompaniesLoading(false);
      return;
    }
    let current = true;
    const refreshCompanies = async () => {
      const [companyResult] = await Promise.allSettled([
        api.getCollegeCompanyDirectory(),
        hydrateOpportunities()
      ]);
      if (!current) return;
      if (companyResult.status === "fulfilled") {
        setCompanies(Array.isArray(companyResult.value) ? companyResult.value : []);
        setCompaniesLoadError("");
      } else {
        setCompaniesLoadError(companyResult.reason?.message || "Unable to load companies.");
      }
      setCompaniesLoading(false);
    };
    void refreshCompanies();
    const timer = window.setInterval(refreshCompanies, 30_000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [showingProfile]);

  useEffect(() => {
    setCollegeName(profile.name || "");
  }, [profile.name]);
  const [profileForm, setProfileForm] = useState(loadCollegeProfile);
  const [editingProfile, setEditingProfile] = useState(() => !loadCollegeProfile().name);
  const [verificationRequests, setVerificationRequests] = useState(loadVerificationRequests);
  const [showVerificationForm, setShowVerificationForm] = useState(false);
  const [verificationForm, setVerificationForm] = useState({ registrationNumber: "", website: "", note: "", documents: [], error: "" });
  const latestVerificationRequest = [...verificationRequests]
    .filter((request) =>
      request.accountType === "college" &&
      request.organizationName === profile.name &&
      request.contactEmail?.toLowerCase() === profile.email.toLowerCase()
    )
    .sort((first, second) => second.submittedAt.localeCompare(first.submittedAt))[0];
  const verificationStatus = latestVerificationRequest?.status || profile.verificationStatus || "not_submitted";
  const opportunities = loadOpportunities();
  const verifiedOpportunities = opportunities.filter(
    (item) => item.verified && isOpportunityActive(item)
  );

  const selectedCompanyData = companies.find((company) => company.name === selectedCompany) || null;

  const companiesWithOpportunities = companies.map((company) => {
    const companyOpportunities = verifiedOpportunities.filter(
      (item) => item.company === company.name
    );
    return {
      ...company,
      jobs: companyOpportunities.filter((item) => !isInternshipOpportunity(item.type)).length,
      internships: companyOpportunities.filter((item) => item.type === "Internship").length,
      recommendation: company.verified
        ? matchCompanyToCollege(company, companyOpportunities, profile)
        : { score: 0, matchedProgram: "", signals: [], reason: "" }
    };
  });

  const latestOpportunities = [...verifiedOpportunities]
    .sort((first, second) => second.id - first.id)
    .slice(0, 3);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const closingSoonOpportunities = verifiedOpportunities
    .filter((item) => item.expiryDate)
    .map((item) => {
      const deadline = new Date(`${item.expiryDate}T00:00:00`);
      const daysRemaining = Math.round((deadline.getTime() - todayStart.getTime()) / 86_400_000);
      return { ...item, daysRemaining };
    })
    .filter((item) => item.daysRemaining >= 0 && item.daysRemaining <= 14)
    .sort((first, second) => first.daysRemaining - second.daysRemaining)
    .slice(0, 3);
  const connectedCompanies = new Set(
    driveRequests
      .filter((request) => request.status === "accepted" && (request.adminStatus || "approved") === "approved")
      .map((request) => request.company)
  ).size;
  const myOpportunityReports = opportunityReports
    .filter((report) => {
      const reporterEmail = report.reporterEmail?.toLowerCase();
      if (reporterEmail && profile.email) {
        return reporterEmail === profile.email.toLowerCase();
      }
      return report.reportedBy === (profile.name || "College representative");
    })
    .sort((first, second) => (second.reportedAt || "").localeCompare(first.reportedAt || ""));
  const myOrganizationReports = organizationReports
    .filter((report) => report.reporterEmail?.toLowerCase() === profile.email?.toLowerCase())
    .sort((first, second) => (second.reportedAt || "").localeCompare(first.reportedAt || ""));

  const hasCollegePrograms =
    recommendationsReady && getCollegeProgramNames(profile).length > 0;
  const filteredCompanies = companiesWithOpportunities.filter((company) => {
    const matchesSearch =
      company.name.toLowerCase().includes(search.toLowerCase());

    const matchesIndustry =
      industry === "All" || company.industry === industry;

    const matchesType =
      type === "All" ||
      (type === "Jobs" && company.jobs > 0) ||
      (type === "Internships" && company.internships > 0);

    return matchesSearch && matchesIndustry && matchesType;
  }).sort((first, second) =>
    hasCollegePrograms ? second.recommendation.score - first.recommendation.score : 0
  );

  const sendDriveRequest = async (event) => {
    event.preventDefault();
    const request = {
      id: Date.now(),
      company: selectedCompany,
      college: collegeName.trim(),
      date: driveDate,
      students: Number(expectedStudents),
      departments: [
        ...selectedDepartments.filter((department) => department !== "Other"),
        ...(selectedDepartments.includes("Other")
          ? [otherDepartment.trim() || "Other"]
          : [])
      ],
      message: driveNote.trim(),
      adminStatus: "pending",
      status: "pending",
      createdAt: new Date().toISOString()
    };
    const updatedRequests = [...driveRequests, request];
    setRequestFeedback("");
    try {
      await saveDriveRequests(updatedRequests, { strict: true });
      setDriveRequests(updatedRequests);
      setRequestFeedback(`Drive request sent to ${selectedCompany}.`);
      setSelectedCompany("");
      setCollegeName(profile.name || "");
      setDriveDate("");
      setExpectedStudents("");
      setDriveNote("");
      setSelectedDepartments([]);
      setOtherDepartment("");
    } catch (error) {
      setRequestFeedback(error.message || "Unable to send the drive request. Please try again.");
    }
  };

  const submitCompanyReport = (event) => {
    event.preventDefault();
    const organizationName = reportForm.organizationName.trim();
    const details = reportForm.details.trim();
    if (!organizationName || details.length < 10) {
      setReportFeedback("Select or enter a company and provide at least 10 characters describing the incident.");
      return;
    }
    const report = {
      id: Date.now(),
      accountType: "company",
      organizationName,
      reportedBy: profile.name,
      reporterEmail: profile.email,
      reason: reportForm.reason,
      details,
      status: "pending",
      reportedAt: new Date().toISOString()
    };
    const updatedReports = [...organizationReports, report];
    saveOrganizationReports(updatedReports);
    setOrganizationReports(updatedReports);
    setReportForm({ organizationName: "", reason: "Unprofessional conduct", details: "" });
    setReportFeedback("Report submitted to the admin team for review.");
  };

  const saveCollegeProfile = async (event) => {
    event.preventDefault();
    setProfileSaveError("");
    const programEnrollments = (Array.isArray(profileForm.programEnrollments)
      ? profileForm.programEnrollments
      : []
    ).map((program) => ({
      programName: String(program.programName || "").trim(),
      studyLevel: program.studyLevel || "Undergraduate",
      enrolledStudents:
        program.enrolledStudents === "" || program.enrolledStudents == null
          ? null
          : Number(program.enrolledStudents),
      annualIntake:
        program.annualIntake === "" || program.annualIntake == null
          ? null
          : Number(program.annualIntake)
    }));
    const invalidProgram = programEnrollments.some((program) =>
      !program.programName ||
      program.programName.length > 150 ||
      !collegeProgramLevels.includes(program.studyLevel) ||
      !Number.isSafeInteger(program.enrolledStudents) ||
      program.enrolledStudents < 0 ||
      program.enrolledStudents > 2147483647 ||
      (program.annualIntake != null &&
        (!Number.isSafeInteger(program.annualIntake) ||
          program.annualIntake < 0 ||
          program.annualIntake > 2147483647))
    );
    if (programEnrollments.length > 30 || invalidProgram) {
      setProfileSaveError(
        programEnrollments.length > 30
          ? "Add no more than 30 programs."
          : "Enter a program name and a valid whole-number enrollment count for each row."
      );
      return;
    }

    const updatedProfile = {
      name: profileForm.name.trim(),
      email: profileForm.email.trim(),
      location: profileForm.location.trim(),
      tier: profileForm.tier || "Tier 2",
      geoLocation: profileForm.geoLocation?.trim() || "",
      phone: profileForm.phone.trim(),
      website: profileForm.website.trim(),
      studentCount: profileForm.studentCount === "" ? null : Number(profileForm.studentCount),
      facultyCount: profileForm.facultyCount === "" ? null : Number(profileForm.facultyCount),
      programEnrollments,
      academicPrograms: profileForm.academicPrograms?.trim() || "",
      placementServices: profileForm.placementServices?.trim() || "",
      verificationStatus: profile.verificationStatus || "not_submitted"
    };
    try {
      await api.updateProfile("college", profile.email, updatedProfile);
      localStorage.setItem("collegeProfile", JSON.stringify(updatedProfile));
      setProfile(updatedProfile);
      setProfileForm(updatedProfile);
      setCollegeName(updatedProfile.name || "");
      setEditingProfile(false);
    } catch (error) {
      console.error("Unable to save the college profile.", error);
      setProfileSaveError(error.message);
    }
  };

  const addProgramEnrollment = () => {
    setProfileForm((current) => ({
      ...current,
      programEnrollments: [
        ...(Array.isArray(current.programEnrollments) ? current.programEnrollments : []),
        {
          id: `program-${nextProgramRowId.current++}`,
          programName: "",
          studyLevel: "Undergraduate",
          enrolledStudents: "",
          annualIntake: ""
        }
      ]
    }));
    setProfileSaveError("");
  };

  const updateProgramEnrollment = (index, field, value) => {
    setProfileForm((current) => ({
      ...current,
      programEnrollments: current.programEnrollments.map((program, programIndex) =>
        programIndex === index ? { ...program, [field]: value } : program
      )
    }));
    setProfileSaveError("");
  };

  const removeProgramEnrollment = (index) => {
    setProfileForm((current) => ({
      ...current,
      programEnrollments: current.programEnrollments.filter(
        (_, programIndex) => programIndex !== index
      )
    }));
    setProfileSaveError("");
  };

  const submitVerificationApplication = async (event) => {
    event.preventDefault();
    if (verificationForm.documents.length === 0) {
      setVerificationForm((current) => ({ ...current, error: "Attach at least one accreditation document." }));
      return;
    }
    const application = {
      id: Date.now(),
      accountType: "college",
      organizationName: profile.name,
      contactEmail: profile.email,
      location: profile.location,
      registrationNumber: verificationForm.registrationNumber.trim(),
      website: verificationForm.website.trim(),
      note: verificationForm.note.trim(),
      documents: verificationForm.documents,
      status: "pending",
      submittedAt: new Date().toISOString()
    };
    const updatedRequests = [...verificationRequests, application];
    const updatedProfile = { ...profile, verificationStatus: "pending" };
    try {
      await saveVerificationRequests(updatedRequests, { strict: true });
      localStorage.setItem("collegeProfile", JSON.stringify(updatedProfile));
      setVerificationRequests(updatedRequests);
      setProfile(updatedProfile);
      setShowVerificationForm(false);
    } catch (error) {
      setVerificationForm((current) => ({
        ...current,
        error: error.message || "Unable to submit verification. Please try again."
      }));
    }
  };

  const addVerificationDocuments = async (event) => {
    const selectedFiles = Array.from(event.target.files || []) as File[];
    event.target.value = "";
    if (verificationForm.documents.length + selectedFiles.length > MAX_VERIFICATION_DOCUMENTS) {
      setVerificationForm((current) => ({ ...current, error: `Attach up to ${MAX_VERIFICATION_DOCUMENTS} documents.` }));
      return;
    }
    if (selectedFiles.some((file) => !["application/pdf", "image/jpeg", "image/png"].includes(file.type))) {
      setVerificationForm((current) => ({ ...current, error: "Use PDF, JPG, or PNG documents." }));
      return;
    }
    if (selectedFiles.some((file) => file.size > MAX_VERIFICATION_DOCUMENT_SIZE)) {
      setVerificationForm((current) => ({ ...current, error: `Each document must be ${Math.round(MAX_VERIFICATION_DOCUMENT_SIZE / 1024)} KB or smaller.` }));
      return;
    }
    try {
      const documents = await Promise.all(selectedFiles.map(readVerificationDocument));
      setVerificationForm((current) => ({
        ...current,
        documents: [...current.documents, ...documents],
        error: ""
      }));
    } catch (error) {
      setVerificationForm((current) => ({ ...current, error: error.message }));
    }
  };

  const verificationStatusLabel = {
    not_submitted: "Not verified",
    pending: "Under review",
    approved: "Verified",
    rejected: "Not verified"
  }[verificationStatus] || "Not verified";

  const notifications = [
    ...driveRequests.map((request) => {
      const status = request.adminStatus === "rejected"
        ? "rejected by admin"
        : request.adminStatus === "pending"
          ? "awaiting admin review"
          : request.status === "accepted"
            ? "accepted by the company"
            : request.status === "rejected"
              ? "declined by the company"
              : "sent to the company";
      return {
        id: `drive-${request.id}`,
        title: `Drive request ${status}`,
        message: `${request.company} · ${request.date}`,
        tone: request.adminStatus === "rejected" || request.status === "rejected" ? "warning" : "info",
        to: "/college#drive-requests"
      };
    }),
    ...verificationRequests
      .filter((request) => request.accountType === "college" && request.organizationName === profile.name)
      .map((request) => ({
        id: `verification-${request.id}`,
        title: `College verification ${request.status === "approved" ? "approved" : request.status === "rejected" ? "not approved" : "under review"}`,
        message: request.registrationNumber,
        tone: request.status === "approved" ? "success" : request.status === "rejected" ? "warning" : "info",
        to: "/college/college-profile"
      }))
  ];

  const collegeProfileCompletion = Math.round(
    [profile.name, profile.email, profile.location, profile.tier, profile.programEnrollments?.length ? "added" : ""]
      .filter((value) => typeof value === "string" ? value.trim() : Boolean(value))
      .length / 5 * 100
  );

  return (
    <div className="college-dashboard">

      {/* Sidebar */}

      <CollegePortalSidebar />

      {/* Main Content */}

      <main className={`dashboard-main${showingProfile ? " profile-only" : showingDriveRequests ? " drive-requests-only" : showingCompanyReports ? " company-reports-only" : ""}`}>

        {/* Header */}

        <header className="dashboard-header">

          <div>
            <p className="welcome-text">COLLEGE PLACEMENT PORTAL</p>
            <h1>Welcome back 👋</h1>
          </div>

          <NotificationCenter notifications={notifications} scope="college" />

          <div className="college-user">
            <div className="college-avatar">{(profile.name || "College Admin").charAt(0).toUpperCase()}</div>

            <div>
              <strong>{profile.name || "College Admin"}</strong>
              <small>Placement Officer</small>
            </div>
          </div>

        </header>

        {!showingProfile && <section className="college-welcome-panel" aria-label="College portal shortcuts">
          <div>
            <p>YOUR PLACEMENT WORKSPACE</p>
            <h2>Build stronger campus connections.</h2>
            <span>Discover verified employers, explore opportunities, and coordinate campus drives.</span>
          </div>
          <div className="college-welcome-actions">
            <Link to="/opportunities">Explore opportunities <span aria-hidden="true">→</span></Link>
            <Link to="/college/companies">Discover companies</Link>
          </div>
        </section>}

        <section className="college-profile-section" id="college-profile">
          <div className="college-profile-heading">
            <div>
              <p className="college-profile-eyebrow">ACCOUNT</p>
              <h2>College Profile</h2>
            </div>
            {!editingProfile && (
              <button
                className="college-profile-edit"
                type="button"
                onClick={() => setEditingProfile(true)}
              >
                Edit profile
              </button>
            )}
          </div>

          {editingProfile ? (
            <form className="college-profile-form" onSubmit={saveCollegeProfile}>
              <label>
                College name
                <input
                  value={profileForm.name}
                  onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })}
                  placeholder="Enter your college name"
                  required
                />
              </label>
              <label>
                Contact email
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })}
                  placeholder="placement@college.edu"
                  required
                />
              </label>
              <label>
                Location
                <input
                  value={profileForm.location}
                  onChange={(event) => setProfileForm({ ...profileForm, location: event.target.value })}
                  placeholder="Street address, City, State"
                  required
                />
              </label>
              <label>
                College tier
                <select
                  value={profileForm.tier || "Tier 2"}
                  onChange={(event) => setProfileForm({ ...profileForm, tier: event.target.value })}
                >
                  <option value="Tier 1">Tier 1</option>
                  <option value="Tier 2">Tier 2</option>
                  <option value="Tier 3">Tier 3</option>
                </select>
              </label>
              <label>
                Geo location
                <input
                  value={profileForm.geoLocation ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, geoLocation: event.target.value })}
                  placeholder="e.g. 16.3067, 80.4365"
                />
              </label>
              <div className="college-profile-wide-field">
                <OrganizationLocationMap
                  name={profileForm.name || "College"}
                  address={profileForm.location}
                  geoLocation={profileForm.geoLocation}
                  editable
                  onGeoLocationChange={(geoLocation) =>
                    setProfileForm((current) => ({ ...current, geoLocation }))
                  }
                />
              </div>
              <label>
                <span className="profile-field-label">Contact phone <span className="profile-field-optional">Optional</span></span>
                <input
                  type="tel"
                  value={profileForm.phone ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })}
                  placeholder="Add a placement office number"
                />
              </label>
              <label>
                <span className="profile-field-label">Website <span className="profile-field-optional">Optional</span></span>
                <input
                  type="url"
                  value={profileForm.website ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, website: event.target.value })}
                  placeholder="https://college.edu"
                />
              </label>
              <label>
                <span className="profile-field-label">Total enrolled students <span className="profile-field-optional">Optional</span></span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={profileForm.studentCount ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, studentCount: event.target.value })}
                  placeholder="e.g. 5000"
                />
              </label>
              <label>
                <span className="profile-field-label">Faculty count <span className="profile-field-optional">Optional</span></span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={profileForm.facultyCount ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, facultyCount: event.target.value })}
                  placeholder="e.g. 250"
                />
              </label>
              <section className="college-programs-editor college-profile-wide-field" aria-labelledby="college-programs-heading">
                <div className="college-programs-editor-heading">
                  <div>
                    <h3 id="college-programs-heading">Programs &amp; enrollment</h3>
                    <p>Share current enrollment and yearly intake for each course or program.</p>
                  </div>
                  <button
                    className="college-program-add"
                    type="button"
                    onClick={addProgramEnrollment}
                    disabled={(profileForm.programEnrollments?.length || 0) >= 30}
                  >
                    Add program
                  </button>
                </div>
                {profileForm.programEnrollments?.length ? (
                  <div className="college-program-list">
                    {profileForm.programEnrollments.map((program, index) => (
                      <div className="college-program-row" key={program.id || `saved-program-${index}`}>
                        <label>
                          <span>Course / program</span>
                          <input
                            type="text"
                            value={program.programName || ""}
                            onChange={(event) =>
                              updateProgramEnrollment(index, "programName", event.target.value)
                            }
                            placeholder="e.g. B.Tech Computer Science"
                            maxLength={150}
                            required
                          />
                        </label>
                        <label>
                          <span>Study level</span>
                          <select
                            value={program.studyLevel || "Undergraduate"}
                            onChange={(event) =>
                              updateProgramEnrollment(index, "studyLevel", event.target.value)
                            }
                          >
                            {collegeProgramLevels.map((level) => (
                              <option key={level} value={level}>{level}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Students enrolled</span>
                          <input
                            type="number"
                            min={0}
                            max={2147483647}
                            step="1"
                            value={program.enrolledStudents ?? ""}
                            onChange={(event) =>
                              updateProgramEnrollment(index, "enrolledStudents", event.target.value)
                            }
                            placeholder="e.g. 420"
                            required
                          />
                        </label>
                        <label>
                          <span>Annual intake <span className="profile-field-optional">Optional</span></span>
                          <input
                            type="number"
                            min={0}
                            max={2147483647}
                            step="1"
                            value={program.annualIntake ?? ""}
                            onChange={(event) =>
                              updateProgramEnrollment(index, "annualIntake", event.target.value)
                            }
                            placeholder="e.g. 120"
                          />
                        </label>
                        <button
                          className="college-program-remove"
                          type="button"
                          aria-label={`Remove ${program.programName || `program ${index + 1}`}`}
                          onClick={() => removeProgramEnrollment(index)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="college-program-empty">
                    Add a program to record how many students are currently studying each course.
                  </p>
                )}
              </section>
              <label className="college-profile-wide-field">
                <span className="profile-field-label">Academic departments and programs <span className="profile-field-optional">Optional</span></span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={profileForm.academicPrograms ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, academicPrograms: event.target.value })}
                  placeholder="List the major departments or programs offered"
                />
              </label>
              <label className="college-profile-wide-field">
                <span className="profile-field-label">Placement and career services <span className="profile-field-optional">Optional</span></span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={profileForm.placementServices ?? ""}
                  onChange={(event) => setProfileForm({ ...profileForm, placementServices: event.target.value })}
                  placeholder="Describe placement support, training, or career services"
                />
              </label>
              {profileSaveError && (
                <p className="college-profile-error college-profile-wide-field" role="alert">
                  {profileSaveError}
                </p>
              )}
              <button className="college-profile-save" type="submit">
                Save profile
              </button>
            </form>
          ) : (
            <>
              <div className="college-profile-overview">
                <div className="college-profile-details">
                  <div className="college-profile-avatar">{profile.name.charAt(0).toUpperCase()}</div>
                  <div>
                    <strong>{profile.name}</strong>
                    <span>College account</span>
                  </div>
                </div>
                <div className="profile-completion">
                  <div>
                    <span>Profile completeness</span>
                    <strong>{collegeProfileCompletion}%</strong>
                  </div>
                  <progress max={100} value={collegeProfileCompletion} aria-label="College profile completeness" />
                </div>
              </div>
              <div className="college-profile-meta">
                <div><span>Contact email</span><strong>{profile.email}</strong></div>
                <div><span>Phone</span><strong>{profile.phone || "Not added"}</strong></div>
                <div><span>Location</span><strong>{profile.location}</strong></div>
                <div><span>College tier</span><strong>{profile.tier || "Tier 2"}</strong></div>
                <div><span>Geo location</span><strong>{profile.geoLocation || "Not added"}</strong></div>
                <div><span>Website</span><strong>{profile.website || "Not added"}</strong></div>
                <div><span>Total enrolled students</span><strong>{profile.studentCount || "Not added"}</strong></div>
                <div><span>Faculty count</span><strong>{profile.facultyCount || "Not added"}</strong></div>
                <div><span>Academic departments and programs</span><strong>{profile.academicPrograms || "Not added"}</strong></div>
                <div><span>Placement and career services</span><strong>{profile.placementServices || "Not added"}</strong></div>
              </div>
              <section className="college-programs-overview" aria-labelledby="college-programs-overview-heading">
                <div className="college-programs-overview-heading">
                  <div>
                    <h3 id="college-programs-overview-heading">Programs &amp; enrollment</h3>
                    <p>Current student enrollment and annual intake by course.</p>
                  </div>
                  <span>{profile.programEnrollments?.length || 0} programs</span>
                </div>
                {profile.programEnrollments?.length ? (
                  <div className="college-program-table-wrap">
                    <table className="college-program-table">
                      <thead>
                        <tr>
                          <th scope="col">Course / program</th>
                          <th scope="col">Study level</th>
                          <th scope="col">Students enrolled</th>
                          <th scope="col">Annual intake</th>
                        </tr>
                      </thead>
                      <tbody>
                        {profile.programEnrollments.map((program, index) => (
                          <tr key={program.id || `${program.programName}-${index}`}>
                            <td>{program.programName}</td>
                            <td>{program.studyLevel}</td>
                            <td>{Number(program.enrolledStudents || 0).toLocaleString()}</td>
                            <td>
                              {program.annualIntake == null || program.annualIntake === ""
                                ? "Not added"
                                : Number(program.annualIntake).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="college-program-empty">
                    Course-wise enrollment has not been added yet.
                  </p>
                )}
              </section>
              <OrganizationLocationMap
                name={profile.name || "College"}
                address={profile.location}
                geoLocation={profile.geoLocation}
              />
            </>
          )}

          <section className="organization-verification">
            <div className="organization-verification-heading">
              <div>
                <p className="college-profile-eyebrow">TRUST & SAFETY</p>
                <h3>College verification</h3>
              </div>
              <span className={`organization-verification-status verification-${verificationStatus}`}>
                {verificationStatusLabel}
              </span>
            </div>
          {latestVerificationRequest?.reviewReason && <p className="verification-note">Admin review: {latestVerificationRequest.reviewReason}</p>}
            {verificationStatus === "approved" ? (
              <p>Your college has been verified as a genuine institution.</p>
            ) : verificationStatus === "pending" ? (
              <p>Your application is with the CampusXCompany admin team for review.</p>
            ) : profile.name && profile.email ? (
              <>
                <p>Submit your accreditation details so an admin can confirm your institution.</p>
                {showVerificationForm ? (
                  <form className="verification-application-form" onSubmit={submitVerificationApplication}>
                    <label>
                      Registration or accreditation number
                      <input
                        value={verificationForm.registrationNumber}
                        onChange={(event) => setVerificationForm({ ...verificationForm, registrationNumber: event.target.value })}
                        placeholder="University, UGC, or AICTE reference"
                        required
                      />
                    </label>
                    <label>
                      Official college website
                      <input
                        type="url"
                        value={verificationForm.website}
                        onChange={(event) => setVerificationForm({ ...verificationForm, website: event.target.value })}
                        placeholder="https://college.edu"
                      />
                    </label>
                    <label className="verification-note-field">
                      Verification details
                      <textarea
                        value={verificationForm.note}
                        onChange={(event) => setVerificationForm({ ...verificationForm, note: event.target.value })}
                        placeholder="Include the accrediting body and any relevant references"
                        rows={3}
                        required
                      />
                    </label>
                    <label className="verification-note-field">
                      Accreditation documents
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        multiple
                        onChange={addVerificationDocuments}
                      />
                      <span className="verification-upload-guidance">PDF, JPG, or PNG. Up to 3 files, 300 KB each.</span>
                    </label>
                    {verificationForm.documents.length > 0 && (
                      <ul className="verification-document-list">
                        {verificationForm.documents.map((document, index) => (
                          <li key={`${document.name}-${index}`}>
                            <span>{document.name}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${document.name}`}
                              onClick={() => setVerificationForm((current) => ({
                                ...current,
                                documents: current.documents.filter((_, documentIndex) => documentIndex !== index),
                                error: ""
                              }))}
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {verificationForm.error && <p className="verification-form-error" role="alert">{verificationForm.error}</p>}
                    <div className="verification-application-actions">
                      <button className="college-profile-save" type="submit">Submit application</button>
                      <button className="company-profile-cancel" type="button" onClick={() => setShowVerificationForm(false)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <button className="college-profile-edit" type="button" onClick={() => setShowVerificationForm(true)}>
                    {verificationStatus === "rejected" ? "Apply again" : "Apply for verification"}
                  </button>
                )}
              </>
            ) : (
              <p>Save your college name and contact email before applying.</p>
            )}
          </section>
        </section>

        {!showingProfile && <>
        {/* Search */}

        <div className="dashboard-search">

          <div className="search-box">
            🔍

            <input
              type="text"
              placeholder="Search companies..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
          >
            <option value="All">All Industries</option>
            <option value="Software">Software</option>
            <option value="Energy">Energy</option>
            <option value="Finance">Finance</option>
            <option value="Manufacturing">Manufacturing</option>
          </select>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="All">All Opportunities</option>
            <option value="Jobs">Jobs</option>
            <option value="Internships">Internships</option>
          </select>

        </div>

        {/* Statistics */}

        <section className="dashboard-stats">

          <div className="dashboard-stat">
            <div className="stat-symbol blue-symbol">⌖</div>

            <div>
              <span>Listed Companies</span>
              <strong>{companies.length}</strong>
              <small>In the company directory</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <div className="stat-symbol green-symbol">▣</div>

            <div>
              <span>Jobs &amp; flexible listings</span>
              <strong>{verifiedOpportunities.filter((item) => !isInternshipOpportunity(item.type)).length}</strong>
              <small>Verified opportunities</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <div className="stat-symbol orange-symbol">✓</div>

            <div>
              <span>Verified Internships</span>
              <strong>{verifiedOpportunities.filter((item) => item.type === "Internship").length}</strong>
              <small>From verified companies</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <div className="stat-symbol purple-symbol">↔</div>

            <div>
              <span>Connections</span>
              <strong>{connectedCompanies}</strong>
              <small>Accepted drive requests</small>
            </div>
          </div>

        </section>

        <section className="college-closing-soon" aria-labelledby="college-closing-title">
          <div className="college-closing-heading">
            <div>
              <p className="college-profile-eyebrow">UPCOMING DEADLINES</p>
              <h2 id="college-closing-title">Closing soon</h2>
              <p>Verified opportunities with application deadlines in the next 14 days.</p>
            </div>
            <Link to="/opportunities">View all opportunities <span aria-hidden="true">→</span></Link>
          </div>

          {closingSoonOpportunities.length > 0 ? (
            <div className="college-closing-list">
              {closingSoonOpportunities.map((item) => (
                <article className="college-closing-item" key={item.id}>
                  <div className="college-closing-company-mark" aria-hidden="true">
                    {item.company.charAt(0).toUpperCase()}
                  </div>
                  <div className="college-closing-details">
                    <strong>{item.title}</strong>
                    <span>{item.company} · {item.type}</span>
                  </div>
                  <div className="college-closing-deadline">
                    <strong>
                      {item.daysRemaining === 0
                        ? "Closes today"
                        : `${item.daysRemaining} day${item.daysRemaining === 1 ? "" : "s"} left`}
                    </strong>
                    <span>
                      {new Date(`${item.expiryDate}T00:00:00`).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric"
                      })}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="college-closing-empty">
              <span aria-hidden="true">✓</span>
              <p>No verified opportunities are closing in the next 14 days.</p>
            </div>
          )}
        </section>

        {/* Companies */}

        <section className="companies-section">

          <div className="section-top">

            <div>
              <h2>Company recommendations</h2>

              <p>
                {hasCollegePrograms
                  ? "Ranked by fit to your listed programs and active opportunities."
                  : "Add courses to your college profile to see program-fit recommendations."}
              </p>
            </div>

            <Link className="view-button" to="/college/companies">
              View All
            </Link>

          </div>

          {companiesLoading && <p role="status">Loading company recommendations…</p>}
          {companiesLoadError && <p className="applications-message error" role="alert">{companiesLoadError}</p>}

          <div className="company-grid">

            {filteredCompanies.map((company) => (

              <div className="company-card" key={company.id || `${company.name}-${company.email || "company"}`}>

                <div className="company-card-header">

                  <div className="company-logo">
                    {company.name.charAt(0)}
                  </div>

                  {company.verified && (
                    <span className="verified-badge">
                      ✓ Verified
                    </span>
                  )}

                </div>

                <h3>{company.name}</h3>

                <p className="company-industry">
                  {company.industry}
                </p>
                {hasCollegePrograms && company.recommendation.score > 0 && (
                  <div className="company-program-fit">
                    <strong>{company.recommendation.score}% program fit</strong>
                    <span>
                      {company.recommendation.matchedProgram}
                      {company.recommendation.signals.length > 0
                        ? ` · ${company.recommendation.signals.join(", ")}`
                        : ""}
                    </span>
                  </div>
                )}

                <p className="company-location">
                  📍 {company.location} • {company.distance}
                </p>
                <div className="company-metadata">
                  <span className="company-tier">{company.tier}</span>
                  <span className="company-geo">Geo: {company.geoLocation}</span>
                </div>

                <div className="company-opportunities">

                  <div>
                    <strong>{company.jobs}</strong>
                    <span>Jobs &amp; flexible</span>
                  </div>

                  <div>
                    <strong>{company.internships}</strong>
                    <span>Internships</span>
                  </div>

                </div>

                <div className="college-company-actions">
                  <Link className="company-button" to="/college/companies">
                    View Company
                  </Link>
                  <button
                    className="request-drive-button"
                    type="button"
                    onClick={() => {
                      const nextCollegeName = profile.name || collegeName || "";
                      setSelectedCompany(company.name);
                      setCollegeName(nextCollegeName);
                      window.setTimeout(() => {
                        document.getElementById("drive-requests")?.scrollIntoView({
                          behavior: "smooth",
                          block: "start"
                        });
                      }, 50);
                    }}
                  >
                    Request Drive
                  </button>
                </div>

              </div>

            ))}

          </div>

          {!companiesLoading && !companiesLoadError && filteredCompanies.length === 0 && (
            <div className="no-results">
              No companies found.
            </div>
          )}

        </section>

        <section className="drive-requests-section" id="drive-requests">
          <div className="section-top">
            <div>
              <h2>Drive Requests</h2>
              <p>Invite a company to host a recruitment drive at your college.</p>
            </div>
          </div>

          {requestFeedback && (
            <div className="drive-request-success" role="status">
              {requestFeedback}
            </div>
          )}

          {selectedCompany && (
            <form className="drive-request-form" onSubmit={sendDriveRequest}>
              <div className="drive-request-form-heading">
                <h3>
                  Request a drive with {selectedCompany}
                  {selectedCompanyData && (
                    <span className="company-request-summary"> · {selectedCompanyData.tier} · {selectedCompanyData.geoLocation}</span>
                  )}
                </h3>
                <button
                  className="close-form"
                  type="button"
                  aria-label="Close request form"
                  onClick={() => {
                    setSelectedCompany("");
                    setRequestFeedback("");
                  }}
                >
                  ×
                </button>
              </div>
              <div className="drive-request-fields">
                <label>
                  College name
                  <input
                    value={collegeName}
                    onChange={(event) => setCollegeName(event.target.value)}
                    placeholder="Enter your college name"
                    required
                  />
                </label>
                <label>
                  Preferred drive date
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={driveDate}
                    onChange={(event) => setDriveDate(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Expected students
                  <input
                    type="number"
                    min={1}
                    value={expectedStudents}
                    onChange={(event) => setExpectedStudents(event.target.value)}
                    placeholder="e.g. 120"
                    required
                  />
                </label>
                <fieldset className="drive-request-departments">
                  <legend>Departments hiring for</legend>
                  <div className="drive-department-options">
                    {driveRequestDepartments.map((department) => (
                      <label className="drive-department-option" key={department}>
                        <input
                          type="checkbox"
                          checked={selectedDepartments.includes(department)}
                          onChange={(event) => {
                            const isChecked = event.target.checked;
                            setSelectedDepartments((current) =>
                              isChecked
                                ? [...current, department]
                                : current.filter((item) => item !== department)
                            );
                          }}
                        />
                        <span>{department}</span>
                      </label>
                    ))}
                  </div>
                  {selectedDepartments.includes("Other") && (
                    <label className="drive-request-other-department">
                      Specify other department
                      <input
                        value={otherDepartment}
                        onChange={(event) => setOtherDepartment(event.target.value)}
                        placeholder="Enter a department"
                      />
                    </label>
                  )}
                </fieldset>
                <label className="drive-request-note">
                  Note for the company
                  <textarea
                    value={driveNote}
                    onChange={(event) => setDriveNote(event.target.value)}
                    placeholder="Share roles, skills, or other details for the drive"
                    rows={3}
                  />
                </label>
              </div>
              <button className="request-drive-button" type="submit">
                Send request
              </button>
            </form>
          )}

          <div className="college-drive-request-list">
            {driveRequests.length === 0 ? (
              <p className="drive-request-empty">No drive requests sent yet.</p>
            ) : driveRequests.map((request) => (
              <article className="drive-request-row" key={request.id}>
                <div className="college-drive-request-info">
                  <strong>{request.company}</strong>
                  <span>{request.college} · {request.students} expected students</span>
                  <small>Preferred date: {request.date}</small>
                  {request.departments?.length > 0 && (
                    <small>Departments: {request.departments.join(", ")}</small>
                  )}
                  {request.message && <small>{request.message}</small>}
                  <DriveRequestTimeline adminStatus={request.adminStatus} companyStatus={request.status} />
                  {request.reviewReason && <small className="drive-request-review-note">Admin review: {request.reviewReason}</small>}
                </div>
                <span className={`drive-request-status status-${request.adminStatus === "rejected" ? "rejected" : request.adminStatus === "pending" ? "pending" : request.status}`}>
                  {request.adminStatus === "pending"
                    ? "Awaiting admin review"
                    : request.adminStatus === "rejected"
                      ? "Rejected by admin"
                      : request.status === "pending"
                        ? "Sent to company"
                        : request.status}
                </span>
                {request.status === "accepted" && (request.adminStatus || "approved") === "approved" && (
                  <>
                    <DriveCollaborationPanel key={`collaboration-${request.id}`} driveRequestId={request.id} />
                    <DriveRecruitmentTracker key={`recruitment-${request.id}`} driveRequestId={request.id} />
                  </>
                )}
              </article>
            ))}
          </div>
        </section>

        <StudentTalentPortal accountType="college" />
        <StudentInternshipsPortal accountType="college" />
        <IndustryMentorshipPortal accountType="college" />
        <FacultyIndustryCollaborationPortal accountType="college" />
        <IndustryProjectsPortal accountType="college" />
        <IndustryEventsPortal accountType="college" />
        <DigitalMouPortal accountType="college" />
        <RecruitmentAnalyticsDashboard accountType="college" />

        <section className="college-listing-reports-section company-report-section" id="company-reports">
          <div className="section-top">
            <div>
              <h2>Report a Company</h2>
              <p>Report serious concerns about company conduct to the admin team.</p>
            </div>
            <span>{myOrganizationReports.length} submitted</span>
          </div>
          <form className="company-report-form" onSubmit={submitCompanyReport}>
            <label>
              Company name
              <input
                list="college-report-companies"
                value={reportForm.organizationName}
                onChange={(event) => setReportForm({ ...reportForm, organizationName: event.target.value })}
                placeholder="Select or enter the company name"
                required
              />
              <datalist id="college-report-companies">
                {[...new Set(companies.map((company) => company.name))].map((company) => (
                  <option key={company} value={company} />
                ))}
              </datalist>
            </label>
            <label>
              Reason
              <select value={reportForm.reason} onChange={(event) => setReportForm({ ...reportForm, reason: event.target.value })}>
                <option>Unprofessional conduct</option>
                <option>Harassment or discrimination</option>
                <option>Misleading recruitment activity</option>
                <option>Safety concern</option>
                <option>Other</option>
              </select>
            </label>
            <label className="company-report-wide-field">
              What happened?
              <textarea
                value={reportForm.details}
                onChange={(event) => setReportForm({ ...reportForm, details: event.target.value })}
                placeholder="Describe the incident factually, including relevant dates or drive details."
                minLength={10}
                rows={5}
                required
              />
            </label>
            <div className="company-report-actions">
              <button type="submit" className="request-drive-button">Submit report</button>
              {reportFeedback && <span role="status">{reportFeedback}</span>}
            </div>
          </form>
          {myOrganizationReports.length > 0 && (
            <div className="company-report-history">
              <h3>Your submitted reports</h3>
              {myOrganizationReports.map((report) => (
                <article className="company-report-history-item" key={report.id}>
                  <div><strong>{report.organizationName}</strong><span>{report.reason}</span></div>
                  <div><span className={`drive-request-status status-${report.status}`}>{report.status}</span>{report.reviewReason && <small className="drive-request-review-note">Admin review: {report.reviewReason}</small>}</div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="college-listing-reports-section" id="listing-reports">
          <div className="section-top">
            <div>
              <h2>My Listing Reports</h2>
              <p>Track reports you have submitted about inaccurate or concerning listings.</p>
            </div>
            <Link to="/opportunities">Browse opportunities</Link>
          </div>

          <div className="college-report-summary" aria-label="Listing report summary">
            <div>
              <span>Total reports</span>
              <strong>{myOpportunityReports.length}</strong>
            </div>
            <div>
              <span>Awaiting review</span>
              <strong>{myOpportunityReports.filter((report) => report.status === "pending").length}</strong>
            </div>
            <div>
              <span>Resolved</span>
              <strong>{myOpportunityReports.filter((report) => report.status !== "pending").length}</strong>
            </div>
          </div>

          {myOpportunityReports.length === 0 ? (
            <div className="college-report-empty">
              <h3>No listing reports yet</h3>
              <p>Use “Report listing” on an opportunity if you notice inaccurate, expired, or suspicious information. You can follow its review here.</p>
              <Link to="/opportunities">Explore opportunities</Link>
            </div>
          ) : (
            <div className="college-report-list">
              {myOpportunityReports.map((report) => (
                <article className="college-report-item" key={report.id}>
                  <div className="college-report-item-heading">
                    <div>
                      <h3>{report.title || "Opportunity listing"}</h3>
                      <p>{report.company || "Company unavailable"}{report.reason ? ` · ${report.reason}` : ""}</p>
                    </div>
                    <span className={`college-report-status report-status-${report.status || "pending"}`}>
                      {report.status === "pending"
                        ? "Awaiting review"
                        : report.status === "removed"
                          ? "Listing removed"
                          : report.status === "dismissed"
                            ? "Report dismissed"
                            : "Reviewed"}
                    </span>
                  </div>
                  {report.details && <p className="college-report-details">{report.details}</p>}
                  {report.reviewReason && <p className="college-report-details">Admin review: {report.reviewReason}</p>}
                  <small>
                    Submitted {report.reportedAt ? new Date(report.reportedAt).toLocaleString() : "date unavailable"}
                    {report.reviewedAt && ` · Reviewed ${new Date(report.reviewedAt).toLocaleString()}`}
                  </small>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Recent Opportunities */}

        <section className="recent-section">

          <div className="section-top">

            <div>
              <h2>Latest Opportunities</h2>

              <p>
                Recently added recruitment and internship opportunities
              </p>
            </div>

          </div>

          <div className="opportunity-table">
            <div className="table-header">
              <span>Opportunity</span>
              <span>Company</span>
              <span>Type</span>
              <span>Status</span>
            </div>

            {latestOpportunities.map((item) => (
              <div className="table-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {isInternshipOpportunity(item.type) ? item.duration : `${item.openings} openings`}
                  </small>
                </div>
                <span>{item.company}</span>
                <span className={isInternshipOpportunity(item.type) ? "internship-label" : "job-label"}>
                  {item.type}
                </span>
                <span className="active-label">Active</span>
              </div>
            ))}

            {latestOpportunities.length === 0 && (
              <div className="opportunities-empty">
                <h2>No verified opportunities yet</h2>
                <p>Verified jobs, internships, part-time roles, and freelance projects will appear here.</p>
              </div>
            )}

          </div>

        </section>

        </>}
      </main>

    </div>
  );
}

export default CollegeDashboard;
