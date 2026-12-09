import AccountSettings from "../../legacy-pages/accountSettings";
import ProtectedRoute from "../../components/ProtectedRoute";

export default function Page() {
  return <ProtectedRoute><AccountSettings /></ProtectedRoute>;
}
