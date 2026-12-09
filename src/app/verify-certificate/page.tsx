import { Suspense } from "react";
import { StudentCertificateVerifier } from "../../components/PublicStudentRecords";

export default function Page() {
  return (
    <Suspense fallback={<main className="public-student-record"><p>Checking certificate record...</p></main>}>
      <StudentCertificateVerifier />
    </Suspense>
  );
}
