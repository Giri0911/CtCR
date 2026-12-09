"use client";

export default function ErrorPage({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="account-settings-page" id="main-content">
      <div className="account-settings-shell">
        <section>
          <p className="login-form-eyebrow">APPLICATION ERROR</p>
          <h1>Something went wrong</h1>
          <p>CampusXCompany could not complete this page request.</p>
          <button type="button" className="primary-action" onClick={reset}>
            Try again
          </button>
        </section>
      </div>
    </main>
  );
}
