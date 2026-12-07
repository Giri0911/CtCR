import AccountSettings from "../../legacy-pages/accountSettings.jsx";
import ProtectedRoute from "../../components/ProtectedRoute.jsx";

export default function Page() {
  return <ProtectedRoute><AccountSettings /></ProtectedRoute>;
}
