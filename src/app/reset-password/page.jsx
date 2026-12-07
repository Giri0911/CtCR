import { Suspense } from "react";
import PasswordReset from "../../legacy-pages/passwordReset.jsx";

export default function Page() {
  return <Suspense fallback={null}><PasswordReset /></Suspense>;
}
