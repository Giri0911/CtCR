"use client";

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "../next-router-compat.jsx";
import { api } from "../api/client.js";

export default function PasswordReset() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await api.resetPassword({ token: token.trim(), newPassword });
      navigate("/login", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="account-settings-page" id="main-content">
      <div className="account-settings-shell">
        <header>
          <Link className="login-brand" to="/"><span className="login-brand-mark">C</span><span>Campus<span>XCompany</span></span></Link>
          <Link to="/login">Back to sign in</Link>
        </header>
        <section>
          <p className="login-form-eyebrow">NEW PASSWORD</p>
          <h1>Choose a new password</h1>
          <form onSubmit={submit}>
            {!searchParams.get("token") && (
              <>
                <label htmlFor="reset-token">Reset token</label>
                <input id="reset-token" value={token} onChange={(event) => setToken(event.target.value)} required />
              </>
            )}
            <label htmlFor="reset-new-password">New password</label>
            <input id="reset-new-password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
            <label htmlFor="reset-confirm-password">Confirm password</label>
            <input id="reset-confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
            {error && <p className="login-error" role="alert">{error}</p>}
            <button type="submit" disabled={submitting}>{submitting ? "Resetting..." : "Reset password"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
