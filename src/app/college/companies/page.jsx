import { Suspense } from "react";
import CompanyDirectory from "../../../CompanyDirectory.jsx";
import ProtectedRoute from "../../../components/ProtectedRoute.jsx";

export default function Page() {
  return <ProtectedRoute accountType="college"><Suspense fallback={null}><CompanyDirectory /></Suspense></ProtectedRoute>;
}
