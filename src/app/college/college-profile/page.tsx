import { Suspense } from "react";
import CollegeDashboard from "../../../legacy-pages/collegeDashboard";
import ProtectedRoute from "../../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute accountType="college"><Suspense fallback={null}><CollegeDashboard /></Suspense></ProtectedRoute>;
}
