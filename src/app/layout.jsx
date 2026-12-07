import "../index.css";
import "leaflet/dist/leaflet.css";
import "../App.css";
import "../redesign.css";

export const metadata = {
  title: "CampusXCompany | Campus-to-career connections",
  description:
    "CampusXCompany brings colleges and employers together to discover verified jobs, internships, and campus hiring opportunities.",
  keywords: ["campus hiring", "student jobs", "internships", "college placements", "employer discovery"],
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
