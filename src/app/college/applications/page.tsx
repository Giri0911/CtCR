import OpportunityApplicationsPortal from "../../../components/OpportunityApplicationsPortal";
import ProtectedRoute from "../../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute accountType="college"><OpportunityApplicationsPortal accountType="college" /></ProtectedRoute>;
}
