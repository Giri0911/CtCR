"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

function MentorshipSessionsPanel({ mentorshipRequest, accountType }) {
  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const isCollege = accountType === "college";

  const loadSessions = async () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setError("");
    try {
      setSessions(await api.getMentorshipSessions(mentorshipRequest.id));
      setIsOpen(true);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  const scheduleSession = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const session = await api.scheduleMentorshipSession(mentorshipRequest.id, {
        title: String(formData.get("title") || "").trim(),
        startsAt: String(formData.get("startsAt") || ""),
        durationMinutes: Number(formData.get("durationMinutes")),
        location: String(formData.get("location") || "").trim(),
        meetingUrl: String(formData.get("meetingUrl") || "").trim()
      });
      setSessions((current) => [...current, session].sort(
        (first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime()
      ));
      form.reset();
      setFeedback("Mentoring session scheduled.");
    } catch (scheduleError) {
      setError(scheduleError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const submitFeedback = async (event, session) => {
    event.preventDefault();
    const review = String(new FormData(event.currentTarget).get("feedback") || "").trim();
    setError("");
    setFeedback("");
    try {
      const updated = await api.submitMentorshipFeedback(session.id, review);
      setSessions((current) => current.map((item) => item.id === updated.id
        ? { ...item, collegeFeedback: updated.collegeFeedback, companyFeedback: updated.companyFeedback }
        : item));
      setFeedback("Mentorship feedback saved.");
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <div className="mentorship-sessions">
      <button type="button" onClick={loadSessions}>
        {isOpen ? "Hide sessions" : "Schedule or view sessions"}
      </button>
      {error && <p className="mentorship-error" role="alert">{error}</p>}
      {feedback && <p className="mentorship-feedback" role="status">{feedback}</p>}
      {isOpen && (
        <div className="mentorship-session-content">
          <form className="mentorship-session-form" onSubmit={scheduleSession}>
            <label>
              Session title
              <input name="title" maxLength={200} required placeholder="Career planning session" />
            </label>
            <label>
              Starts
              <input name="startsAt" type="datetime-local" required />
            </label>
            <label>
              Duration
              <select name="durationMinutes" defaultValue="30">
                {[15, 30, 45, 60, 90, 120, 180, 240].map((minutes) => (
                  <option key={minutes} value={minutes}>{minutes} minutes</option>
                ))}
              </select>
            </label>
            <label>
              Venue <span>(optional if online link is provided)</span>
              <input name="location" maxLength={500} placeholder="Company office or campus" />
            </label>
            <label className="mentorship-wide">
              HTTPS meeting link <span>(optional if venue is provided)</span>
              <input name="meetingUrl" type="url" maxLength={1000} placeholder="https://..." />
            </label>
            <button type="submit" disabled={isSaving}>
              {isSaving ? "Scheduling..." : "Schedule session"}
            </button>
          </form>
          {sessions.length === 0 ? (
            <p className="mentorship-empty">No sessions are scheduled yet.</p>
          ) : sessions.map((session) => {
            const ownFeedback = isCollege ? session.collegeFeedback : session.companyFeedback;
            const otherFeedback = isCollege ? session.companyFeedback : session.collegeFeedback;
            return (
              <article className="mentorship-session-card" key={session.id}>
                <div>
                  <strong>{session.title}</strong>
                  <span>{String(session.startsAt).replace("T", " ").slice(0, 16)} · {session.durationMinutes} minutes</span>
                  {session.location && <span>{session.location}</span>}
                </div>
                {session.meetingUrl && (
                  <a href={session.meetingUrl} target="_blank" rel="noopener noreferrer">Open meeting link</a>
                )}
                {session.sessionEnded ? (
                  <>
                    {otherFeedback && <p className="mentorship-existing-feedback">{isCollege ? "Company mentor" : "College"} feedback: {otherFeedback}</p>}
                    <form className="mentorship-feedback-form" onSubmit={(event) => submitFeedback(event, session)}>
                      <label>
                        {isCollege ? "College feedback" : "Mentor feedback"}
                        <textarea name="feedback" rows={2} maxLength={1000} defaultValue={ownFeedback || ""} required />
                      </label>
                      <button type="submit">{ownFeedback ? "Update feedback" : "Save feedback"}</button>
                    </form>
                  </>
                ) : (
                  <small>Feedback opens after the scheduled session ends.</small>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IndustryMentorshipPortal({ accountType }) {
  const [mentors, setMentors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [passports, setPassports] = useState([]);
  const [selectedMentorId, setSelectedMentorId] = useState(null);
  const [showMentorForm, setShowMentorForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const isCollege = accountType === "college";

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      api.getIndustryMentors(),
      api.getMentorshipRequests(),
      isCollege ? api.getStudentPassports() : Promise.resolve([])
    ]).then(([nextMentors, nextRequests, nextPassports]) => {
      if (!isCurrent) return;
      setMentors(nextMentors);
      setRequests(nextRequests);
      setPassports(nextPassports);
      setError("");
    }).catch((loadError) => {
      if (isCurrent) setError(loadError.message);
    }).finally(() => {
      if (isCurrent) setIsLoading(false);
    });

    return () => {
      isCurrent = false;
    };
  }, [isCollege]);

  const registerMentor = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const mentor = await api.registerIndustryMentor({
        mentorName: String(formData.get("mentorName") || "").trim(),
        jobTitle: String(formData.get("jobTitle") || "").trim(),
        expertise: String(formData.get("expertise") || "").split(",").map((item) => item.trim()).filter(Boolean),
        bio: String(formData.get("bio") || "").trim()
      });
      setMentors((current) => [...current, mentor]);
      setShowMentorForm(false);
      setFeedback("Company mentor profile registered.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateMentorStatus = async (mentor) => {
    setError("");
    try {
      const updated = await api.updateIndustryMentorStatus(mentor.id, !mentor.isActive);
      setMentors((current) => current.map((item) => item.id === updated.id
        ? { ...item, isActive: updated.isActive }
        : item));
      setFeedback(updated.isActive ? "Mentor listing is active." : "Mentor listing paused.");
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const sendRequest = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const request = await api.requestIndustryMentor(selectedMentorId, {
        studentPassportId: Number(formData.get("studentPassportId")),
        message: String(formData.get("message") || "").trim()
      });
      setRequests((current) => [request, ...current]);
      setSelectedMentorId(null);
      setFeedback(`Mentorship request sent for ${request.studentName}.`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateRequestStatus = async (request, status) => {
    setError("");
    setFeedback("");
    try {
      const updated = await api.updateMentorshipRequestStatus(request.id, status);
      setRequests((current) => current.map((item) => item.id === updated.id
        ? { ...item, status: updated.status }
        : item));
      setFeedback(`Mentorship request ${updated.status}.`);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <section className="industry-mentorship-portal" id="industry-mentorship">
      <div className="industry-mentorship-heading">
        <div>
          <p>INDUSTRY MENTORSHIP</p>
          <h2>{isCollege ? "Connect students with industry mentors" : "Mentors and mentorship requests"}</h2>
          <span>{isCollege
            ? "Explore company mentors and request guidance for students in your passports."
            : "Register professionals who can guide students and respond to college requests."}</span>
        </div>
        {!isCollege && (
          <button type="button" onClick={() => setShowMentorForm((current) => !current)}>
            {showMentorForm ? "Cancel" : "Register a mentor"}
          </button>
        )}
      </div>
      {error && <p className="mentorship-error" role="alert">{error}</p>}
      {feedback && <p className="mentorship-feedback" role="status">{feedback}</p>}
      {!isCollege && showMentorForm && (
        <form className="industry-mentor-form" onSubmit={registerMentor}>
          <label>
            Mentor name
            <input name="mentorName" maxLength={150} required />
          </label>
          <label>
            Job title
            <input name="jobTitle" maxLength={150} required placeholder="Senior Software Engineer" />
          </label>
          <label className="mentorship-wide">
            Expertise <span>Comma-separated, up to 30 areas</span>
            <input name="expertise" required placeholder="Cloud engineering, career planning" />
          </label>
          <label className="mentorship-wide">
            Mentor bio
            <textarea name="bio" rows={3} maxLength={1000} />
          </label>
          <button type="submit" disabled={isSaving}>
            {isSaving ? "Registering..." : "Save mentor profile"}
          </button>
        </form>
      )}
      {isLoading ? (
        <p className="mentorship-empty">Loading mentorship information...</p>
      ) : (
        <>
          <div className="industry-mentor-list">
            {mentors.length === 0 ? (
              <p className="mentorship-empty">
                {isCollege ? "No active industry mentors are listed yet." : "No mentors have been registered for this company yet."}
              </p>
            ) : mentors.map((mentor) => (
              <article className="industry-mentor-card" key={mentor.id}>
                <div>
                  <span>{mentor.companyName} · {mentor.jobTitle}</span>
                  <h3>{mentor.mentorName}</h3>
                  {mentor.bio && <p>{mentor.bio}</p>}
                  <div className="industry-mentor-expertise">
                    {mentor.expertise.map((skill) => <span key={skill}>{skill}</span>)}
                  </div>
                </div>
                {isCollege ? (
                  <button type="button" onClick={() => setSelectedMentorId(
                    selectedMentorId === mentor.id ? null : mentor.id
                  )}>
                    {selectedMentorId === mentor.id ? "Cancel request" : "Request mentorship"}
                  </button>
                ) : (
                  <button type="button" onClick={() => updateMentorStatus(mentor)}>
                    {mentor.isActive ? "Pause listing" : "Activate listing"}
                  </button>
                )}
                {isCollege && selectedMentorId === mentor.id && (
                  <form className="industry-mentor-request-form" onSubmit={sendRequest}>
                    {passports.length === 0 && (
                      <p className="mentorship-empty mentorship-wide">
                        Add a student passport before requesting mentorship.
                      </p>
                    )}
                    <label>
                      Student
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
                      Mentorship goals
                      <textarea name="message" rows={2} maxLength={1500} placeholder="What guidance would help this student?" />
                    </label>
                    <button type="submit" disabled={isSaving || passports.length === 0}>
                      {isSaving ? "Sending..." : "Send request"}
                    </button>
                  </form>
                )}
              </article>
            ))}
          </div>

          <div className="mentorship-request-list">
            <h3>{isCollege ? "Your mentorship requests" : "College mentorship requests"}</h3>
            {requests.length === 0 ? (
              <p className="mentorship-empty">No mentorship requests yet.</p>
            ) : requests.map((request) => (
              <article className="mentorship-request-card" key={request.id}>
                <div className="mentorship-request-heading">
                  <div>
                    <span>{request.companyName} · {request.mentorName}, {request.mentorJobTitle}</span>
                    <strong>{request.studentName} · {request.programName}</strong>
                    <small>{request.collegeName}</small>
                  </div>
                  <span className={`mentorship-request-status ${request.status}`}>{request.status}</span>
                </div>
                {request.message && <p>{request.message}</p>}
                {request.status === "pending" && !isCollege && (
                  <div className="mentorship-request-actions">
                    <button type="button" onClick={() => updateRequestStatus(request, "accepted")}>Accept</button>
                    <button type="button" onClick={() => updateRequestStatus(request, "rejected")}>Decline</button>
                  </div>
                )}
                {request.status === "accepted" && (
                  <MentorshipSessionsPanel mentorshipRequest={request} accountType={accountType} />
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export default IndustryMentorshipPortal;
