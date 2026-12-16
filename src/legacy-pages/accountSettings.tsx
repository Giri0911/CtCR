"use client";

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "../next-router-compat";
import { api } from "../api/client";

const emptyProfile = {
  name: "", location: "", phone: "", website: "", geoLocation: "", tier: "Tier 2",
  industry: "Software & Technology", services: "", employeeCount: "", foundedYear: "",
  hiringDepartments: "", studentCount: "", facultyCount: "", academicPrograms: "",
  placementServices: ""
};

function getSessionAccount() {
  if (typeof sessionStorage === "undefined") return { accountType: "", email: "" };
  const token = sessionStorage.getItem("campusxcompany.token");
  const email = sessionStorage.getItem("campusxcompany.email") || "";
  try {
    const payload = JSON.parse(atob(token?.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/") || ""));
    return { accountType: payload.accountType || "", email: email || payload.email || "" };
  } catch {
    return { accountType: "", email };
  }
}

function normalizeProfile(remoteProfile, accountType) {
  return {
    ...emptyProfile,
    name: remoteProfile?.CollegeName || remoteProfile?.CompanyName || "",
    location: remoteProfile?.Location || "",
    phone: remoteProfile?.Phone || "",
    website: remoteProfile?.Website || "",
    geoLocation: remoteProfile?.GeoLocation || "",
    ...(accountType === "college"
      ? {
          tier: remoteProfile?.CollegeTier || "Tier 2",
          studentCount: remoteProfile?.StudentCount ?? "",
          facultyCount: remoteProfile?.FacultyCount ?? "",
          academicPrograms: remoteProfile?.AcademicPrograms || "",
          placementServices: remoteProfile?.PlacementServices || ""
        }
      : {
          industry: remoteProfile?.Industry || "Software & Technology",
          services: remoteProfile?.Services || "",
          employeeCount: remoteProfile?.EmployeeCount ?? "",
          foundedYear: remoteProfile?.FoundedYear ?? "",
          hiringDepartments: Array.isArray(remoteProfile?.HiringDepartments)
            ? remoteProfile.HiringDepartments.join(", ")
            : ""
        })
  };
}

export default function AccountSettings() {
  const navigate = useNavigate();
  const account = useMemo(getSessionAccount, []);
  const [profile, setProfile] = useState(emptyProfile);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [preferenceMessage, setPreferenceMessage] = useState("");

  useEffect(() => {
    if (!account.email || !["college", "company"].includes(account.accountType)) {
      setProfileLoading(false);
      return;
    }
    api.getProfile(account.accountType, account.email)
      .then((remoteProfile) => setProfile(normalizeProfile(remoteProfile, account.accountType)))
      .catch((requestError) => setProfileError(requestError.message || "Unable to load your profile."))
      .finally(() => setProfileLoading(false));
  }, [account.accountType, account.email]);

  const updateProfileField = (field, value) => {
    setProfile((current) => ({ ...current, [field]: value }));
    setProfileMessage("");
    setProfileError("");
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage("");
    setProfileError("");
    const payload = {
      ...profile,
      hiringDepartments: profile.hiringDepartments.split(",").map((department) => department.trim()).filter(Boolean),
      employeeCount: profile.employeeCount === "" ? null : Number(profile.employeeCount),
      foundedYear: profile.foundedYear === "" ? null : Number(profile.foundedYear),
      studentCount: profile.studentCount === "" ? null : Number(profile.studentCount),
      facultyCount: profile.facultyCount === "" ? null : Number(profile.facultyCount)
    };
    try {
      await api.updateProfile(account.accountType, account.email, payload);
      setProfileMessage("Profile updated successfully.");
      localStorage.setItem(account.accountType === "college" ? "collegeProfile" : "companyProfile", JSON.stringify(profile));
    } catch (requestError) {
      setProfileError(requestError.message || "Unable to save your profile.");
    } finally {
      setProfileSaving(false);
    }
  };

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

  const resetNotificationHistory = async () => {
    setPreferenceMessage("");
    try {
      await api.saveNotificationPreferences(account.accountType, { readIds: [], dismissedIds: [] });
      setPreferenceMessage("Notification history has been reset.");
    } catch (requestError) {
      setPreferenceMessage(requestError.message || "Unable to reset notification history.");
    }
  };

  const logout = () => {
    api.logout();
    navigate("/", { replace: true });
  };

  const input = (label, field, type = "text") => (
    <label>
      {label}
      <input type={type} value={profile[field]} onChange={(event) => updateProfileField(field, event.target.value)} />
    </label>
  );

  return (
    <main className="account-settings-page" id="main-content">
      <div className="account-settings-shell">
        <header>
          <Link className="login-brand" to="/"><span className="login-brand-mark">C</span><span>Campus<span>XCompany</span></span></Link>
          <div className="account-settings-actions">
            <Link className="account-settings-back" to={account.accountType === "college" ? "/college" : "/company"}>Back to dashboard</Link>
            <button type="button" onClick={logout}>Log out</button>
          </div>
        </header>

        <section className="account-settings-card">
          <p className="login-form-eyebrow">PROFILE</p>
          <h1>Profile & preferences</h1>
          <p>Keep your organization details current so colleges, companies, and students see accurate information.</p>
          {profileLoading ? <p role="status">Loading your profile...</p> : (
            <form onSubmit={saveProfile}>
              <div className="account-settings-grid">
                {input("Organization name", "name")}
                {input("Location", "location")}
                {input("Phone", "phone", "tel")}
                {input("Website", "website", "url")}
                {input("Map location", "geoLocation")}
                {account.accountType === "college" && input("College tier", "tier")}
                {account.accountType === "company" && input("Industry", "industry")}
                {account.accountType === "company" && input("Employee count", "employeeCount", "number")}
                {account.accountType === "company" && input("Founded year", "foundedYear", "number")}
                {account.accountType === "college" && input("Student count", "studentCount", "number")}
                {account.accountType === "college" && input("Faculty count", "facultyCount", "number")}
              </div>
              {account.accountType === "company" && input("Services offered", "services")}
              {account.accountType === "company" && input("Hiring departments (comma-separated)", "hiringDepartments")}
              {account.accountType === "college" && input("Academic programs", "academicPrograms")}
              {account.accountType === "college" && input("Placement services", "placementServices")}
              {profileError && <p className="login-error" role="alert">{profileError}</p>}
              {profileMessage && <p className="account-settings-success" role="status">{profileMessage}</p>}
              <button type="submit" disabled={profileSaving}>{profileSaving ? "Saving profile..." : "Save profile"}</button>
            </form>
          )}
        </section>

        <section className="account-settings-card">
          <p className="login-form-eyebrow">ACCOUNT SECURITY</p>
          <h2>Change password</h2>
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

        <section className="account-settings-card">
          <p className="login-form-eyebrow">NOTIFICATIONS</p>
          <h2>Notification history</h2>
          <p>Reset which notifications appear as read or dismissed on your dashboard.</p>
          <button type="button" className="account-settings-secondary" onClick={() => void resetNotificationHistory()}>Reset notification history</button>
          {preferenceMessage && <p className="account-settings-success" role="status">{preferenceMessage}</p>}
        </section>
      </div>
    </main>
  );
}
