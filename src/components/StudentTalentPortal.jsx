"use client";

import { useCallback, useEffect, useState } from "react";
import { Link } from "../next-router-compat.jsx";
import { api } from "../api/client.js";
import { MAX_VERIFICATION_DOCUMENT_SIZE, readVerificationDocument } from "../Data/verificationRequests.js";
import StudentLearningToolsPanel from "./StudentLearningToolsPanel.jsx";

const currentYear = new Date().getFullYear();
const currentDate = new Date().toISOString().slice(0, 10);
const emptyPassport = {
  studentName: "",
  programName: "",
  graduationYear: String(currentYear),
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
    studentName: passport.studentName,
    programName: passport.programName,
    graduationYear: String(passport.graduationYear),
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
              <input name="title" maxLength="200" required />
            </label>
            <label>
              Issuer
              <input name="issuer" maxLength="200" required />
            </label>
            <label>
              Issue date
              <input name="issueDate" type="date" max={currentDate} required />
            </label>
            <label>
              Credential ID <span>(optional)</span>
              <input name="credentialId" maxLength="150" />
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
      programName: form.programName.trim(),
      graduationYear: Number(form.graduationYear),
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
          <button type="button" onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}>
            {showForm ? "Cancel" : "Add student"}
          </button>
        )}
      </div>
      {error && <p className="student-talent-error" role="alert">{error}</p>}
      {feedback && <p className="student-talent-feedback" role="status">{feedback}</p>}
      {isCollege && showForm && (
        <form className="student-passport-form" onSubmit={submitPassport}>
          <label>
            Student name
            <input maxLength="150" value={form.studentName} onChange={(event) => setForm({ ...form, studentName: event.target.value })} required />
          </label>
          <label>
            Program / course
            <input maxLength="150" value={form.programName} onChange={(event) => setForm({ ...form, programName: event.target.value })} required />
          </label>
          <label>
            Expected graduation year
            <input type="number" min="2000" max="2100" value={form.graduationYear} onChange={(event) => setForm({ ...form, graduationYear: event.target.value })} required />
          </label>
          <label className="student-passport-wide">
            Profile summary
            <textarea maxLength="1000" rows="3" value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
          </label>
          <label>
            Technical skills <span>Comma-separated, up to 30</span>
            <input value={form.technicalSkills} onChange={(event) => setForm({ ...form, technicalSkills: event.target.value })} placeholder="Python, SQL, React" />
          </label>
          <label>
            Transferable skills <span>Comma-separated, up to 30</span>
            <input value={form.softSkills} onChange={(event) => setForm({ ...form, softSkills: event.target.value })} placeholder="Communication, teamwork" />
          </label>
          <label className="student-passport-wide">
            Projects <span>One per line: title | summary | https://demo-link (link optional)</span>
            <textarea rows="4" value={form.projects} onChange={(event) => setForm({ ...form, projects: event.target.value })} placeholder="Campus Navigator | Accessible campus maps | https://example.com" />
          </label>
          <label className="student-passport-visibility">
            <input type="checkbox" checked={form.isPublic} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} />
            Share this passport with companies and anyone with its unique link
          </label>
          <p className="student-talent-note student-passport-wide">
            Passports are private by default. Public profiles do not expose student email addresses.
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
        <div className="student-passport-list">
          {passports.map((passport) => (
            <article className="student-passport-card" key={passport.id}>
              <div className="student-passport-title">
                <div>
                  <span>{passport.collegeName} · Class of {passport.graduationYear}</span>
                  <h3>{passport.studentName}</h3>
                  <strong>{passport.programName}</strong>
                </div>
                {isCollege && <span className={`student-passport-visibility-badge${passport.isPublic ? " public" : ""}`}>
                  {passport.isPublic ? "Public" : "Private"}
                </span>}
              </div>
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
    </section>
  );
}

export default StudentTalentPortal;
