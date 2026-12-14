"use client";

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

function DigitalMouPortal({ accountType }) {
  const isCollege = accountType === "college";
  const [mous, setMous] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [companiesLoading, setCompaniesLoading] = useState(isCollege);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [companiesError, setCompaniesError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let current = true;
    api.getDigitalMous()
      .then((items) => {
        if (current) {
          setMous(items);
          setError("");
        }
      })
      .catch((loadError) => {
        if (current) setError(loadError.message);
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });
    if (isCollege) {
      api.getCollegeCompanyDirectory()
        .then((items) => {
          if (current) {
            setCompanies(Array.isArray(items) ? items : []);
            setCompaniesError("");
          }
        })
        .catch((loadError) => {
          if (current) setCompaniesError(loadError.message || "Unable to load companies.");
        })
        .finally(() => {
          if (current) setCompaniesLoading(false);
        });
    } else {
      setCompaniesLoading(false);
    }
    return () => { current = false; };
  }, [isCollege]);

  const readDocument = (file) => new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Select a MoU document."));
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      return reject(new Error("The document must be a PDF, JPG, or PNG."));
    }
    if (file.size > 524288) return reject(new Error("The document must be 512 KB or smaller."));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read the selected document."));
    reader.readAsDataURL(file);
  });

  const createMou = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");
    setFeedback("");
    setIsSaving(true);
    try {
      const document = await readDocument(formData.get("document"));
      const created = await api.createDigitalMou({
        companyEmail: String(formData.get("companyEmail") || "").trim(),
        title: String(formData.get("title") || "").trim(),
        description: String(formData.get("description") || "").trim(),
        startDate: String(formData.get("startDate") || ""),
        endDate: String(formData.get("endDate") || ""),
        document,
        fileName: String((formData.get("document") as File)?.name || "mou-document"),
        contentType: String((formData.get("document") as File)?.type || "")
      });
      setMous((current) => [created, ...current]);
      setShowForm(false);
      form.reset();
      setFeedback("MoU submitted for company review.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateStatus = async (mou, status) => {
    setError("");
    setFeedback("");
    try {
      const updated = await api.updateDigitalMouStatus(mou.id, status);
      setMous((current) => current.map((item) => item.id === updated.id
        ? { ...item, status: updated.status, updatedAt: updated.updatedAt }
        : item));
      setFeedback(status === "active" ? "MoU accepted and activated." : `MoU marked ${status}.`);
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const renewMou = async (mou, endDate) => {
    if (!endDate) return;
    setError("");
    try {
      const updated = await api.renewDigitalMou(mou.id, endDate);
      setMous((current) => current.map((item) => item.id === updated.id
        ? { ...item, ...updated }
        : item));
      setFeedback("MoU validity renewed.");
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const expiryDays = (mou) => {
    if (!mou.endDate) return null;
    return Math.ceil((new Date(`${mou.endDate}T23:59:59`).getTime() - Date.now()) / 86400000);
  };

  return (
    <section className="digital-mou-portal" id="digital-mous">
      <div className="digital-mou-heading">
        <div>
          <p>INSTITUTIONAL AGREEMENTS</p>
          <h2>Digital MoU management</h2>
          <span>Maintain agreement records, validity periods, approval status, and renewal reminders.</span>
        </div>
        {isCollege && (
          <button type="button" onClick={() => setShowForm((current) => !current)}>
            {showForm ? "Cancel" : "Add MoU"}
          </button>
        )}
      </div>
      {error && <p className="digital-mou-error" role="alert">{error}</p>}
      {feedback && <p className="digital-mou-feedback" role="status">{feedback}</p>}
      {isCollege && showForm && (
        <form className="digital-mou-form" onSubmit={createMou}>
          <label>
            Company
            <select name="companyEmail" required defaultValue="" disabled={companiesLoading || companies.length === 0}>
              <option value="" disabled>Select company</option>
              {companies.map((company) => (
                <option key={company.email || company.id} value={company.email}>
                  {company.name || company.companyName || company.email}
                </option>
              ))}
            </select>
            {companiesLoading && <span>Loading active company accounts…</span>}
            {!companiesLoading && companies.length === 0 && (
              <span role={companiesError ? "alert" : "status"}>
                {companiesError || "No active company accounts are available yet."}
              </span>
            )}
          </label>
          <label>
            Agreement title
            <input name="title" maxLength={200} required placeholder="Campus recruitment partnership" />
          </label>
          <label>
            Start date
            <input name="startDate" type="date" required />
          </label>
          <label>
            End date
            <input name="endDate" type="date" required />
          </label>
          <label className="digital-mou-wide">
            Description
            <textarea name="description" rows={3} maxLength={2000} placeholder="Scope of collaboration and key terms" />
          </label>
          <label className="digital-mou-wide">
            MoU document
            <input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required />
          </label>
          <button type="submit" disabled={isSaving || companiesLoading || companies.length === 0}>{isSaving ? "Saving..." : "Submit MoU"}</button>
        </form>
      )}
      {isLoading ? (
        <p className="digital-mou-empty">Loading agreements...</p>
      ) : mous.length === 0 ? (
        <p className="digital-mou-empty">No digital MoU records yet.</p>
      ) : (
        <div className="digital-mou-grid">
          {mous.map((mou) => {
            const days = expiryDays(mou);
            return (
              <article className="digital-mou-card" key={mou.id}>
                <div className="digital-mou-card-heading">
                  <div>
                    <strong>{mou.title}</strong>
                    <span>{isCollege ? mou.companyName : mou.collegeName}</span>
                  </div>
                  <span className={`digital-mou-status status-${mou.status}`}>{mou.status}</span>
                </div>
                <p>{mou.description || "No agreement description provided."}</p>
                <div className="digital-mou-dates">
                  <span><small>VALID FROM</small>{mou.startDate}</span>
                  <span><small>VALID UNTIL</small>{mou.endDate}</span>
                </div>
                {mou.status === "active" && days !== null && days <= 60 && (
                  <p className="digital-mou-renewal">
                    Renewal reminder: {days >= 0 ? `${days} day${days === 1 ? "" : "s"} remaining` : "Agreement validity has ended"}
                  </p>
                )}
                {mou.documentDataUrl && (
                  <a href={mou.documentDataUrl} download={mou.fileName}>Download signed document</a>
                )}
                {!isCollege && mou.status === "pending" && (
                  <div className="digital-mou-actions">
                    <button type="button" onClick={() => updateStatus(mou, "active")}>Accept</button>
                    <button type="button" className="danger" onClick={() => updateStatus(mou, "rejected")}>Reject</button>
                  </div>
                )}
                {mou.status === "active" && (
                  <form className="digital-mou-renew" onSubmit={(event) => {
                    event.preventDefault();
                    renewMou(mou, new FormData(event.currentTarget).get("endDate"));
                  }}>
                    <label>
                      Renew until
                      <input name="endDate" type="date" min={mou.endDate} required />
                    </label>
                    <button type="submit">Renew</button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default DigitalMouPortal;
