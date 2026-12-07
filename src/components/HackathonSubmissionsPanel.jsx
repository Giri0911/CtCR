"use client";

import { useState } from "react";
import { api } from "../api/client.js";

const submissionStatuses = [
  ["submitted", "Submitted"],
  ["shortlisted", "Shortlisted"],
  ["winner", "Winner"]
];

function HackathonSubmissionsPanel({ accountType, industryEvent }) {
  const [isOpen, setIsOpen] = useState(false);
  const [submissions, setSubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const isCompany = accountType === "company";

  const loadSubmissions = async () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      setSubmissions(await api.getHackathonSubmissions(industryEvent.id));
      setIsOpen(true);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  };

  const submitProject = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const project = {
      teamName: String(formData.get("teamName") || "").trim(),
      projectTitle: String(formData.get("projectTitle") || "").trim(),
      description: String(formData.get("description") || "").trim(),
      projectUrl: String(formData.get("projectUrl") || "").trim()
    };
    setError("");
    setFeedback("");
    try {
      const created = await api.submitHackathonProject(industryEvent.id, project);
      setSubmissions((current) => [...current, created]);
      form.reset();
      setFeedback("Project submitted.");
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const saveEvaluation = async (event, submission) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const scoreValue = String(formData.get("score") || "").trim();
    const evaluation = {
      score: scoreValue ? Number(scoreValue) : null,
      status: String(formData.get("status") || "submitted"),
      judgeFeedback: String(formData.get("judgeFeedback") || "").trim()
    };
    setError("");
    setFeedback("");
    try {
      const updated = await api.updateHackathonEvaluation(
        industryEvent.id,
        submission.id,
        evaluation
      );
      setSubmissions((current) => current.map((item) =>
        item.id === updated.id ? updated : item
      ));
      setFeedback(`Evaluation saved for ${submission.teamName}.`);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <div className="hackathon-submissions">
      <button type="button" onClick={loadSubmissions} disabled={isLoading}>
        {isLoading
          ? "Loading submissions..."
          : isCompany
            ? isOpen ? "Hide submissions" : "Manage submissions"
            : isOpen ? "Hide project submissions" : "Submit or view projects"}
      </button>
      {error && <p className="industry-event-feedback error" role="alert">{error}</p>}
      {feedback && <p className="industry-event-feedback" role="status">{feedback}</p>}
      {isOpen && (
        <div className="hackathon-submission-list">
          {!isCompany && !industryEvent.eventEnded && (
            <form className="hackathon-submission-form" onSubmit={submitProject}>
              <h4>Submit a team project</h4>
              <label>
                Team name
                <input name="teamName" maxLength="120" required />
              </label>
              <label>
                Project title
                <input name="projectTitle" maxLength="200" required />
              </label>
              <label className="hackathon-submission-wide">
                Project summary
                <textarea name="description" rows="3" maxLength="2000" required />
              </label>
              <label className="hackathon-submission-wide">
                Demo or repository link <span>(optional; HTTPS only)</span>
                <input name="projectUrl" type="url" maxLength="1000" placeholder="https://..." />
              </label>
              <button type="submit">Submit project</button>
            </form>
          )}
          {submissions.length === 0 ? (
            <p className="industry-event-empty">
              {isCompany ? "No teams have submitted a project yet." : "Your college has not submitted a team project yet."}
            </p>
          ) : submissions.map((submission) => (
            <article className="hackathon-submission-card" key={submission.id}>
              <div>
                <span className={`hackathon-submission-status ${submission.status}`}>
                  {submissionStatuses.find(([value]) => value === submission.status)?.[1] || submission.status}
                </span>
                {isCompany && <strong>{submission.collegeName} · {submission.teamName}</strong>}
                {!isCompany && <strong>{submission.teamName}</strong>}
              </div>
              <h4>{submission.projectTitle}</h4>
              <p>{submission.description}</p>
              {submission.projectUrl && (
                <a className="industry-event-link" href={submission.projectUrl} target="_blank" rel="noopener noreferrer">
                  View project
                </a>
              )}
              {isCompany && industryEvent.eventEnded ? (
                <form className="hackathon-evaluation-form" onSubmit={(event) => saveEvaluation(event, submission)}>
                  <label>
                    Score
                    <input name="score" type="number" min="0" max="100" step="0.1" defaultValue={submission.score ?? ""} />
                  </label>
                  <label>
                    Result
                    <select name="status" defaultValue={submission.status}>
                      {submissionStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="hackathon-submission-wide">
                    Judge feedback
                    <textarea name="judgeFeedback" rows="2" maxLength="1000" defaultValue={submission.judgeFeedback || ""} />
                  </label>
                  <button type="submit">Save evaluation</button>
                </form>
              ) : (
                <div className="hackathon-submission-result">
                  {submission.score != null && <span>Score: {submission.score}/100</span>}
                  {submission.judgeFeedback && <p>{submission.judgeFeedback}</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default HackathonSubmissionsPanel;
