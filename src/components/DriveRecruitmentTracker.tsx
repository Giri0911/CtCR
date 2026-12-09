"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client.js";

const roundStatuses = ["planned", "in_progress", "completed"];

function DriveRecruitmentTracker({ driveRequestId, editable = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [rounds, setRounds] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadRounds = useCallback(async () => {
    setIsLoading(true);
    try {
      setRounds(await api.getDriveRecruitmentRounds(driveRequestId));
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, [driveRequestId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const initialLoad = Promise.resolve().then(loadRounds);
    const refreshTimer = window.setInterval(loadRounds, 20000);
    return () => {
      window.clearInterval(refreshTimer);
      void initialLoad;
    };
  }, [isOpen, loadRounds]);

  const addRound = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setActionError("");
    setFeedback("");
    try {
      const round = await api.addDriveRecruitmentRound(driveRequestId, {
        roundNumber: rounds.length + 1,
        roundName: String(formData.get("roundName") || "").trim(),
        roundDate: String(formData.get("roundDate") || ""),
        notes: String(formData.get("notes") || "").trim()
      });
      setRounds((current) => [...current, round].sort((first, second) => first.roundNumber - second.roundNumber));
      setShowAddForm(false);
      setFeedback("Recruitment round added.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  const updateRound = async (event, round) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const candidatesCount = Number(formData.get("candidatesCount"));
    const selectedCount = Number(formData.get("selectedCount"));
    if (selectedCount > candidatesCount) {
      setActionError("Selected candidates cannot exceed the candidate count for this round.");
      return;
    }
    setActionError("");
    setFeedback("");
    try {
      const updated = await api.updateDriveRecruitmentRound(driveRequestId, round.id, {
        status: String(formData.get("status") || ""),
        candidatesCount,
        selectedCount,
        roundDate: String(formData.get("roundDate") || ""),
        notes: String(formData.get("notes") || "").trim()
      });
      setRounds((current) => current.map((item) => item.id === updated.id ? updated : item));
      setFeedback("Round results saved.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  return (
    <section className="drive-recruitment-tracker">
      <button
        className="drive-collaboration-toggle"
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? "Hide recruitment tracker" : "Recruitment rounds and results"}
      </button>
      {isOpen && (
        <div className="drive-recruitment-content">
          <div className="drive-collaboration-heading">
            <div>
              <h4>Campus recruitment tracker</h4>
              <p>{editable
                ? "Add rounds and keep candidate counts and outcomes current."
                : "View the recruitment stages and reported selection counts for this drive."}</p>
            </div>
            {editable && (
              <button type="button" onClick={() => setShowAddForm((show) => !show)}>
                {showAddForm ? "Cancel" : "Add round"}
              </button>
            )}
          </div>

          {loadError && <p className="drive-collaboration-error" role="alert">{loadError}</p>}
          {actionError && <p className="drive-collaboration-error" role="alert">{actionError}</p>}
          {feedback && <p className="drive-collaboration-feedback" role="status">{feedback}</p>}

          {editable && showAddForm && (
            <form className="drive-round-form" onSubmit={addRound}>
              <label>
                Round name
                <input name="roundName" maxLength={150} required placeholder="Technical interview" />
              </label>
              <label>
                Planned date <span>(optional)</span>
                <input name="roundDate" type="date" />
              </label>
              <label>
                Notes <span>(optional)</span>
                <textarea name="notes" maxLength={1000} rows={2} placeholder="Format or instructions for this round" />
              </label>
              <button type="submit" disabled={rounds.length >= 30}>Add round {rounds.length + 1}</button>
            </form>
          )}

          {isLoading ? (
            <p className="drive-round-empty">Loading recruitment rounds...</p>
          ) : rounds.length === 0 ? (
            <p className="drive-round-empty">No recruitment rounds have been added.</p>
          ) : (
            <div className="drive-round-list">
              {rounds.map((round) => (
                <article className="drive-round-item" key={round.id}>
                  <div className="drive-round-title">
                    <span>Round {round.roundNumber}</span>
                    <strong>{round.roundName}</strong>
                  </div>
                  {editable ? (
                    <form className="drive-round-form drive-round-update-form" onSubmit={(event) => updateRound(event, round)}>
                      <label>
                        Status
                        <select name="status" defaultValue={round.status}>
                          {roundStatuses.map((status) => (
                            <option key={status} value={status}>{status.replace("_", " ")}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Candidates
                        <input name="candidatesCount" type="number" min={0} max={2147483647} defaultValue={round.candidatesCount} required />
                      </label>
                      <label>
                        Selected
                        <input name="selectedCount" type="number" min={0} max={2147483647} defaultValue={round.selectedCount} required />
                      </label>
                      <label>
                        Date <span>(optional)</span>
                        <input name="roundDate" type="date" defaultValue={round.roundDate || ""} />
                      </label>
                      <label className="drive-round-notes">
                        Notes <span>(optional)</span>
                        <textarea name="notes" maxLength={1000} rows={2} defaultValue={round.notes || ""} />
                      </label>
                      <button type="submit">Save results</button>
                    </form>
                  ) : (
                    <div className="drive-round-summary">
                      <span className={`drive-round-status status-${round.status}`}>
                        {round.status.replace("_", " ")}
                      </span>
                      {round.roundDate && <span>{round.roundDate}</span>}
                      <span>{round.selectedCount} selected of {round.candidatesCount} candidates</span>
                      {round.notes && <p>{round.notes}</p>}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default DriveRecruitmentTracker;
