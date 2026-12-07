import { Suspense } from "react";
import CollegeDashboard from "../../../legacy-pages/collegeDashboard.jsx";
import ProtectedRoute from "../../../components/ProtectedRoute.jsx";

export default function Page() {
  return <ProtectedRoute accountType="college"><Suspense fallback={null}><CollegeDashboard /></Suspense></ProtectedRoute>;
}
