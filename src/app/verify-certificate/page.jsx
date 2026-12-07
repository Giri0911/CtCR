import { Suspense } from "react";
import { StudentCertificateVerifier } from "../../components/PublicStudentRecords.jsx";

export default function Page() {
  return (
    <Suspense fallback={<main className="public-student-record"><p>Checking certificate record...</p></main>}>
      <StudentCertificateVerifier />
    </Suspense>
  );
}
