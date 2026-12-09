import { Suspense } from "react";
import CompanyDirectory from "../../../CompanyDirectory";
import ProtectedRoute from "../../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute accountType="college"><Suspense fallback={null}><CompanyDirectory /></Suspense></ProtectedRoute>;
}
