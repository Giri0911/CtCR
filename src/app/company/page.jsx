import { Suspense } from "react";
import CompanyDashboard from "../../legacy-pages/companyDashboard.jsx";
import ProtectedRoute from "../../components/ProtectedRoute.jsx";

export default function Page() {
  return <ProtectedRoute accountType="company"><Suspense fallback={null}><CompanyDashboard /></Suspense></ProtectedRoute>;
}
