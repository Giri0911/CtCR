import Link from "next/link";

export default function NotFound() {
  return (
    <main className="account-settings-page" id="main-content">
      <div className="account-settings-shell">
        <section>
          <p className="login-form-eyebrow">404</p>
          <h1>Page not found</h1>
          <p>The page you requested does not exist.</p>
          <Link className="primary-action" href="/">
            Return home
          </Link>
        </section>
      </div>
    </main>
  );
}
