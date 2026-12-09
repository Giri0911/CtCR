import { Suspense } from "react";
import CompanyDashboard from "../../legacy-pages/companyDashboard";
import ProtectedRoute from "../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute accountType="company"><Suspense fallback={null}><CompanyDashboard /></Suspense></ProtectedRoute>;
}
