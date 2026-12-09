"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client.js";
import HackathonSubmissionsPanel from "./HackathonSubmissionsPanel";

const eventTypes = [
  ["workshop", "Workshop"],
  ["webinar", "Webinar"],
  ["guest_lecture", "Guest lecture"],
  ["seminar", "Seminar"],
  ["hackathon", "Hackathon"]
];

function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const timezoneOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 16);
}

function IndustryEventsPortal({ accountType }) {
  const [events, setEvents] = useState([]);
  const [registrationsByEvent, setRegistrationsByEvent] = useState({});
  const [registrationEventId, setRegistrationEventId] = useState(null);
  const [registrationsEventId, setRegistrationsEventId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await api.getIndustryEvents());
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadEvents);
  }, [loadEvents]);

  const createEvent = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const details = {
      type: String(formData.get("type") || ""),
      title: String(formData.get("title") || "").trim(),
      description: String(formData.get("description") || "").trim(),
      startsAt: String(formData.get("startsAt") || ""),
      endsAt: String(formData.get("endsAt") || ""),
      registrationDeadline: String(formData.get("registrationDeadline") || ""),
      location: String(formData.get("location") || "").trim(),
      meetingUrl: String(formData.get("meetingUrl") || "").trim()
    };
    if (!details.location && !details.meetingUrl) {
      setActionError("Add a venue or an HTTPS online event link.");
      return;
    }

    setActionError("");
    setFeedback("");
    try {
      const created = await api.createIndustryEvent(details);
      setEvents((current) => [...current, created].sort(
        (first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime()
      ));
      setShowCreateForm(false);
      setFeedback("Event published.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  const updateEvent = async (event, industryEvent) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const details = {
      type: String(formData.get("type") || ""),
      title: String(formData.get("title") || "").trim(),
      description: String(formData.get("description") || "").trim(),
      startsAt: String(formData.get("startsAt") || ""),
      endsAt: String(formData.get("endsAt") || ""),
      registrationDeadline: String(formData.get("registrationDeadline") || ""),
      location: String(formData.get("location") || "").trim(),
      meetingUrl: String(formData.get("meetingUrl") || "").trim()
    };
    if (!details.location && !details.meetingUrl) {
      setActionError("Add a venue or an HTTPS online event link.");
      return;
    }

    setActionError("");
    setFeedback("");
    try {
      const updated = await api.updateIndustryEvent(industryEvent.id, details);
      setEvents((current) => current.map((item) =>
        item.id === industryEvent.id ? { ...item, ...updated } : item
      ).sort((first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime()));
      setEditingEventId(null);
      setFeedback("Event updated.");
    } catch (error) {
      setActionError(error.message);
    }
  };

  const registerCollege = async (event, industryEvent) => {
    event.preventDefault();
    const studentCount = Number(new FormData(event.currentTarget).get("studentCount"));
    setActionError("");
    setFeedback("");
    try {
      const registration = await api.registerForIndustryEvent(industryEvent.id, studentCount);
      setEvents((current) => current.map((item) => item.id === industryEvent.id
        ? { ...item, registrationId: registration.registrationId, studentCount: registration.studentCount }
        : item));
      setRegistrationEventId(null);
      setFeedback(`Your college is registered for ${industryEvent.title}.`);
    } catch (error) {
      setActionError(error.message);
    }
  };

  const loadRegistrations = async (industryEvent) => {
    if (registrationsEventId === industryEvent.id) {
      setRegistrationsEventId(null);
      return;
    }
    setActionError("");
    try {
      const registrations = await api.getIndustryEventRegistrations(industryEvent.id);
      setRegistrationsByEvent((current) => ({ ...current, [industryEvent.id]: registrations }));
      setRegistrationsEventId(industryEvent.id);
    } catch (error) {
      setActionError(error.message);
    }
  };

  const recordAttendance = async (event, industryEvent, registration) => {
    event.preventDefault();
    const attendanceCount = Number(new FormData(event.currentTarget).get("attendanceCount"));
    setActionError("");
    setFeedback("");
    try {
      const updated = await api.recordIndustryEventAttendance(
        industryEvent.id,
        registration.id,
        attendanceCount
      );
      setRegistrationsByEvent((current) => ({
        ...current,
        [industryEvent.id]: current[industryEvent.id].map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item
        )
      }));
      setFeedback(`Attendance saved for ${registration.collegeName}.`);
    } catch (error) {
      setActionError(error.message);
    }
  };

  const isCompany = accountType === "company";

  return (
    <section className="industry-events-portal" id="industry-events">
      <div className="industry-events-heading">
        <div>
          <p>INDUSTRY ENGAGEMENT</p>
          <h2>{isCompany ? "Events and workshops" : "Industry events and workshops"}</h2>
          <span>{isCompany
            ? "Publish events and manage college registration and attendance."
            : "Discover workshops, webinars, guest lectures, seminars, and hackathons."}</span>
        </div>
        {isCompany && (
          <button type="button" onClick={() => setShowCreateForm((show) => !show)}>
            {showCreateForm ? "Cancel" : "Publish event"}
          </button>
        )}
      </div>

      {loadError && <p className="industry-event-feedback error" role="alert">{loadError}</p>}
      {actionError && <p className="industry-event-feedback error" role="alert">{actionError}</p>}
      {feedback && <p className="industry-event-feedback" role="status">{feedback}</p>}

      {isCompany && showCreateForm && (
        <form className="industry-event-form" onSubmit={createEvent}>
          <label>
            Event type
            <select name="type" defaultValue="workshop">
              {eventTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Event title
            <input name="title" maxLength={200} required placeholder="Building production-ready AI systems" />
          </label>
          <label className="industry-event-wide">
            Description
            <textarea name="description" rows={3} maxLength={3000} required placeholder="Describe the event, audience, and what participants will learn." />
          </label>
          <label>
            Starts
            <input name="startsAt" type="datetime-local" required />
          </label>
          <label>
            Ends
            <input name="endsAt" type="datetime-local" required />
          </label>
          <label>
            Registration deadline
            <input name="registrationDeadline" type="date" required />
          </label>
          <label>
            Venue <span>(optional if online link is provided)</span>
            <input name="location" maxLength={500} placeholder="Company training center" />
          </label>
          <label>
            HTTPS online event link <span>(optional if venue is provided)</span>
            <input name="meetingUrl" type="url" maxLength={1000} placeholder="https://..." />
          </label>
          <button type="submit">Publish event</button>
        </form>
      )}

      {isLoading ? (
        <p className="industry-event-empty">Loading events...</p>
      ) : events.length === 0 ? (
        <p className="industry-event-empty">
          {isCompany ? "You have not published any events yet." : "No upcoming industry events are available."}
        </p>
      ) : (
        <div className="industry-event-list">
          {events.map((industryEvent) => {
            const eventHasEnded = Boolean(industryEvent.eventEnded);
            return (
              <article className="industry-event-card" key={industryEvent.id}>
                <div className="industry-event-card-heading">
                  <span>{eventTypes.find(([value]) => value === industryEvent.type)?.[1] || industryEvent.type}</span>
                  {isCompany && <small>{industryEvent.registrationCount || 0} college registrations</small>}
                </div>
                <h3>{industryEvent.title}</h3>
                {!isCompany && <p className="industry-event-organizer">{industryEvent.organizerName}</p>}
                <p className="industry-event-description">{industryEvent.description}</p>
                <div className="industry-event-meta">
                  <span>Starts {new Date(industryEvent.startsAt).toLocaleString()}</span>
                  <span>Ends {new Date(industryEvent.endsAt).toLocaleString()}</span>
                  <span>Register by {industryEvent.registrationDeadline}</span>
                  {industryEvent.location && <span>{industryEvent.location}</span>}
                </div>
                {industryEvent.meetingUrl && (
                  <a className="industry-event-link" href={industryEvent.meetingUrl} target="_blank" rel="noopener noreferrer">
                    Open online event link
                  </a>
                )}
                {isCompany && editingEventId !== industryEvent.id && (
                  <button
                    type="button"
                    className="industry-event-edit-button"
                    onClick={() => {
                      setEditingEventId(industryEvent.id);
                      setActionError("");
                      setFeedback("");
                    }}
                  >
                    Edit event
                  </button>
                )}

                {isCompany && editingEventId === industryEvent.id && (
                  <form className="industry-event-form industry-event-edit-form" onSubmit={(event) => updateEvent(event, industryEvent)}>
                    <label>
                      Event type
                      <select name="type" defaultValue={industryEvent.type}>
                        {eventTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label>
                      Event title
                      <input name="title" maxLength={200} required defaultValue={industryEvent.title} />
                    </label>
                    <label className="industry-event-wide">
                      Description
                      <textarea name="description" rows={3} maxLength={3000} required defaultValue={industryEvent.description} />
                    </label>
                    <label>
                      Starts
                      <input name="startsAt" type="datetime-local" required defaultValue={toDateTimeLocal(industryEvent.startsAt)} />
                    </label>
                    <label>
                      Ends
                      <input name="endsAt" type="datetime-local" required defaultValue={toDateTimeLocal(industryEvent.endsAt)} />
                    </label>
                    <label>
                      Registration deadline
                      <input name="registrationDeadline" type="date" required defaultValue={industryEvent.registrationDeadline} />
                    </label>
                    <label>
                      Venue
                      <input name="location" maxLength={500} defaultValue={industryEvent.location || ""} />
                    </label>
                    <label>
                      HTTPS online event link
                      <input name="meetingUrl" type="url" maxLength={1000} defaultValue={industryEvent.meetingUrl || ""} />
                    </label>
                    <div className="industry-event-edit-actions">
                      <button type="submit">Save changes</button>
                      <button type="button" onClick={() => setEditingEventId(null)}>Cancel</button>
                    </div>
                  </form>
                )}

                {industryEvent.type === "hackathon" && (isCompany || industryEvent.registrationId) && (
                  <HackathonSubmissionsPanel accountType={accountType} industryEvent={industryEvent} />
                )}

                {isCompany ? (
                  <div className="industry-event-registrations">
                    <button type="button" onClick={() => loadRegistrations(industryEvent)}>
                      {registrationsEventId === industryEvent.id ? "Hide registrations" : "Manage registrations"}
                    </button>
                    {registrationsEventId === industryEvent.id && (
                      <div className="industry-event-registration-list">
                        {(registrationsByEvent[industryEvent.id] || []).length === 0 ? (
                          <p>No colleges have registered yet.</p>
                        ) : (registrationsByEvent[industryEvent.id] || []).map((registration) => (
                          <article className="industry-event-registration" key={registration.id}>
                            <strong>{registration.collegeName}</strong>
                            <span>{registration.studentCount} students registered</span>
                            {eventHasEnded ? (
                              <form onSubmit={(event) => recordAttendance(event, industryEvent, registration)}>
                                <label>
                                  Attended
                                  <input
                                    name="attendanceCount"
                                    type="number"
                                    min={0}
                                    max={registration.studentCount}
                                    defaultValue={registration.attendanceCount ?? ""}
                                    required
                                  />
                                </label>
                                <button type="submit">Save attendance</button>
                              </form>
                            ) : (
                              <small>{registration.attendanceCount == null
                                ? "Attendance can be recorded after the event."
                                : `${registration.attendanceCount} attended`}</small>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : industryEvent.registrationId ? (
                  <p className="industry-event-registered" role="status">
                    Registered: {industryEvent.studentCount} students
                    {industryEvent.attendanceCount != null && ` · ${industryEvent.attendanceCount} attended`}
                  </p>
                ) : industryEvent.registrationOpen ? (
                  registrationEventId === industryEvent.id ? (
                    <form className="industry-event-register-form" onSubmit={(event) => registerCollege(event, industryEvent)}>
                      <label>
                        Number of students
                        <input name="studentCount" type="number" min={1} max={100000} required />
                      </label>
                      <button type="submit">Confirm registration</button>
                    </form>
                  ) : (
                    <button
                      className="industry-event-register-button"
                      type="button"
                      onClick={() => setRegistrationEventId(industryEvent.id)}
                    >
                      Register your college
                    </button>
                  )
                ) : (
                  <p className="industry-event-registered">Registration closed</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default IndustryEventsPortal;
