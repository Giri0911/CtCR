"use client";

import { useState } from "react";
import { Link, useNavigate } from "../next-router-compat.jsx";
import { api } from "../api/client.js";

export default function AccountSettings() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const changePassword = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.changePassword({ currentPassword, newPassword });
      setMessage(result.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const logout = () => {
    api.logout();
    navigate("/", { replace: true });
  };

  return (
    <main className="account-settings-page" id="main-content">
      <div className="account-settings-shell">
        <header>
          <Link className="login-brand" to="/"><span className="login-brand-mark">C</span><span>Campus<span>XCompany</span></span></Link>
          <button type="button" onClick={logout}>Log out</button>
        </header>
        <section>
          <p className="login-form-eyebrow">ACCOUNT SECURITY</p>
          <h1>Change password</h1>
          <p>Use at least 8 characters and choose a password you do not use elsewhere.</p>
          <form onSubmit={changePassword}>
            <label htmlFor="current-password">Current password</label>
            <input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
            {error && <p className="login-error" role="alert">{error}</p>}
            {message && <p className="account-settings-success" role="status">{message}</p>}
            <button type="submit" disabled={submitting}>{submitting ? "Changing..." : "Change password"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
