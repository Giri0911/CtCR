"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client.js";

const internshipStatuses = [
  ["planned", "Planned"],
  ["in_progress", "In progress"],
  ["completed", "Completed"],
  ["withdrawn", "Withdrawn"]
];

function StudentInternshipsPortal({ accountType }) {
  const [internships, setInternships] = useState([]);
  const [passports, setPassports] = useState([]);
  const [reports, setReports] = useState({});
  const [openReportId, setOpenReportId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const isCollege = accountType === "college";

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [nextInternships, nextPassports] = await Promise.all([
        api.getStudentInternships(),
        isCollege ? api.getStudentPassports() : Promise.resolve([])
      ]);
      setInternships(nextInternships);
      setPassports(nextPassports);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [isCollege]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const createInternship = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const created = await api.createStudentInternship(
        Number(formData.get("studentPassportId")),
        {
          title: String(formData.get("title") || "").trim(),
          companyEmail: String(formData.get("companyEmail") || "").trim(),
          mentorName: String(formData.get("mentorName") || "").trim(),
          startDate: String(formData.get("startDate") || ""),
          endDate: String(formData.get("endDate") || ""),
          goals: String(formData.get("goals") || "").trim()
        }
      );
      setInternships((current) => [created, ...current]);
      setShowCreateForm(false);
      setFeedback("Internship record created and assigned to the company account.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const saveProgress = async (event, internship) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setFeedback("");
    try {
      const report = await api.submitStudentInternshipReport(internship.id, {
        progressPercent: Number(formData.get("progressPercent")),
        summary: String(formData.get("summary") || "").trim(),
        mentorFeedback: String(formData.get("mentorFeedback") || "").trim()
      });
      setReports((current) => ({
        ...current,
        [internship.id]: [report, ...(current[internship.id] || [])]
      }));
      setInternships((current) => current.map((item) => item.id === internship.id
        ? { ...item, progressPercent: report.progressPercent, status: item.status === "planned" ? "in_progress" : item.status }
        : item));
      setFeedback(`Progress report saved for ${internship.studentName}.`);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const saveStatus = async (event, internship) => {
    event.preventDefault();
    const status = String(new FormData(event.currentTarget).get("status") || "");
    setError("");
    setFeedback("");
    try {
      const updated = await api.updateStudentInternshipStatus(internship.id, status);
      setInternships((current) => current.map((item) => item.id === updated.id
        ? { ...item, status: updated.status, progressPercent: updated.progressPercent }
        : item));
      setFeedback(`Internship status updated for ${internship.studentName}.`);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const toggleReports = async (internship) => {
    if (openReportId === internship.id) {
      setOpenReportId(null);
      return;
    }
    setError("");
    try {
      const history = await api.getStudentInternshipReports(internship.id);
      setReports((current) => ({ ...current, [internship.id]: history }));
      setOpenReportId(internship.id);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  return (
    <section className="student-internships-portal" id="student-internships">
      <div className="student-internships-heading">
        <div>
          <p>WORK-BASED LEARNING</p>
          <h2>{isCollege ? "Internship progress tracking" : "Assigned student internships"}</h2>
          <span>{isCollege
            ? "Record placements, assign company mentors, and follow progress through completion."
            : "Post periodic progress reports and mentor feedback for students assigned to your company."}</span>
        </div>
        {isCollege && (
          <button type="button" onClick={() => setShowCreateForm((current) => !current)}>
            {showCreateForm ? "Cancel" : "Add internship"}
          </button>
        )}
      </div>
      {error && <p className="student-talent-error" role="alert">{error}</p>}
      {feedback && <p className="student-talent-feedback" role="status">{feedback}</p>}
      {isCollege && showCreateForm && (
        <form className="student-internship-form" onSubmit={createInternship}>
          <label>
            Student passport
            <select name="studentPassportId" required defaultValue="">
              <option value="" disabled>Select a student</option>
              {passports.map((passport) => (
                <option key={passport.id} value={passport.id}>
                  {passport.studentName} · {passport.programName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Internship title
            <input name="title" maxLength="200" required placeholder="Software engineering intern" />
          </label>
          <label>
            Company account email
            <input name="companyEmail" type="email" required placeholder="mentor@company.com" />
          </label>
          <label>
            Assigned mentor
            <input name="mentorName" maxLength="150" required />
          </label>
          <label>
            Start date
            <input name="startDate" type="date" required />
          </label>
          <label>
            End date
            <input name="endDate" type="date" required />
          </label>
          <label className="student-internship-wide">
            Learning goals
            <textarea name="goals" rows="3" maxLength="1000" />
          </label>
          {passports.length === 0 && (
            <p className="student-talent-note student-internship-wide">
              Create a student passport before adding an internship.
            </p>
          )}
          <button type="submit" disabled={isSaving || passports.length === 0}>
            {isSaving ? "Saving..." : "Create internship record"}
          </button>
        </form>
      )}
      {isLoading ? (
        <p className="student-talent-empty">Loading internship records...</p>
      ) : internships.length === 0 ? (
        <p className="student-talent-empty">
          {isCollege ? "No student internships are being tracked yet." : "No student internships have been assigned to your company."}
        </p>
      ) : (
        <div className="student-internship-list">
          {internships.map((internship) => (
            <article className="student-internship-card" key={internship.id}>
              <div className="student-internship-card-heading">
                <div>
                  <span>{internship.companyName} · {internship.startDate} to {internship.endDate}</span>
                  <h3>{internship.title}</h3>
                  <strong>{internship.studentName} · {internship.programName}</strong>
                  <small>{internship.collegeName} · Mentor: {internship.mentorName}</small>
                </div>
                <span className={`student-internship-status ${internship.status}`}>
                  {internshipStatuses.find(([value]) => value === internship.status)?.[1] || internship.status}
                </span>
              </div>
              {internship.goals && <p>{internship.goals}</p>}
              <div className="student-internship-progress" aria-label={`${internship.progressPercent}% complete`}>
                <div><span style={{ width: `${internship.progressPercent}%` }} /></div>
                <strong>{internship.progressPercent}%</strong>
              </div>
              {isCollege ? (
                <form className="student-internship-status-form" onSubmit={(event) => saveStatus(event, internship)}>
                  <label>
                    Status
                    <select name="status" defaultValue={internship.status}>
                      {internshipStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <button type="submit">Save status</button>
                </form>
              ) : internship.status !== "completed" && internship.status !== "withdrawn" ? (
                <form className="student-internship-report-form" onSubmit={(event) => saveProgress(event, internship)}>
                  <label>
                    Progress
                    <input name="progressPercent" type="number" min="0" max="100" defaultValue={internship.progressPercent} required />
                  </label>
                  <label className="student-internship-wide">
                    Progress summary
                    <textarea name="summary" rows="2" maxLength="1500" required placeholder="Work completed since the previous check-in" />
                  </label>
                  <label className="student-internship-wide">
                    Mentor feedback
                    <textarea name="mentorFeedback" rows="2" maxLength="1000" placeholder="Feedback for the student and college" />
                  </label>
                  <button type="submit">Submit progress report</button>
                </form>
              ) : (
                <p className="student-talent-note">This internship is closed to new progress reports.</p>
              )}
              <div className="student-internship-reports">
                <button type="button" onClick={() => toggleReports(internship)}>
                  {openReportId === internship.id ? "Hide progress history" : "View progress history"}
                </button>
                {openReportId === internship.id && (
                  <div className="student-internship-report-list">
                    {(reports[internship.id] || []).length === 0 ? (
                      <p className="student-talent-empty">No progress reports have been submitted.</p>
                    ) : reports[internship.id].map((report) => (
                      <article key={report.id}>
                        <strong>{report.authorType === "company" ? "Company mentor" : "College"} · {report.progressPercent}%</strong>
                        <span>{String(report.createdAt).replace("T", " ").slice(0, 16)} UTC</span>
                        <p>{report.summary}</p>
                        {report.mentorFeedback && <small>Mentor feedback: {report.mentorFeedback}</small>}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default StudentInternshipsPortal;
