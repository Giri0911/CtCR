import OpportunityApplicationsPortal from "../../../components/OpportunityApplicationsPortal";
import ProtectedRoute from "../../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute accountType="company"><OpportunityApplicationsPortal accountType="company" /></ProtectedRoute>;
}
