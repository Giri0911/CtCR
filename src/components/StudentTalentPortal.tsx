"use client";

import { useCallback, useEffect, useState } from "react";
import { Link } from "../next-router-compat";
import { api } from "../api/client";
import { MAX_VERIFICATION_DOCUMENT_SIZE, readVerificationDocument } from "../Data/verificationRequests.js";
import { parseStudentRosterCsv, studentRosterCsvTemplate } from "../Data/studentRosterCsv.js";
import StudentLearningToolsPanel from "./StudentLearningToolsPanel";

const currentYear = new Date().getFullYear();
const currentDate = new Date().toISOString().slice(0, 10);
const emptyPassport = {
  studentName: "",
  studentNumber: "",
  programName: "",
  graduationYear: String(currentYear),
  cgpa: "",
  resumeUrl: "",
  placementStatus: "not_placed",
  bio: "",
  technicalSkills: "",
  softSkills: "",
  projects: "",
  isPublic: false
};

function splitSkills(value) {
  return value.split(",").map((skill) => skill.trim()).filter(Boolean);
}

function parseProjects(value) {
  return value.split("\n").map((line) => {
    const [title = "", description = "", url = ""] = line.split("|").map((part) => part.trim());
    return { title, description, url };
  }).filter((project) => project.title);
}

function toFormValue(passport) {
  return {
    studentName: passport.studentName === "Student profile" ? "" : passport.studentName,
    studentNumber: passport.studentNumber || "",
    programName: passport.programName,
    graduationYear: String(passport.graduationYear),
    cgpa: passport.cgpa === "" || passport.cgpa == null ? "" : String(passport.cgpa),
    resumeUrl: passport.resumeUrl || "",
    placementStatus: passport.placementStatus || "not_placed",
    bio: passport.bio || "",
    technicalSkills: passport.technicalSkills.join(", "),
    softSkills: passport.softSkills.join(", "),
    projects: passport.projects.map((project) =>
      [project.title, project.description, project.url].filter(Boolean).join(" | ")
    ).join("\n"),
    isPublic: passport.isPublic
  };
}

