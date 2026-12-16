const fs = require("node:fs");
const path = require("node:path");
const sql = require("mssql/msnodesqlv8");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const connectionString = [
  "Driver={ODBC Driver 18 for SQL Server}",
  `Server=${process.env.DB_SERVER || "localhost"}`,
  `Database=${process.env.DB_NAME || "campusxcompanyDB"}`,
  "Trusted_Connection=Yes",
  `Encrypt=${process.env.DB_ENCRYPT || "Yes"}`,
  `TrustServerCertificate=${process.env.DB_TRUST_SERVER_CERTIFICATE || "Yes"}`
].join(";");

async function seedDemoData() {
  let pool;
  try {
    pool = await sql.connect({ driver: "msnodesqlv8", connectionString });
    const seedSql = fs.readFileSync(path.join(__dirname, "seed-demo-data.sql"), "utf8");
    await pool.request().batch(seedSql);

    const result = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.Opportunities WHERE ExternalId LIKE N'demo-campusx-%') AS opportunities,
        (SELECT COUNT(*) FROM dbo.StudentPassports WHERE ProgramName = N'Computer Science (DEMO)') AS studentProfiles,
        (SELECT COUNT(*) FROM dbo.DriveRequests WHERE ExternalId = N'demo-campusx-drive-v1') AS driveRequests,
        (SELECT COUNT(*) FROM dbo.StudentInternships WHERE InternshipTitle = N'DEMO - Web Application Internship') AS internships,
        (SELECT COUNT(*) FROM dbo.FacultyIndustryCollaborations WHERE Title = N'DEMO - Applied software engineering workshop') AS collaborations,
        (SELECT COUNT(*) FROM dbo.CompanyIndustryProjects WHERE Title = N'DEMO - Campus service dashboard') AS projects,
        (SELECT COUNT(*) FROM dbo.IndustryEvents WHERE Title = N'DEMO - Campus technology hackathon') AS events,
        (SELECT COUNT(*) FROM dbo.DigitalMous WHERE Title = N'DEMO - Campus hiring partnership') AS mous
    `);
    const summary = result.recordset[0];
    process.stdout.write(
      `Demo data ready: ${summary.opportunities} opportunities, ${summary.studentProfiles} student profile, ` +
      `${summary.driveRequests} drive request, ${summary.internships} internship, ` +
      `${summary.collaborations} collaboration, ${summary.projects} project, ` +
      `${summary.events} event, ${summary.mous} MoU.\n`
    );
  } finally {
    if (pool) await pool.close();
  }
}

seedDemoData().catch((error) => {
  process.stderr.write(`Unable to seed demo data: ${error.message}\n`);
  process.exitCode = 1;
});
