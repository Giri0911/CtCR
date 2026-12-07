import { Suspense } from "react";
import { StudentPassportViewer } from "../../components/PublicStudentRecords.jsx";

export default function Page() {
  return (
    <Suspense fallback={<main className="public-student-record"><p>Loading student passport...</p></main>}>
      <StudentPassportViewer />
    </Suspense>
  );
}
