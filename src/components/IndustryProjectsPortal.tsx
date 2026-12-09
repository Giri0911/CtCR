"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

const projectCategories = [
  "Software & Product",
  "Data & AI",
  "Engineering",
  "Research",
  "Sustainability",
  "Other"
];

const projectStatusLabels = {
  open: "Open",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  pending: "Pending",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn"
};

function getStatusLabel(status) {
  return projectStatusLabels[status] || status;
}

function formatProjectDate(value) {
  if (!value) return "";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function IndustryProjectsPortal({ accountType }) {
  const isCompany = accountType === "company";
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [openInterestId, setOpenInterestId] = useState(null);
  const [openUpdateId, setOpenUpdateId] = useState(null);
  const [openCompletionId, setOpenCompletionId] = useState(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let current = true;
    api.getIndustryProjects()
      .then((items) => {
        if (current) setProjects(items);
      })
      .catch((loadError) => {
        if (current) setError(loadError.message);
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });
    return () => { current = false; };
  }, []);

  const createProject = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const created = await api.createIndustryProject({
        category: formData.get("category"),
        title: String(formData.get("title") || "").trim(),
        description: String(formData.get("description") || "").trim(),
        requiredSkills: String(formData.get("requiredSkills") || "").trim(),
        duration: String(formData.get("duration") || "").trim(),
        targetDate: formData.get("targetDate") || null
      });
      setProjects((current) => [created, ...current]);
      form.reset();
      setShowCreateForm(false);
      setFeedback("Industry project published.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const expressInterest = async (event, project) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const interest = await api.expressIndustryProjectInterest(project.id, {
        contactName: String(formData.get("contactName") || "").trim(),
        studentCount: Number(formData.get("studentCount")),
        message: String(formData.get("message") || "").trim()
      });
      setProjects((current) => current.map((item) => item.id === project.id
        ? {
            ...item,
            myInterestId: interest.id,
            myInterestStatus: interest.status,
            interests: [...item.interests, interest]
          }
        : item));
      setOpenInterestId(null);
      setFeedback(`Your college’s interest was sent to ${project.companyName}.`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateInterest = async (project, interest, status) => {
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const updated = await api.updateIndustryProjectInterest(project.id, interest.id, status);
      setProjects((current) => current.map((item) => item.id === project.id
        ? {
            ...item,
            status: status === "accepted" ? "in_progress" : item.status,
            myInterestStatus: !item.isOwner && item.myInterestId === updated.id
              ? updated.status
              : item.myInterestStatus,
            interests: item.interests.map((entry) => {
              if (entry.id === updated.id) return { ...entry, status: updated.status };
              if (status === "accepted" && entry.status === "pending") {
                return { ...entry, status: "declined" };
              }
              return entry;
            })
          }
        : item));
      setFeedback(status === "accepted"
        ? `Project accepted with ${interest.collegeName}. Progress tracking is now open.`
        : status === "withdrawn" ? "Your interest was withdrawn." : "College interest declined.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const addProgressUpdate = async (event, project) => {
    event.preventDefault();
    const form = event.currentTarget;
    const updateText = String(new FormData(form).get("updateText") || "").trim();
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const update = await api.addIndustryProjectProgressUpdate(project.id, updateText);
      setProjects((current) => current.map((item) => item.id === project.id
        ? { ...item, progressUpdates: [...item.progressUpdates, update] }
        : item));
      form.reset();
      setFeedback("Progress update saved.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const completeProject = async (event, project) => {
    event.preventDefault();
    const form = event.currentTarget;
    const summary = String(new FormData(form).get("summary") || "").trim();
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const completed = await api.completeIndustryProject(project.id, summary);
      setProjects((current) => current.map((item) => item.id === project.id
        ? { ...item, status: completed.status, completionRecord: completed.completionRecord }
        : item));
      setOpenCompletionId(null);
      setFeedback("Project completion record saved.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const cancelProject = async (project) => {
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const updated = await api.updateIndustryProjectStatus(project.id, "cancelled");
      setProjects((current) => current.map((item) => item.id === project.id
        ? {
            ...item,
            status: updated.status,
            interests: item.interests.map((interest) => interest.status === "pending"
              ? { ...interest, status: "declined" }
              : interest)
          }
        : item));
      setFeedback("Industry project cancelled.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="industry-projects-portal" id="industry-projects">
      <div className="industry-projects-heading">
        <div>
          <p>REAL-WORLD INDUSTRY PROJECTS</p>
          <h2>{isCompany ? "Publish projects for campus teams" : "Explore industry project opportunities"}</h2>
          <span>
            {isCompany
              ? "Share practical challenges with colleges, review interest, and track delivery together."
              : "Find company-sponsored challenges, propose a team, and record project progress and outcomes."}
          </span>
        </div>
        {isCompany && (
          <button type="button" onClick={() => setShowCreateForm((current) => !current)}>
            {showCreateForm ? "Cancel" : "Publish project"}
          </button>
        )}
      </div>

      {error && <p className="industry-projects-error" role="alert">{error}</p>}
      {feedback && <p className="industry-projects-feedback" role="status">{feedback}</p>}

      {isCompany && showCreateForm && (
        <form className="industry-projects-form" onSubmit={createProject}>
          <label>
            Project area
            <select name="category" defaultValue="Software & Product" required>
              {projectCategories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label>
            Project title
            <input name="title" maxLength={200} required placeholder="Example: Build a supply-chain forecasting prototype" />
          </label>
          <label>
            Duration
            <input name="duration" maxLength={120} placeholder="Example: 10-week semester project" />
          </label>
          <label>
            Target completion date
            <input name="targetDate" type="date" />
          </label>
          <label className="industry-projects-wide">
            Required skills or tools
            <input name="requiredSkills" maxLength={1000} placeholder="Example: Python, data visualization, cloud deployment" />
          </label>
          <label className="industry-projects-wide">
            Challenge and expected outcome
            <textarea name="description" rows={4} maxLength={3000} required placeholder="Describe the real-world problem, scope, deliverables, and available support." />
          </label>
          <button type="submit" disabled={isSaving}>{isSaving ? "Publishing..." : "Publish project"}</button>
        </form>
      )}

      {isLoading ? (
        <p className="industry-projects-empty">Loading industry projects…</p>
      ) : projects.length === 0 ? (
        <p className="industry-projects-empty">
          {isCompany ? "You have not published any industry projects yet." : "No open industry projects are available right now."}
        </p>
      ) : (
        <div className="industry-projects-list">
          {projects.map((project) => {
            const ownInterest = project.interests.find((interest) => interest.id === project.myInterestId);
            const isPartner = project.myInterestStatus === "accepted";
            const canUpdate = project.status === "in_progress" && (project.isOwner || isPartner);
            return (
              <article className="industry-project-card" key={project.id}>
                <div className="industry-project-card-heading">
                  <span>{project.category}</span>
                  <span className={`industry-project-status status-${project.status}`}>
                    {getStatusLabel(project.status)}
                  </span>
                </div>
                <h3>{project.title}</h3>
                <p className="industry-project-company">{project.companyName}</p>
                <p className="industry-project-description">{project.description}</p>
                <div className="industry-project-meta">
                  {project.requiredSkills && <span>Skills: {project.requiredSkills}</span>}
                  {project.duration && <span>Duration: {project.duration}</span>}
                  {project.targetDate && <span>Target: {formatProjectDate(project.targetDate)}</span>}
                </div>

                {!isCompany && !project.isOwner && project.status === "open" && !project.myInterestStatus && (
                  openInterestId === project.id ? (
                    <form className="industry-projects-form industry-project-interest-form" onSubmit={(event) => expressInterest(event, project)}>
                      <label>
                        College contact
                        <input name="contactName" maxLength={150} required placeholder="Faculty or placement contact" />
                      </label>
                      <label>
                        Proposed student team size
                        <input name="studentCount" type="number" min={1} max={100000} required defaultValue="1" />
                      </label>
                      <label className="industry-projects-wide">
                        Interest message
                        <textarea name="message" rows={3} maxLength={1500} placeholder="Describe your team’s relevant experience and proposed approach." />
                      </label>
                      <button type="submit" disabled={isSaving}>Send interest</button>
                      <button type="button" disabled={isSaving} onClick={() => setOpenInterestId(null)}>Cancel</button>
                    </form>
                  ) : (
                    <button type="button" disabled={isSaving} onClick={() => setOpenInterestId(project.id)}>
                      Express college interest
                    </button>
                  )
                )}

                {!project.isOwner && project.myInterestStatus === "pending" && (
                  <div className="industry-project-own-interest">
                    <span>Your college’s interest is awaiting review.</span>
                    {ownInterest && (
                      <button type="button" disabled={isSaving} onClick={() => updateInterest(project, ownInterest, "withdrawn")}>
                        Withdraw interest
                      </button>
                    )}
                  </div>
                )}
                {!project.isOwner && project.myInterestStatus === "declined" && (
                  <p className="industry-project-own-interest">Your college’s interest was not selected for this project.</p>
                )}
                {!project.isOwner && project.myInterestStatus === "withdrawn" && (
                  <p className="industry-project-own-interest">Your college withdrew its interest in this project.</p>
                )}
                {!project.isOwner && isPartner && (
                  <p className="industry-project-own-interest">Your college is an accepted project partner.</p>
                )}

                {project.isOwner && project.interests.length > 0 && (
                  <div className="industry-project-interests">
                    <h4>College interest</h4>
                    {project.interests.map((interest) => (
                      <div className="industry-project-interest" key={interest.id}>
                        <div>
                          <strong>{interest.collegeName}</strong>
                          <span>{interest.contactName} · {interest.studentCount} students</span>
                          {interest.message && <p>{interest.message}</p>}
                          <small>{getStatusLabel(interest.status)}</small>
                        </div>
                        {project.status === "open" && interest.status === "pending" && (
                          <div>
                            <button type="button" disabled={isSaving} onClick={() => updateInterest(project, interest, "accepted")}>Accept</button>
                            <button type="button" disabled={isSaving} onClick={() => updateInterest(project, interest, "declined")}>Decline</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canUpdate && (
                  <div className="industry-project-progress">
                    <div className="industry-project-progress-heading">
                      <h4>Progress updates</h4>
                      <button type="button" onClick={() => setOpenUpdateId(openUpdateId === project.id ? null : project.id)}>
                        {openUpdateId === project.id ? "Close update form" : "Add update"}
                      </button>
                    </div>
                    {openUpdateId === project.id && (
                      <form className="industry-project-update-form" onSubmit={(event) => addProgressUpdate(event, project)}>
                        <label>
                          Milestone or progress note
                          <textarea name="updateText" rows={3} maxLength={2500} required placeholder="Record completed work, blockers, and the next milestone." />
                        </label>
                        <button type="submit" disabled={isSaving}>Save progress update</button>
                      </form>
                    )}
                    {project.progressUpdates.length === 0 ? (
                      <p className="industry-projects-empty">No progress updates have been recorded yet.</p>
                    ) : (
                      <ol className="industry-project-update-list">
                        {project.progressUpdates.map((update) => (
                          <li key={update.id}>
                            <strong>{update.organizationName} · {update.authorType}</strong>
                            <span>{update.updateText}</span>
                            <small>{new Date(update.createdAt).toLocaleString()}</small>
                          </li>
                        ))}
                      </ol>
                    )}
                    {openCompletionId === project.id ? (
                      <form className="industry-project-update-form" onSubmit={(event) => completeProject(event, project)}>
                        <label>
                          Completion summary
                          <textarea name="summary" rows={4} maxLength={2500} required placeholder="Record delivered outcomes, impact, and handover details." />
                        </label>
                        <button type="submit" disabled={isSaving}>Save completion record</button>
                        <button type="button" disabled={isSaving} onClick={() => setOpenCompletionId(null)}>Cancel</button>
                      </form>
                    ) : (
                      <button type="button" disabled={isSaving} onClick={() => setOpenCompletionId(project.id)}>
                        Mark project complete
                      </button>
                    )}
                  </div>
                )}

                {project.status === "completed" && project.completionRecord && (
                  <div className="industry-project-completion">
                    <h4>Completion record</h4>
                    <p>{project.completionRecord.summary}</p>
                    <small>
                      Completed by {project.completionRecord.completedByType} · {new Date(project.completionRecord.completedAt).toLocaleString()}
                    </small>
                  </div>
                )}

                {project.isOwner && ["open", "in_progress"].includes(project.status) && (
                  <button type="button" disabled={isSaving} onClick={() => cancelProject(project)}>
                    Cancel project
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default IndustryProjectsPortal;