function StudentCertificatesPanel({ passport }) {
  const [isOpen, setIsOpen] = useState(false);
  const [certificates, setCertificates] = useState([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const toggleCertificates = async () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setError("");
    try {
      setCertificates(await api.getStudentCertificates(passport.id));
      setIsOpen(true);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  const addCertificate = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = form.elements.document.files[0];
    if (!file) {
      setError("Choose the certificate document to upload.");
      return;
    }
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setError("Upload a PDF, JPG, or PNG certificate.");
      return;
    }
    if (file.size > MAX_VERIFICATION_DOCUMENT_SIZE) {
      setError(`Certificate files must be ${Math.round(MAX_VERIFICATION_DOCUMENT_SIZE / 1024)} KB or smaller.`);
      return;
    }

    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const document = await readVerificationDocument(file);
      await api.addStudentCertificate(passport.id, {
        title: String(formData.get("title") || "").trim(),
        issuer: String(formData.get("issuer") || "").trim(),
        issueDate: String(formData.get("issueDate") || ""),
        credentialId: String(formData.get("credentialId") || "").trim(),
        document
      });
      setCertificates(await api.getStudentCertificates(passport.id));
      form.reset();
      setFeedback("Certificate uploaded. Its verification code is ready to share.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCertificate = async (certificate) => {
    setError("");
    try {
      await api.deleteStudentCertificate(passport.id, certificate.id);
      setCertificates((current) => current.filter((item) => item.id !== certificate.id));
      setFeedback("Certificate removed.");
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  return (
    <div className="student-certificates">
      <button type="button" onClick={toggleCertificates}>
        {isOpen ? "Hide certificates" : "Manage certificates"}
      </button>
      {error && <p className="student-talent-error" role="alert">{error}</p>}
      {feedback && <p className="student-talent-feedback" role="status">{feedback}</p>}
      {isOpen && (
        <div className="student-certificate-list">
          <form className="student-certificate-form" onSubmit={addCertificate}>
            <label>
              Certificate title
              <input name="title" maxLength={200} required />
            </label>
            <label>
              Issuer
              <input name="issuer" maxLength={200} required />
            </label>
            <label>
              Issue date
              <input name="issueDate" type="date" max={currentDate} required />
            </label>
            <label>
              Credential ID <span>(optional)</span>
              <input name="credentialId" maxLength={150} />
            </label>
            <label className="student-certificate-file">
              Certificate file <span>PDF, JPG, or PNG; up to 300 KB</span>
              <input name="document" type="file" accept="application/pdf,image/jpeg,image/png" required />
            </label>
            <button type="submit" disabled={isSaving}>
              {isSaving ? "Uploading..." : "Upload certificate"}
            </button>
          </form>
          {certificates.length === 0 ? (
            <p className="student-talent-empty">No certificates have been added.</p>
          ) : certificates.map((certificate) => (
            <article className="student-certificate-card" key={certificate.id}>
              <div>
                <strong>{certificate.title}</strong>
                <span>{certificate.issuer} · {certificate.issueDate}</span>
                {certificate.credentialId && <small>Credential ID: {certificate.credentialId}</small>}
              </div>
              <div className="student-certificate-actions">
                <a href={certificate.documentDataUrl} download={certificate.fileName}>Download file</a>
                <Link to={`/verify-certificate?code=${encodeURIComponent(certificate.verificationCode)}`}>
                  Verification record
                </Link>
                <button type="button" onClick={() => deleteCertificate(certificate)}>Remove</button>
              </div>
            </article>
          ))}
          <p className="student-talent-note">
            The verification code confirms a college-submitted record; it does not independently confirm the issuer.
          </p>
        </div>
      )}
    </div>
  );
}

function StudentTalentPortal({ accountType }) {
  const [passports, setPassports] = useState([]);
  const [form, setForm] = useState(emptyPassport);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const isCollege = accountType === "college";

  const loadPassports = useCallback(async () => {
    setIsLoading(true);
    try {
      setPassports(await api.getStudentPassports());
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadPassports);
  }, [loadPassports]);

  const resetForm = () => {
    setForm({ ...emptyPassport, graduationYear: String(currentYear) });
    setEditingId(null);
    setShowForm(false);
  };

  const submitPassport = async (event) => {
    event.preventDefault();
    const projectError = parseProjects(form.projects).length > 20;
    if (projectError) {
      setError("Add no more than 20 projects.");
      return;
    }
    const passport = {
      studentName: form.studentName.trim(),
      studentNumber: form.studentNumber.trim(),
      programName: form.programName.trim(),
      graduationYear: Number(form.graduationYear),
      cgpa: form.cgpa === "" ? null : Number(form.cgpa),
      resumeUrl: form.resumeUrl.trim(),
      placementStatus: form.placementStatus,
      bio: form.bio.trim(),
      technicalSkills: splitSkills(form.technicalSkills),
      softSkills: splitSkills(form.softSkills),
      projects: parseProjects(form.projects),
      isPublic: form.isPublic
    };
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const saved = editingId
        ? await api.updateStudentPassport(editingId, passport)
        : await api.createStudentPassport(passport);
      setPassports((current) => editingId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current]);
      resetForm();
      setFeedback(editingId ? "Student passport updated." : "Student passport created.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const startEditing = (passport) => {
    setForm(toFormValue(passport));
    setEditingId(passport.id);
    setShowForm(true);
    setError("");
  };

  const deletePassport = async (passport) => {
    if (!window.confirm(`Delete ${passport.studentName}'s passport and its certificate records?`)) return;
    setError("");
    try {
      await api.deleteStudentPassport(passport.id);
      setPassports((current) => current.filter((item) => item.id !== passport.id));
      setFeedback("Student passport and its certificate records were removed.");
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const importRosterCsv = async (event) => {
    const fileInput = event.currentTarget;
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setFeedback("");
      setError("Choose a CSV file.");
      return;
    }
    if (file.size > 500 * 1024) {
      setFeedback("");
      setError("CSV files must be 500 KB or smaller.");
      return;
    }

    setError("");
    setFeedback("");
    setIsImporting(true);
    try {
      const students = parseStudentRosterCsv(await file.text());
      const result = await api.importStudentPassports(students);
      setPassports((current) => [...result.students, ...current]);
      setFeedback(`${result.imported} student${result.imported === 1 ? "" : "s"} imported. All imported profiles are private by default.`);
    } catch (importError) {
      setError(importError.message);
    } finally {
      setIsImporting(false);
    }
  };

  const [rosterSearch, setRosterSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState("all");
  const filteredPassports = passports.filter((passport) => {
    const query = rosterSearch.trim().toLowerCase();
    const matchesSearch = !query || [
      passport.studentName,
      passport.studentNumber,
      passport.programName,
      passport.graduationYear,
      ...passport.technicalSkills,
      ...passport.softSkills
    ].some((value) => String(value || "").toLowerCase().includes(query));
    return matchesSearch &&
      (placementFilter === "all" || passport.placementStatus === placementFilter);
  });
  const placementTotals = {
    total: passports.length,
    placed: passports.filter((passport) => passport.placementStatus === "placed").length,
    inProcess: passports.filter((passport) => passport.placementStatus === "in_process").length,
    notPlaced: passports.filter((passport) => !passport.placementStatus || passport.placementStatus === "not_placed").length,
    other: passports.filter((passport) => ["higher_studies", "not_seeking"].includes(passport.placementStatus)).length
  };
  const programPlacementCounts = new Map();
  passports.forEach((passport) => {
    const programName = passport.programName || "Unspecified program";
    const summary = programPlacementCounts.get(programName) || {
      programName,
      total: 0,
      placed: 0,
      inProcess: 0,
      notPlaced: 0,
      other: 0
    };
    summary.total += 1;
    if (passport.placementStatus === "placed") summary.placed += 1;
    else if (passport.placementStatus === "in_process") summary.inProcess += 1;
    else if (["higher_studies", "not_seeking"].includes(passport.placementStatus)) summary.other += 1;
    else summary.notPlaced += 1;
    programPlacementCounts.set(programName, summary);
  });
  const programPlacementRows = [...programPlacementCounts.values()]
    .sort((first, second) => first.programName.localeCompare(second.programName));

  return (
    <section className="student-talent-portal" id="student-passports">
      <div className="student-talent-heading">
        <div>
          <p>{isCollege ? "STUDENT CAPABILITY" : "CAMPUS TALENT"}</p>
          <h2>{isCollege ? "Student skill passports" : "Student talent directory"}</h2>
          <span>{isCollege
            ? "Build student profiles, document skills and projects, and share selected passports with employers."
            : "Explore college-shared student profiles, skills, projects, and credentials."}</span>
        </div>
        {isCollege && (
          <div className="student-roster-heading-actions">
            <a
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(studentRosterCsvTemplate)}`}
              download="student-roster-template.csv"
            >
              Download CSV template
            </a>
            <label className="student-roster-import">
              {isImporting ? "Importing..." : "Import CSV"}
              <input type="file" accept=".csv,text/csv" onChange={importRosterCsv} disabled={isImporting} />
            </label>
            <button type="button" onClick={() => {
              if (showForm) resetForm();
              else setShowForm(true);
            }}>
              {showForm ? "Cancel" : "Add student"}
            </button>
          </div>
        )}
      </div>
      {error && <p className="student-talent-error" role="alert">{error}</p>}
      {feedback && <p className="student-talent-feedback" role="status">{feedback}</p>}
      {isCollege && (
        <p className="student-roster-import-note">
          CSV imports accept up to 100 rows. Required columns: studentName, programName, graduationYear.
          Placement values: not_placed, in_process, placed, higher_studies, not_seeking.
          Imported records stay private by default.
        </p>
      )}
      {isCollege && showForm && (
        <form className="student-passport-form" onSubmit={submitPassport}>
          <label>
            Student name
            <input maxLength={150} value={form.studentName} onChange={(event) => setForm({ ...form, studentName: event.target.value })} placeholder="Full student name" required />
          </label>
          <label>
            Student ID <span>College roll number or identifier</span>
            <input maxLength={100} value={form.studentNumber} onChange={(event) => setForm({ ...form, studentNumber: event.target.value })} />
          </label>
          <label>
            Program / course
            <input maxLength={150} value={form.programName} onChange={(event) => setForm({ ...form, programName: event.target.value })} required />
          </label>
          <label>
            Expected graduation year
            <input type="number" min={2000} max={2100} value={form.graduationYear} onChange={(event) => setForm({ ...form, graduationYear: event.target.value })} required />
          </label>
          <label>
            CGPA <span>Optional, on a 10-point scale</span>
            <input type="number" min="0" max="10" step="0.01" value={form.cgpa} onChange={(event) => setForm({ ...form, cgpa: event.target.value })} />
          </label>
          <label>
            Resume link <span>Optional; HTTPS link</span>
            <input type="url" maxLength={1000} value={form.resumeUrl} onChange={(event) => setForm({ ...form, resumeUrl: event.target.value })} placeholder="https://..." />
          </label>
          <label>
            Placement status
            <select value={form.placementStatus} onChange={(event) => setForm({ ...form, placementStatus: event.target.value })}>
              <option value="not_placed">Not placed</option>
              <option value="in_process">In process</option>
              <option value="placed">Placed</option>
              <option value="higher_studies">Higher studies</option>
              <option value="not_seeking">Not seeking placement</option>
            </select>
          </label>
          <label>
            Technical skills <span>Comma-separated, up to 30</span>
            <input value={form.technicalSkills} onChange={(event) => setForm({ ...form, technicalSkills: event.target.value })} placeholder="Python, SQL, React" />
          </label>
          <label>
            Transferable skills <span>Comma-separated, up to 30</span>
            <input value={form.softSkills} onChange={(event) => setForm({ ...form, softSkills: event.target.value })} placeholder="Communication, teamwork" />
          </label>
          <label className="student-passport-visibility">
            <input type="checkbox" checked={form.isPublic} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} />
            Share this anonymous skill profile with companies and anyone with its unique link
          </label>
          <p className="student-talent-note student-passport-wide">
            Student name, ID, CGPA, resume link, and placement status are managed by your college and are not included in anonymous public passports.
          </p>
          <button type="submit" disabled={isSaving}>
            {isSaving ? "Saving..." : editingId ? "Save changes" : "Create passport"}
          </button>
        </form>
      )}
      {isLoading ? (
        <p className="student-talent-empty">Loading student passports...</p>
      ) : passports.length === 0 ? (
        <p className="student-talent-empty">
          {isCollege ? "No student passports have been created yet." : "No colleges have shared student passports yet."}
        </p>
      ) : (
        <>
        {isCollege && (
          <section className="placement-summary" aria-labelledby="placement-summary-heading">
            <div className="placement-summary-heading">
              <div>
                <h3 id="placement-summary-heading">Placement overview</h3>
                <p>Current outcomes recorded by your college team.</p>
              </div>
            </div>
            <div className="placement-summary-kpis">
              <article><span>Total students</span><strong>{placementTotals.total}</strong></article>
              <article><span>Placed</span><strong>{placementTotals.placed}</strong></article>
              <article><span>In process</span><strong>{placementTotals.inProcess}</strong></article>
              <article><span>Not placed</span><strong>{placementTotals.notPlaced}</strong></article>
              <article><span>Other pathways</span><strong>{placementTotals.other}</strong></article>
            </div>
            <div className="placement-program-breakdown">
              <h4>Outcomes by program</h4>
              <div className="placement-program-table-wrap">
                <table>
                  <thead>
                    <tr><th>Program</th><th>Students</th><th>Placed</th><th>In process</th><th>Not placed</th><th>Other</th></tr>
                  </thead>
                  <tbody>
                    {programPlacementRows.map((program) => (
                      <tr key={program.programName}>
                        <th scope="row">{program.programName}</th>
                        <td>{program.total}</td>
                        <td>{program.placed}</td>
                        <td>{program.inProcess}</td>
                        <td>{program.notPlaced}</td>
                        <td>{program.other}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
        {isCollege && (
          <div className="student-roster-controls" aria-label="Filter student roster">
            <input
              type="search"
              value={rosterSearch}
              onChange={(event) => setRosterSearch(event.target.value)}
              placeholder="Search name, student ID, program, or skill"
              aria-label="Search student roster"
            />
            <select
              value={placementFilter}
              onChange={(event) => setPlacementFilter(event.target.value)}
              aria-label="Filter by placement status"
            >
              <option value="all">All placement statuses</option>
              <option value="not_placed">Not placed</option>
              <option value="in_process">In process</option>
              <option value="placed">Placed</option>
              <option value="higher_studies">Higher studies</option>
              <option value="not_seeking">Not seeking placement</option>
            </select>
          </div>
        )}
        {filteredPassports.length === 0 ? (
          <p className="student-talent-empty">No students match these filters.</p>
        ) : (
        <div className="student-passport-list">
          {filteredPassports.map((passport) => (
            <article className="student-passport-card" key={passport.id}>
              <div className="student-passport-title">
                <div>
                  <span>{passport.collegeName} · Class of {passport.graduationYear}</span>
                  <h3>{passport.studentName === "Student profile" ? "Student profile" : passport.studentName}</h3>
                  <strong>{passport.programName}</strong>
                </div>
                {isCollege && <span className={`student-passport-visibility-badge${passport.isPublic ? " public" : ""}`}>
                  {passport.isPublic ? "Public" : "Private"}
                </span>}
              </div>
              {isCollege && (
                <dl className="student-roster-details">
                  {passport.studentNumber && <div><dt>Student ID</dt><dd>{passport.studentNumber}</dd></div>}
                  {passport.cgpa !== "" && passport.cgpa != null && <div><dt>CGPA</dt><dd>{passport.cgpa} / 10</dd></div>}
                  <div>
                    <dt>Placement status</dt>
                    <dd>{({
                      not_placed: "Not placed",
                      in_process: "In process",
                      placed: "Placed",
                      higher_studies: "Higher studies",
                      not_seeking: "Not seeking placement"
                    })[passport.placementStatus] || "Not placed"}</dd>
                  </div>
                  {passport.resumeUrl && (
                    <div><dt>Resume</dt><dd><a href={passport.resumeUrl} target="_blank" rel="noopener noreferrer">Open resume</a></dd></div>
                  )}
                </dl>
              )}
              {passport.bio && <p>{passport.bio}</p>}
              {passport.technicalSkills.length > 0 && (
                <div className="student-skill-group">
                  <strong>Technical</strong>
                  <div>{passport.technicalSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
                </div>
              )}
              {passport.softSkills.length > 0 && (
                <div className="student-skill-group">
                  <strong>Transferable</strong>
                  <div>{passport.softSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
                </div>
              )}
              {passport.projects.length > 0 && (
                <div className="student-project-list">
                  <strong>Projects</strong>
                  {passport.projects.map((project) => (
                    <div key={`${passport.id}-${project.title}`}>
                      <span>{project.title}</span>
                      {project.description && <small>{project.description}</small>}
                      {project.url && <a href={project.url} target="_blank" rel="noopener noreferrer">View project</a>}
                    </div>
                  ))}
                </div>
              )}
              {isCollege ? (
                <>
                  <div className="student-passport-actions">
                    <button type="button" onClick={() => startEditing(passport)}>Edit passport</button>
                    <button type="button" onClick={() => deletePassport(passport)}>Delete</button>
                    {passport.isPublic && (
                      <Link to={`/student-passport?code=${encodeURIComponent(passport.publicCode)}`}>Open public passport</Link>
                    )}
                  </div>
                  <StudentLearningToolsPanel passport={passport} />
                  <StudentCertificatesPanel passport={passport} />
                </>
              ) : (
                <Link className="student-public-passport-link" to={`/student-passport?code=${encodeURIComponent(passport.publicCode)}`}>
                  Open shared skill passport
                </Link>
              )}
            </article>
          ))}
        </div>
        )}
        </>
      )}
    </section>
  );
}

export default StudentTalentPortal;
