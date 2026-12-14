import "../index.css";
import "leaflet/dist/leaflet.css";
import "../App.css";
import "../redesign.css";
import "../ui-refresh.css";

export const metadata = {
  metadataBase: new URL(
    (globalThis.process?.env?.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "")
  ),
  title: "CampusXCompany | Campus-to-career connections",
  description:
    "CampusXCompany brings colleges and employers together to discover verified jobs, internships, and campus hiring opportunities.",
  keywords: ["campus hiring", "student jobs", "internships", "college placements", "employer discovery"],
  icons: {
    icon: "/favicon.svg"
  },
  openGraph: {
    title: "CampusXCompany",
    description: "Verified campus-to-career opportunities for colleges, companies, and students.",
    type: "website"
  }
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        {children}
      </body>
    </html>
  );
}
