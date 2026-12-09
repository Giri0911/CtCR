"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

const collaborationTypes = [
  "Faculty Development",
  "Industry Training",
  "Research Collaboration",
  "Sponsored Work",
  "Guest Lecture"
];

function getStatusLabel(status) {
  return {
    open: "Open",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    pending: "Pending",
    accepted: "Accepted",
    declined: "Declined",
    withdrawn: "Withdrawn"
  }[status] || status;
}

function FacultyIndustryCollaborationPortal({ accountType }) {
  const isCollege = accountType === "college";
  const [collaborations, setCollaborations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [responseDrafts, setResponseDrafts] = useState({});
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let current = true;
    api.getFacultyIndustryCollaborations()
      .then((items) => {
        if (current) setCollaborations(items);
      })
      .catch((loadError) => {
        if (current) setError(loadError.message);
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });
    return () => { current = false; };
  }, []);

  const createCollaboration = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const collaboration = await api.createFacultyIndustryCollaboration({
        type: formData.get("type"),
        title: String(formData.get("title") || "").trim(),
        description: String(formData.get("description") || "").trim(),
        contactName: String(formData.get("contactName") || "").trim(),
        preferredDate: formData.get("preferredDate") || null,
        duration: String(formData.get("duration") || "").trim()
      });
      setCollaborations((current) => [collaboration, ...current]);
      form.reset();
      setShowForm(false);
      setFeedback("Collaboration posted. Other organizations can now respond.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const respondToCollaboration = async (event, collaboration) => {
    event.preventDefault();
    const message = responseDrafts[collaboration.id] || "";
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const response = await api.respondToFacultyIndustryCollaboration(collaboration.id, message.trim());
      setCollaborations((current) => current.map((item) => item.id === collaboration.id
        ? { ...item, myResponseStatus: response.status, responses: [...item.responses, response] }
        : item));
      setResponseDrafts((current) => ({ ...current, [collaboration.id]: "" }));
      setFeedback("Your organization’s interest has been sent.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateResponse = async (collaboration, response, status) => {
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const updated = await api.updateFacultyIndustryCollaborationResponse(
        collaboration.id,
        response.id,
        status
      );
      setCollaborations((current) => current.map((item) => item.id === collaboration.id
        ? {
            ...item,
            status: status === "accepted" ? "in_progress" : item.status,
            myResponseStatus: response.responderType === accountType ? updated.status : item.myResponseStatus,
            responses: item.responses.map((candidate) => {
              if (candidate.id === updated.id) return { ...candidate, status: updated.status };
              if (status === "accepted" && candidate.status === "pending") {
                return { ...candidate, status: "declined" };
              }
              return candidate;
            })
          }
        : item));
      setFeedback(status === "accepted" ? "The collaboration is now in progress." : `Response ${status}.`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateCollaborationStatus = async (collaboration, status) => {
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const updated = await api.updateFacultyIndustryCollaborationStatus(collaboration.id, status);
      setCollaborations((current) => current.map((item) => item.id === updated.id
        ? {
            ...item,
            status: updated.status,
            responses: status === "cancelled"
              ? item.responses.map((response) => response.status === "pending"
                ? { ...response, status: "declined" }
                : response)
              : item.responses
          }
        : item));
      setFeedback(status === "completed" ? "Collaboration marked complete." : "Collaboration cancelled.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="faculty-collaboration-portal" id="faculty-collaboration">
      <div className="faculty-collaboration-heading">
        <div>
          <p>FACULTY–INDUSTRY COLLABORATION</p>
          <h2>{isCollege ? "Build academic and industry partnerships" : "Partner with campus faculty"}</h2>
          <span>
            Coordinate faculty development, industry training, research, sponsored work, and guest lectures.
          </span>
        </div>
        <button type="button" onClick={() => setShowForm((current) => !current)}>
          {showForm ? "Cancel" : isCollege ? "Post collaboration request" : "Post collaboration offer"}
        </button>
      </div>

      {error && <p className="faculty-collaboration-error" role="alert">{error}</p>}
      {feedback && <p className="faculty-collaboration-feedback" role="status">{feedback}</p>}

      {showForm && (
        <form className="faculty-collaboration-form" onSubmit={createCollaboration}>
          <label>
            Collaboration focus
            <select name="type" defaultValue="Faculty Development" required>
              {collaborationTypes.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label>
            Title
            <input name="title" maxLength={200} required placeholder="Example: Applied AI faculty workshop" />
          </label>
          <label>
            {isCollege ? "Faculty contact" : "Company contact"}
            <input name="contactName" maxLength={150} required placeholder="Contact person" />
          </label>
          <label>
            Preferred date
            <input name="preferredDate" type="date" />
          </label>
          <label>
            Duration or schedule
            <input name="duration" maxLength={120} placeholder="Example: Two-day workshop" />
          </label>
          <label className="faculty-collaboration-wide">
            Scope and expected outcomes
            <textarea name="description" rows={4} maxLength={2000} required placeholder="Describe the collaboration, participants, and expected outcomes." />
          </label>
          <button type="submit" disabled={isSaving}>
            {isSaving ? "Posting..." : "Publish collaboration"}
          </button>
        </form>
      )}

      {isLoading ? (
        <p className="faculty-collaboration-empty">Loading collaboration opportunities…</p>
      ) : collaborations.length === 0 ? (
        <p className="faculty-collaboration-empty">No collaborations yet. Post an opportunity to start a partnership.</p>
      ) : (
        <div className="faculty-collaboration-list">
          {collaborations.map((collaboration) => {
            const ownResponse = collaboration.responses.find(
              (response) => response.responderType === accountType && response.status === collaboration.myResponseStatus
            );
            const canComplete = collaboration.status === "in_progress" &&
              (collaboration.isOrganizer || collaboration.myResponseStatus === "accepted");
            return (
              <article className="faculty-collaboration-card" key={collaboration.id}>
                <div className="faculty-collaboration-card-heading">
                  <span>{collaboration.type}</span>
                  <span className={`faculty-collaboration-status status-${collaboration.status}`}>
                    {getStatusLabel(collaboration.status)}
                  </span>
                </div>
                <h3>{collaboration.title}</h3>
                <p>{collaboration.description}</p>
                <div className="faculty-collaboration-meta">
                  <span>{collaboration.organizationName} · {collaboration.organizerType}</span>
                  <span>Contact: {collaboration.contactName}</span>
                  {collaboration.preferredDate && <span>Preferred date: {collaboration.preferredDate}</span>}
                  {collaboration.duration && <span>Schedule: {collaboration.duration}</span>}
                </div>

                {!collaboration.isOrganizer && collaboration.status === "open" && !collaboration.myResponseStatus && (
                  <form className="faculty-collaboration-response-form" onSubmit={(event) => respondToCollaboration(event, collaboration)}>
                    <label>
                      Interest message <span>(optional)</span>
                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={responseDrafts[collaboration.id] || ""}
                        onChange={(event) => setResponseDrafts((current) => ({
                          ...current,
                          [collaboration.id]: event.target.value
                        }))}
                        placeholder="Share your organization’s relevant expertise or proposal."
                      />
                    </label>
                    <button type="submit" disabled={isSaving}>Express interest</button>
                  </form>
                )}

                {!collaboration.isOrganizer && collaboration.myResponseStatus === "pending" && (
                  <div className="faculty-collaboration-own-response">
                    <span>Your interest is awaiting a response.</span>
                    {ownResponse && (
                      <button type="button" disabled={isSaving} onClick={() => updateResponse(collaboration, ownResponse, "withdrawn")}>
                        Withdraw interest
                      </button>
                    )}
                  </div>
                )}
                {!collaboration.isOrganizer && collaboration.myResponseStatus === "declined" && (
                  <p className="faculty-collaboration-own-response">Your organization was not selected for this collaboration.</p>
                )}
                {!collaboration.isOrganizer && collaboration.myResponseStatus === "withdrawn" && (
                  <p className="faculty-collaboration-own-response">Your organization withdrew its interest in this collaboration.</p>
                )}
                {!collaboration.isOrganizer && collaboration.myResponseStatus === "accepted" && (
                  <p className="faculty-collaboration-own-response">Your organization is collaborating on this initiative.</p>
                )}

                {collaboration.isOrganizer && collaboration.responses.length > 0 && (
                  <div className="faculty-collaboration-responses">
                    <h4>Organization responses</h4>
                    {collaboration.responses.map((response) => (
                      <div className="faculty-collaboration-response" key={response.id}>
                        <div>
                          <strong>{response.organizationName}</strong>
                          <span>{response.message || "Interested in this collaboration."}</span>
                          <small>{getStatusLabel(response.status)}</small>
                        </div>
                        {collaboration.status === "open" && response.status === "pending" && (
                          <div>
                            <button type="button" disabled={isSaving} onClick={() => updateResponse(collaboration, response, "accepted")}>Accept</button>
                            <button type="button" disabled={isSaving} onClick={() => updateResponse(collaboration, response, "declined")}>Decline</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="faculty-collaboration-actions">
                  {canComplete && (
                    <button type="button" disabled={isSaving} onClick={() => updateCollaborationStatus(collaboration, "completed")}>
                      Mark complete
                    </button>
                  )}
                  {collaboration.isOrganizer && ["open", "in_progress"].includes(collaboration.status) && (
                    <button type="button" disabled={isSaving} onClick={() => updateCollaborationStatus(collaboration, "cancelled")}>
                      Cancel collaboration
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default FacultyIndustryCollaborationPortal;
