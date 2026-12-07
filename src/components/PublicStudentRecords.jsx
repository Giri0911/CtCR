"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "../next-router-compat.jsx";
import { api } from "../api/client.js";

function StudentPassportViewer() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";
  const [passport, setPassport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!code) return;
    api.getPublicStudentPassport(code)
      .then(setPassport)
      .catch((loadError) => setError(loadError.message));
  }, [code]);

  if (!code) return <main className="public-student-record"><p role="alert">A passport code is required.</p></main>;
  if (error) return <main className="public-student-record"><p role="alert">{error}</p></main>;
  if (!passport) return <main className="public-student-record"><p>Loading student passport...</p></main>;

  return (
    <main className="public-student-record">
      <Link to="/company">CampusXCompany</Link>
      <section>
        <p>PUBLIC STUDENT SKILL PASSPORT</p>
        <h1>{passport.studentName}</h1>
        <h2>{passport.programName} · Class of {passport.graduationYear}</h2>
        <span>{passport.collegeName}</span>
        {passport.bio && <p>{passport.bio}</p>}
        <div className="student-skill-group">
          <strong>Technical skills</strong>
          <div>{passport.technicalSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
        </div>
        <div className="student-skill-group">
          <strong>Transferable skills</strong>
          <div>{passport.softSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
        </div>
        {passport.projects.length > 0 && (
          <div className="student-project-list">
            <strong>Projects</strong>
            {passport.projects.map((project) => (
              <article key={project.title}>
                <span>{project.title}</span>
                {project.description && <small>{project.description}</small>}
                {project.url && <a href={project.url} target="_blank" rel="noopener noreferrer">Open project</a>}
              </article>
            ))}
          </div>
        )}
        {passport.certificates.length > 0 && (
          <div className="student-project-list">
            <strong>College-submitted certificates</strong>
            {passport.certificates.map((certificate) => (
              <article key={certificate.verificationCode}>
                <span>{certificate.title} · {certificate.issuer}</span>
                <small>Issued {certificate.issueDate}</small>
                <Link to={`/verify-certificate?code=${encodeURIComponent(certificate.verificationCode)}`}>
                  Check certificate record
                </Link>
              </article>
            ))}
            <p className="student-talent-note">
              A verification code confirms a record submitted by the college; issuers are not independently contacted.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

function StudentCertificateVerifier() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";
  const [certificate, setCertificate] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!code) return;
    api.verifyStudentCertificate(code)
      .then(setCertificate)
      .catch((loadError) => setError(loadError.message));
  }, [code]);

  if (!code) return <main className="public-student-record"><p role="alert">A certificate verification code is required.</p></main>;
  if (error) return <main className="public-student-record"><p role="alert">{error}</p></main>;
  if (!certificate) return <main className="public-student-record"><p>Checking certificate record...</p></main>;

  return (
    <main className="public-student-record">
      <Link to={`/student-passport?code=${encodeURIComponent(certificate.passportCode || "")}`}>Student passport</Link>
      <section>
        <p>CERTIFICATE RECORD FOUND</p>
        <h1>{certificate.title}</h1>
        <h2>{certificate.studentName}</h2>
        <span>{certificate.collegeName}</span>
        <dl>
          <div><dt>Issuer</dt><dd>{certificate.issuer}</dd></div>
          <div><dt>Issue date</dt><dd>{certificate.issueDate}</dd></div>
          {certificate.credentialId && <div><dt>Credential ID</dt><dd>{certificate.credentialId}</dd></div>}
          <div><dt>Verification code</dt><dd>{certificate.verificationCode}</dd></div>
        </dl>
        <p className="student-talent-note">{certificate.authenticityNote}</p>
      </section>
    </main>
  );
}

export { StudentCertificateVerifier, StudentPassportViewer };
