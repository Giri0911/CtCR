"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";

function DriveCollaborationPanel({ driveRequestId }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const loadedOnce = useRef(false);

  const loadCollaboration = useCallback(async () => {
    if (!loadedOnce.current) setIsLoading(true);
    try {
      const result = await api.getDriveCollaboration(driveRequestId);
      setMessages(result.messages);
      setMeetings(result.meetings);
      setLoadError("");
      loadedOnce.current = true;
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, [driveRequestId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const initialLoad = Promise.resolve().then(loadCollaboration);
    const refreshTimer = window.setInterval(loadCollaboration, 15000);
    return () => {
      window.clearInterval(refreshTimer);
      void initialLoad;
    };
  }, [isOpen, loadCollaboration]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const message = messageText.trim();
    if (!message) return;
    setActionError("");
    setFeedback("");
    try {
      const created = await api.sendDriveMessage(driveRequestId, message);
      setMessages((current) => [...current, created]);
      setMessageText("");
      setFeedback("Message sent.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  const scheduleMeeting = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const meeting = {
      title: String(formData.get("title") || "").trim(),
      startsAt: String(formData.get("startsAt") || ""),
      durationMinutes: Number(formData.get("durationMinutes")),
      location: String(formData.get("location") || "").trim(),
      meetingUrl: String(formData.get("meetingUrl") || "").trim()
    };
    if (!meeting.location && !meeting.meetingUrl) {
      setActionError("Add a venue or an HTTPS online meeting link.");
      return;
    }

    setActionError("");
    setFeedback("");
    try {
      const created = await api.scheduleDriveMeeting(driveRequestId, meeting);
      setMeetings((current) => [...current, created].sort(
        (first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime()
      ));
      setShowMeetingForm(false);
      setFeedback("Meeting scheduled.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  return (
    <section className="drive-collaboration">
      <button
        className="drive-collaboration-toggle"
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? "Hide messages and meetings" : "Messages and meetings"}
      </button>
      {isOpen && (
        <div className="drive-collaboration-content">
          <div className="drive-collaboration-heading">
            <div>
              <h4>Drive collaboration</h4>
              <p>Coordinate details with the other organization. Messages refresh automatically.</p>
            </div>
            <button type="button" onClick={() => setShowMeetingForm((show) => !show)}>
              {showMeetingForm ? "Cancel meeting" : "Schedule meeting"}
            </button>
          </div>

          {loadError && <p className="drive-collaboration-error" role="alert">{loadError}</p>}
          {actionError && <p className="drive-collaboration-error" role="alert">{actionError}</p>}
          {feedback && <p className="drive-collaboration-feedback" role="status">{feedback}</p>}

          {showMeetingForm && (
            <form className="drive-meeting-form" onSubmit={scheduleMeeting}>
              <label>
                Meeting title
                <input name="title" maxLength={200} required placeholder="Campus drive planning" />
              </label>
              <div className="drive-meeting-form-row">
                <label>
                  Date and time
                  <input name="startsAt" type="datetime-local" required />
                </label>
                <label>
                  Duration (minutes)
                  <input name="durationMinutes" type="number" min={15} max={480} defaultValue="30" required />
                </label>
              </div>
              <label>
                Venue <span>(optional if an online link is provided)</span>
                <input name="location" maxLength={500} placeholder="College placement office" />
              </label>
              <label>
                HTTPS meeting link <span>(optional if a venue is provided)</span>
                <input name="meetingUrl" type="url" maxLength={1000} placeholder="https://..." />
              </label>
              <button type="submit">Confirm meeting</button>
            </form>
          )}

          <div className="drive-meeting-list">
            <h5>Scheduled meetings</h5>
            {meetings.length === 0 ? (
              <p>No meetings scheduled yet.</p>
            ) : meetings.map((meeting) => (
              <article className="drive-meeting-item" key={meeting.id}>
                <div>
                  <strong>{meeting.title}</strong>
                  <span>{new Date(meeting.startsAt).toLocaleString()} · {meeting.durationMinutes} minutes</span>
                  {meeting.location && <span>{meeting.location}</span>}
                </div>
                {meeting.meetingUrl && (
                  <a href={meeting.meetingUrl} target="_blank" rel="noopener noreferrer">
                    Join meeting
                  </a>
                )}
              </article>
            ))}
          </div>

          <div className="drive-message-list" aria-live="polite">
            <h5>Messages</h5>
            {isLoading ? (
              <p>Loading messages...</p>
            ) : messages.length === 0 ? (
              <p>No messages yet. Send the first coordination note.</p>
            ) : messages.map((message) => (
              <article className="drive-message-item" key={message.id}>
                <div>
                  <strong>{message.authorName}</strong>
                  <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>
                </div>
                <p>{message.message}</p>
              </article>
            ))}
          </div>

          <form className="drive-message-form" onSubmit={sendMessage}>
            <label htmlFor={`drive-message-${driveRequestId}`}>Send a message</label>
            <textarea
              id={`drive-message-${driveRequestId}`}
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Coordinate interview plans, student numbers, or next steps."
              required
            />
            <button type="submit" disabled={!messageText.trim()}>Send message</button>
          </form>
        </div>
      )}
    </section>
  );
}

export default DriveCollaborationPanel;
