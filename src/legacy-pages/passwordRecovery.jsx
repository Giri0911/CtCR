"use client";

import { useState } from "react";
import { Link } from "../next-router-compat.jsx";
import { api } from "../api/client.js";

export default function PasswordRecovery() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resetUrl, setResetUrl] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setResetUrl("");
    setSubmitting(true);
    try {
      const result = await api.requestPasswordReset(email.trim().toLowerCase());
      setMessage(result.message);
      setResetUrl(result.resetUrl || "");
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
          <p className="login-form-eyebrow">ACCOUNT RECOVERY</p>
          <h1>Reset your password</h1>
          <p>Enter your account email. Password reset links expire after one hour.</p>
          <form onSubmit={submit}>
            <label htmlFor="reset-email">Email address</label>
            <input id="reset-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            {error && <p className="login-error" role="alert">{error}</p>}
            {message && <p className="account-settings-success" role="status">{message}</p>}
            {resetUrl && (
              <p className="account-settings-success">
                Development reset link: <a href={resetUrl}>Open reset page</a>
              </p>
            )}
            <button type="submit" disabled={submitting}>{submitting ? "Submitting..." : "Request reset"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
