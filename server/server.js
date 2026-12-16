const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sql = require("mssql/msnodesqlv8");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
require("dotenv").config();

const app = express();
const port = Number(process.env.PORT || 5000);
const jwtSecret = process.env.JWT_SECRET || "change-this-development-secret";
const configuredOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error("JWT_SECRET must contain at least 32 characters in production.");
}

const sqlConfig = {
  driver: "msnodesqlv8",
  connectionString: [
    "Driver={ODBC Driver 18 for SQL Server}",
    `Server=${process.env.DB_SERVER || "localhost"}`,
    `Database=${process.env.DB_NAME || "campusxcompanyDB"}`,
    "Trusted_Connection=Yes",
    `Encrypt=${process.env.DB_ENCRYPT || "Yes"}`,
    `TrustServerCertificate=${process.env.DB_TRUST_SERVER_CERTIFICATE || "Yes"}`
  ].join(";")
};

let poolPromise;
function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(sqlConfig).catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

function sendServerError(res, error, message) {
  console.error(message, error);
  res.status(500).json({ error: message });
}

function toDateInputValue(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function readOptionalProfileText(value, label, maxLength) {
  if (value == null) return { value: null };
  if (typeof value !== "string") return { error: `${label} must be text.` };
  const text = value.trim();
  if (text.length > maxLength) return { error: `${label} must be ${maxLength} characters or fewer.` };
  return { value: text || null };
}

function readOptionalProfileCount(value, label, maxValue = 2147483647) {
  if (value == null || value === "") return { value: null };
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 1 || count > maxValue) {
    return { error: `${label} must be a whole number greater than zero.` };
  }
  return { value: count };
}

function readOptionalNonNegativeProfileCount(value, label) {
  if (value == null || value === "") return { value: null };
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0 || count > 2147483647) {
    return { error: `${label} must be a whole number zero or greater.` };
  }
  return { value: count };
}

const collegeProgramLevels = new Set([
  "Undergraduate",
  "Postgraduate",
  "Diploma",
  "Doctoral",
  "Certificate / Other"
]);

function readCollegeProgramEnrollments(value) {
  if (!Array.isArray(value)) return { error: "Programs and enrollment must be a list." };
  if (value.length > 30) return { error: "Add no more than 30 programs." };

  const programs = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: `Program ${index + 1} must be an object.` };
    }

    const programName = readOptionalProfileText(
      item.programName,
      `Program ${index + 1} name`,
      150
    );
    const studyLevel = readOptionalProfileText(
      item.studyLevel,
      `Program ${index + 1} study level`,
      40
    );
    const enrolledStudents = readOptionalNonNegativeProfileCount(
      item.enrolledStudents,
      `Program ${index + 1} student count`
    );
    const annualIntake = readOptionalNonNegativeProfileCount(
      item.annualIntake,
      `Program ${index + 1} annual intake`
    );
    const invalidField = [programName, studyLevel, enrolledStudents, annualIntake]
      .find((field) => field.error);
    if (invalidField) return { error: invalidField.error };
    if (!programName.value) return { error: `Program ${index + 1} name is required.` };
    if (!collegeProgramLevels.has(studyLevel.value)) {
      return { error: `Program ${index + 1} has an invalid study level.` };
    }
    if (enrolledStudents.value == null) {
      return { error: `Program ${index + 1} student count is required.` };
    }

    programs.push({
      programName: programName.value,
      studyLevel: studyLevel.value,
      enrolledStudents: enrolledStudents.value,
      annualIntake: annualIntake.value
    });
  }
  return { value: programs };
}

function parseCollegeProgramEnrollments(value) {
  const parsed = readCollegeProgramEnrollments(JSON.parse(value || "[]"));
  if (parsed.error) throw new Error(`Stored college programs are invalid: ${parsed.error}`);
  return parsed.value;
}

function readProfileStringList(value, label) {
  if (!Array.isArray(value)) return { error: `${label} must be a list.` };
  const items = value.map((item) => typeof item === "string" ? item.trim() : "");
  if (items.some((item) => !item || item.length > 100) || items.length > 30) {
    return { error: `${label} must contain up to 30 non-empty values of 100 characters or fewer.` };
  }
  return { value: [...new Set(items)] };
}

function parseProfileStringList(value, label) {
  const parsed = JSON.parse(value || "[]");
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
    throw new Error(`Stored ${label} must be a JSON string list.`);
  }
  return parsed;
}

function readStudentProjects(value) {
  if (!Array.isArray(value)) return { error: "Projects must be a list." };
  if (value.length > 20) return { error: "Add no more than 20 projects." };

  const projects = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: `Project ${index + 1} must be an object.` };
    }
    const title = readOptionalProfileText(item.title, `Project ${index + 1} title`, 150);
    const description = readOptionalProfileText(item.description, `Project ${index + 1} description`, 1000);
    const url = readOptionalProfileText(item.url, `Project ${index + 1} link`, 1000);
    const invalidField = [title, description, url].find((field) => field.error);
    if (invalidField) return { error: invalidField.error };
    if (!title.value) return { error: `Project ${index + 1} title is required.` };
    if (url.value) {
      try {
        if (new URL(url.value).protocol !== "https:") throw new Error("invalid protocol");
      } catch {
        return { error: `Project ${index + 1} links must use HTTPS.` };
      }
    }
    projects.push({
      title: title.value,
      description: description.value || "",
      url: url.value || ""
    });
  }
  return { value: projects };
}

const ANONYMOUS_STUDENT_LABEL = "Student profile";
const studentPlacementStatuses = new Set([
  "not_placed",
  "in_process",
  "placed",
  "higher_studies",
  "not_seeking"
]);

function readStudentPassportInput(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Student passport details are invalid." };
  }
  const programName = readOptionalProfileText(input.programName, "Program name", 150);
  const studentName = readOptionalProfileText(input.studentName, "Student name", 150);
  const studentNumber = readOptionalProfileText(input.studentNumber, "Student ID", 100);
  const resumeUrl = readOptionalProfileText(input.resumeUrl, "Resume link", 1000);
  const bio = readOptionalProfileText(input.bio, "Bio", 1000);
  const technicalSkills = readProfileStringList(input.technicalSkills ?? [], "Technical skills");
  const softSkills = readProfileStringList(input.softSkills ?? [], "Transferable skills");
  const projects = readStudentProjects(input.projects ?? []);
  const graduationYear = Number(input.graduationYear);
  if (input.cgpa != null && input.cgpa !== "" &&
      typeof input.cgpa !== "number" && typeof input.cgpa !== "string") {
    return { error: "CGPA must be a number." };
  }
  const cgpa = input.cgpa == null || input.cgpa === "" ? null : Number(input.cgpa);
  const placementStatus = input.placementStatus ?? "not_placed";
  const invalidField = [studentName, studentNumber, programName, resumeUrl, bio, technicalSkills, softSkills, projects]
    .find((field) => field.error);

  if (invalidField) return { error: invalidField.error };
  if (!studentName.value) {
    return { error: "Student name is required." };
  }
  if (!programName.value) {
    return { error: "Program is required." };
  }
  if (!Number.isSafeInteger(graduationYear) || graduationYear < 2000 || graduationYear > 2100) {
    return { error: "Graduation year must be between 2000 and 2100." };
  }
  if (cgpa !== null && (
    !Number.isFinite(cgpa) ||
    cgpa < 0 ||
    cgpa > 10 ||
    Math.abs(cgpa * 100 - Math.round(cgpa * 100)) > 1e-8
  )) {
    return { error: "CGPA must be between 0 and 10 with up to two decimal places." };
  }
  if (resumeUrl.value) {
    try {
      if (new URL(resumeUrl.value).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return { error: "Resume links must use HTTPS." };
    }
  }
  if (typeof placementStatus !== "string" || !studentPlacementStatuses.has(placementStatus)) {
    return { error: "Choose a valid placement status." };
  }
  if (input.isPublic != null && typeof input.isPublic !== "boolean") {
    return { error: "Passport visibility must be selected." };
  }

  return {
    value: {
      studentName: studentName.value,
      studentNumber: studentNumber.value,
      programName: programName.value,
      graduationYear,
      cgpa,
      resumeUrl: resumeUrl.value,
      placementStatus,
      bio: bio.value,
      technicalSkills: technicalSkills.value,
      softSkills: softSkills.value,
      projects: projects.value,
      isPublic: input.isPublic ?? false
    }
  };
}

function fromStudentPassportRow(row, includeManagementDetails = true) {
  const passport = {
    id: row.StudentPassportId,
    collegeName: row.CollegeName,
    studentName: includeManagementDetails
      ? row.StudentName || ANONYMOUS_STUDENT_LABEL
      : ANONYMOUS_STUDENT_LABEL,
    programName: row.ProgramName,
    graduationYear: row.GraduationYear,
    bio: row.Bio || "",
    technicalSkills: JSON.parse(row.TechnicalSkillsJson || "[]"),
    softSkills: JSON.parse(row.SoftSkillsJson || "[]"),
    projects: JSON.parse(row.ProjectsJson || "[]"),
    isPublic: Boolean(row.IsPublic),
    publicCode: row.PublicCode,
    createdAt: row.CreatedAt,
    updatedAt: row.UpdatedAt
  };
  if (includeManagementDetails) {
    passport.studentNumber = row.StudentNumber || "";
    passport.cgpa = row.CGPA == null ? "" : Number(row.CGPA);
    passport.resumeUrl = row.ResumeUrl || "";
    passport.placementStatus = row.PlacementStatus || "not_placed";
  }
  return passport;
}

async function insertStudentPassportBatch(request, collegeEmail, collegeName, students) {
  const values = students.map((student, index) => {
    const prefix = `student${index}`;
    request
      .input(`${prefix}_email`, sql.NVarChar(320), collegeEmail)
      .input(`${prefix}_college`, sql.NVarChar(200), collegeName)
      .input(`${prefix}_name`, sql.NVarChar(150), student.studentName)
      .input(`${prefix}_number`, sql.NVarChar(100), student.studentNumber)
      .input(`${prefix}_program`, sql.NVarChar(150), student.programName)
      .input(`${prefix}_graduationYear`, sql.SmallInt, student.graduationYear)
      .input(`${prefix}_cgpa`, sql.Decimal(4, 2), student.cgpa)
      .input(`${prefix}_resumeUrl`, sql.NVarChar(1000), student.resumeUrl)
      .input(`${prefix}_placementStatus`, sql.NVarChar(30), student.placementStatus)
      .input(`${prefix}_bio`, sql.NVarChar(1000), student.bio)
      .input(`${prefix}_technicalSkills`, sql.NVarChar(sql.MAX), JSON.stringify(student.technicalSkills))
      .input(`${prefix}_softSkills`, sql.NVarChar(sql.MAX), JSON.stringify(student.softSkills))
      .input(`${prefix}_projects`, sql.NVarChar(sql.MAX), JSON.stringify(student.projects))
      .input(`${prefix}_isPublic`, sql.Bit, student.isPublic)
      .input(`${prefix}_publicCode`, sql.NVarChar(36), crypto.randomUUID());
    return `(@${prefix}_email, @${prefix}_college, @${prefix}_name, @${prefix}_number,
      @${prefix}_program, @${prefix}_graduationYear, @${prefix}_cgpa, @${prefix}_resumeUrl,
      @${prefix}_placementStatus, @${prefix}_bio, @${prefix}_technicalSkills,
      @${prefix}_softSkills, @${prefix}_projects, @${prefix}_isPublic, @${prefix}_publicCode)`;
  });

  return request.query(`
    INSERT INTO dbo.StudentPassports
      (CollegeEmail, CollegeName, StudentName, StudentNumber, ProgramName, GraduationYear,
       CGPA, ResumeUrl, PlacementStatus, Bio, TechnicalSkillsJson, SoftSkillsJson,
       ProjectsJson, IsPublic, PublicCode)
    OUTPUT INSERTED.StudentPassportId, INSERTED.CollegeName, INSERTED.StudentName,
      INSERTED.StudentNumber, INSERTED.ProgramName, INSERTED.GraduationYear,
      INSERTED.CGPA, INSERTED.ResumeUrl, INSERTED.PlacementStatus, INSERTED.Bio,
      INSERTED.TechnicalSkillsJson, INSERTED.SoftSkillsJson, INSERTED.ProjectsJson,
      INSERTED.IsPublic, INSERTED.PublicCode, INSERTED.CreatedAt, INSERTED.UpdatedAt
    VALUES ${values.join(",")}
  `);
}

const studentAssessmentTypes = {
  technical: {
    label: "Technical foundations",
    questions: [
      { id: "http-404", prompt: "What does HTTP status 404 mean?", options: ["The request succeeded", "The requested resource was not found", "The user is unauthorized"], answer: 1, skill: "Web fundamentals" },
      { id: "sql-group", prompt: "Which SQL clause groups rows before aggregation?", options: ["GROUP BY", "ORDER BY", "LIMIT"], answer: 0, skill: "SQL" },
      { id: "js-const", prompt: "In JavaScript, what does const prevent?", options: ["Changing the binding to a new value", "Changing properties inside an object", "Calling a function"], answer: 0, skill: "JavaScript" },
      { id: "html-alt", prompt: "What is the main purpose of an image alt attribute?", options: ["Set image dimensions", "Provide text alternatives for accessibility", "Compress the image"], answer: 1, skill: "Web accessibility" },
      { id: "git-merge", prompt: "What does a Git merge normally do?", options: ["Combines changes from another branch", "Deletes a repository", "Renames every commit"], answer: 0, skill: "Version control" }
    ]
  },
  aptitude: {
    label: "Problem solving and aptitude",
    questions: [
      { id: "sequence", prompt: "What number comes next: 2, 4, 8, 16, ...?", options: ["18", "24", "32"], answer: 2, skill: "Pattern recognition" },
      { id: "work-rate", prompt: "If 3 people finish a task in 6 hours at the same rate, how long would 6 people take?", options: ["3 hours", "6 hours", "12 hours"], answer: 0, skill: "Work-rate reasoning" },
      { id: "percentage", prompt: "A price of 800 is reduced by 25%. What is the new price?", options: ["600", "625", "700"], answer: 0, skill: "Numerical reasoning" },
      { id: "logic", prompt: "All mentors are professionals. Some professionals are designers. Which conclusion must be true?", options: ["All mentors are designers", "Some designers are mentors", "All mentors are professionals"], answer: 2, skill: "Logical reasoning" },
      { id: "average", prompt: "What is the average of 6, 8, and 10?", options: ["8", "9", "10"], answer: 0, skill: "Numerical reasoning" }
    ]
  }
};

const learningResourcesBySkill = [
  { match: /python/i, title: "Python tutorial", url: "https://docs.python.org/3/tutorial/" },
  { match: /react/i, title: "React Learn", url: "https://react.dev/learn" },
  { match: /javascript/i, title: "JavaScript guide", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide" },
  { match: /sql/i, title: "SQLBolt interactive lessons", url: "https://sqlbolt.com/" },
  { match: /web|accessibility|html/i, title: "MDN Learn Web Development", url: "https://developer.mozilla.org/en-US/docs/Learn" },
  { match: /version control|git/i, title: "Git book", url: "https://git-scm.com/book/en/v2" }
];

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  try {
    req.account = jwt.verify(token, jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: "Authentication is required." });
  }
}

function requireAdmin(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  try {
    req.account = jwt.verify(token, jwtSecret);
  } catch {
    return res.status(401).json({ error: "Authentication is required." });
  }
  if (req.account?.role !== "admin") {
    return res.status(403).json({ error: "Administrator access is required." });
  }
  next();
}

const dataTableNames = {
    opportunities: "Opportunities",
    driveRequests: "DriveRequests",
    verificationRequests: "VerificationRequests",
    opportunityReports: "OpportunityReports",
    organizationReports: "OrganizationReports",
    savedOpportunities: "SavedOpportunities"
};

function getDataTable(resource) {
  return dataTableNames[resource] || null;
}

function toOpportunityRow(item) {
    return {
      externalId: String(item.id),
      opportunityType: item.type,
      title: item.title,
      companyName: item.company,
      location: item.location,
      workMode: item.mode || null,
      openings: Number(item.openings || 1),
      salary: item.salary || null,
      duration: item.duration || null,
      description: item.description || null,
      eligibility: item.eligibility || null,
      skillsJson: JSON.stringify(Array.isArray(item.skills) ? item.skills : []),
      expiryDate: item.expiryDate || null,
      status: item.status || (item.verified ? "verified" : "pending"),
      isVerified: Boolean(item.verified)
    };
}

function dateToInputValue(value) {
    if (!value) return "";
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
    }
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value));
    return match ? match[1] : "";
}

function fromOpportunityRow(row) {
    return {
      id: row.ExternalId || row.OpportunityId,
      type: row.OpportunityType,
      title: row.Title,
      company: row.CompanyName,
      location: row.Location,
      mode: row.WorkMode,
      openings: row.Openings,
      salary: row.Salary || undefined,
      duration: row.Duration || undefined,
      description: row.Description || undefined,
      eligibility: row.Eligibility || undefined,
      skills: JSON.parse(row.SkillsJson || "[]"),
      expiryDate: dateToInputValue(row.ExpiryDate),
      status: row.Status,
      verified: Boolean(row.IsVerified),
      createdAt: row.CreatedAt,
      updatedAt: row.UpdatedAt
    };
}

function toGenericRow(resource, item) {
    if (resource === "opportunities") return toOpportunityRow(item);
    if (resource === "driveRequests") return {
      externalId: String(item.id),
      companyName: item.company,
      collegeName: item.college,
      driveDate: item.date,
      expectedStudents: Number(item.students || 0),
      message: item.message || null,
      adminStatus: item.adminStatus || "pending",
      requestStatus: item.status || "pending"
    };
    if (resource === "verificationRequests") return {
      externalId: String(item.id),
      accountType: item.accountType,
      organizationName: item.organizationName,
      contactEmail: item.contactEmail,
      location: item.location || null,
      registrationNumber: item.registrationNumber,
      website: item.website || null,
      note: item.note || null,
      status: item.status || "pending",
      submittedAt: item.submittedAt || new Date().toISOString(),
      documentsJson: JSON.stringify(item.documents || [])
    };
    if (resource === "opportunityReports") return {
      externalId: String(item.id),
      opportunityId: Number(item.opportunityId),
      opportunityTitle: item.title,
      companyName: item.company,
      opportunityType: item.type,
      reportedBy: item.reportedBy,
      reporterEmail: item.reporterEmail || null,
      reason: item.reason,
      details: item.details || null,
      status: item.status || "pending",
      reportedAt: item.reportedAt || new Date().toISOString()
    };
    if (resource === "organizationReports") return {
      externalId: String(item.id),
      accountType: item.accountType,
      organizationName: item.organizationName,
      reportedBy: item.reportedBy,
      reporterEmail: item.reporterEmail || null,
      reason: item.reason,
      details: item.details || null,
      status: item.status || "pending",
      reportedAt: item.reportedAt || new Date().toISOString()
    };
    return null;
}

function fromGenericRow(resource, row) {
    if (resource === "opportunities") return fromOpportunityRow(row);
    if (resource === "driveRequests") return {
      id: row.ExternalId || row.DriveRequestId,
      company: row.CompanyName,
      college: row.CollegeName,
      date: row.DriveDate ? String(row.DriveDate).slice(0, 10) : "",
      students: row.ExpectedStudents,
      message: row.Message || "",
      adminStatus: row.AdminStatus,
      status: row.RequestStatus,
      createdAt: row.CreatedAt,
      updatedAt: row.UpdatedAt
    };
    if (resource === "verificationRequests") return {
      id: row.ExternalId || row.VerificationRequestId,
      accountType: row.AccountType,
      organizationName: row.OrganizationName,
      contactEmail: row.ContactEmail,
      location: row.Location || "",
      registrationNumber: row.RegistrationNumber,
      website: row.Website || "",
      note: row.Note || "",
      documents: JSON.parse(row.DocumentsJson || "[]"),
      status: row.Status,
      submittedAt: row.SubmittedAt,
      reviewedAt: row.ReviewedAt
    };
    return {
      id: row.ExternalId || row.OpportunityReportId || row.OrganizationReportId,
      ...(resource === "opportunityReports"
        ? {
            opportunityId: row.OpportunityId,
            title: row.OpportunityTitle,
            company: row.CompanyName,
            type: row.OpportunityType
          }
        : {
            accountType: row.AccountType,
            organizationName: row.OrganizationName
          }),
      reportedBy: row.ReportedBy,
      reporterEmail: row.ReporterEmail || "",
      reason: row.Reason,
      details: row.Details || "",
      status: row.Status,
      reportedAt: row.ReportedAt,
      reviewedAt: row.ReviewedAt
    };
}

async function initializeDatabase() {
  const pool = await getPool();
  const schema = fs.readFileSync(path.join(__dirname, "database", "schema.sql"), "utf8");
  await pool.request().batch(schema);
  console.log("Database schema is ready.");
}

app.use(cors({
  origin: configuredOrigins.length ? configuredOrigins : true
}));
app.use(express.json({ limit: "1mb" }));

const authAttempts = new Map();

function authRateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || req.socket?.remoteAddress || "unknown";
  const recent = (authAttempts.get(key) || []).filter((timestamp) => now - timestamp < 15 * 60 * 1000);
  if (recent.length >= 20) {
    return res.status(429).json({ error: "Too many authentication attempts. Please try again later." });
  }
  recent.push(now);
  authAttempts.set(key, recent);
  next();
}

setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, timestamps] of authAttempts.entries()) {
    const recent = timestamps.filter((timestamp) => timestamp >= cutoff);
    if (recent.length) authAttempts.set(key, recent);
    else authAttempts.delete(key);
  }
}, 15 * 60 * 1000).unref();

app.get("/api/health", async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query("SELECT 1 AS connected");
    res.json({ ok: true, database: process.env.DB_NAME || "campusxcompanyDB" });
  } catch (error) {
    sendServerError(res, error, "Database connection failed.");
  }
});

app.get("/api/platform-summary", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.Colleges) AS collegeCount,
        (SELECT COUNT(*) FROM dbo.Companies) AS companyCount,
        (SELECT COUNT(*) FROM dbo.Opportunities WHERE Status = 'verified') AS opportunityCount
    `);
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to load platform statistics.");
  }
});

app.post("/api/auth/register", authRateLimit, async (req, res) => {
  const {
    accountType,
    organizationName,
    email,
    password,
    location,
    collegeTier,
    geoLocation,
    industry
  } = req.body || {};

  if (!["college", "company"].includes(accountType) ||
      !organizationName?.trim() ||
      !email?.trim() ||
      !password ||
      !location?.trim()) {
    return res.status(400).json({ error: "Complete all required signup fields." });
  }

  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Password must contain at least 8 characters." });
  }

  if (accountType === "college" && !["Tier 1", "Tier 2", "Tier 3"].includes(collegeTier)) {
    return res.status(400).json({ error: "Select a valid college tier." });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const pool = await getPool();
    const request = pool.request()
      .input("accountType", sql.NVarChar(20), accountType)
      .input("organizationName", sql.NVarChar(200), organizationName.trim())
      .input("email", sql.NVarChar(320), email.trim().toLowerCase())
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .input("location", sql.NVarChar(200), location.trim())
      .input("collegeTier", sql.NVarChar(20), accountType === "college" ? collegeTier : null)
      .input("geoLocation", sql.NVarChar(200), accountType === "college" ? (geoLocation?.trim() || null) : null)
      .input("industry", sql.NVarChar(150), accountType === "company" ? (industry?.trim() || "Software & Technology") : null)
    await request.query(`
        INSERT INTO dbo.Signups
          (AccountType, OrganizationName, Email, PasswordHash, Location, CollegeTier, GeoLocation, Industry)
        VALUES
          (@accountType, @organizationName, @email, @passwordHash, @location, @collegeTier, @geoLocation, @industry)
      `);
    if (accountType === "company") {
      await pool.request()
        .input("name", sql.NVarChar(200), organizationName.trim())
        .input("email", sql.NVarChar(320), email.trim().toLowerCase())
        .input("location", sql.NVarChar(200), location.trim())
        .input("industry", sql.NVarChar(150), industry?.trim() || "Software & Technology")
        .query(`
          INSERT INTO dbo.Companies (CompanyName, Email, Location, Industry)
          VALUES (@name, @email, @location, @industry)
        `);
    } else {
      await pool.request()
        .input("name", sql.NVarChar(200), organizationName.trim())
        .input("email", sql.NVarChar(320), email.trim().toLowerCase())
        .input("location", sql.NVarChar(200), location.trim())
        .input("tier", sql.NVarChar(20), collegeTier)
        .input("geoLocation", sql.NVarChar(200), geoLocation?.trim() || null)
        .query(`
          INSERT INTO dbo.Colleges (CollegeName, Email, Location, CollegeTier, GeoLocation)
          VALUES (@name, @email, @location, @tier, @geoLocation)
        `);
    }

    const normalizedEmail = email.trim().toLowerCase();
    res.status(201).json({
      accountType,
      email: normalizedEmail,
      token: jwt.sign({ email: normalizedEmail, accountType }, jwtSecret, { expiresIn: "8h" })
    });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    sendServerError(res, error, "Unable to create the account.");
  }
});

app.post("/api/auth/login", authRateLimit, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(320), email.trim().toLowerCase())
      .query(`
        SELECT TOP 1 SignupId, AccountType, OrganizationName, Email, PasswordHash, AccountStatus
        FROM dbo.Signups
        WHERE Email = @email
      `);
    const account = result.recordset[0];
    if (!account || account.AccountStatus !== "active" || !(await bcrypt.compare(password, account.PasswordHash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    res.json({
      accountType: account.AccountType,
      organizationName: account.OrganizationName,
      email: account.Email,
      token: jwt.sign(
        { email: account.Email, accountType: account.AccountType },
        jwtSecret,
        { expiresIn: "8h" }
      )
    });
  } catch (error) {
    sendServerError(res, error, "Unable to sign in.");
  }
});

app.post("/api/auth/admin/login", authRateLimit, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const configuredEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || "";
  if (!configuredEmail || !passwordHash) {
    return res.status(503).json({ error: "Admin sign-in is not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD_HASH on the API server." });
  }
  try {
    if (email !== configuredEmail || !(await bcrypt.compare(password, passwordHash))) {
      return res.status(401).json({ error: "Invalid administrator credentials." });
    }
    res.json({
      accountType: "admin",
      email: configuredEmail,
      token: jwt.sign({ email: configuredEmail, accountType: "admin", role: "admin" }, jwtSecret, { expiresIn: "8h" })
    });
  } catch (error) {
    sendServerError(res, error, "Unable to sign in as administrator.");
  }
});

app.get("/api/admin/accounts", requireAdmin, async (_req, res) => {
  try {
    const result = await (await getPool()).request().query(`
      SELECT SignupId AS id, AccountType AS accountType, OrganizationName AS organizationName,
        Email AS email, Location AS location, AccountStatus AS status, CreatedAt AS createdAt
      FROM dbo.Signups ORDER BY CreatedAt DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load accounts.");
  }
});

app.put("/api/admin/accounts/:id/status", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
  if (!Number.isSafeInteger(id) || id < 1 || !["active", "suspended"].includes(status)) {
    return res.status(400).json({ error: "A valid account and status are required." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request().input("id", sql.Int, id).input("status", sql.NVarChar(20), status)
      .query(`UPDATE dbo.Signups SET AccountStatus = @status OUTPUT INSERTED.SignupId AS id,
        INSERTED.AccountType AS accountType, INSERTED.OrganizationName AS organizationName,
        INSERTED.Email AS email, INSERTED.Location AS location, INSERTED.AccountStatus AS status,
        INSERTED.CreatedAt AS createdAt WHERE SignupId = @id`);
    if (!result.recordset[0]) return res.status(404).json({ error: "Account not found." });
    await pool.request().input("email", sql.NVarChar(320), req.account.email)
      .input("action", sql.NVarChar(80), status === "suspended" ? "account.suspend" : "account.restore")
      .input("entityId", sql.NVarChar(100), String(id)).input("reason", sql.NVarChar(1000), reason || null)
      .query(`INSERT INTO dbo.AdminAuditLog (AdminEmail, Action, EntityType, EntityId, Reason)
        VALUES (@email, @action, N'account', @entityId, @reason)`);
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update account status.");
  }
});

app.put("/api/admin/verifications/:id", requireAdmin, async (req, res) => {
  const id = String(req.params.id || "").trim();
  const status = req.body?.status;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
  if (!id || id.length > 100 || !["approved", "rejected"].includes(status)) {
    return res.status(400).json({ error: "A valid verification and decision are required." });
  }
  const transaction = new sql.Transaction(await getPool());
  try {
    await transaction.begin();
    const request = new sql.Request(transaction).input("id", sql.NVarChar(100), id);
    const found = await request.query(`SELECT TOP 1 AccountType, ContactEmail FROM dbo.VerificationRequests
      WHERE ExternalId = @id OR CONVERT(NVARCHAR(100), VerificationRequestId) = @id`);
    const application = found.recordset[0];
    if (!application) {
      await transaction.rollback();
      return res.status(404).json({ error: "Verification request not found." });
    }
    const profileTable = application.AccountType === "college" ? "Colleges" : "Companies";
    const profileUpdate = new sql.Request(transaction)
      .input("email", sql.NVarChar(320), application.ContactEmail)
      .input("verificationStatus", sql.NVarChar(30), status === "approved" ? "verified" : "rejected");
    await profileUpdate.query(`UPDATE dbo.${profileTable} SET VerificationStatus = @verificationStatus WHERE LOWER(Email) = LOWER(@email)`);
    await new sql.Request(transaction)
      .input("id", sql.NVarChar(100), id)
      .input("status", sql.NVarChar(30), status)
      .query(`UPDATE dbo.VerificationRequests SET Status = @status, ReviewedAt = SYSUTCDATETIME()
        WHERE ExternalId = @id OR CONVERT(NVARCHAR(100), VerificationRequestId) = @id`);
    await new sql.Request(transaction)
      .input("email", sql.NVarChar(320), application.ContactEmail)
      .input("title", sql.NVarChar(200), status === "approved" ? "Organization verified" : "Verification decision updated")
      .input("message", sql.NVarChar(1000), status === "approved"
        ? "Your organization verification was approved. The verified status is now active on your profile."
        : `Your organization verification was not approved. Admin note: ${reason || "Please review your submitted details and contact support if needed."}`)
      .input("targetPath", sql.NVarChar(500), application.AccountType === "college" ? "/college/college-profile" : "/company")
      .query(`INSERT INTO dbo.UserNotifications (RecipientEmail, Title, Message, TargetPath)
        VALUES (@email, @title, @message, @targetPath)`);
    await new sql.Request(transaction)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("entityId", sql.NVarChar(100), id)
      .input("action", sql.NVarChar(80), `verification.${status}`)
      .input("reason", sql.NVarChar(1000), reason || null)
      .query(`INSERT INTO dbo.AdminAuditLog (AdminEmail, Action, EntityType, EntityId, Reason)
        VALUES (@email, @action, N'verification-request', @entityId, @reason)`);
    await transaction.commit();
    res.json({ saved: true, status });
  } catch (error) {
    if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to review verification request.");
  }
});

app.get("/api/admin/audit-log", requireAdmin, async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  try {
    const result = await (await getPool()).request().input("limit", sql.Int, limit).query(`
      SELECT TOP (@limit) AdminAuditLogId AS id, AdminEmail AS adminEmail, Action AS action,
        EntityType AS entityType, EntityId AS entityId, Reason AS reason, DetailsJson AS details,
        CreatedAt AS createdAt FROM dbo.AdminAuditLog ORDER BY AdminAuditLogId DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load the audit log.");
  }
});

app.post("/api/admin/audit-log", requireAdmin, async (req, res) => {
  const action = String(req.body?.action || "").trim().slice(0, 80);
  const entityType = String(req.body?.entityType || "").trim().slice(0, 80);
  const entityId = req.body?.entityId == null ? null : String(req.body.entityId).slice(0, 100);
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
  if (!action || !entityType) return res.status(400).json({ error: "Action and entity type are required." });
  try {
    await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("action", sql.NVarChar(80), action)
      .input("entityType", sql.NVarChar(80), entityType)
      .input("entityId", sql.NVarChar(100), entityId)
      .input("reason", sql.NVarChar(1000), reason || null)
      .query(`INSERT INTO dbo.AdminAuditLog (AdminEmail, Action, EntityType, EntityId, Reason)
        VALUES (@email, @action, @entityType, @entityId, @reason)`);
    res.status(201).json({ saved: true });
  } catch (error) {
    sendServerError(res, error, "Unable to record admin action.");
  }
});

app.post("/api/admin/notifications", requireAdmin, async (req, res) => {
  const organizationName = String(req.body?.organizationName || "").trim().slice(0, 200);
  const accountType = req.body?.accountType;
  const title = String(req.body?.title || "").trim().slice(0, 200);
  const message = String(req.body?.message || "").trim().slice(0, 1000);
  const targetPath = typeof req.body?.targetPath === "string" ? req.body.targetPath.slice(0, 500) : null;
  if (!organizationName || !["company", "college"].includes(accountType) || !title || !message) {
    return res.status(400).json({ error: "Organization, account type, title, and message are required." });
  }
  try {
    const pool = await getPool();
    const organizationTable = accountType === "college" ? "Colleges" : "Companies";
    const organizationColumn = accountType === "college" ? "CollegeName" : "CompanyName";
    const found = await pool.request()
      .input("name", sql.NVarChar(200), organizationName)
      .input("type", sql.NVarChar(20), accountType)
      .query(`SELECT TOP 1 s.Email FROM dbo.Signups s
        LEFT JOIN dbo.${organizationTable} o ON LOWER(o.Email) = LOWER(s.Email)
        WHERE (LOWER(s.OrganizationName) = LOWER(@name) OR LOWER(o.${organizationColumn}) = LOWER(@name))
          AND s.AccountType = @type AND s.AccountStatus = N'active'
        ORDER BY s.SignupId`);
    if (!found.recordset[0]) return res.status(404).json({ error: "Active organization account not found." });
    await pool.request()
      .input("email", sql.NVarChar(320), found.recordset[0].Email)
      .input("title", sql.NVarChar(200), title)
      .input("message", sql.NVarChar(1000), message)
      .input("targetPath", sql.NVarChar(500), targetPath)
      .query(`INSERT INTO dbo.UserNotifications (RecipientEmail, Title, Message, TargetPath)
        VALUES (@email, @title, @message, @targetPath)`);
    res.status(201).json({ saved: true });
  } catch (error) {
    sendServerError(res, error, "Unable to notify the organization.");
  }
});

app.get("/api/notifications", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot receive organization notifications." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`SELECT TOP 50 UserNotificationId AS id, Title AS title, Message AS message,
        TargetPath AS [to], CreatedAt AS createdAt FROM dbo.UserNotifications
        WHERE LOWER(RecipientEmail) = LOWER(@email) ORDER BY UserNotificationId DESC`);
    res.json(result.recordset.map((item) => ({ ...item, tone: "info" })));
  } catch (error) {
    sendServerError(res, error, "Unable to load notifications.");
  }
});

app.get("/api/organization/review-data", requireAuth, async (req, res) => {
  const accountType = req.account.accountType;
  if (!["college", "company"].includes(accountType)) {
    return res.status(403).json({ error: "This account cannot view organization review data." });
  }
  try {
    const pool = await getPool();
    const organizationColumn = accountType === "college" ? "CollegeName" : "CompanyName";
    const profileTable = accountType === "college" ? "Colleges" : "Companies";
    const accountResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`SELECT COALESCE(
        (SELECT TOP 1 ${organizationColumn} FROM dbo.${profileTable} WHERE LOWER(Email) = LOWER(@email)),
        (SELECT TOP 1 OrganizationName FROM dbo.Signups WHERE LOWER(Email) = LOWER(@email) AND AccountStatus = N'active')
      ) AS OrganizationName,
      (SELECT TOP 1 OrganizationName FROM dbo.Signups WHERE LOWER(Email) = LOWER(@email) AND AccountStatus = N'active') AS RegisteredName`);
    const organizationName = accountResult.recordset[0]?.OrganizationName;
    const registeredName = accountResult.recordset[0]?.RegisteredName;
    if (!organizationName) return res.status(404).json({ error: "Active organization account not found." });

    const driveResult = await pool.request()
      .input("organization", sql.NVarChar(200), organizationName)
      .input("registeredName", sql.NVarChar(200), registeredName || organizationName)
      .query(`SELECT * FROM dbo.DriveRequests WHERE ${accountType === "college" ? "CollegeName" : "CompanyName"} IN (@organization, @registeredName) ORDER BY DriveRequestId DESC`);
    const opportunityResult = accountType === "company"
      ? await pool.request().input("organization", sql.NVarChar(200), organizationName)
        .query("SELECT * FROM dbo.Opportunities WHERE CompanyName = @organization ORDER BY OpportunityId DESC")
      : { recordset: [] };
    const verificationResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT * FROM dbo.VerificationRequests WHERE LOWER(ContactEmail) = LOWER(@email) ORDER BY SubmittedAt DESC");
    const opportunityReportResult = accountType === "college"
      ? await pool.request().input("email", sql.NVarChar(320), req.account.email)
        .query("SELECT * FROM dbo.OpportunityReports WHERE LOWER(ReporterEmail) = LOWER(@email) ORDER BY ReportedAt DESC")
      : { recordset: [] };
    const organizationReportResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT * FROM dbo.OrganizationReports WHERE LOWER(ReporterEmail) = LOWER(@email) ORDER BY ReportedAt DESC");
    const auditResult = await pool.request().query(`SELECT Action, EntityType, EntityId, Reason, CreatedAt
      FROM dbo.AdminAuditLog WHERE EntityType IN (N'opportunity', N'drive-request', N'verification-request', N'opportunity-report', N'organization-report')
      ORDER BY AdminAuditLogId DESC`);
    const audits = auditResult.recordset;
    const attachReview = (resource, rows) => rows.map((row) => {
      const entityId = String(row.id);
      const auditType = resource === "driveRequests" ? "drive-request"
        : resource === "verificationRequests" ? "verification-request"
          : resource === "opportunityReports" ? "opportunity-report"
            : resource === "opportunities" ? "opportunity" : "organization-report";
      const audit = audits.find((entry) => entry.EntityType === auditType &&
        String(entry.EntityId || "").split(",").map((id) => id.trim()).includes(entityId));
      return audit ? { ...row, reviewReason: audit.Reason || "", reviewedAt: row.reviewedAt || audit.CreatedAt } : row;
    });

    res.json({
      opportunities: attachReview("opportunities", opportunityResult.recordset.map(fromOpportunityRow)),
      driveRequests: attachReview("driveRequests", driveResult.recordset.map((row) => fromGenericRow("driveRequests", row))),
      verificationRequests: attachReview("verificationRequests", verificationResult.recordset.map((row) => fromGenericRow("verificationRequests", row))),
      opportunityReports: attachReview("opportunityReports", opportunityReportResult.recordset.map((row) => fromGenericRow("opportunityReports", row))),
      organizationReports: attachReview("organizationReports", organizationReportResult.recordset.map((row) => fromGenericRow("organizationReports", row)))
    });
  } catch (error) {
    sendServerError(res, error, "Unable to load organization review data.");
  }
});

app.post("/api/auth/password-reset/request", authRateLimit, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ error: "Email address is required." });

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(320), email)
      .query(`
        SELECT TOP 1 SignupId, AccountStatus
        FROM dbo.Signups
        WHERE Email = @email
      `);
    const account = result.recordset[0];
    const genericMessage = "If an account exists for this email, password reset instructions are available.";

    let resetUrl = null;
    if (account && account.AccountStatus === "active") {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await pool.request()
        .input("signupId", sql.Int, account.SignupId)
        .input("tokenHash", sql.NVarChar(64), tokenHash)
        .input("expiresAt", sql.DateTime2, new Date(Date.now() + 60 * 60 * 1000))
        .query(`
          UPDATE dbo.PasswordResetTokens
          SET UsedAt = SYSUTCDATETIME()
          WHERE SignupId = @signupId AND UsedAt IS NULL;

          INSERT INTO dbo.PasswordResetTokens (SignupId, TokenHash, ExpiresAt)
          VALUES (@signupId, @tokenHash, @expiresAt);
        `);

      const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
      resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

      if (process.env.SMTP_HOST) {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === "true",
          auth: process.env.SMTP_USER ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD
          } : undefined
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: email,
          subject: "Reset your CampusXCompany password",
          text: `Reset your password using this link (expires in 1 hour): ${resetUrl}`,
          html: `<p>Reset your password using this link (expires in 1 hour):</p><p><a href="${resetUrl}">Reset password</a></p>`
        });
      } else if (process.env.NODE_ENV !== "production") {
        console.log(`Password reset link for ${email}: ${resetUrl}`);
      }
    }
    res.json({
      ok: true,
      message: genericMessage,
      ...(process.env.NODE_ENV !== "production" && resetUrl ? { resetUrl } : {})
    });
  } catch (error) {
    sendServerError(res, error, "Unable to process the password reset request.");
  }
});

app.post("/api/auth/password-reset", authRateLimit, async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const newPassword = req.body?.newPassword;
  if (!token || typeof newPassword !== "string" || newPassword.length < 8) {
    return res.status(400).json({ error: "A valid reset token and 8-character password are required." });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const pool = await getPool();
    const result = await pool.request()
      .input("tokenHash", sql.NVarChar(64), tokenHash)
      .query(`
        SELECT TOP 1 rt.ResetTokenId, rt.SignupId
        FROM dbo.PasswordResetTokens rt
        INNER JOIN dbo.Signups s ON s.SignupId = rt.SignupId
        WHERE rt.TokenHash = @tokenHash
          AND rt.UsedAt IS NULL
          AND rt.ExpiresAt > SYSUTCDATETIME()
          AND s.AccountStatus = 'active'
      `);
    const reset = result.recordset[0];
    if (!reset) return res.status(400).json({ error: "This password reset link is invalid or has expired." });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.request()
      .input("signupId", sql.Int, reset.SignupId)
      .input("resetTokenId", sql.BigInt, reset.ResetTokenId)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .query(`
        UPDATE dbo.Signups
        SET PasswordHash = @passwordHash
        WHERE SignupId = @signupId;

        UPDATE dbo.PasswordResetTokens
        SET UsedAt = SYSUTCDATETIME()
        WHERE ResetTokenId = @resetTokenId OR (SignupId = @signupId AND UsedAt IS NULL);
      `);
    res.json({ ok: true, message: "Password reset successfully." });
  } catch (error) {
    sendServerError(res, error, "Unable to reset the password.");
  }
});

app.post("/api/auth/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "Current and new passwords are required." });
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    return res.status(400).json({ error: "New password must contain at least 8 characters." });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: "New password must be different from the current password." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT TOP 1 SignupId, PasswordHash, AccountStatus
        FROM dbo.Signups
        WHERE Email = @email
      `);
    const account = result.recordset[0];
    if (!account || account.AccountStatus !== "active") {
      return res.status(404).json({ error: "Account not found." });
    }
    if (!(await bcrypt.compare(currentPassword, account.PasswordHash))) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.request()
      .input("signupId", sql.Int, account.SignupId)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .query(`
        UPDATE dbo.Signups
        SET PasswordHash = @passwordHash
        WHERE SignupId = @signupId
      `);
    res.json({ ok: true, message: "Password changed successfully." });
  } catch (error) {
    sendServerError(res, error, "Unable to change the password.");
  }
});

app.get("/api/profiles/:accountType/:email", requireAuth, async (req, res) => {
  const { accountType, email } = req.params;
  const table = accountType === "company" ? "Companies" : accountType === "college" ? "Colleges" : null;
  if (!table) return res.status(400).json({ error: "Invalid account type." });
  if (req.account.email !== decodeURIComponent(email).toLowerCase() ||
      req.account.accountType !== accountType) {
    return res.status(403).json({ error: "You cannot access this profile." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(320), decodeURIComponent(email).toLowerCase())
      .query(`
        SELECT TOP 1 *
        FROM dbo.${table}
        WHERE Email = @email
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Profile not found." });
      const profile = result.recordset[0];
      if (table === "Companies") {
        return res.json({
          ...profile,
          HiringDepartments: parseProfileStringList(profile.HiringDepartmentsJson, "hiring departments")
        });
      }
      const { ProgramEnrollmentsJson, ...collegeProfile } = profile;
      res.json({
        ...collegeProfile,
        ProgramEnrollments: parseCollegeProgramEnrollments(ProgramEnrollmentsJson)
      });
  } catch (error) {
    sendServerError(res, error, "Unable to load the profile.");
  }
});

app.put("/api/profiles/:accountType/:email", requireAuth, async (req, res) => {
  const { accountType, email } = req.params;
  const table = accountType === "company" ? "Companies" : accountType === "college" ? "Colleges" : null;
  if (!table) return res.status(400).json({ error: "Invalid account type." });
  if (req.account.email !== decodeURIComponent(email).toLowerCase() ||
      req.account.accountType !== accountType) {
    return res.status(403).json({ error: "You cannot update this profile." });
  }

  const profile = req.body || {};
  const profileFields = {
    services: readOptionalProfileText(profile.services, "Services", 2000),
    employeeCount: readOptionalProfileCount(profile.employeeCount, "Employee count"),
    hiringDepartments: readProfileStringList(profile.hiringDepartments ?? [], "Hiring departments"),
    foundedYear: readOptionalProfileCount(profile.foundedYear, "Founded year", new Date().getFullYear()),
    geoLocation: readOptionalProfileText(profile.geoLocation, "Geo location", 200)
  };
  const collegeFields = {
    studentCount: readOptionalProfileCount(profile.studentCount, "Student count"),
    facultyCount: readOptionalProfileCount(profile.facultyCount, "Faculty count"),
    programEnrollments: readCollegeProgramEnrollments(profile.programEnrollments ?? []),
    academicPrograms: readOptionalProfileText(profile.academicPrograms, "Academic programs", 2000),
    placementServices: readOptionalProfileText(profile.placementServices, "Placement services", 2000)
  };
  const fieldErrors = table === "Companies"
    ? [profileFields.services, profileFields.employeeCount, profileFields.hiringDepartments, profileFields.foundedYear, profileFields.geoLocation]
    : Object.values(collegeFields);
  const invalidField = fieldErrors.find((field) => field.error);
  if (invalidField) return res.status(400).json({ error: invalidField.error });
  if (table === "Companies" && profileFields.foundedYear.value != null &&
      profileFields.foundedYear.value < 1800) {
    return res.status(400).json({ error: "Founded year must be 1800 or later." });
  }

  try {
    const pool = await getPool();
    const request = pool.request()
      .input("email", sql.NVarChar(320), decodeURIComponent(email).toLowerCase())
      .input("name", sql.NVarChar(200), profile.name?.trim())
      .input("location", sql.NVarChar(200), profile.location?.trim())
      .input("phone", sql.NVarChar(30), profile.phone?.trim() || null)
      .input("website", sql.NVarChar(500), profile.website?.trim() || null)
      .input("status", sql.NVarChar(30), profile.verificationStatus || "not_submitted");

    if (table === "Companies") {
      await request
        .input("industry", sql.NVarChar(150), profile.industry?.trim() || "Software & Technology")
        .input("services", sql.NVarChar(sql.MAX), profileFields.services.value)
        .input("employeeCount", sql.Int, profileFields.employeeCount.value)
        .input("hiringDepartments", sql.NVarChar(sql.MAX), JSON.stringify(profileFields.hiringDepartments.value))
        .input("foundedYear", sql.SmallInt, profileFields.foundedYear.value)
        .input("geoLocation", sql.NVarChar(200), profileFields.geoLocation.value)
        .query(`
          UPDATE dbo.Companies
          SET CompanyName = @name, Location = @location, Industry = @industry,
              Phone = @phone, Website = @website, VerificationStatus = @status,
              Services = @services, EmployeeCount = @employeeCount,
              HiringDepartmentsJson = @hiringDepartments, FoundedYear = @foundedYear,
              GeoLocation = @geoLocation,
              UpdatedAt = SYSUTCDATETIME()
          WHERE Email = @email
        `);
    } else {
      await request
        .input("tier", sql.NVarChar(20), profile.tier || "Tier 2")
        .input("geoLocation", sql.NVarChar(200), profile.geoLocation?.trim() || null)
        .input("studentCount", sql.Int, collegeFields.studentCount.value)
        .input("facultyCount", sql.Int, collegeFields.facultyCount.value)
        .input("programEnrollments", sql.NVarChar(sql.MAX), JSON.stringify(collegeFields.programEnrollments.value))
        .input("academicPrograms", sql.NVarChar(sql.MAX), collegeFields.academicPrograms.value)
        .input("placementServices", sql.NVarChar(sql.MAX), collegeFields.placementServices.value)
        .query(`
          UPDATE dbo.Colleges
          SET CollegeName = @name, Location = @location, CollegeTier = @tier,
              GeoLocation = @geoLocation, Phone = @phone, Website = @website,
              VerificationStatus = @status, StudentCount = @studentCount,
              FacultyCount = @facultyCount, ProgramEnrollmentsJson = @programEnrollments,
              AcademicPrograms = @academicPrograms,
              PlacementServices = @placementServices, UpdatedAt = SYSUTCDATETIME()
          WHERE Email = @email
        `);
    }
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, "Unable to save the profile.");
  }
});

app.get("/api/college/company-directory", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only college accounts can view the company directory." });
  }
  try {
    const result = await (await getPool()).request().query(`
      WITH RankedCompanies AS (
        SELECT c.Email, c.CompanyName, c.Location, c.Industry, c.Services,
          c.VerificationStatus, c.Website,
          ROW_NUMBER() OVER (
            PARTITION BY LOWER(LTRIM(RTRIM(c.CompanyName)))
            ORDER BY CASE WHEN LOWER(COALESCE(c.VerificationStatus, N'')) IN (N'approved', N'verified') THEN 0 ELSE 1 END,
              c.UpdatedAt DESC, c.Email
          ) AS RowNumber
        FROM dbo.Companies c
        INNER JOIN dbo.Signups s ON LOWER(s.Email) = LOWER(c.Email)
        WHERE s.AccountType = N'company' AND s.AccountStatus = N'active'
      )
      SELECT Email, CompanyName, Location, Industry, Services, VerificationStatus, Website
      FROM RankedCompanies
      WHERE RowNumber = 1
      ORDER BY CompanyName
    `);
    res.json(result.recordset.map((company) => ({
      id: company.Email,
      email: company.Email,
      name: company.CompanyName,
      industry: company.Industry || "Industry not provided",
      location: company.Location || "Location not provided",
      distance: "Distance unavailable",
      tier: "Company",
      geoLocation: "Location coordinates unavailable",
      verified: ["approved", "verified"].includes(String(company.VerificationStatus || "").toLowerCase()),
      verificationStatus: company.VerificationStatus || "not_submitted",
      description: company.Services || "Company profile details have not been added yet.",
      website: company.Website || ""
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load the company directory.");
  }
});

app.get("/api/company-reviews", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT r.CompanyName, r.CollegeName, r.Rating, r.Feedback, r.SubmittedAt,
        d.ExternalId AS DriveRequestId
      FROM dbo.CompanyReviews r
      INNER JOIN dbo.DriveRequests d ON d.DriveRequestId = r.DriveRequestId
      ORDER BY r.SubmittedAt DESC
    `);
    res.json(result.recordset.map((review) => ({
      driveRequestId: review.DriveRequestId,
      company: review.CompanyName,
      college: review.CollegeName,
      rating: review.Rating,
      feedback: review.Feedback || "",
      submittedAt: review.SubmittedAt
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load company reviews.");
  }
});

app.put("/api/drive-requests/:id/company-response", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only company accounts can respond to drive requests." });
  }
  const id = String(req.params.id || "").trim();
  const status = req.body?.status;
  if (!id || id.length > 100 || !["accepted", "rejected"].includes(status)) {
    return res.status(400).json({ error: "Choose a valid drive request and response." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.NVarChar(100), id)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("status", sql.NVarChar(30), status)
      .query(`UPDATE d SET RequestStatus = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT COALESCE(INSERTED.ExternalId, CONVERT(NVARCHAR(100), INSERTED.DriveRequestId)) AS id,
          INSERTED.CompanyName AS company,
          INSERTED.CollegeName AS college, INSERTED.RequestStatus AS status,
          INSERTED.AdminStatus AS adminStatus, INSERTED.DriveDate AS date
        FROM dbo.DriveRequests d
        INNER JOIN dbo.Signups s ON LOWER(s.Email) = LOWER(@email)
        WHERE (d.ExternalId = @id OR CONVERT(NVARCHAR(100), d.DriveRequestId) = @id)
          AND d.CompanyName = s.OrganizationName AND s.AccountType = N'company'
          AND s.AccountStatus = N'active' AND ISNULL(d.AdminStatus, N'approved') = N'approved'
          AND d.RequestStatus = N'pending'`);
    const request = result.recordset[0];
    if (!request) return res.status(404).json({ error: "Approved pending drive request not found for this company." });
    const collegeAccount = await pool.request()
      .input("name", sql.NVarChar(200), request.college)
      .query("SELECT TOP 1 Email FROM dbo.Signups WHERE OrganizationName = @name AND AccountType = N'college' AND AccountStatus = N'active'");
    if (collegeAccount.recordset[0]) {
      await pool.request()
        .input("email", sql.NVarChar(320), collegeAccount.recordset[0].Email)
        .input("title", sql.NVarChar(200), status === "accepted" ? "Company accepted your drive request" : "Company declined your drive request")
        .input("message", sql.NVarChar(1000), `${request.company} ${status} your drive request for ${request.date}.`)
        .input("targetPath", sql.NVarChar(500), "/college#drive-requests")
        .query(`INSERT INTO dbo.UserNotifications (RecipientEmail, Title, Message, TargetPath)
          VALUES (@email, @title, @message, @targetPath)`);
    }
    res.json(request);
  } catch (error) {
    sendServerError(res, error, "Unable to update the drive request.");
  }
});

app.post("/api/drive-requests/:id/review", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only college accounts can review company drives." });
  }

  const rating = Number(req.body?.rating);
  const feedback = typeof req.body?.feedback === "string" ? req.body.feedback.trim() : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Rating must be a whole number from 1 to 5." });
  }
  if (feedback.length > 1000) {
    return res.status(400).json({ error: "Feedback must be 1000 characters or fewer." });
  }

  try {
    const pool = await getPool();
    const eligible = await pool.request()
      .input("externalId", sql.NVarChar(100), req.params.id)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT TOP (1) d.DriveRequestId, d.CompanyName, d.CollegeName
        FROM dbo.DriveRequests d
        INNER JOIN dbo.Colleges c
          ON LOWER(c.Email) = LOWER(@email)
          AND LOWER(c.CollegeName) = LOWER(d.CollegeName)
        WHERE d.ExternalId = @externalId
          AND d.AdminStatus = N'approved'
          AND d.RequestStatus = N'accepted'
          AND d.DriveDate <= CAST(SYSUTCDATETIME() AS DATE)
      `);

    if (eligible.recordset.length === 0) {
      return res.status(403).json({ error: "A review is available only after an approved, accepted drive has taken place." });
    }

    const drive = eligible.recordset[0];
    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .input("company", sql.NVarChar(200), drive.CompanyName)
      .input("college", sql.NVarChar(200), drive.CollegeName)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("rating", sql.TinyInt, rating)
      .input("feedback", sql.NVarChar(1000), feedback || null)
      .query(`
        INSERT INTO dbo.CompanyReviews
          (DriveRequestId, CompanyName, CollegeName, CollegeEmail, Rating, Feedback)
        OUTPUT INSERTED.CompanyName AS company, INSERTED.CollegeName AS college,
          INSERTED.Rating AS rating, INSERTED.Feedback AS feedback, INSERTED.SubmittedAt AS submittedAt
        VALUES (@driveRequestId, @company, @college, @email, @rating, @feedback)
      `);

    res.status(201).json({ ...result.recordset[0], driveRequestId: req.params.id });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "This drive already has a submitted review." });
    }
    sendServerError(res, error, "Unable to submit the company review.");
  }
});

async function getAuthorizedAcceptedDrive(pool, externalId, account) {
  const result = await pool.request()
    .input("externalId", sql.NVarChar(100), externalId)
    .input("email", sql.NVarChar(320), account.email)
    .input("accountType", sql.NVarChar(20), account.accountType)
    .query(`
      SELECT TOP (1) d.DriveRequestId, d.CompanyName, d.CollegeName
      FROM dbo.DriveRequests d
      WHERE d.ExternalId = @externalId
        AND d.AdminStatus = N'approved'
        AND d.RequestStatus = N'accepted'
        AND (
          (@accountType = N'college' AND EXISTS (
            SELECT 1 FROM dbo.Colleges c
            WHERE LOWER(c.Email) = LOWER(@email)
              AND LOWER(c.CollegeName) = LOWER(d.CollegeName)
          ))
          OR
          (@accountType = N'company' AND EXISTS (
            SELECT 1 FROM dbo.Companies c
            WHERE LOWER(c.Email) = LOWER(@email)
              AND LOWER(c.CompanyName) = LOWER(d.CompanyName)
          ))
        )
    `);
  return result.recordset[0] || null;
}

app.get("/api/drive-requests/:id/collaboration", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "This account cannot access the drive collaboration." });
    }

    const [messages, meetings] = await Promise.all([
      pool.request().input("driveRequestId", sql.Int, drive.DriveRequestId).query(`
        SELECT DriveMessageId AS id, AuthorType AS authorType, AuthorName AS authorName,
          MessageText AS message, CreatedAt AS createdAt
        FROM dbo.DriveMessages
        WHERE DriveRequestId = @driveRequestId
        ORDER BY CreatedAt, DriveMessageId
      `),
      pool.request().input("driveRequestId", sql.Int, drive.DriveRequestId).query(`
        SELECT DriveMeetingId AS id, Title AS title, StartsAt AS startsAt,
          DurationMinutes AS durationMinutes, Location AS location, MeetingUrl AS meetingUrl,
          ScheduledByType AS scheduledByType
        FROM dbo.DriveMeetings
        WHERE DriveRequestId = @driveRequestId
        ORDER BY StartsAt
      `)
    ]);

    res.json({ messages: messages.recordset, meetings: meetings.recordset });
  } catch (error) {
    sendServerError(res, error, "Unable to load drive collaboration.");
  }
});

app.post("/api/drive-requests/:id/messages", requireAuth, async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 2000) {
    return res.status(400).json({ error: "Message must contain 1 to 2000 characters." });
  }

  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "Only participants in an accepted drive can send messages." });
    }
    const authorName = req.account.accountType === "college" ? drive.CollegeName : drive.CompanyName;
    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("authorType", sql.NVarChar(20), req.account.accountType)
      .input("authorName", sql.NVarChar(200), authorName)
      .input("message", sql.NVarChar(2000), message)
      .query(`
        INSERT INTO dbo.DriveMessages (DriveRequestId, AuthorEmail, AuthorType, AuthorName, MessageText)
        OUTPUT INSERTED.DriveMessageId AS id, INSERTED.AuthorType AS authorType,
          INSERTED.AuthorName AS authorName, INSERTED.MessageText AS message,
          INSERTED.CreatedAt AS createdAt
        VALUES (@driveRequestId, @email, @authorType, @authorName, @message)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to send drive message.");
  }
});

app.post("/api/drive-requests/:id/meetings", requireAuth, async (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const location = typeof req.body?.location === "string" ? req.body.location.trim() : "";
  const meetingUrl = typeof req.body?.meetingUrl === "string" ? req.body.meetingUrl.trim() : "";
  const startsAt = new Date(req.body?.startsAt);
  const durationMinutes = Number(req.body?.durationMinutes);

  if (!title || title.length > 200) {
    return res.status(400).json({ error: "Meeting title must contain 1 to 200 characters." });
  }
  if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
    return res.status(400).json({ error: "Choose a future meeting date and time." });
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 480) {
    return res.status(400).json({ error: "Meeting duration must be from 15 to 480 minutes." });
  }
  if (location.length > 500 || meetingUrl.length > 1000 || (!location && !meetingUrl)) {
    return res.status(400).json({ error: "Provide a meeting location or online meeting link." });
  }
  if (meetingUrl) {
    try {
      if (new URL(meetingUrl).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return res.status(400).json({ error: "Online meeting links must use HTTPS." });
    }
  }

  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "Only participants in an accepted drive can schedule meetings." });
    }
    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .input("title", sql.NVarChar(200), title)
      .input("startsAt", sql.DateTime2, startsAt)
      .input("duration", sql.SmallInt, durationMinutes)
      .input("location", sql.NVarChar(500), location || null)
      .input("meetingUrl", sql.NVarChar(1000), meetingUrl || null)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        INSERT INTO dbo.DriveMeetings
          (DriveRequestId, Title, StartsAt, DurationMinutes, Location, MeetingUrl, ScheduledByEmail, ScheduledByType)
        OUTPUT INSERTED.DriveMeetingId AS id, INSERTED.Title AS title,
          INSERTED.StartsAt AS startsAt, INSERTED.DurationMinutes AS durationMinutes,
          INSERTED.Location AS location, INSERTED.MeetingUrl AS meetingUrl,
          INSERTED.ScheduledByType AS scheduledByType
        VALUES (@driveRequestId, @title, @startsAt, @duration, @location, @meetingUrl, @email, @accountType)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to schedule the drive meeting.");
  }
});

function parseOptionalDriveRoundDate(value) {
  if (value == null || value === "") return { value: null };
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { error: "Round date must use YYYY-MM-DD format." };
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return { error: "Round date must be a valid calendar date." };
  }
  return { value };
}

app.get("/api/drive-requests/:id/recruitment", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "This account cannot view recruitment results for this drive." });
    }

    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .query(`
        SELECT DriveRecruitmentRoundId AS id, RoundNumber AS roundNumber, RoundName AS roundName,
          RoundDate AS roundDate, Status AS status, CandidatesCount AS candidatesCount,
          SelectedCount AS selectedCount, Notes AS notes, UpdatedAt AS updatedAt
        FROM dbo.DriveRecruitmentRounds
        WHERE DriveRequestId = @driveRequestId
        ORDER BY RoundNumber
      `);
    res.json(result.recordset.map((round) => ({
      ...round,
      roundDate: round.roundDate ? String(round.roundDate).slice(0, 10) : ""
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load recruitment rounds.");
  }
});

app.post("/api/drive-requests/:id/recruitment/rounds", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the company can create recruitment rounds." });
  }

  const roundNumber = Number(req.body?.roundNumber);
  const roundName = typeof req.body?.roundName === "string" ? req.body.roundName.trim() : "";
  const roundDate = parseOptionalDriveRoundDate(req.body?.roundDate);
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
  if (!Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 30) {
    return res.status(400).json({ error: "A drive can have between 1 and 30 ordered rounds." });
  }
  if (!roundName || roundName.length > 150) {
    return res.status(400).json({ error: "Round name must contain 1 to 150 characters." });
  }
  if (roundDate.error) return res.status(400).json({ error: roundDate.error });
  if (notes.length > 1000) {
    return res.status(400).json({ error: "Round notes must be 1000 characters or fewer." });
  }

  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "Only the company in an accepted drive can manage its recruitment rounds." });
    }
    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .input("roundNumber", sql.SmallInt, roundNumber)
      .input("roundName", sql.NVarChar(150), roundName)
      .input("roundDate", sql.Date, roundDate.value)
      .input("notes", sql.NVarChar(1000), notes || null)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        INSERT INTO dbo.DriveRecruitmentRounds
          (DriveRequestId, RoundNumber, RoundName, RoundDate, Notes, UpdatedByEmail)
        OUTPUT INSERTED.DriveRecruitmentRoundId AS id, INSERTED.RoundNumber AS roundNumber,
          INSERTED.RoundName AS roundName, INSERTED.RoundDate AS roundDate, INSERTED.Status AS status,
          INSERTED.CandidatesCount AS candidatesCount, INSERTED.SelectedCount AS selectedCount,
          INSERTED.Notes AS notes, INSERTED.UpdatedAt AS updatedAt
        VALUES (@driveRequestId, @roundNumber, @roundName, @roundDate, @notes, @email)
      `);
    const round = result.recordset[0];
    res.status(201).json({ ...round, roundDate: round.roundDate ? String(round.roundDate).slice(0, 10) : "" });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "That round number already exists for this drive." });
    }
    sendServerError(res, error, "Unable to create the recruitment round.");
  }
});

app.put("/api/drive-requests/:id/recruitment/rounds/:roundId", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the company can update recruitment results." });
  }

  const status = req.body?.status;
  const candidatesCount = Number(req.body?.candidatesCount);
  const selectedCount = Number(req.body?.selectedCount);
  const roundId = Number(req.params.roundId);
  const roundDate = parseOptionalDriveRoundDate(req.body?.roundDate);
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
  if (!["planned", "in_progress", "completed"].includes(status)) {
    return res.status(400).json({ error: "Select a valid recruitment round status." });
  }
  if (!Number.isSafeInteger(roundId) || roundId < 1) {
    return res.status(400).json({ error: "Recruitment round ID is invalid." });
  }
  if (!Number.isSafeInteger(candidatesCount) || candidatesCount < 0 || candidatesCount > 2147483647 ||
      !Number.isSafeInteger(selectedCount) || selectedCount < 0 || selectedCount > candidatesCount) {
    return res.status(400).json({ error: "Selected candidates must be between zero and the total candidates." });
  }
  if (roundDate.error) return res.status(400).json({ error: roundDate.error });
  if (notes.length > 1000) {
    return res.status(400).json({ error: "Round notes must be 1000 characters or fewer." });
  }

  try {
    const pool = await getPool();
    const drive = await getAuthorizedAcceptedDrive(pool, req.params.id, req.account);
    if (!drive) {
      return res.status(403).json({ error: "Only the company in an accepted drive can update its recruitment results." });
    }
    const result = await pool.request()
      .input("driveRequestId", sql.Int, drive.DriveRequestId)
      .input("roundId", sql.Int, roundId)
      .input("status", sql.NVarChar(20), status)
      .input("candidatesCount", sql.Int, candidatesCount)
      .input("selectedCount", sql.Int, selectedCount)
      .input("roundDate", sql.Date, roundDate.value)
      .input("notes", sql.NVarChar(1000), notes || null)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        UPDATE dbo.DriveRecruitmentRounds
        SET Status = @status, CandidatesCount = @candidatesCount, SelectedCount = @selectedCount,
          RoundDate = @roundDate, Notes = @notes, UpdatedByEmail = @email, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.DriveRecruitmentRoundId AS id, INSERTED.RoundNumber AS roundNumber,
          INSERTED.RoundName AS roundName, INSERTED.RoundDate AS roundDate, INSERTED.Status AS status,
          INSERTED.CandidatesCount AS candidatesCount, INSERTED.SelectedCount AS selectedCount,
          INSERTED.Notes AS notes, INSERTED.UpdatedAt AS updatedAt
        WHERE DriveRequestId = @driveRequestId AND DriveRecruitmentRoundId = @roundId
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: "Recruitment round not found." });
    }
    const round = result.recordset[0];
    res.json({ ...round, roundDate: round.roundDate ? String(round.roundDate).slice(0, 10) : "" });
  } catch (error) {
    sendServerError(res, error, "Unable to update recruitment results.");
  }
});

app.get("/api/recruitment-analytics", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view recruitment analytics." });
  }
  try {
    const pool = await getPool();
    const accountFilter = req.account.accountType === "college"
      ? `LOWER(d.CollegeName) = LOWER((SELECT TOP (1) CollegeName FROM dbo.Colleges WHERE LOWER(Email) = LOWER(@email)))`
      : `LOWER(d.CompanyName) = LOWER((SELECT TOP (1) CompanyName FROM dbo.Companies WHERE LOWER(Email) = LOWER(@email)))`;

    const driveSummary = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT COUNT(*) AS acceptedDrives,
          COALESCE(SUM(ExpectedStudents), 0) AS expectedStudents
        FROM dbo.DriveRequests d
        WHERE d.AdminStatus = N'approved' AND d.RequestStatus = N'accepted'
          AND ${accountFilter}
      `);

    const roundSummary = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT COALESCE(SUM(r.CandidatesCount), 0) AS candidateCount,
          COALESCE(SUM(r.SelectedCount), 0) AS selectedCount,
          COUNT(CASE WHEN r.Status = N'completed' THEN 1 END) AS completedRounds
        FROM dbo.DriveRecruitmentRounds r
        INNER JOIN dbo.DriveRequests d ON d.DriveRequestId = r.DriveRequestId
        WHERE d.AdminStatus = N'approved' AND d.RequestStatus = N'accepted'
          AND ${accountFilter}
      `);

    const internshipWhere = req.account.accountType === "college"
      ? `LOWER(p.CollegeEmail) = LOWER(@email)`
      : `LOWER(i.CompanyEmail) = LOWER(@email)`;
    const internshipSummary = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT COUNT(*) AS internships,
          COUNT(CASE WHEN i.Status = N'completed' THEN 1 END) AS completedInternships
        FROM dbo.StudentInternships i
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = i.StudentPassportId
        WHERE ${internshipWhere}
      `);

    const departmentResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT COALESCE(NULLIF(LTRIM(RTRIM(p.ProgramName)), N''), N'Unspecified') AS name,
          COUNT(*) AS internships
        FROM dbo.StudentInternships i
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = i.StudentPassportId
        WHERE ${internshipWhere}
        GROUP BY COALESCE(NULLIF(LTRIM(RTRIM(p.ProgramName)), N''), N'Unspecified')
        ORDER BY COUNT(*) DESC, name
      `);
    const departments = departmentResult.recordset;
    const maxDepartmentCount = departments.reduce((maximum, department) =>
      Math.max(maximum, department.internships), 0);

    const organizationResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(req.account.accountType === "college"
        ? `
          SELECT d.CompanyName AS name, COUNT(*) AS drives
          FROM dbo.DriveRequests d
          WHERE d.AdminStatus = N'approved' AND d.RequestStatus = N'accepted'
            AND LOWER(d.CollegeName) = LOWER((SELECT TOP (1) CollegeName FROM dbo.Colleges WHERE LOWER(Email) = LOWER(@email)))
          GROUP BY d.CompanyName
          ORDER BY COUNT(*) DESC, d.CompanyName
        `
        : `
          SELECT d.CollegeName AS name, COUNT(*) AS drives
          FROM dbo.DriveRequests d
          WHERE d.AdminStatus = N'approved' AND d.RequestStatus = N'accepted'
            AND LOWER(d.CompanyName) = LOWER((SELECT TOP (1) CompanyName FROM dbo.Companies WHERE LOWER(Email) = LOWER(@email)))
          GROUP BY d.CollegeName
          ORDER BY COUNT(*) DESC, d.CollegeName
        `);

    res.json({
      acceptedDrives: driveSummary.recordset[0]?.acceptedDrives || 0,
      expectedStudents: driveSummary.recordset[0]?.expectedStudents || 0,
      candidateCount: roundSummary.recordset[0]?.candidateCount || 0,
      selectedCount: roundSummary.recordset[0]?.selectedCount || 0,
      completedRounds: roundSummary.recordset[0]?.completedRounds || 0,
      internships: internshipSummary.recordset[0]?.internships || 0,
      completedInternships: internshipSummary.recordset[0]?.completedInternships || 0,
      departments: departments.map((department) => ({
        name: department.name,
        internships: department.internships,
        percentage: maxDepartmentCount
          ? Math.round((department.internships / maxDepartmentCount) * 100)
          : 0
      })),
      organizations: organizationResult.recordset
    });
  } catch (error) {
    sendServerError(res, error, "Unable to load recruitment analytics.");
  }
});

app.get("/api/market-demand", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view market demand trends." });
  }

  try {
    const pool = await getPool();
    const activeOpportunityFilter = `
      o.Status = N'verified' AND o.IsVerified = 1
      AND (o.ExpiryDate IS NULL OR o.ExpiryDate >= CONVERT(date, SYSUTCDATETIME()))
    `;

    const [summaryResult, rolesResult, industriesResult, topSkillsResult, skillsResult, departmentsResult] = await Promise.all([
      pool.request().query(`
        SELECT COUNT(*) AS activeListings,
          COALESCE(SUM(o.Openings), 0) AS activeOpenings,
          COUNT(CASE WHEN o.OpportunityType = N'Job' THEN 1 END) AS activeJobs,
        COUNT(CASE WHEN o.OpportunityType = N'Internship' THEN 1 END) AS activeInternships,
        COUNT(CASE WHEN o.OpportunityType = N'Part-Time' THEN 1 END) AS activePartTime,
        COUNT(CASE WHEN o.OpportunityType = N'Freelance' THEN 1 END) AS activeFreelance
        FROM dbo.Opportunities o
        WHERE ${activeOpportunityFilter}
      `),
      pool.request().query(`
        SELECT TOP (6) o.Title AS name, o.OpportunityType AS type,
          COUNT(*) AS listings, SUM(o.Openings) AS openings
        FROM dbo.Opportunities o
        WHERE ${activeOpportunityFilter}
        GROUP BY o.Title, o.OpportunityType
        ORDER BY SUM(o.Openings) DESC, COUNT(*) DESC, o.Title
      `),
      pool.request().query(`
        SELECT TOP (6) COALESCE(company.Industry, N'Unspecified') AS name,
          COUNT(*) AS listings, SUM(o.Openings) AS openings
        FROM dbo.Opportunities o
        OUTER APPLY (
          SELECT TOP (1) NULLIF(LTRIM(RTRIM(c.Industry)), N'') AS Industry
          FROM dbo.Companies c
          WHERE LOWER(c.CompanyName) = LOWER(o.CompanyName)
          ORDER BY c.UpdatedAt DESC
        ) company
        WHERE ${activeOpportunityFilter}
        GROUP BY COALESCE(company.Industry, N'Unspecified')
        ORDER BY SUM(o.Openings) DESC, COUNT(*) DESC, name
      `),
      pool.request().query(`
        SELECT TOP (8) MIN(LTRIM(RTRIM(skill.value))) AS name,
          COUNT(DISTINCT o.OpportunityId) AS listings
        FROM dbo.Opportunities o
        CROSS APPLY OPENJSON(
          CASE WHEN ISJSON(o.SkillsJson) = 1 THEN o.SkillsJson ELSE N'[]' END
        ) skill
        WHERE ${activeOpportunityFilter}
          AND skill.[type] = 1
          AND LEN(LTRIM(RTRIM(skill.value))) > 0
        GROUP BY LOWER(LTRIM(RTRIM(skill.value)))
        ORDER BY COUNT(DISTINCT o.OpportunityId) DESC, name
      `),
      pool.request().query(`
        WITH SkillDemand AS (
          SELECT MIN(LTRIM(RTRIM(skill.value))) AS name,
            COUNT(DISTINCT CASE WHEN ${activeOpportunityFilter} THEN o.OpportunityId END) AS activeListings,
            COUNT(DISTINCT CASE
              WHEN o.CreatedAt >= DATEADD(day, -90, SYSUTCDATETIME()) THEN o.OpportunityId
            END) AS recentListings,
            COUNT(DISTINCT CASE
              WHEN o.CreatedAt >= DATEADD(day, -180, SYSUTCDATETIME())
                AND o.CreatedAt < DATEADD(day, -90, SYSUTCDATETIME()) THEN o.OpportunityId
            END) AS previousListings
          FROM dbo.Opportunities o
          CROSS APPLY OPENJSON(
            CASE WHEN ISJSON(o.SkillsJson) = 1 THEN o.SkillsJson ELSE N'[]' END
          ) skill
          WHERE o.IsVerified = 1
            AND o.Status IN (N'verified', N'closed')
            AND (
              (${activeOpportunityFilter})
              OR o.CreatedAt >= DATEADD(day, -180, SYSUTCDATETIME())
            )
            AND skill.[type] = 1
            AND LEN(LTRIM(RTRIM(skill.value))) > 0
          GROUP BY LOWER(LTRIM(RTRIM(skill.value)))
        )
        SELECT TOP (8) name, activeListings, recentListings, previousListings
        FROM SkillDemand
        WHERE recentListings > previousListings AND recentListings >= 2
        ORDER BY recentListings DESC, activeListings DESC, name
      `),
      pool.request().query(`
        SELECT TOP (8) MIN(LTRIM(RTRIM(department.value))) AS name,
          COUNT(DISTINCT company.CompanyName) AS companies,
          COUNT(DISTINCT o.OpportunityId) AS listings
        FROM dbo.Opportunities o
        OUTER APPLY (
          SELECT TOP (1) c.CompanyName, c.HiringDepartmentsJson
          FROM dbo.Companies c
          WHERE LOWER(c.CompanyName) = LOWER(o.CompanyName)
          ORDER BY c.UpdatedAt DESC
        ) company
        CROSS APPLY OPENJSON(
          CASE WHEN ISJSON(company.HiringDepartmentsJson) = 1
            THEN company.HiringDepartmentsJson ELSE N'[]' END
        ) department
        WHERE ${activeOpportunityFilter}
          AND department.[type] = 1
          AND LEN(LTRIM(RTRIM(department.value))) > 0
        GROUP BY LOWER(LTRIM(RTRIM(department.value)))
        ORDER BY COUNT(DISTINCT company.CompanyName) DESC,
          COUNT(DISTINCT o.OpportunityId) DESC, name
      `)
    ]);

    const skills = skillsResult.recordset.map((skill) => ({
      ...skill,
      isNew: skill.previousListings === 0,
      changePercent: skill.previousListings
        ? Math.round(((skill.recentListings - skill.previousListings) / skill.previousListings) * 100)
        : null
    }));

    res.json({
      summary: summaryResult.recordset[0],
      roles: rolesResult.recordset,
      industries: industriesResult.recordset,
      topSkills: topSkillsResult.recordset,
      emergingSkills: skills,
      hiringDepartments: departmentsResult.recordset
    });
  } catch (error) {
    sendServerError(res, error, "Unable to load market demand trends.");
  }
});

app.get("/api/events", requireAuth, async (req, res) => {
  if (!["company", "college"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view industry events." });
  }

  try {
    const pool = await getPool();
    const request = pool.request().input("email", sql.NVarChar(320), req.account.email);
    const result = req.account.accountType === "company"
      ? await request.query(`
          SELECT e.IndustryEventId AS id, e.EventType AS type, e.Title AS title,
            e.Description AS description, e.StartsAt AS startsAt, e.EndsAt AS endsAt,
            e.RegistrationDeadline AS registrationDeadline, e.Location AS location,
            e.MeetingUrl AS meetingUrl,
            CASE WHEN e.EndsAt <= SYSUTCDATETIME() THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS eventEnded,
            (SELECT COUNT(*) FROM dbo.EventRegistrations r WHERE r.IndustryEventId = e.IndustryEventId) AS registrationCount
          FROM dbo.IndustryEvents e
          WHERE e.OrganizerEmail = @email AND e.EventStatus = N'published'
          ORDER BY e.StartsAt
        `)
      : await request.query(`
          SELECT e.IndustryEventId AS id, e.OrganizerName AS organizerName,
            e.EventType AS type, e.Title AS title, e.Description AS description,
            e.StartsAt AS startsAt, e.EndsAt AS endsAt,
            e.RegistrationDeadline AS registrationDeadline, e.Location AS location,
            e.MeetingUrl AS meetingUrl,
            CASE WHEN e.EndsAt <= SYSUTCDATETIME() THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS eventEnded,
            CASE WHEN e.EndsAt > SYSUTCDATETIME()
              AND e.RegistrationDeadline >= CAST(SYSUTCDATETIME() AS DATE)
              THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS registrationOpen,
            r.EventRegistrationId AS registrationId, r.StudentCount AS studentCount,
            r.AttendanceCount AS attendanceCount
          FROM dbo.IndustryEvents e
          LEFT JOIN dbo.EventRegistrations r
            ON r.IndustryEventId = e.IndustryEventId AND LOWER(r.CollegeEmail) = LOWER(@email)
          WHERE e.EventStatus = N'published'
            AND (e.EndsAt >= SYSUTCDATETIME() OR r.EventRegistrationId IS NOT NULL)
          ORDER BY e.StartsAt
        `);

    res.json(result.recordset.map((event) => ({
      ...event,
      registrationDeadline: toDateInputValue(event.registrationDeadline)
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load industry events.");
  }
});

app.post("/api/events", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only company accounts can publish industry events." });
  }

  const eventType = req.body?.type;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const startsAt = new Date(req.body?.startsAt);
  const endsAt = new Date(req.body?.endsAt);
  const registrationDeadline = parseOptionalDriveRoundDate(req.body?.registrationDeadline);
  const location = typeof req.body?.location === "string" ? req.body.location.trim() : "";
  const meetingUrl = typeof req.body?.meetingUrl === "string" ? req.body.meetingUrl.trim() : "";
  const allowedTypes = new Set(["workshop", "webinar", "guest_lecture", "seminar", "hackathon"]);

  if (!allowedTypes.has(eventType)) {
    return res.status(400).json({ error: "Select a valid event type." });
  }
  if (!title || title.length > 200 || !description || description.length > 3000) {
    return res.status(400).json({ error: "Enter an event title and description within the allowed lengths." });
  }
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) ||
      startsAt.getTime() <= Date.now() || endsAt.getTime() <= startsAt.getTime()) {
    return res.status(400).json({ error: "Choose a future start time and an end time after it." });
  }
  if (registrationDeadline.error) return res.status(400).json({ error: registrationDeadline.error });
  const currentDate = new Date().toISOString().slice(0, 10);
  const eventStartDate = startsAt.toISOString().slice(0, 10);
  if (!registrationDeadline.value || registrationDeadline.value < currentDate ||
      registrationDeadline.value > eventStartDate) {
    return res.status(400).json({ error: "Registration deadline must be today or later and no later than the event date." });
  }
  if (location.length > 500 || meetingUrl.length > 1000 || (!location && !meetingUrl)) {
    return res.status(400).json({ error: "Provide an event venue or an online meeting link." });
  }
  if (meetingUrl) {
    try {
      if (new URL(meetingUrl).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return res.status(400).json({ error: "Online event links must use HTTPS." });
    }
  }

  try {
    const pool = await getPool();
    const companyResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CompanyName FROM dbo.Companies WHERE LOWER(Email) = LOWER(@email)");
    if (companyResult.recordset.length === 0) {
      return res.status(403).json({ error: "A company profile is required to publish an event." });
    }

    const result = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("organizer", sql.NVarChar(200), companyResult.recordset[0].CompanyName)
      .input("type", sql.NVarChar(30), eventType)
      .input("title", sql.NVarChar(200), title)
      .input("description", sql.NVarChar(3000), description)
      .input("startsAt", sql.DateTime2, startsAt)
      .input("endsAt", sql.DateTime2, endsAt)
      .input("deadline", sql.Date, registrationDeadline.value)
      .input("location", sql.NVarChar(500), location || null)
      .input("meetingUrl", sql.NVarChar(1000), meetingUrl || null)
      .query(`
        INSERT INTO dbo.IndustryEvents
          (OrganizerEmail, OrganizerName, EventType, Title, Description, StartsAt, EndsAt,
           RegistrationDeadline, Location, MeetingUrl)
        OUTPUT INSERTED.IndustryEventId AS id, INSERTED.OrganizerName AS organizerName,
          INSERTED.EventType AS type, INSERTED.Title AS title, INSERTED.Description AS description,
          INSERTED.StartsAt AS startsAt, INSERTED.EndsAt AS endsAt,
          INSERTED.RegistrationDeadline AS registrationDeadline, INSERTED.Location AS location,
          INSERTED.MeetingUrl AS meetingUrl, CAST(0 AS BIT) AS eventEnded,
          CAST(0 AS INT) AS registrationCount
        VALUES (@email, @organizer, @type, @title, @description, @startsAt, @endsAt,
          @deadline, @location, @meetingUrl)
      `);
    const event = result.recordset[0];
    res.status(201).json({
      ...event,
      registrationDeadline: toDateInputValue(event.registrationDeadline)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to publish the industry event.");
  }
});

app.put("/api/events/:id", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only company accounts can edit industry events." });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return res.status(400).json({ error: "Event ID is invalid." });
  }

  const eventType = req.body?.type;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const startsAt = new Date(req.body?.startsAt);
  const endsAt = new Date(req.body?.endsAt);
  const registrationDeadline = parseOptionalDriveRoundDate(req.body?.registrationDeadline);
  const location = typeof req.body?.location === "string" ? req.body.location.trim() : "";
  const meetingUrl = typeof req.body?.meetingUrl === "string" ? req.body.meetingUrl.trim() : "";
  const allowedTypes = new Set(["workshop", "webinar", "guest_lecture", "seminar", "hackathon"]);

  if (!allowedTypes.has(eventType)) {
    return res.status(400).json({ error: "Select a valid event type." });
  }
  if (!title || title.length > 200 || !description || description.length > 3000) {
    return res.status(400).json({ error: "Enter an event title and description within the allowed lengths." });
  }
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) ||
      endsAt.getTime() <= startsAt.getTime()) {
    return res.status(400).json({ error: "Choose a valid start time and an end time after it." });
  }
  if (registrationDeadline.error) return res.status(400).json({ error: registrationDeadline.error });
  const eventStartDate = startsAt.toISOString().slice(0, 10);
  if (!registrationDeadline.value || registrationDeadline.value > eventStartDate) {
    return res.status(400).json({ error: "Registration deadline must be no later than the event date." });
  }
  if (location.length > 500 || meetingUrl.length > 1000 || (!location && !meetingUrl)) {
    return res.status(400).json({ error: "Provide an event venue or an online meeting link." });
  }
  if (meetingUrl) {
    try {
      if (new URL(meetingUrl).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return res.status(400).json({ error: "Online event links must use HTTPS." });
    }
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("type", sql.NVarChar(30), eventType)
      .input("title", sql.NVarChar(200), title)
      .input("description", sql.NVarChar(3000), description)
      .input("startsAt", sql.DateTime2, startsAt)
      .input("endsAt", sql.DateTime2, endsAt)
      .input("deadline", sql.Date, registrationDeadline.value)
      .input("location", sql.NVarChar(500), location || null)
      .input("meetingUrl", sql.NVarChar(1000), meetingUrl || null)
      .query(`
        UPDATE dbo.IndustryEvents
        SET EventType = @type,
            Title = @title,
            Description = @description,
            StartsAt = @startsAt,
            EndsAt = @endsAt,
            RegistrationDeadline = @deadline,
            Location = @location,
            MeetingUrl = @meetingUrl
        OUTPUT INSERTED.IndustryEventId AS id, INSERTED.OrganizerName AS organizerName,
          INSERTED.EventType AS type, INSERTED.Title AS title, INSERTED.Description AS description,
          INSERTED.StartsAt AS startsAt, INSERTED.EndsAt AS endsAt,
          INSERTED.RegistrationDeadline AS registrationDeadline, INSERTED.Location AS location,
          INSERTED.MeetingUrl AS meetingUrl
        WHERE IndustryEventId = @eventId
          AND LOWER(OrganizerEmail) = LOWER(@email)
          AND EventStatus = N'published'
      `);
    if (!result.recordset[0]) {
      return res.status(404).json({ error: "This event was not found or cannot be edited." });
    }
    res.json({
      ...result.recordset[0],
      registrationDeadline: toDateInputValue(result.recordset[0].registrationDeadline)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to update the industry event.");
  }
});

app.post("/api/events/:id/registrations", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only college accounts can register students for an event." });
  }
  const studentCount = Number(req.body?.studentCount);
  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return res.status(400).json({ error: "Event ID is invalid." });
  }
  if (!Number.isInteger(studentCount) || studentCount < 1 || studentCount > 100000) {
    return res.status(400).json({ error: "Student count must be between 1 and 100000." });
  }

  try {
    const pool = await getPool();
    const registrationContext = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT TOP (1) e.IndustryEventId, c.CollegeName
        FROM dbo.IndustryEvents e
        INNER JOIN dbo.Colleges c ON LOWER(c.Email) = LOWER(@email)
        WHERE e.IndustryEventId = @eventId
          AND e.EventStatus = N'published'
          AND e.EndsAt > SYSUTCDATETIME()
          AND e.RegistrationDeadline >= CAST(SYSUTCDATETIME() AS DATE)
      `);
    if (registrationContext.recordset.length === 0) {
      return res.status(404).json({ error: "This event is unavailable or registration has closed." });
    }

    const context = registrationContext.recordset[0];
    const result = await pool.request()
      .input("eventId", sql.Int, context.IndustryEventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("college", sql.NVarChar(200), context.CollegeName)
      .input("studentCount", sql.Int, studentCount)
      .query(`
        INSERT INTO dbo.EventRegistrations (IndustryEventId, CollegeEmail, CollegeName, StudentCount)
        OUTPUT INSERTED.EventRegistrationId AS registrationId, INSERTED.StudentCount AS studentCount,
          INSERTED.RegisteredAt AS registeredAt
        VALUES (@eventId, @email, @college, @studentCount)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "Your college is already registered for this event." });
    }
    sendServerError(res, error, "Unable to register for the industry event.");
  }
});

app.get("/api/events/:id/registrations", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the event organizer can view registrations." });
  }
  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return res.status(400).json({ error: "Event ID is invalid." });
  }
  try {
    const pool = await getPool();
    const event = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) IndustryEventId FROM dbo.IndustryEvents WHERE IndustryEventId = @eventId AND OrganizerEmail = @email");
    if (event.recordset.length === 0) {
      return res.status(404).json({ error: "Event not found." });
    }

    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .query(`
        SELECT EventRegistrationId AS id, CollegeName AS collegeName,
          StudentCount AS studentCount, AttendanceCount AS attendanceCount, RegisteredAt AS registeredAt
        FROM dbo.EventRegistrations
        WHERE IndustryEventId = @eventId
        ORDER BY RegisteredAt
      `);
    res.json(result.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load event registrations.");
  }
});

app.put("/api/events/:id/registrations/:registrationId", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the event organizer can record attendance." });
  }
  const eventId = Number(req.params.id);
  const registrationId = Number(req.params.registrationId);
  const attendanceCount = Number(req.body?.attendanceCount);
  if (!Number.isSafeInteger(eventId) || eventId < 1 ||
      !Number.isSafeInteger(registrationId) || registrationId < 1 ||
      !Number.isInteger(attendanceCount) || attendanceCount < 0 || attendanceCount > 100000) {
    return res.status(400).json({ error: "Attendance details are invalid." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("registrationId", sql.Int, registrationId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("attendanceCount", sql.Int, attendanceCount)
      .query(`
        UPDATE er
        SET AttendanceCount = @attendanceCount, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.EventRegistrationId AS id, INSERTED.CollegeName AS collegeName,
          INSERTED.StudentCount AS studentCount, INSERTED.AttendanceCount AS attendanceCount
        FROM dbo.EventRegistrations er
        INNER JOIN dbo.IndustryEvents ie ON ie.IndustryEventId = er.IndustryEventId
        WHERE er.EventRegistrationId = @registrationId
          AND er.IndustryEventId = @eventId
          AND ie.OrganizerEmail = @email
          AND ie.EndsAt <= SYSUTCDATETIME()
          AND @attendanceCount <= er.StudentCount
      `);
    if (result.recordset.length === 0) {
      return res.status(409).json({ error: "Attendance can be recorded after the event ends and cannot exceed registered students." });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to record event attendance.");
  }
});

app.get("/api/events/:id/submissions", requireAuth, async (req, res) => {
  if (!["company", "college"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view hackathon submissions." });
  }
  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return res.status(400).json({ error: "Event ID is invalid." });
  }

  try {
    const pool = await getPool();
    const event = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
    SELECT TOP (1) e.IndustryEventId
    FROM dbo.IndustryEvents e
    LEFT JOIN dbo.EventRegistrations r
      ON r.IndustryEventId = e.IndustryEventId AND LOWER(r.CollegeEmail) = LOWER(@email)
    WHERE e.IndustryEventId = @eventId
      AND e.EventType = N'hackathon'
      AND ((@accountType = N'company' AND LOWER(e.OrganizerEmail) = LOWER(@email))
        OR (@accountType = N'college' AND r.EventRegistrationId IS NOT NULL))
      `);
    if (event.recordset.length === 0) {
      return res.status(403).json({ error: "Register for this hackathon to view its submissions." });
    }

    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
    SELECT s.EventSubmissionId AS id, s.CollegeName AS collegeName,
      s.TeamName AS teamName, s.ProjectTitle AS projectTitle,
      s.Description AS description, s.ProjectUrl AS projectUrl,
      s.Score AS score, s.JudgeFeedback AS judgeFeedback,
      s.SubmissionStatus AS status, s.SubmittedAt AS submittedAt,
      s.UpdatedAt AS updatedAt
    FROM dbo.EventSubmissions s
    WHERE s.IndustryEventId = @eventId
      AND (@accountType = N'company' OR LOWER(s.CollegeEmail) = LOWER(@email))
    ORDER BY CASE WHEN s.SubmissionStatus = N'winner' THEN 0 ELSE 1 END,
      s.Score DESC, s.SubmittedAt
      `);
    res.json(result.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load hackathon submissions.");
  }
});

app.post("/api/events/:id/submissions", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only registered colleges can submit hackathon projects." });
  }
  const eventId = Number(req.params.id);
  const teamName = typeof req.body?.teamName === "string" ? req.body.teamName.trim() : "";
  const projectTitle = typeof req.body?.projectTitle === "string" ? req.body.projectTitle.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const projectUrl = typeof req.body?.projectUrl === "string" ? req.body.projectUrl.trim() : "";
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    return res.status(400).json({ error: "Event ID is invalid." });
  }
  if (!teamName || teamName.length > 120 || !projectTitle || projectTitle.length > 200 ||
      !description || description.length > 2000 || projectUrl.length > 1000) {
    return res.status(400).json({ error: "Enter a team name, project title, and summary within the allowed lengths." });
  }
  if (projectUrl) {
    try {
      if (new URL(projectUrl).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return res.status(400).json({ error: "Project links must use HTTPS." });
    }
  }

  try {
    const pool = await getPool();
    const registration = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
    SELECT TOP (1) e.IndustryEventId, r.CollegeName
    FROM dbo.IndustryEvents e
    INNER JOIN dbo.EventRegistrations r
      ON r.IndustryEventId = e.IndustryEventId AND LOWER(r.CollegeEmail) = LOWER(@email)
    WHERE e.IndustryEventId = @eventId
      AND e.EventType = N'hackathon'
      AND e.EventStatus = N'published'
      AND e.EndsAt > SYSUTCDATETIME()
      `);
    if (registration.recordset.length === 0) {
      return res.status(403).json({ error: "A college registration is required, and submissions close when the hackathon ends." });
    }

    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("college", sql.NVarChar(200), registration.recordset[0].CollegeName)
      .input("team", sql.NVarChar(120), teamName)
      .input("title", sql.NVarChar(200), projectTitle)
      .input("description", sql.NVarChar(2000), description)
      .input("projectUrl", sql.NVarChar(1000), projectUrl || null)
      .query(`
    INSERT INTO dbo.EventSubmissions
      (IndustryEventId, CollegeEmail, CollegeName, TeamName, ProjectTitle, Description, ProjectUrl)
    OUTPUT INSERTED.EventSubmissionId AS id, INSERTED.CollegeName AS collegeName,
      INSERTED.TeamName AS teamName, INSERTED.ProjectTitle AS projectTitle,
      INSERTED.Description AS description, INSERTED.ProjectUrl AS projectUrl,
      INSERTED.Score AS score, INSERTED.JudgeFeedback AS judgeFeedback,
      INSERTED.SubmissionStatus AS status, INSERTED.SubmittedAt AS submittedAt
    VALUES (@eventId, @email, @college, @team, @title, @description, @projectUrl)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "Your college has already submitted a project with this team name." });
    }
    sendServerError(res, error, "Unable to submit the hackathon project.");
  }
});

app.put("/api/events/:id/submissions/:submissionId", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the hackathon organizer can evaluate submissions." });
  }
  const eventId = Number(req.params.id);
  const submissionId = Number(req.params.submissionId);
  const score = req.body?.score == null || req.body?.score === "" ? null : Number(req.body.score);
  const status = req.body?.status;
  const judgeFeedback = typeof req.body?.judgeFeedback === "string" ? req.body.judgeFeedback.trim() : "";
  if (!Number.isSafeInteger(eventId) || eventId < 1 ||
      !Number.isSafeInteger(submissionId) || submissionId < 1 ||
      (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) ||
      !["submitted", "shortlisted", "winner"].includes(status) || judgeFeedback.length > 1000) {
    return res.status(400).json({ error: "Evaluation details are invalid." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("eventId", sql.Int, eventId)
      .input("submissionId", sql.Int, submissionId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("score", sql.Decimal(5, 2), score)
      .input("status", sql.NVarChar(20), status)
      .input("feedback", sql.NVarChar(1000), judgeFeedback || null)
      .query(`
    UPDATE s
    SET Score = @score, SubmissionStatus = @status,
      JudgeFeedback = @feedback, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.EventSubmissionId AS id, INSERTED.CollegeName AS collegeName,
      INSERTED.TeamName AS teamName, INSERTED.ProjectTitle AS projectTitle,
      INSERTED.Description AS description, INSERTED.ProjectUrl AS projectUrl,
      INSERTED.Score AS score, INSERTED.JudgeFeedback AS judgeFeedback,
      INSERTED.SubmissionStatus AS status, INSERTED.SubmittedAt AS submittedAt,
      INSERTED.UpdatedAt AS updatedAt
    FROM dbo.EventSubmissions s
    INNER JOIN dbo.IndustryEvents e ON e.IndustryEventId = s.IndustryEventId
    WHERE s.EventSubmissionId = @submissionId
      AND s.IndustryEventId = @eventId
      AND e.EventType = N'hackathon'
      AND LOWER(e.OrganizerEmail) = LOWER(@email)
      AND e.EndsAt <= SYSUTCDATETIME()
      `);
    if (result.recordset.length === 0) {
      return res.status(409).json({ error: "Only the event organizer can evaluate submissions after the hackathon ends." });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to save the hackathon evaluation.");
  }
});

app.get("/api/student-passports", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view student passports." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT StudentPassportId, CollegeName, StudentName, StudentNumber, ProgramName, GraduationYear,
          CGPA, ResumeUrl, PlacementStatus,
          Bio, TechnicalSkillsJson, SoftSkillsJson, ProjectsJson, IsPublic, PublicCode,
          CreatedAt, UpdatedAt
        FROM dbo.StudentPassports
        WHERE (@accountType = N'college' AND LOWER(CollegeEmail) = LOWER(@email))
          OR (@accountType = N'company' AND IsPublic = 1)
        ORDER BY UpdatedAt DESC, StudentName
      `);
    res.json(result.recordset.map((row) =>
      fromStudentPassportRow(row, req.account.accountType === "college")
    ));
  } catch (error) {
    sendServerError(res, error, "Unable to load student passports.");
  }
});

app.get("/api/applications", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view applications." });
  }

  try {
    const request = (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email);
    const ownerFilter = req.account.accountType === "college"
      ? "LOWER(a.CollegeEmail) = LOWER(@email)"
      : "LOWER(a.CompanyEmail) = LOWER(@email)";
    const result = await request.query(`
      SELECT a.OpportunityApplicationId AS id, a.OpportunityExternalId AS opportunityId,
        a.StudentPassportId AS studentPassportId, a.CollegeName AS collegeName,
        a.CollegeEmail AS collegeEmail, a.CompanyName AS companyName,
        a.Status AS status, a.AppliedAt AS appliedAt, a.UpdatedAt AS updatedAt,
        p.StudentName AS studentName, p.ProgramName AS programName,
        p.GraduationYear AS graduationYear, p.CGPA AS cgpa, p.ResumeUrl AS resumeUrl,
        p.TechnicalSkillsJson AS technicalSkillsJson,
        o.Title AS opportunityTitle, o.OpportunityType AS opportunityType
      FROM dbo.OpportunityApplications a
      INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = a.StudentPassportId
      LEFT JOIN dbo.Opportunities o ON o.ExternalId = a.OpportunityExternalId
      WHERE ${ownerFilter}
      ORDER BY a.AppliedAt DESC, a.OpportunityApplicationId DESC
    `);
    res.json(result.recordset.map((row) => ({
      id: row.id,
      opportunityId: row.opportunityId,
      studentPassportId: row.studentPassportId,
      collegeName: row.collegeName,
      collegeEmail: row.collegeEmail,
      companyName: row.companyName,
      status: row.status,
      appliedAt: row.appliedAt,
      updatedAt: row.updatedAt,
      studentName: row.studentName,
      programName: row.programName,
      graduationYear: row.graduationYear,
      cgpa: row.cgpa == null ? null : Number(row.cgpa),
      resumeUrl: row.resumeUrl || "",
      technicalSkills: JSON.parse(row.technicalSkillsJson || "[]"),
      opportunityTitle: row.opportunityTitle || "Opportunity no longer available",
      opportunityType: row.opportunityType || ""
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load applications.");
  }
});

app.post("/api/applications", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can submit student applications." });
  }

  const opportunityId = String(req.body?.opportunityId || "").trim();
  const studentPassportId = Number(req.body?.studentPassportId);
  if (!opportunityId || opportunityId.length > 100 || !Number.isSafeInteger(studentPassportId) || studentPassportId < 1) {
    return res.status(400).json({ error: "Choose a valid opportunity and student passport." });
  }

  try {
    const pool = await getPool();
    const passportResult = await pool.request()
      .input("id", sql.Int, studentPassportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT StudentPassportId, CollegeEmail, CollegeName, StudentName, CGPA, ResumeUrl
        FROM dbo.StudentPassports
        WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)
      `);
    const passport = passportResult.recordset[0];
    if (!passport) return res.status(404).json({ error: "That student passport is not managed by your college." });

    const opportunityResult = await pool.request()
      .input("id", sql.NVarChar(100), opportunityId)
      .query(`
        SELECT ExternalId, CompanyName, Title
        FROM dbo.Opportunities
        WHERE ExternalId = @id AND Status = N'verified' AND IsVerified = 1
          AND (ExpiryDate IS NULL OR ExpiryDate >= CONVERT(date, SYSUTCDATETIME()))
      `);
    const opportunity = opportunityResult.recordset[0];
    if (!opportunity) return res.status(404).json({ error: "This opportunity is unavailable or no longer accepting applications." });

    const companyResult = await pool.request()
      .input("name", sql.NVarChar(200), opportunity.CompanyName)
      .query("SELECT Email, CompanyName FROM dbo.Companies WHERE LOWER(CompanyName) = LOWER(@name)");
    if (companyResult.recordset.length !== 1) {
      return res.status(409).json({ error: "The listing does not have a unique company account for application tracking." });
    }
    const company = companyResult.recordset[0];

    const created = await pool.request()
      .input("opportunityId", sql.NVarChar(100), opportunity.ExternalId)
      .input("studentPassportId", sql.Int, studentPassportId)
      .input("collegeEmail", sql.NVarChar(320), passport.CollegeEmail)
      .input("collegeName", sql.NVarChar(200), passport.CollegeName)
      .input("companyEmail", sql.NVarChar(320), company.Email)
      .input("companyName", sql.NVarChar(200), company.CompanyName)
      .query(`
        INSERT INTO dbo.OpportunityApplications
          (OpportunityExternalId, StudentPassportId, CollegeEmail, CollegeName, CompanyEmail, CompanyName)
        OUTPUT INSERTED.OpportunityApplicationId AS id, INSERTED.OpportunityExternalId AS opportunityId,
          INSERTED.StudentPassportId AS studentPassportId, INSERTED.CollegeName AS collegeName,
          INSERTED.CompanyName AS companyName, INSERTED.Status AS status,
          INSERTED.AppliedAt AS appliedAt, INSERTED.UpdatedAt AS updatedAt
        VALUES (@opportunityId, @studentPassportId, @collegeEmail, @collegeName, @companyEmail, @companyName)
      `);
    res.status(201).json({
      ...created.recordset[0],
      studentName: passport.StudentName || ANONYMOUS_STUDENT_LABEL,
      cgpa: passport.CGPA == null ? null : Number(passport.CGPA),
      resumeUrl: passport.ResumeUrl || "",
      opportunityTitle: opportunity.Title
    });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "This student has already applied to this opportunity." });
    }
    sendServerError(res, error, "Unable to submit the application.");
  }
});

app.put("/api/applications/:id/status", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the hiring company can update an application." });
  }
  const id = Number(req.params.id);
  const status = req.body?.status;
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Application ID is invalid." });
  if (!["reviewing", "shortlisted", "rejected", "accepted"].includes(status)) {
    return res.status(400).json({ error: "Choose a valid application status." });
  }

  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, id)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE dbo.OpportunityApplications
        SET Status = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.OpportunityApplicationId AS id, INSERTED.Status AS status,
          INSERTED.UpdatedAt AS updatedAt
        WHERE OpportunityApplicationId = @id AND LOWER(CompanyEmail) = LOWER(@email)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Application not found for this company." });
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update the application status.");
  }
});

app.post("/api/student-passports", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can create student passports." });
  }
  const parsed = readStudentPassportInput(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const pool = await getPool();
    const college = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CollegeName FROM dbo.Colleges WHERE LOWER(Email) = LOWER(@email)");
    if (!college.recordset[0]) {
      return res.status(403).json({ error: "A college profile is required to manage student passports." });
    }

    const result = await insertStudentPassportBatch(
      pool.request(),
      req.account.email,
      college.recordset[0].CollegeName,
      [parsed.value]
    );
    res.status(201).json(fromStudentPassportRow(result.recordset[0]));
  } catch (error) {
    sendServerError(res, error, "Unable to create the student passport.");
  }
});

app.post("/api/student-passports/import", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can import student passports." });
  }
  const incomingStudents = req.body?.students;
  if (!Array.isArray(incomingStudents) || incomingStudents.length < 1 || incomingStudents.length > 100) {
    return res.status(400).json({ error: "Import between 1 and 100 student records at a time." });
  }

  const students = [];
  const rowErrors = [];
  incomingStudents.forEach((input, index) => {
    const parsed = readStudentPassportInput(input);
    if (parsed.error) rowErrors.push(`Row ${index + 2}: ${parsed.error}`);
    else students.push(parsed.value);
  });
  if (rowErrors.length) {
    return res.status(400).json({
      error: `No students were imported. Fix these CSV rows: ${rowErrors.join(" ")}`
    });
  }

  let transaction;
  let transactionStarted = false;
  try {
    const pool = await getPool();
    const college = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CollegeName FROM dbo.Colleges WHERE LOWER(Email) = LOWER(@email)");
    if (!college.recordset[0]) {
      return res.status(403).json({ error: "A college profile is required to manage student passports." });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();
    transactionStarted = true;
    const createdStudents = [];
    for (let offset = 0; offset < students.length; offset += 100) {
      const batch = await insertStudentPassportBatch(
        new sql.Request(transaction),
        req.account.email,
        college.recordset[0].CollegeName,
        students.slice(offset, offset + 100)
      );
      createdStudents.push(...batch.recordset.map((row) => fromStudentPassportRow(row)));
    }
    await transaction.commit();
    transactionStarted = false;
    res.status(201).json({ imported: createdStudents.length, students: createdStudents });
  } catch (error) {
    if (transactionStarted) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to import the student roster. No students were imported.");
  }
});

app.put("/api/student-passports/:id", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can update student passports." });
  }
  const id = Number(req.params.id);
  const parsed = readStudentPassportInput(req.body);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Student passport ID is invalid." });
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const student = parsed.value;
    const result = await (await getPool()).request()
      .input("id", sql.Int, id)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("name", sql.NVarChar(150), student.studentName)
      .input("studentNumber", sql.NVarChar(100), student.studentNumber)
      .input("program", sql.NVarChar(150), student.programName)
      .input("graduationYear", sql.SmallInt, student.graduationYear)
      .input("cgpa", sql.Decimal(4, 2), student.cgpa)
      .input("resumeUrl", sql.NVarChar(1000), student.resumeUrl)
      .input("placementStatus", sql.NVarChar(30), student.placementStatus)
      .input("bio", sql.NVarChar(1000), student.bio)
      .input("technicalSkills", sql.NVarChar(sql.MAX), JSON.stringify(student.technicalSkills))
      .input("softSkills", sql.NVarChar(sql.MAX), JSON.stringify(student.softSkills))
      .input("projects", sql.NVarChar(sql.MAX), JSON.stringify(student.projects))
      .input("isPublic", sql.Bit, student.isPublic)
      .query(`
        UPDATE dbo.StudentPassports
        SET StudentName = @name, StudentNumber = @studentNumber, ProgramName = @program,
          GraduationYear = @graduationYear, CGPA = @cgpa, ResumeUrl = @resumeUrl,
          PlacementStatus = @placementStatus,
          Bio = @bio, TechnicalSkillsJson = @technicalSkills, SoftSkillsJson = @softSkills,
          ProjectsJson = @projects, IsPublic = @isPublic, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.StudentPassportId, INSERTED.CollegeName, INSERTED.StudentName,
          INSERTED.StudentNumber, INSERTED.ProgramName, INSERTED.GraduationYear,
          INSERTED.CGPA, INSERTED.ResumeUrl, INSERTED.PlacementStatus, INSERTED.Bio,
          INSERTED.TechnicalSkillsJson, INSERTED.SoftSkillsJson, INSERTED.ProjectsJson,
          INSERTED.IsPublic, INSERTED.PublicCode, INSERTED.CreatedAt, INSERTED.UpdatedAt
        WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Student passport not found." });
    res.json(fromStudentPassportRow(result.recordset[0]));
  } catch (error) {
    sendServerError(res, error, "Unable to update the student passport.");
  }
});

app.delete("/api/student-passports/:id", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can delete student passports." });
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Student passport ID is invalid." });
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, id)
      .input("email", sql.NVarChar(320), req.account.email)
      .query("DELETE FROM dbo.StudentPassports WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)");
    if (result.rowsAffected[0] === 0) return res.status(404).json({ error: "Student passport not found." });
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, "Unable to delete the student passport.");
  }
});

app.get("/api/student-passports/:id/certificates", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can view uploaded certificates." });
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Student passport ID is invalid." });
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, id)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT c.StudentCertificateId AS id, c.Title AS title, c.Issuer AS issuer,
          c.IssueDate AS issueDate, c.CredentialId AS credentialId,
          c.FileName AS fileName, c.ContentType AS contentType,
          c.FileSizeBytes AS fileSizeBytes, c.DocumentDataUrl AS documentDataUrl,
          c.VerificationCode AS verificationCode, c.CreatedAt AS createdAt
        FROM dbo.StudentCertificates c
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = c.StudentPassportId
        WHERE p.StudentPassportId = @id AND LOWER(p.CollegeEmail) = LOWER(@email)
        ORDER BY c.IssueDate DESC, c.Title
      `);
    res.json(result.recordset.map((certificate) => ({
      ...certificate,
      issueDate: toDateInputValue(certificate.issueDate)
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load student certificates.");
  }
});

app.post("/api/student-passports/:id/certificates", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can add certificates." });
  }
  const passportId = Number(req.params.id);
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const issuer = typeof req.body?.issuer === "string" ? req.body.issuer.trim() : "";
  const credentialId = typeof req.body?.credentialId === "string" ? req.body.credentialId.trim() : "";
  const issueDate = parseOptionalDriveRoundDate(req.body?.issueDate);
  const document = req.body?.document;
  const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
  const dataUrlMatch = typeof document?.dataUrl === "string"
    ? /^data:(application\/pdf|image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(document.dataUrl)
    : null;

  if (!Number.isSafeInteger(passportId) || passportId < 1) return res.status(400).json({ error: "Student passport ID is invalid." });
  if (!title || title.length > 200 || !issuer || issuer.length > 200 ||
      credentialId.length > 150 || !issueDate.value || issueDate.error ||
      issueDate.value > new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: issueDate.error || "Enter a valid certificate title, issuer, and issue date." });
  }
  if (!document || typeof document.name !== "string" || !document.name.trim() || document.name.trim().length > 260 ||
      !allowedTypes.has(document.type) || !dataUrlMatch || dataUrlMatch[1] !== document.type) {
    return res.status(400).json({ error: "Attach a PDF, JPG, or PNG certificate." });
  }
  const fileBytes = Buffer.from(dataUrlMatch[2], "base64");
  if (fileBytes.length < 1 || fileBytes.length > 300 * 1024 ||
      fileBytes.toString("base64") !== dataUrlMatch[2]) {
    return res.status(400).json({ error: "Certificate files must be 300 KB or smaller." });
  }
  const hasValidSignature = document.type === "application/pdf"
    ? fileBytes.subarray(0, 5).toString("ascii") === "%PDF-"
    : document.type === "image/png"
      ? fileBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : fileBytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (!hasValidSignature) return res.status(400).json({ error: "The certificate file content does not match its file type." });

  try {
    const result = await (await getPool()).request()
      .input("passportId", sql.Int, passportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("title", sql.NVarChar(200), title)
      .input("issuer", sql.NVarChar(200), issuer)
      .input("issueDate", sql.Date, issueDate.value)
      .input("credentialId", sql.NVarChar(150), credentialId || null)
      .input("fileName", sql.NVarChar(260), document.name.trim().replace(/[\\/:*?"<>|]/g, "_"))
      .input("contentType", sql.NVarChar(100), document.type)
      .input("fileSize", sql.Int, fileBytes.length)
      .input("dataUrl", sql.NVarChar(sql.MAX), document.dataUrl)
      .input("verificationCode", sql.NVarChar(36), crypto.randomUUID())
      .query(`
        INSERT INTO dbo.StudentCertificates
          (StudentPassportId, Title, Issuer, IssueDate, CredentialId,
           FileName, ContentType, FileSizeBytes, DocumentDataUrl, VerificationCode)
        OUTPUT INSERTED.StudentCertificateId AS id, INSERTED.Title AS title,
          INSERTED.Issuer AS issuer, INSERTED.IssueDate AS issueDate,
          INSERTED.CredentialId AS credentialId, INSERTED.FileName AS fileName,
          INSERTED.ContentType AS contentType, INSERTED.FileSizeBytes AS fileSizeBytes,
          INSERTED.VerificationCode AS verificationCode, INSERTED.CreatedAt AS createdAt
        SELECT @passportId, @title, @issuer, @issueDate, @credentialId,
          @fileName, @contentType, @fileSize, @dataUrl, @verificationCode
        WHERE EXISTS (
          SELECT 1 FROM dbo.StudentPassports
          WHERE StudentPassportId = @passportId AND LOWER(CollegeEmail) = LOWER(@email)
        )
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Student passport not found." });
    res.status(201).json({
      ...result.recordset[0],
      issueDate: toDateInputValue(result.recordset[0].issueDate)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to save the student certificate.");
  }
});

app.delete("/api/student-passports/:id/certificates/:certificateId", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can delete certificates." });
  }
  const passportId = Number(req.params.id);
  const certificateId = Number(req.params.certificateId);
  if (!Number.isSafeInteger(passportId) || passportId < 1 ||
      !Number.isSafeInteger(certificateId) || certificateId < 1) {
    return res.status(400).json({ error: "Certificate details are invalid." });
  }
  try {
    const result = await (await getPool()).request()
      .input("passportId", sql.Int, passportId)
      .input("certificateId", sql.Int, certificateId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        DELETE c
        FROM dbo.StudentCertificates c
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = c.StudentPassportId
        WHERE c.StudentCertificateId = @certificateId
          AND p.StudentPassportId = @passportId
          AND LOWER(p.CollegeEmail) = LOWER(@email)
      `);
    if (result.rowsAffected[0] === 0) return res.status(404).json({ error: "Certificate not found." });
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, "Unable to delete the student certificate.");
  }
});

app.get("/api/student-passports/public/:code", async (req, res) => {
  try {
    const pool = await getPool();
    const passport = await pool.request()
      .input("code", sql.NVarChar(36), req.params.code)
      .query(`
        SELECT TOP (1) StudentPassportId, CollegeName, StudentName, ProgramName,
          GraduationYear, Bio, TechnicalSkillsJson, SoftSkillsJson, ProjectsJson, PublicCode
        FROM dbo.StudentPassports
        WHERE PublicCode = @code AND IsPublic = 1
      `);
    if (!passport.recordset[0]) return res.status(404).json({ error: "Public student passport not found." });
    const student = fromStudentPassportRow(passport.recordset[0], false);
    const certificates = await pool.request()
      .input("passportId", sql.Int, student.id)
      .query(`
        SELECT Title AS title, Issuer AS issuer, IssueDate AS issueDate,
          CredentialId AS credentialId, VerificationCode AS verificationCode
        FROM dbo.StudentCertificates
        WHERE StudentPassportId = @passportId
        ORDER BY IssueDate DESC, Title
      `);
    res.json({
      ...student,
      studentName: ANONYMOUS_STUDENT_LABEL,
      certificates: certificates.recordset.map((certificate) => ({
        ...certificate,
        issueDate: toDateInputValue(certificate.issueDate)
      }))
    });
  } catch (error) {
    sendServerError(res, error, "Unable to load the public student passport.");
  }
});

app.get("/api/student-certificates/verify/:code", async (req, res) => {
  try {
    const result = await (await getPool()).request()
      .input("code", sql.NVarChar(36), req.params.code)
      .query(`
        SELECT TOP (1) c.Title AS title, c.Issuer AS issuer, c.IssueDate AS issueDate,
          c.CredentialId AS credentialId, p.StudentName AS studentName,
          p.CollegeName AS collegeName, p.PublicCode AS passportCode,
          c.VerificationCode AS verificationCode
        FROM dbo.StudentCertificates c
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = c.StudentPassportId
        WHERE c.VerificationCode = @code
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Certificate record not found." });
    res.json({
      ...result.recordset[0],
      studentName: ANONYMOUS_STUDENT_LABEL,
      issueDate: toDateInputValue(result.recordset[0].issueDate),
      authenticityNote: "This code confirms a college-submitted certificate record; the issuer has not been independently contacted."
    });
  } catch (error) {
    sendServerError(res, error, "Unable to verify the certificate record.");
  }
});

app.get("/api/student-passports/:id/assessments", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can view student assessments." });
  }
  const passportId = Number(req.params.id);
  if (!Number.isSafeInteger(passportId) || passportId < 1) {
    return res.status(400).json({ error: "Student passport ID is invalid." });
  }
  try {
    const pool = await getPool();
    const passport = await pool.request()
      .input("id", sql.Int, passportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) StudentPassportId FROM dbo.StudentPassports WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)");
    if (!passport.recordset[0]) return res.status(404).json({ error: "Student passport not found." });

    const attempts = await pool.request()
      .input("passportId", sql.Int, passportId)
      .query(`
        SELECT StudentAssessmentAttemptId AS id, AssessmentType AS type,
          Score AS score, TotalQuestions AS totalQuestions,
          MissedSkillsJson AS missedSkillsJson, CompletedAt AS completedAt
        FROM dbo.StudentAssessmentAttempts
        WHERE StudentPassportId = @passportId
        ORDER BY CompletedAt DESC
      `);
    res.json({
      assessmentTypes: Object.entries(studentAssessmentTypes).map(([id, assessment]) => ({
        id,
        label: assessment.label,
        questions: assessment.questions.map(({ id: questionId, prompt, options, skill }) => ({
          id: questionId,
          prompt,
          options,
          skill
        }))
      })),
      attempts: attempts.recordset.map((attempt) => ({
        id: attempt.id,
        type: attempt.type,
        score: attempt.score,
        totalQuestions: attempt.totalQuestions,
        missedSkills: JSON.parse(attempt.missedSkillsJson || "[]"),
        completedAt: attempt.completedAt
      }))
    });
  } catch (error) {
    sendServerError(res, error, "Unable to load student assessments.");
  }
});

app.post("/api/student-passports/:id/assessments", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can submit student assessments." });
  }
  const passportId = Number(req.params.id);
  const assessmentType = req.body?.assessmentType;
  const answers = req.body?.answers;
  const isAssessmentType = typeof assessmentType === "string" &&
    Object.prototype.hasOwnProperty.call(studentAssessmentTypes, assessmentType);
  const assessment = isAssessmentType ? studentAssessmentTypes[assessmentType] : null;
  if (!Number.isSafeInteger(passportId) || passportId < 1 ||
      !assessment || !answers || typeof answers !== "object" || Array.isArray(answers)) {
    return res.status(400).json({ error: "Assessment details are invalid." });
  }
  const questions = assessment.questions;
  const answerIds = Object.keys(answers);
  if (answerIds.length !== questions.length ||
      questions.some((question) => !Object.prototype.hasOwnProperty.call(answers, question.id) ||
        !Number.isInteger(answers[question.id]) ||
        answers[question.id] < 0 ||
        answers[question.id] >= question.options.length)) {
    return res.status(400).json({ error: "Answer every question using one of its listed options." });
  }

  const score = questions.reduce(
    (total, question) => total + Number(answers[question.id] === question.answer),
    0
  );
  const missedSkills = [...new Set(questions
    .filter((question) => answers[question.id] !== question.answer)
    .map((question) => question.skill))];

  try {
    const pool = await getPool();
    const passport = await pool.request()
      .input("id", sql.Int, passportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) StudentPassportId FROM dbo.StudentPassports WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)");
    if (!passport.recordset[0]) return res.status(404).json({ error: "Student passport not found." });

    const result = await pool.request()
      .input("passportId", sql.Int, passportId)
      .input("type", sql.NVarChar(30), assessmentType)
      .input("score", sql.SmallInt, score)
      .input("total", sql.SmallInt, questions.length)
      .input("answers", sql.NVarChar(sql.MAX), JSON.stringify(answers))
      .input("missedSkills", sql.NVarChar(sql.MAX), JSON.stringify(missedSkills))
      .query(`
        INSERT INTO dbo.StudentAssessmentAttempts
          (StudentPassportId, AssessmentType, Score, TotalQuestions, AnswersJson, MissedSkillsJson)
        OUTPUT INSERTED.StudentAssessmentAttemptId AS id, INSERTED.AssessmentType AS type,
          INSERTED.Score AS score, INSERTED.TotalQuestions AS totalQuestions,
          INSERTED.MissedSkillsJson AS missedSkillsJson, INSERTED.CompletedAt AS completedAt
        VALUES (@passportId, @type, @score, @total, @answers, @missedSkills)
      `);
    res.status(201).json({
      ...result.recordset[0],
      missedSkills: JSON.parse(result.recordset[0].missedSkillsJson)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to save the student assessment.");
  }
});

app.get("/api/student-passports/:id/career-insights", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can view student career insights." });
  }
  const passportId = Number(req.params.id);
  if (!Number.isSafeInteger(passportId) || passportId < 1) {
    return res.status(400).json({ error: "Student passport ID is invalid." });
  }
  try {
    const pool = await getPool();
    const passportResult = await pool.request()
      .input("id", sql.Int, passportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT TOP (1) StudentName, ProgramName, TechnicalSkillsJson, SoftSkillsJson
        FROM dbo.StudentPassports
        WHERE StudentPassportId = @id AND LOWER(CollegeEmail) = LOWER(@email)
      `);
    const passport = passportResult.recordset[0];
    if (!passport) return res.status(404).json({ error: "Student passport not found." });

    const opportunityResult = await pool.request().query(`
      SELECT TOP (200) OpportunityId AS id, Title AS title, CompanyName AS company,
        SkillsJson AS skillsJson
      FROM dbo.Opportunities
      WHERE Status = N'verified' AND IsVerified = 1
        AND (ExpiryDate IS NULL OR ExpiryDate >= CAST(SYSUTCDATETIME() AS DATE))
      ORDER BY CreatedAt DESC
    `);
    const studentSkills = new Set([
      ...JSON.parse(passport.TechnicalSkillsJson || "[]"),
      ...JSON.parse(passport.SoftSkillsJson || "[]")
    ].map((skill) => String(skill).trim().toLowerCase()).filter(Boolean));
    const opportunities = opportunityResult.recordset.map((opportunity) => {
      const requiredSkills = [...new Set(JSON.parse(opportunity.skillsJson || "[]")
        .map((skill) => String(skill).trim())
        .filter(Boolean))];
      const matchedSkills = requiredSkills.filter((skill) => studentSkills.has(skill.toLowerCase()));
      const missingSkills = requiredSkills.filter((skill) => !studentSkills.has(skill.toLowerCase()));
      return {
        id: opportunity.id,
        title: opportunity.title,
        company: opportunity.company,
        requiredSkills,
        matchedSkills,
        missingSkills,
        matchPercent: requiredSkills.length
          ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
          : 0
      };
    }).filter((opportunity) => opportunity.requiredSkills.length > 0)
      .sort((first, second) =>
        second.matchPercent - first.matchPercent ||
        first.missingSkills.length - second.missingSkills.length
      )
      .slice(0, 5);
    const skillGaps = [...new Set(opportunities.flatMap((opportunity) => opportunity.missingSkills))].slice(0, 8);
    const resources = skillGaps.map((skill) => {
      const resource = learningResourcesBySkill.find((item) => item.match.test(skill));
      return resource ? { skill, title: resource.title, url: resource.url } : null;
    }).filter(Boolean);

    res.json({
      studentName: ANONYMOUS_STUDENT_LABEL,
      programName: passport.ProgramName,
      method: "explainable-skill-overlap",
      opportunities,
      skillGaps,
      learningResources: resources
    });
  } catch (error) {
    sendServerError(res, error, "Unable to calculate student career insights.");
  }
});

app.get("/api/student-internships", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view internship records." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT i.StudentInternshipId AS id, i.StudentPassportId AS studentPassportId,
          p.StudentName AS studentName, p.ProgramName AS programName,
          p.CollegeName AS collegeName, i.CompanyName AS companyName,
          i.CompanyEmail AS companyEmail, i.InternshipTitle AS title,
          i.MentorName AS mentorName, i.StartDate AS startDate, i.EndDate AS endDate,
          i.Goals AS goals, i.Status AS status, i.ProgressPercent AS progressPercent,
          i.CompletedAt AS completedAt, i.CreatedAt AS createdAt, i.UpdatedAt AS updatedAt
        FROM dbo.StudentInternships i
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = i.StudentPassportId
        WHERE (@accountType = N'college' AND LOWER(p.CollegeEmail) = LOWER(@email))
          OR (@accountType = N'company' AND LOWER(i.CompanyEmail) = LOWER(@email))
        ORDER BY i.StartDate DESC, p.StudentName
      `);
    res.json(result.recordset.map((internship) => ({
      ...internship,
      studentName: ANONYMOUS_STUDENT_LABEL,
      startDate: toDateInputValue(internship.startDate),
      endDate: toDateInputValue(internship.endDate)
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load internship records.");
  }
});

app.post("/api/student-passports/:id/internships", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can create student internship records." });
  }
  const passportId = Number(req.params.id);
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const companyEmail = typeof req.body?.companyEmail === "string"
    ? req.body.companyEmail.trim().toLowerCase()
    : "";
  const mentorName = typeof req.body?.mentorName === "string" ? req.body.mentorName.trim() : "";
  const goals = typeof req.body?.goals === "string" ? req.body.goals.trim() : "";
  const startDate = parseOptionalDriveRoundDate(req.body?.startDate);
  const endDate = parseOptionalDriveRoundDate(req.body?.endDate);

  if (!Number.isSafeInteger(passportId) || passportId < 1 ||
      !title || title.length > 200 || !mentorName || mentorName.length > 150 ||
      goals.length > 1000 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyEmail)) {
    return res.status(400).json({ error: "Enter a valid internship title, company email, and mentor name." });
  }
  if (startDate.error || endDate.error || !startDate.value || !endDate.value ||
      endDate.value < startDate.value) {
    return res.status(400).json({ error: startDate.error || endDate.error || "Choose valid internship dates with an end date on or after the start date." });
  }

  try {
    const result = await (await getPool()).request()
      .input("passportId", sql.Int, passportId)
      .input("collegeEmail", sql.NVarChar(320), req.account.email)
      .input("companyEmail", sql.NVarChar(320), companyEmail)
      .input("title", sql.NVarChar(200), title)
      .input("mentor", sql.NVarChar(150), mentorName)
      .input("startDate", sql.Date, startDate.value)
      .input("endDate", sql.Date, endDate.value)
      .input("goals", sql.NVarChar(1000), goals || null)
      .query(`
        INSERT INTO dbo.StudentInternships
          (StudentPassportId, CompanyEmail, CompanyName, InternshipTitle, MentorName,
           StartDate, EndDate, Goals)
        OUTPUT INSERTED.StudentInternshipId AS id, INSERTED.StudentPassportId AS studentPassportId,
          INSERTED.CompanyName AS companyName, INSERTED.CompanyEmail AS companyEmail,
          INSERTED.InternshipTitle AS title, INSERTED.MentorName AS mentorName,
          INSERTED.StartDate AS startDate, INSERTED.EndDate AS endDate,
          INSERTED.Goals AS goals, INSERTED.Status AS status,
          INSERTED.ProgressPercent AS progressPercent, INSERTED.CreatedAt AS createdAt
        SELECT p.StudentPassportId, c.Email, c.CompanyName, @title, @mentor,
          @startDate, @endDate, @goals
        FROM dbo.StudentPassports p
        CROSS JOIN dbo.Companies c
        WHERE p.StudentPassportId = @passportId
          AND LOWER(p.CollegeEmail) = LOWER(@collegeEmail)
          AND LOWER(c.Email) = LOWER(@companyEmail)
      `);
    if (!result.recordset[0]) {
      return res.status(404).json({ error: "Student passport or company account not found." });
    }
    const student = await (await getPool()).request()
      .input("passportId", sql.Int, result.recordset[0].studentPassportId)
      .query("SELECT StudentName AS studentName, ProgramName AS programName, CollegeName AS collegeName FROM dbo.StudentPassports WHERE StudentPassportId = @passportId");
    res.status(201).json({
      ...result.recordset[0],
      ...student.recordset[0],
      studentName: ANONYMOUS_STUDENT_LABEL,
      startDate: toDateInputValue(result.recordset[0].startDate),
      endDate: toDateInputValue(result.recordset[0].endDate)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to create the internship record.");
  }
});

app.get("/api/student-internships/:id/reports", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view internship progress reports." });
  }
  const internshipId = Number(req.params.id);
  if (!Number.isSafeInteger(internshipId) || internshipId < 1) {
    return res.status(400).json({ error: "Internship ID is invalid." });
  }
  try {
    const pool = await getPool();
    const authorized = await pool.request()
      .input("id", sql.Int, internshipId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT TOP (1) i.StudentInternshipId
        FROM dbo.StudentInternships i
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = i.StudentPassportId
        WHERE i.StudentInternshipId = @id
          AND ((@accountType = N'college' AND LOWER(p.CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(i.CompanyEmail) = LOWER(@email)))
      `);
    if (!authorized.recordset[0]) return res.status(404).json({ error: "Internship record not found." });

    const reports = await pool.request()
      .input("id", sql.Int, internshipId)
      .query(`
        SELECT StudentInternshipReportId AS id, AuthorType AS authorType,
          ProgressPercent AS progressPercent, Summary AS summary,
          MentorFeedback AS mentorFeedback, CreatedAt AS createdAt
        FROM dbo.StudentInternshipReports
        WHERE StudentInternshipId = @id
        ORDER BY CreatedAt DESC
      `);
    res.json(reports.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load internship progress reports.");
  }
});

app.get("/api/mous", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot access MoU records." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT DigitalMouId AS id, CollegeEmail AS collegeEmail, CollegeName AS collegeName,
          CompanyEmail AS companyEmail, CompanyName AS companyName, Title AS title,
          Description AS description, StartDate AS startDate, EndDate AS endDate,
          Status AS status, FileName AS fileName, ContentType AS contentType,
          FileSizeBytes AS fileSizeBytes, DocumentDataUrl AS documentDataUrl,
          CreatedAt AS createdAt, UpdatedAt AS updatedAt
        FROM dbo.DigitalMous
        WHERE (@accountType = N'college' AND LOWER(CollegeEmail) = LOWER(@email))
          OR (@accountType = N'company' AND LOWER(CompanyEmail) = LOWER(@email))
        ORDER BY UpdatedAt DESC, CreatedAt DESC
      `);
    res.json(result.recordset.map((mou) => ({
      ...mou,
      startDate: toDateInputValue(mou.startDate),
      endDate: toDateInputValue(mou.endDate)
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load digital MoU records.");
  }
});

app.post("/api/mous", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can create digital MoU records." });
  }
  const companyEmail = typeof req.body?.companyEmail === "string" ? req.body.companyEmail.trim().toLowerCase() : "";
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const startDate = typeof req.body?.startDate === "string" ? req.body.startDate : "";
  const endDate = typeof req.body?.endDate === "string" ? req.body.endDate : "";
  const document = typeof req.body?.document === "string" ? req.body.document : "";
  const fileName = typeof req.body?.fileName === "string" ? req.body.fileName.trim().slice(0, 260) : "";
  const contentType = typeof req.body?.contentType === "string" ? req.body.contentType : "";
  if (!companyEmail || !title || !startDate || !endDate ||
      title.length > 200 || description.length > 2000 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyEmail)) {
    return res.status(400).json({ error: "Enter valid company, title, and agreement dates." });
  }
  if (endDate < startDate) return res.status(400).json({ error: "The end date cannot precede the start date." });
  if (!["application/pdf", "image/jpeg", "image/png"].includes(contentType)) {
    return res.status(400).json({ error: "The MoU document must be a PDF, JPG, or PNG." });
  }
  const match = /^data:[^;]+;base64,(.*)$/s.exec(document);
  if (!match) return res.status(400).json({ error: "The MoU document is invalid." });
  const fileSizeBytes = Buffer.from(match[1], "base64").length;
  if (fileSizeBytes < 1 || fileSizeBytes > 524288) {
    return res.status(400).json({ error: "The MoU document must be 512 KB or smaller." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("collegeEmail", sql.NVarChar(320), req.account.email)
      .input("companyEmail", sql.NVarChar(320), companyEmail)
      .input("title", sql.NVarChar(200), title)
      .input("description", sql.NVarChar(2000), description || null)
      .input("startDate", sql.Date, startDate)
      .input("endDate", sql.Date, endDate)
      .input("fileName", sql.NVarChar(260), fileName || "mou-document")
      .input("contentType", sql.NVarChar(100), contentType)
      .input("fileSizeBytes", sql.Int, fileSizeBytes)
      .input("documentDataUrl", sql.NVarChar(sql.MAX), document)
      .query(`
        INSERT INTO dbo.DigitalMous
          (CollegeEmail, CollegeName, CompanyEmail, CompanyName, Title, Description,
           StartDate, EndDate, Status, FileName, ContentType, FileSizeBytes, DocumentDataUrl)
        OUTPUT INSERTED.DigitalMouId AS id, INSERTED.CollegeEmail AS collegeEmail,
          INSERTED.CollegeName AS collegeName, INSERTED.CompanyEmail AS companyEmail,
          INSERTED.CompanyName AS companyName, INSERTED.Title AS title,
          INSERTED.Description AS description, INSERTED.StartDate AS startDate,
          INSERTED.EndDate AS endDate, INSERTED.Status AS status,
          INSERTED.FileName AS fileName, INSERTED.ContentType AS contentType,
          INSERTED.DocumentDataUrl AS documentDataUrl, INSERTED.UpdatedAt AS updatedAt
        SELECT c.Email, c.CollegeName, co.Email, co.CompanyName, @title, @description,
          @startDate, @endDate, N'pending', @fileName, @contentType,
          @fileSizeBytes, @documentDataUrl
        FROM dbo.Colleges c
        CROSS JOIN dbo.Companies co
        WHERE LOWER(c.Email) = LOWER(@collegeEmail)
          AND LOWER(co.Email) = LOWER(@companyEmail)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "College or company account not found." });
    const mou = result.recordset[0];
    res.status(201).json({
      ...mou,
      startDate: toDateInputValue(mou.startDate),
      endDate: toDateInputValue(mou.endDate)
    });
  } catch (error) {
    sendServerError(res, error, "Unable to create the digital MoU.");
  }
});

app.put("/api/mous/:id/status", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot update MoU status." });
  }
  const mouId = Number(req.params.id);
  const status = typeof req.body?.status === "string" ? req.body.status : "";
  if (!Number.isSafeInteger(mouId) || mouId < 1) return res.status(400).json({ error: "MoU ID is invalid." });
  if (!["active", "rejected", "terminated", "expired"].includes(status)) {
    return res.status(400).json({ error: "Choose a valid MoU status." });
  }
  if (req.account.accountType === "college" && status === "active") {
    return res.status(403).json({ error: "The company must accept the MoU before it becomes active." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, mouId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE dbo.DigitalMous
        SET Status = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.DigitalMouId AS id, INSERTED.Status AS status, INSERTED.UpdatedAt AS updatedAt
        WHERE DigitalMouId = @id
          AND ((@accountType = N'college' AND LOWER(CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(CompanyEmail) = LOWER(@email)))
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "MoU record not found." });
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update the digital MoU.");
  }
});

app.put("/api/mous/:id/renew", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot renew MoU records." });
  }
  const mouId = Number(req.params.id);
  const endDate = typeof req.body?.endDate === "string" ? req.body.endDate : "";
  if (!Number.isSafeInteger(mouId) || mouId < 1) return res.status(400).json({ error: "MoU ID is invalid." });
  if (!endDate) return res.status(400).json({ error: "Choose a renewal end date." });
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, mouId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("endDate", sql.Date, endDate)
      .query(`
        UPDATE dbo.DigitalMous
        SET EndDate = @endDate, Status = N'active', UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.DigitalMouId AS id, INSERTED.EndDate AS endDate,
          INSERTED.Status AS status, INSERTED.UpdatedAt AS updatedAt
        WHERE DigitalMouId = @id
          AND EndDate < @endDate
          AND ((@accountType = N'college' AND LOWER(CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(CompanyEmail) = LOWER(@email)))
      `);
    if (!result.recordset[0]) return res.status(400).json({ error: "Renewal date must be later than the current end date." });
    res.json({ ...result.recordset[0], endDate: toDateInputValue(result.recordset[0].endDate) });
  } catch (error) {
    sendServerError(res, error, "Unable to renew the digital MoU.");
  }
});

app.post("/api/student-internships/:id/reports", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the assigned company can submit mentor progress reports." });
  }
  const internshipId = Number(req.params.id);
  const progressPercent = Number(req.body?.progressPercent);
  const summary = typeof req.body?.summary === "string" ? req.body.summary.trim() : "";
  const mentorFeedback = typeof req.body?.mentorFeedback === "string" ? req.body.mentorFeedback.trim() : "";
  if (!Number.isSafeInteger(internshipId) || internshipId < 1 ||
      !Number.isInteger(progressPercent) || progressPercent < 0 || progressPercent > 100 ||
      !summary || summary.length > 1500 || mentorFeedback.length > 1000) {
    return res.status(400).json({ error: "Enter valid progress, a summary, and mentor feedback within the allowed lengths." });
  }

  let transaction;
  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const internship = await new sql.Request(transaction)
      .input("id", sql.Int, internshipId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("progress", sql.TinyInt, progressPercent)
      .query(`
        UPDATE dbo.StudentInternships
        SET ProgressPercent = @progress,
          Status = CASE WHEN Status = N'planned' THEN N'in_progress' ELSE Status END,
          UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.StudentInternshipId AS id
        WHERE StudentInternshipId = @id
          AND LOWER(CompanyEmail) = LOWER(@email)
          AND Status IN (N'planned', N'in_progress')
      `);
    if (!internship.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "This internship is not assigned to your company or is no longer active." });
    }
    const result = await new sql.Request(transaction)
      .input("internshipId", sql.Int, internshipId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("authorType", sql.NVarChar(20), req.account.accountType)
      .input("progress", sql.TinyInt, progressPercent)
      .input("summary", sql.NVarChar(1500), summary)
      .input("feedback", sql.NVarChar(1000), mentorFeedback || null)
      .query(`
        INSERT INTO dbo.StudentInternshipReports
          (StudentInternshipId, AuthorEmail, AuthorType, ProgressPercent, Summary, MentorFeedback)
        OUTPUT INSERTED.StudentInternshipReportId AS id, INSERTED.AuthorType AS authorType,
          INSERTED.ProgressPercent AS progressPercent, INSERTED.Summary AS summary,
          INSERTED.MentorFeedback AS mentorFeedback, INSERTED.CreatedAt AS createdAt
        VALUES (@internshipId, @email, @authorType, @progress, @summary, @feedback)
      `);
    await transaction.commit();
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to save the internship progress report.");
  }
});

app.put("/api/student-internships/:id/status", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only the managing college can update internship status." });
  }
  const internshipId = Number(req.params.id);
  const status = req.body?.status;
  if (!Number.isSafeInteger(internshipId) || internshipId < 1 ||
      !["planned", "in_progress", "completed", "withdrawn"].includes(status)) {
    return res.status(400).json({ error: "Internship status is invalid." });
  }
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, internshipId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE i
        SET Status = @status,
          ProgressPercent = CASE WHEN @status = N'completed' THEN 100 ELSE ProgressPercent END,
          CompletedAt = CASE WHEN @status = N'completed' THEN COALESCE(CompletedAt, SYSUTCDATETIME()) ELSE NULL END,
          UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.StudentInternshipId AS id, INSERTED.Status AS status,
          INSERTED.ProgressPercent AS progressPercent, INSERTED.CompletedAt AS completedAt
        FROM dbo.StudentInternships i
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = i.StudentPassportId
        WHERE i.StudentInternshipId = @id AND LOWER(p.CollegeEmail) = LOWER(@email)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Internship record not found." });
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update internship status.");
  }
});

const facultyCollaborationTypes = new Set([
  "Faculty Development",
  "Industry Training",
  "Research Collaboration",
  "Sponsored Work",
  "Guest Lecture"
]);

app.get("/api/faculty-industry-collaborations", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view faculty-industry collaborations." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT c.FacultyIndustryCollaborationId AS id,
          c.CollaborationType AS type, c.Title AS title, c.Description AS description,
          c.OrganizerType AS organizerType, c.OrganizerEmail AS organizerEmail,
          c.OrganizationName AS organizationName, c.ContactName AS contactName,
          c.PreferredDate AS preferredDate, c.Duration AS duration,
          c.Status AS status, c.CreatedAt AS createdAt,
          CAST(CASE WHEN LOWER(c.OrganizerEmail) = LOWER(@email) THEN 1 ELSE 0 END AS bit) AS isOrganizer,
          myResponse.Status AS myResponseStatus,
          COALESCE((
            SELECT r.FacultyIndustryCollaborationResponseId AS id,
              r.ResponderType AS responderType,
              r.ResponderOrganizationName AS organizationName,
              r.Message AS message, r.Status AS status, r.CreatedAt AS createdAt
            FROM dbo.FacultyIndustryCollaborationResponses r
            WHERE r.FacultyIndustryCollaborationId = c.FacultyIndustryCollaborationId
              AND (LOWER(c.OrganizerEmail) = LOWER(@email) OR LOWER(r.ResponderEmail) = LOWER(@email))
            ORDER BY r.CreatedAt DESC
            FOR JSON PATH
          ), N'[]') AS responsesJson
        FROM dbo.FacultyIndustryCollaborations c
        OUTER APPLY (
          SELECT TOP (1) r.Status
          FROM dbo.FacultyIndustryCollaborationResponses r
          WHERE r.FacultyIndustryCollaborationId = c.FacultyIndustryCollaborationId
            AND LOWER(r.ResponderEmail) = LOWER(@email)
        ) myResponse
        WHERE LOWER(c.OrganizerEmail) = LOWER(@email)
          OR (c.Status = N'open' AND c.OrganizerType <> @accountType)
          OR myResponse.Status IS NOT NULL
        ORDER BY c.CreatedAt DESC
      `);
    res.json(result.recordset.map((collaboration) => {
      const { responsesJson, ...details } = collaboration;
      return {
        ...details,
        preferredDate: dateToInputValue(details.preferredDate),
        isOrganizer: Boolean(details.isOrganizer),
        responses: JSON.parse(responsesJson || "[]")
      };
    }));
  } catch (error) {
    sendServerError(res, error, "Unable to load faculty-industry collaborations.");
  }
});

app.post("/api/faculty-industry-collaborations", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot create faculty-industry collaborations." });
  }
  const type = req.body?.type;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const contactName = typeof req.body?.contactName === "string" ? req.body.contactName.trim() : "";
  const duration = readOptionalProfileText(req.body?.duration, "Duration", 120);
  const preferredDate = req.body?.preferredDate || null;
  if (!facultyCollaborationTypes.has(type) || !title || title.length > 200 ||
      !description || description.length > 2000 || !contactName || contactName.length > 150) {
    return res.status(400).json({ error: "Enter a collaboration type, title, contact, and description within the allowed lengths." });
  }
  if (duration.error) return res.status(400).json({ error: duration.error });
  if (preferredDate != null) {
    if (typeof preferredDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
      return res.status(400).json({ error: "Preferred date must use YYYY-MM-DD format." });
    }
    const parsedDate = new Date(`${preferredDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== preferredDate) {
      return res.status(400).json({ error: "Preferred date must be a valid calendar date." });
    }
  }

  try {
    const pool = await getPool();
    const organizationTable = req.account.accountType === "college" ? "Colleges" : "Companies";
    const organizationColumn = req.account.accountType === "college" ? "CollegeName" : "CompanyName";
    const organizationResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`SELECT TOP (1) ${organizationColumn} AS organizationName FROM dbo.${organizationTable} WHERE LOWER(Email) = LOWER(@email)`);
    const organizationName = organizationResult.recordset[0]?.organizationName;
    if (!organizationName) return res.status(403).json({ error: "An organization profile is required to post a collaboration." });

    const result = await pool.request()
      .input("type", sql.NVarChar(40), type)
      .input("title", sql.NVarChar(200), title)
      .input("description", sql.NVarChar(2000), description)
      .input("organizerType", sql.NVarChar(20), req.account.accountType)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("organization", sql.NVarChar(200), organizationName)
      .input("contactName", sql.NVarChar(150), contactName)
      .input("preferredDate", sql.Date, preferredDate)
      .input("duration", sql.NVarChar(120), duration.value)
      .query(`
        INSERT INTO dbo.FacultyIndustryCollaborations
          (CollaborationType, Title, Description, OrganizerType, OrganizerEmail,
            OrganizationName, ContactName, PreferredDate, Duration)
        OUTPUT INSERTED.FacultyIndustryCollaborationId AS id,
          INSERTED.CollaborationType AS type, INSERTED.Title AS title,
          INSERTED.Description AS description, INSERTED.OrganizerType AS organizerType,
          INSERTED.OrganizationName AS organizationName, INSERTED.ContactName AS contactName,
          INSERTED.PreferredDate AS preferredDate, INSERTED.Duration AS duration,
          INSERTED.Status AS status, INSERTED.CreatedAt AS createdAt
        VALUES (@type, @title, @description, @organizerType, @email,
          @organization, @contactName, @preferredDate, @duration)
      `);
    res.status(201).json({
      ...result.recordset[0],
      preferredDate: dateToInputValue(result.recordset[0].preferredDate),
      isOrganizer: true,
      myResponseStatus: null,
      responses: []
    });
  } catch (error) {
    sendServerError(res, error, "Unable to create the faculty-industry collaboration.");
  }
});

app.post("/api/faculty-industry-collaborations/:id/responses", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot respond to collaborations." });
  }
  const collaborationId = Number(req.params.id);
  const message = readOptionalProfileText(req.body?.message, "Response message", 1500);
  if (!Number.isSafeInteger(collaborationId) || collaborationId < 1 || message.error) {
    return res.status(400).json({ error: message.error || "Collaboration ID is invalid." });
  }

  try {
    const pool = await getPool();
    const organizationTable = req.account.accountType === "college" ? "Colleges" : "Companies";
    const organizationColumn = req.account.accountType === "college" ? "CollegeName" : "CompanyName";
    const organizationResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`SELECT TOP (1) ${organizationColumn} AS organizationName FROM dbo.${organizationTable} WHERE LOWER(Email) = LOWER(@email)`);
    const organizationName = organizationResult.recordset[0]?.organizationName;
    if (!organizationName) return res.status(403).json({ error: "An organization profile is required to respond." });

    const result = await pool.request()
      .input("id", sql.Int, collaborationId)
      .input("type", sql.NVarChar(20), req.account.accountType)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("organization", sql.NVarChar(200), organizationName)
      .input("message", sql.NVarChar(1500), message.value)
      .query(`
        INSERT INTO dbo.FacultyIndustryCollaborationResponses
          (FacultyIndustryCollaborationId, ResponderType, ResponderEmail, ResponderOrganizationName, Message)
        OUTPUT INSERTED.FacultyIndustryCollaborationResponseId AS id,
          INSERTED.ResponderType AS responderType, INSERTED.ResponderOrganizationName AS organizationName,
          INSERTED.Message AS message, INSERTED.Status AS status, INSERTED.CreatedAt AS createdAt
        SELECT @id, @type, @email, @organization, @message
        WHERE EXISTS (
          SELECT 1 FROM dbo.FacultyIndustryCollaborations c
          WHERE c.FacultyIndustryCollaborationId = @id AND c.Status = N'open'
            AND c.OrganizerType <> @type AND LOWER(c.OrganizerEmail) <> LOWER(@email)
        )
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "This collaboration is unavailable for new responses." });
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "Your organization has already responded to this collaboration." });
    }
    sendServerError(res, error, "Unable to send the collaboration response.");
  }
});

app.put("/api/faculty-industry-collaborations/:id/responses/:responseId", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot update collaboration responses." });
  }
  const collaborationId = Number(req.params.id);
  const responseId = Number(req.params.responseId);
  const status = req.body?.status;
  if (!Number.isSafeInteger(collaborationId) || collaborationId < 1 ||
      !Number.isSafeInteger(responseId) || responseId < 1 ||
      !["accepted", "declined", "withdrawn"].includes(status)) {
    return res.status(400).json({ error: "Collaboration response details are invalid." });
  }

  let transaction;
  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const result = await new sql.Request(transaction)
      .input("id", sql.Int, collaborationId)
      .input("responseId", sql.Int, responseId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE r
        SET Status = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.FacultyIndustryCollaborationResponseId AS id,
          INSERTED.Status AS status
        FROM dbo.FacultyIndustryCollaborationResponses r
        INNER JOIN dbo.FacultyIndustryCollaborations c
          ON c.FacultyIndustryCollaborationId = r.FacultyIndustryCollaborationId
        WHERE r.FacultyIndustryCollaborationId = @id
          AND r.FacultyIndustryCollaborationResponseId = @responseId
          AND r.Status = N'pending' AND c.Status = N'open'
          AND (
            (@status IN (N'accepted', N'declined')
              AND c.OrganizerType = @accountType AND LOWER(c.OrganizerEmail) = LOWER(@email))
            OR (@status = N'withdrawn'
              AND r.ResponderType = @accountType AND LOWER(r.ResponderEmail) = LOWER(@email))
          )
      `);
    if (!result.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "This response can no longer be updated." });
    }
    if (status === "accepted") {
      const collaboration = await new sql.Request(transaction)
        .input("id", sql.Int, collaborationId)
        .input("email", sql.NVarChar(320), req.account.email)
        .query(`
          UPDATE dbo.FacultyIndustryCollaborations
          SET Status = N'in_progress', UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.FacultyIndustryCollaborationId
          WHERE FacultyIndustryCollaborationId = @id
            AND Status = N'open' AND LOWER(OrganizerEmail) = LOWER(@email)
        `);
      if (!collaboration.recordset[0]) {
        await transaction.rollback();
        return res.status(409).json({ error: "This collaboration was already accepted or closed." });
      }
      await new sql.Request(transaction)
        .input("id", sql.Int, collaborationId)
        .input("responseId", sql.Int, responseId)
        .query(`
          UPDATE dbo.FacultyIndustryCollaborationResponses
          SET Status = N'declined', UpdatedAt = SYSUTCDATETIME()
          WHERE FacultyIndustryCollaborationId = @id AND Status = N'pending'
            AND FacultyIndustryCollaborationResponseId <> @responseId
        `);
    }
    await transaction.commit();
    res.json(result.recordset[0]);
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to update the collaboration response.");
  }
});

app.put("/api/faculty-industry-collaborations/:id/status", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot update collaboration status." });
  }
  const collaborationId = Number(req.params.id);
  const status = req.body?.status;
  if (!Number.isSafeInteger(collaborationId) || collaborationId < 1 ||
      !["completed", "cancelled"].includes(status)) {
    return res.status(400).json({ error: "Collaboration status details are invalid." });
  }

  let transaction;
  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const result = await new sql.Request(transaction)
      .input("id", sql.Int, collaborationId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE c
        SET Status = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.FacultyIndustryCollaborationId AS id, INSERTED.Status AS status
        FROM dbo.FacultyIndustryCollaborations c
        WHERE c.FacultyIndustryCollaborationId = @id
          AND (
            (@status = N'cancelled' AND c.OrganizerType = @accountType
              AND LOWER(c.OrganizerEmail) = LOWER(@email) AND c.Status IN (N'open', N'in_progress'))
            OR (@status = N'completed' AND c.Status = N'in_progress' AND (
              (c.OrganizerType = @accountType AND LOWER(c.OrganizerEmail) = LOWER(@email))
              OR EXISTS (
                SELECT 1 FROM dbo.FacultyIndustryCollaborationResponses r
                WHERE r.FacultyIndustryCollaborationId = c.FacultyIndustryCollaborationId
                  AND r.Status = N'accepted' AND r.ResponderType = @accountType
                  AND LOWER(r.ResponderEmail) = LOWER(@email)
              )
            ))
          )
      `);
    if (!result.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "This collaboration cannot be moved to that status." });
    }
    if (status === "cancelled") {
      await new sql.Request(transaction)
        .input("id", sql.Int, collaborationId)
        .query(`
          UPDATE dbo.FacultyIndustryCollaborationResponses
          SET Status = N'declined', UpdatedAt = SYSUTCDATETIME()
          WHERE FacultyIndustryCollaborationId = @id AND Status = N'pending'
        `);
    }
    await transaction.commit();
    res.json(result.recordset[0]);
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to update collaboration status.");
  }
});

const industryProjectCategories = new Set([
  "Software & Product",
  "Data & AI",
  "Engineering",
  "Research",
  "Sustainability",
  "Other"
]);

app.get("/api/industry-projects", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view industry projects." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT p.IndustryProjectId AS id, p.CompanyEmail AS companyEmail,
          p.CompanyName AS companyName, p.Title AS title, p.Description AS description,
          p.ProjectCategory AS category, p.RequiredSkills AS requiredSkills,
          p.Duration AS duration, p.TargetDate AS targetDate, p.Status AS status,
          p.CreatedAt AS createdAt,
          CAST(CASE WHEN LOWER(p.CompanyEmail) = LOWER(@email) THEN 1 ELSE 0 END AS bit) AS isOwner,
          myInterest.IndustryProjectInterestId AS myInterestId,
          myInterest.Status AS myInterestStatus,
          COALESCE((
            SELECT i.IndustryProjectInterestId AS id, i.CollegeName AS collegeName,
              i.ContactName AS contactName, i.StudentCount AS studentCount,
              i.Message AS message, i.Status AS status, i.CreatedAt AS createdAt
            FROM dbo.IndustryProjectInterests i
            WHERE i.IndustryProjectId = p.IndustryProjectId
              AND (LOWER(p.CompanyEmail) = LOWER(@email) OR LOWER(i.CollegeEmail) = LOWER(@email))
            ORDER BY i.CreatedAt DESC
            FOR JSON PATH
          ), N'[]') AS interestsJson,
          COALESCE((
            SELECT u.IndustryProjectProgressUpdateId AS id, u.AuthorType AS authorType,
              u.OrganizationName AS organizationName, u.ProgressNote AS [updateText],
              u.CreatedAt AS createdAt
            FROM dbo.IndustryProjectProgressUpdates u
            WHERE u.IndustryProjectId = p.IndustryProjectId
              AND (LOWER(p.CompanyEmail) = LOWER(@email) OR EXISTS (
                SELECT 1 FROM dbo.IndustryProjectInterests i
                WHERE i.IndustryProjectId = p.IndustryProjectId
                  AND i.Status = N'accepted' AND LOWER(i.CollegeEmail) = LOWER(@email)
              ))
            ORDER BY u.CreatedAt
            FOR JSON PATH
          ), N'[]') AS updatesJson,
          projectCompletion.Summary AS completionSummary,
          projectCompletion.CompletedByType AS completedByType,
          projectCompletion.CompletedAt AS completedAt
        FROM dbo.CompanyIndustryProjects p
        OUTER APPLY (
          SELECT TOP (1) cr.Summary, cr.CompletedByType, cr.CompletedAt
          FROM dbo.IndustryProjectCompletionRecords cr
          WHERE cr.IndustryProjectId = p.IndustryProjectId
        ) projectCompletion
        OUTER APPLY (
          SELECT TOP (1) i.IndustryProjectInterestId, i.Status
          FROM dbo.IndustryProjectInterests i
          WHERE i.IndustryProjectId = p.IndustryProjectId
            AND LOWER(i.CollegeEmail) = LOWER(@email)
        ) myInterest
        WHERE LOWER(p.CompanyEmail) = LOWER(@email)
          OR (p.Status = N'open' AND @accountType = N'college')
          OR myInterest.Status IS NOT NULL
        ORDER BY p.CreatedAt DESC
      `);
    res.json(result.recordset.map((project) => {
      const { interestsJson, updatesJson, completionSummary, completedByType, completedAt, ...details } = project;
      return {
        ...details,
        targetDate: dateToInputValue(details.targetDate),
        isOwner: Boolean(details.isOwner),
        interests: JSON.parse(interestsJson || "[]"),
        progressUpdates: JSON.parse(updatesJson || "[]"),
        completionRecord: completionSummary ? {
          summary: completionSummary,
          completedByType,
          completedAt
        } : null
      };
    }));
  } catch (error) {
    sendServerError(res, error, "Unable to load industry projects.");
  }
});

app.post("/api/industry-projects", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only companies can publish industry projects." });
  }
  const category = req.body?.category;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const requiredSkills = readOptionalProfileText(req.body?.requiredSkills, "Required skills", 1000);
  const duration = readOptionalProfileText(req.body?.duration, "Duration", 120);
  const targetDate = req.body?.targetDate || null;
  if (!industryProjectCategories.has(category) || !title || title.length > 200 ||
      !description || description.length > 3000) {
    return res.status(400).json({ error: "Enter a project category, title, and description within the allowed lengths." });
  }
  if (requiredSkills.error) return res.status(400).json({ error: requiredSkills.error });
  if (duration.error) return res.status(400).json({ error: duration.error });
  if (targetDate != null) {
    if (typeof targetDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      return res.status(400).json({ error: "Target date must use YYYY-MM-DD format." });
    }
    const parsedDate = new Date(`${targetDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== targetDate) {
      return res.status(400).json({ error: "Target date must be a valid calendar date." });
    }
  }

  try {
    const pool = await getPool();
    const companyResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CompanyName FROM dbo.Companies WHERE LOWER(Email) = LOWER(@email)");
    const companyName = companyResult.recordset[0]?.CompanyName;
    if (!companyName) {
      return res.status(403).json({ error: "A company profile is required to publish an industry project." });
    }

    const result = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("company", sql.NVarChar(200), companyName)
      .input("category", sql.NVarChar(40), category)
      .input("title", sql.NVarChar(200), title)
      .input("description", sql.NVarChar(3000), description)
      .input("skills", sql.NVarChar(1000), requiredSkills.value)
      .input("duration", sql.NVarChar(120), duration.value)
      .input("targetDate", sql.Date, targetDate)
      .query(`
        INSERT INTO dbo.CompanyIndustryProjects
          (CompanyEmail, CompanyName, Title, Description, ProjectCategory, RequiredSkills, Duration, TargetDate)
        OUTPUT INSERTED.IndustryProjectId AS id, INSERTED.CompanyEmail AS companyEmail,
          INSERTED.CompanyName AS companyName, INSERTED.Title AS title,
          INSERTED.Description AS description, INSERTED.ProjectCategory AS category,
          INSERTED.RequiredSkills AS requiredSkills, INSERTED.Duration AS duration,
          INSERTED.TargetDate AS targetDate, INSERTED.Status AS status,
          INSERTED.CreatedAt AS createdAt
        VALUES (@email, @company, @title, @description, @category, @skills, @duration, @targetDate)
      `);
    res.status(201).json({
      ...result.recordset[0],
      targetDate: dateToInputValue(result.recordset[0].targetDate),
      isOwner: true,
      myInterestId: null,
      myInterestStatus: null,
      interests: [],
      progressUpdates: [],
      completionRecord: null
    });
  } catch (error) {
    sendServerError(res, error, "Unable to publish the industry project.");
  }
});

app.post("/api/industry-projects/:id/interests", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can express interest in industry projects." });
  }
  const projectId = Number(req.params.id);
  const contactName = typeof req.body?.contactName === "string" ? req.body.contactName.trim() : "";
  const studentCount = Number(req.body?.studentCount);
  const message = readOptionalProfileText(req.body?.message, "Interest message", 1500);
  if (!Number.isSafeInteger(projectId) || projectId < 1 ||
      !contactName || contactName.length > 150 ||
      !Number.isInteger(studentCount) || studentCount < 1 || studentCount > 100000 ||
      message.error) {
    return res.status(400).json({ error: message.error || "Project interest details are invalid." });
  }

  try {
    const pool = await getPool();
    const collegeResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CollegeName FROM dbo.Colleges WHERE LOWER(Email) = LOWER(@email)");
    const collegeName = collegeResult.recordset[0]?.CollegeName;
    if (!collegeName) {
      return res.status(403).json({ error: "A college profile is required to express interest." });
    }

    const result = await pool.request()
      .input("projectId", sql.Int, projectId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("college", sql.NVarChar(200), collegeName)
      .input("contact", sql.NVarChar(150), contactName)
      .input("studentCount", sql.Int, studentCount)
      .input("message", sql.NVarChar(1500), message.value)
      .query(`
        INSERT INTO dbo.IndustryProjectInterests
          (IndustryProjectId, CollegeEmail, CollegeName, ContactName, StudentCount, Message)
        OUTPUT INSERTED.IndustryProjectInterestId AS id, INSERTED.CollegeName AS collegeName,
          INSERTED.ContactName AS contactName, INSERTED.StudentCount AS studentCount,
          INSERTED.Message AS message, INSERTED.Status AS status, INSERTED.CreatedAt AS createdAt
        SELECT @projectId, @email, @college, @contact, @studentCount, @message
        WHERE EXISTS (
          SELECT 1 FROM dbo.CompanyIndustryProjects p
          WHERE p.IndustryProjectId = @projectId AND p.Status = N'open'
            AND LOWER(p.CompanyEmail) <> LOWER(@email)
        )
      `);
    if (!result.recordset[0]) {
      return res.status(404).json({ error: "This project is unavailable for new college interests." });
    }
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "Your college has already expressed interest in this project." });
    }
    sendServerError(res, error, "Unable to express interest in the project.");
  }
});

app.put("/api/industry-projects/:id/interests/:interestId", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot update project interests." });
  }
  const projectId = Number(req.params.id);
  const interestId = Number(req.params.interestId);
  const status = req.body?.status;
  if (!Number.isSafeInteger(projectId) || projectId < 1 ||
      !Number.isSafeInteger(interestId) || interestId < 1 ||
      !["accepted", "declined", "withdrawn"].includes(status)) {
    return res.status(400).json({ error: "Project interest details are invalid." });
  }

  let transaction;
  try {
    transaction = new sql.Transaction(await getPool());
    await transaction.begin();
    const result = await new sql.Request(transaction)
      .input("projectId", sql.Int, projectId)
      .input("interestId", sql.Int, interestId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("status", sql.NVarChar(20), status)
      .query(`
        UPDATE i
        SET Status = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.IndustryProjectInterestId AS id,
          INSERTED.Status AS status, INSERTED.CollegeName AS collegeName
        FROM dbo.IndustryProjectInterests i
        INNER JOIN dbo.CompanyIndustryProjects p ON p.IndustryProjectId = i.IndustryProjectId
        WHERE i.IndustryProjectId = @projectId
          AND i.IndustryProjectInterestId = @interestId
          AND i.Status = N'pending' AND p.Status = N'open'
          AND (
            (@status IN (N'accepted', N'declined')
              AND @accountType = N'company' AND LOWER(p.CompanyEmail) = LOWER(@email))
            OR (@status = N'withdrawn'
              AND @accountType = N'college' AND LOWER(i.CollegeEmail) = LOWER(@email))
          )
      `);
    if (!result.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "This project interest can no longer be updated." });
    }
    if (status === "accepted") {
      const project = await new sql.Request(transaction)
        .input("projectId", sql.Int, projectId)
        .input("email", sql.NVarChar(320), req.account.email)
        .query(`
          UPDATE dbo.CompanyIndustryProjects
          SET Status = N'in_progress', UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.IndustryProjectId
          WHERE IndustryProjectId = @projectId
            AND Status = N'open' AND LOWER(CompanyEmail) = LOWER(@email)
        `);
      if (!project.recordset[0]) {
        await transaction.rollback();
        return res.status(409).json({ error: "This project was already accepted or closed." });
      }
      await new sql.Request(transaction)
        .input("projectId", sql.Int, projectId)
        .input("interestId", sql.Int, interestId)
        .query(`
          UPDATE dbo.IndustryProjectInterests
          SET Status = N'declined', UpdatedAt = SYSUTCDATETIME()
          WHERE IndustryProjectId = @projectId AND Status = N'pending'
            AND IndustryProjectInterestId <> @interestId
        `);
    }
    await transaction.commit();
    res.json(result.recordset[0]);
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to update project interest.");
  }
});

app.post("/api/industry-projects/:id/updates", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot post project progress updates." });
  }
  const projectId = Number(req.params.id);
  const updateText = typeof req.body?.updateText === "string" ? req.body.updateText.trim() : "";
  if (!Number.isSafeInteger(projectId) || projectId < 1 || !updateText || updateText.length > 2500) {
    return res.status(400).json({ error: "Enter a progress update within the allowed length." });
  }

  try {
    const pool = await getPool();
    const organizationTable = req.account.accountType === "college" ? "Colleges" : "Companies";
    const organizationColumn = req.account.accountType === "college" ? "CollegeName" : "CompanyName";
    const organizationResult = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`SELECT TOP (1) ${organizationColumn} AS organizationName FROM dbo.${organizationTable} WHERE LOWER(Email) = LOWER(@email)`);
    const organizationName = organizationResult.recordset[0]?.organizationName;
    if (!organizationName) {
      return res.status(403).json({ error: "An organization profile is required to post a progress update." });
    }

    const result = await pool.request()
      .input("projectId", sql.Int, projectId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("organization", sql.NVarChar(200), organizationName)
      .input("updateText", sql.NVarChar(2500), updateText)
      .query(`
        INSERT INTO dbo.IndustryProjectProgressUpdates
          (IndustryProjectId, AuthorEmail, AuthorType, OrganizationName, ProgressNote)
        OUTPUT INSERTED.IndustryProjectProgressUpdateId AS id,
          INSERTED.AuthorType AS authorType, INSERTED.OrganizationName AS organizationName,
          INSERTED.ProgressNote AS [updateText], INSERTED.CreatedAt AS createdAt
        SELECT @projectId, @email, @accountType, @organization, @updateText
        WHERE EXISTS (
          SELECT 1 FROM dbo.CompanyIndustryProjects p
          WHERE p.IndustryProjectId = @projectId AND p.Status = N'in_progress'
            AND (
              (@accountType = N'company' AND LOWER(p.CompanyEmail) = LOWER(@email))
              OR (@accountType = N'college' AND EXISTS (
                SELECT 1 FROM dbo.IndustryProjectInterests i
                WHERE i.IndustryProjectId = p.IndustryProjectId
                  AND i.Status = N'accepted' AND LOWER(i.CollegeEmail) = LOWER(@email)
              ))
            )
        )
      `);
    if (!result.recordset[0]) {
      return res.status(404).json({ error: "Only project partners can update an active project." });
    }
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to post the project progress update.");
  }
});

app.put("/api/industry-projects/:id/completion", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot complete industry projects." });
  }
  const projectId = Number(req.params.id);
  const summary = typeof req.body?.summary === "string" ? req.body.summary.trim() : "";
  if (!Number.isSafeInteger(projectId) || projectId < 1 || !summary || summary.length > 2500) {
    return res.status(400).json({ error: "Enter a completion summary within the allowed length." });
  }

  let transaction;
  try {
    transaction = new sql.Transaction(await getPool());
    await transaction.begin();
    const result = await new sql.Request(transaction)
      .input("projectId", sql.Int, projectId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("summary", sql.NVarChar(2500), summary)
      .query(`
        UPDATE p
        SET Status = N'completed', UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.IndustryProjectId AS id, INSERTED.Status AS status
        FROM dbo.CompanyIndustryProjects p
        WHERE p.IndustryProjectId = @projectId AND p.Status = N'in_progress'
          AND (
            (@accountType = N'company' AND LOWER(p.CompanyEmail) = LOWER(@email))
            OR (@accountType = N'college' AND EXISTS (
              SELECT 1 FROM dbo.IndustryProjectInterests i
              WHERE i.IndustryProjectId = p.IndustryProjectId
                AND i.Status = N'accepted' AND LOWER(i.CollegeEmail) = LOWER(@email)
            ))
          )
      `);
    if (!result.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "Only project partners can complete an active project." });
    }
    const completion = await new sql.Request(transaction)
      .input("projectId", sql.Int, projectId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("summary", sql.NVarChar(2500), summary)
      .query(`
        INSERT INTO dbo.IndustryProjectCompletionRecords
          (IndustryProjectId, Summary, CompletedByEmail, CompletedByType)
        OUTPUT INSERTED.Summary AS summary, INSERTED.CompletedByType AS completedByType,
          INSERTED.CompletedAt AS completedAt
        VALUES (@projectId, @summary, @email, @accountType)
      `);
    await transaction.commit();
    res.json({
      ...result.recordset[0],
      completionRecord: completion.recordset[0]
    });
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to record project completion.");
  }
});

app.put("/api/industry-projects/:id/status", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the project owner can cancel an industry project." });
  }
  const projectId = Number(req.params.id);
  if (!Number.isSafeInteger(projectId) || projectId < 1 || req.body?.status !== "cancelled") {
    return res.status(400).json({ error: "Project cancellation details are invalid." });
  }

  let transaction;
  try {
    transaction = new sql.Transaction(await getPool());
    await transaction.begin();
    const result = await new sql.Request(transaction)
      .input("projectId", sql.Int, projectId)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        UPDATE dbo.CompanyIndustryProjects
        SET Status = N'cancelled', UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.IndustryProjectId AS id, INSERTED.Status AS status
        WHERE IndustryProjectId = @projectId AND LOWER(CompanyEmail) = LOWER(@email)
          AND Status IN (N'open', N'in_progress')
      `);
    if (!result.recordset[0]) {
      await transaction.rollback();
      return res.status(409).json({ error: "This project cannot be cancelled." });
    }
    await new sql.Request(transaction)
      .input("projectId", sql.Int, projectId)
      .query(`
        UPDATE dbo.IndustryProjectInterests
        SET Status = N'declined', UpdatedAt = SYSUTCDATETIME()
        WHERE IndustryProjectId = @projectId AND Status = N'pending'
      `);
    await transaction.commit();
    res.json(result.recordset[0]);
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to cancel the industry project.");
  }
});

app.get("/api/mentors", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view company mentors." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT CompanyMentorId AS id, CompanyName AS companyName,
          MentorName AS mentorName, JobTitle AS jobTitle, ExpertiseJson AS expertiseJson,
          Bio AS bio, IsActive AS isActive, CreatedAt AS createdAt
        FROM dbo.CompanyMentors
        WHERE (@accountType = N'company' AND LOWER(CompanyEmail) = LOWER(@email))
          OR (@accountType = N'college' AND IsActive = 1)
        ORDER BY CompanyName, MentorName
      `);
    res.json(result.recordset.map((mentor) => ({
      ...mentor,
      expertise: JSON.parse(mentor.expertiseJson || "[]")
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load company mentors.");
  }
});

app.post("/api/mentors", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only companies can register industry mentors." });
  }
  const mentorName = typeof req.body?.mentorName === "string" ? req.body.mentorName.trim() : "";
  const jobTitle = typeof req.body?.jobTitle === "string" ? req.body.jobTitle.trim() : "";
  const bio = readOptionalProfileText(req.body?.bio, "Mentor bio", 1000);
  const expertise = readProfileStringList(req.body?.expertise ?? [], "Mentor expertise");
  if (!mentorName || mentorName.length > 150 || !jobTitle || jobTitle.length > 150) {
    return res.status(400).json({ error: "Enter the mentor's name and job title within the allowed lengths." });
  }
  if (bio.error || expertise.error) return res.status(400).json({ error: bio.error || expertise.error });
  if (expertise.value.length === 0) return res.status(400).json({ error: "Add at least one area of mentor expertise." });

  try {
    const pool = await getPool();
    const company = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .query("SELECT TOP (1) CompanyName FROM dbo.Companies WHERE LOWER(Email) = LOWER(@email)");
    if (!company.recordset[0]) return res.status(403).json({ error: "A company profile is required to register mentors." });

    const result = await pool.request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("company", sql.NVarChar(200), company.recordset[0].CompanyName)
      .input("name", sql.NVarChar(150), mentorName)
      .input("title", sql.NVarChar(150), jobTitle)
      .input("expertise", sql.NVarChar(sql.MAX), JSON.stringify(expertise.value))
      .input("bio", sql.NVarChar(1000), bio.value)
      .query(`
        INSERT INTO dbo.CompanyMentors (CompanyEmail, CompanyName, MentorName, JobTitle, ExpertiseJson, Bio)
        OUTPUT INSERTED.CompanyMentorId AS id, INSERTED.CompanyName AS companyName,
          INSERTED.MentorName AS mentorName, INSERTED.JobTitle AS jobTitle,
          INSERTED.ExpertiseJson AS expertiseJson, INSERTED.Bio AS bio,
          INSERTED.IsActive AS isActive, INSERTED.CreatedAt AS createdAt
        VALUES (@email, @company, @name, @title, @expertise, @bio)
      `);
    const mentor = result.recordset[0];
    res.status(201).json({ ...mentor, expertise: JSON.parse(mentor.expertiseJson) });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "This mentor is already registered for your company." });
    }
    sendServerError(res, error, "Unable to register the industry mentor.");
  }
});

app.put("/api/mentors/:id/status", requireAuth, async (req, res) => {
  if (req.account.accountType !== "company") {
    return res.status(403).json({ error: "Only the company can update its mentor listings." });
  }
  const mentorId = Number(req.params.id);
  const isActive = req.body?.isActive;
  if (!Number.isSafeInteger(mentorId) || mentorId < 1 || typeof isActive !== "boolean") {
    return res.status(400).json({ error: "Mentor status details are invalid." });
  }
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, mentorId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("active", sql.Bit, isActive)
      .query(`
        UPDATE dbo.CompanyMentors
        SET IsActive = @active, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.CompanyMentorId AS id, INSERTED.IsActive AS isActive
        WHERE CompanyMentorId = @id AND LOWER(CompanyEmail) = LOWER(@email)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Mentor listing not found." });
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update mentor listing.");
  }
});

app.get("/api/mentorship-requests", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view mentorship requests." });
  }
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT r.MentorshipRequestId AS id, r.CompanyMentorId AS mentorId,
          r.StudentPassportId AS studentPassportId, p.StudentName AS studentName,
          p.ProgramName AS programName, r.CollegeName AS collegeName,
          m.CompanyName AS companyName, m.MentorName AS mentorName,
          m.JobTitle AS mentorJobTitle, r.RequestMessage AS message,
          r.RequestStatus AS status, r.CreatedAt AS createdAt
        FROM dbo.MentorshipRequests r
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = r.StudentPassportId
        WHERE (@accountType = N'college' AND LOWER(r.CollegeEmail) = LOWER(@email))
          OR (@accountType = N'company' AND LOWER(m.CompanyEmail) = LOWER(@email))
        ORDER BY r.CreatedAt DESC
      `);
    res.json(result.recordset.map((request) => ({
      ...request,
      studentName: ANONYMOUS_STUDENT_LABEL
    })));
  } catch (error) {
    sendServerError(res, error, "Unable to load mentorship requests.");
  }
});

app.post("/api/mentors/:id/requests", requireAuth, async (req, res) => {
  if (req.account.accountType !== "college") {
    return res.status(403).json({ error: "Only colleges can request industry mentors." });
  }
  const mentorId = Number(req.params.id);
  const studentPassportId = Number(req.body?.studentPassportId);
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!Number.isSafeInteger(mentorId) || mentorId < 1 ||
      !Number.isSafeInteger(studentPassportId) || studentPassportId < 1 ||
      message.length > 1500) {
    return res.status(400).json({ error: "Mentorship request details are invalid." });
  }
  try {
    const result = await (await getPool()).request()
      .input("mentorId", sql.Int, mentorId)
      .input("studentId", sql.Int, studentPassportId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("message", sql.NVarChar(1500), message || null)
      .query(`
        INSERT INTO dbo.MentorshipRequests
          (CompanyMentorId, StudentPassportId, CollegeEmail, CollegeName, RequestMessage)
        OUTPUT INSERTED.MentorshipRequestId AS id, INSERTED.CompanyMentorId AS mentorId,
          INSERTED.StudentPassportId AS studentPassportId, INSERTED.CollegeName AS collegeName,
          INSERTED.RequestMessage AS message,
          INSERTED.RequestStatus AS status, INSERTED.CreatedAt AS createdAt
        SELECT m.CompanyMentorId, p.StudentPassportId, c.Email, c.CollegeName, @message
        FROM dbo.CompanyMentors m
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = @studentId
        INNER JOIN dbo.Colleges c ON LOWER(c.Email) = LOWER(@email)
        WHERE m.CompanyMentorId = @mentorId
          AND m.IsActive = 1
          AND LOWER(p.CollegeEmail) = LOWER(@email)
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Mentor or student passport not found." });
    const requestContext = await (await getPool()).request()
      .input("requestId", sql.Int, result.recordset[0].id)
      .query(`
        SELECT p.StudentName AS studentName, p.ProgramName AS programName,
          m.CompanyName AS companyName, m.MentorName AS mentorName,
          m.JobTitle AS mentorJobTitle
        FROM dbo.MentorshipRequests r
        INNER JOIN dbo.StudentPassports p ON p.StudentPassportId = r.StudentPassportId
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        WHERE r.MentorshipRequestId = @requestId
      `);
    res.status(201).json({
      ...result.recordset[0],
      ...requestContext.recordset[0],
      studentName: ANONYMOUS_STUDENT_LABEL
    });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: "A mentorship request already exists for this student and mentor." });
    }
    sendServerError(res, error, "Unable to send the mentorship request.");
  }
});

app.put("/api/mentorship-requests/:id/status", requireAuth, async (req, res) => {
  const requestId = Number(req.params.id);
  const status = req.body?.status;
  const companyDecision = req.account.accountType === "company" && ["accepted", "rejected"].includes(status);
  const collegeDecision = req.account.accountType === "college" && ["cancelled", "completed"].includes(status);
  if (!Number.isSafeInteger(requestId) || requestId < 1 || (!companyDecision && !collegeDecision)) {
    return res.status(400).json({ error: "Mentorship request status is invalid." });
  }
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, requestId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("status", sql.NVarChar(20), status)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        UPDATE r
        SET RequestStatus = @status, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.MentorshipRequestId AS id, INSERTED.RequestStatus AS status
        FROM dbo.MentorshipRequests r
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        WHERE r.MentorshipRequestId = @id
          AND ((@accountType = N'company' AND LOWER(m.CompanyEmail) = LOWER(@email)
              AND r.RequestStatus = N'pending' AND @status IN (N'accepted', N'rejected'))
            OR (@accountType = N'college' AND LOWER(r.CollegeEmail) = LOWER(@email)
              AND r.RequestStatus IN (N'pending', N'accepted')
              AND (@status = N'cancelled' OR (
                @status = N'completed' AND EXISTS (
                  SELECT 1 FROM dbo.MentorshipSessions s
                  WHERE s.MentorshipRequestId = r.MentorshipRequestId
                    AND DATEADD(MINUTE, s.DurationMinutes, s.StartsAt) <= SYSUTCDATETIME()
                )
              )))
          )
      `);
    if (!result.recordset[0]) {
      return res.status(409).json({ error: "This request cannot be updated by your account in its current state." });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to update the mentorship request.");
  }
});

app.get("/api/mentorship-requests/:id/sessions", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot view mentorship sessions." });
  }
  const requestId = Number(req.params.id);
  if (!Number.isSafeInteger(requestId) || requestId < 1) {
    return res.status(400).json({ error: "Mentorship request ID is invalid." });
  }
  try {
    const pool = await getPool();
    const authorized = await pool.request()
      .input("id", sql.Int, requestId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .query(`
        SELECT TOP (1) r.MentorshipRequestId
        FROM dbo.MentorshipRequests r
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        WHERE r.MentorshipRequestId = @id AND r.RequestStatus = N'accepted'
          AND ((@accountType = N'college' AND LOWER(r.CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(m.CompanyEmail) = LOWER(@email)))
      `);
    if (!authorized.recordset[0]) return res.status(404).json({ error: "Accepted mentorship request not found." });

    const sessions = await pool.request()
      .input("id", sql.Int, requestId)
      .query(`
        SELECT MentorshipSessionId AS id, Title AS title, StartsAt AS startsAt,
          DurationMinutes AS durationMinutes, Location AS location, MeetingUrl AS meetingUrl,
          ScheduledByType AS scheduledByType, CollegeFeedback AS collegeFeedback,
          CompanyFeedback AS companyFeedback, CreatedAt AS createdAt,
          CASE WHEN DATEADD(MINUTE, DurationMinutes, StartsAt) <= SYSUTCDATETIME()
            THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS sessionEnded
        FROM dbo.MentorshipSessions
        WHERE MentorshipRequestId = @id
        ORDER BY StartsAt
      `);
    res.json(sessions.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load mentorship sessions.");
  }
});

app.post("/api/mentorship-requests/:id/sessions", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot schedule mentorship sessions." });
  }
  const requestId = Number(req.params.id);
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const startsAt = new Date(req.body?.startsAt);
  const durationMinutes = Number(req.body?.durationMinutes);
  const location = typeof req.body?.location === "string" ? req.body.location.trim() : "";
  const meetingUrl = typeof req.body?.meetingUrl === "string" ? req.body.meetingUrl.trim() : "";
  if (!Number.isSafeInteger(requestId) || requestId < 1 ||
      !title || title.length > 200 ||
      Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= Date.now() ||
      !Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240 ||
      location.length > 500 || meetingUrl.length > 1000 || (!location && !meetingUrl)) {
    return res.status(400).json({ error: "Enter a valid future session time, title, duration, and venue or meeting link." });
  }
  if (meetingUrl) {
    try {
      if (new URL(meetingUrl).protocol !== "https:") throw new Error("invalid protocol");
    } catch {
      return res.status(400).json({ error: "Online mentoring links must use HTTPS." });
    }
  }

  try {
    const result = await (await getPool()).request()
      .input("requestId", sql.Int, requestId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("title", sql.NVarChar(200), title)
      .input("startsAt", sql.DateTime2, startsAt)
      .input("duration", sql.SmallInt, durationMinutes)
      .input("location", sql.NVarChar(500), location || null)
      .input("meetingUrl", sql.NVarChar(1000), meetingUrl || null)
      .query(`
        INSERT INTO dbo.MentorshipSessions
          (MentorshipRequestId, Title, StartsAt, DurationMinutes, Location, MeetingUrl,
           ScheduledByEmail, ScheduledByType)
        OUTPUT INSERTED.MentorshipSessionId AS id, INSERTED.Title AS title,
          INSERTED.StartsAt AS startsAt, INSERTED.DurationMinutes AS durationMinutes,
          INSERTED.Location AS location, INSERTED.MeetingUrl AS meetingUrl,
          INSERTED.ScheduledByType AS scheduledByType,
          INSERTED.CollegeFeedback AS collegeFeedback, INSERTED.CompanyFeedback AS companyFeedback,
          CAST(0 AS BIT) AS sessionEnded
        SELECT r.MentorshipRequestId, @title, @startsAt, @duration, @location, @meetingUrl,
          @email, @accountType
        FROM dbo.MentorshipRequests r
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        WHERE r.MentorshipRequestId = @requestId
          AND r.RequestStatus = N'accepted'
          AND ((@accountType = N'college' AND LOWER(r.CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(m.CompanyEmail) = LOWER(@email)))
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "Accepted mentorship request not found." });
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to schedule the mentorship session.");
  }
});

app.put("/api/mentorship-sessions/:id/feedback", requireAuth, async (req, res) => {
  if (!["college", "company"].includes(req.account.accountType)) {
    return res.status(403).json({ error: "This account cannot submit mentorship feedback." });
  }
  const sessionId = Number(req.params.id);
  const feedback = typeof req.body?.feedback === "string" ? req.body.feedback.trim() : "";
  if (!Number.isSafeInteger(sessionId) || sessionId < 1 || !feedback || feedback.length > 1000) {
    return res.status(400).json({ error: "Enter feedback within the 1000-character limit." });
  }
  try {
    const result = await (await getPool()).request()
      .input("id", sql.Int, sessionId)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("accountType", sql.NVarChar(20), req.account.accountType)
      .input("feedback", sql.NVarChar(1000), feedback)
      .query(`
        UPDATE s
        SET CollegeFeedback = CASE WHEN @accountType = N'college' THEN @feedback ELSE CollegeFeedback END,
          CompanyFeedback = CASE WHEN @accountType = N'company' THEN @feedback ELSE CompanyFeedback END,
          UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.MentorshipSessionId AS id, INSERTED.Title AS title,
          INSERTED.CollegeFeedback AS collegeFeedback, INSERTED.CompanyFeedback AS companyFeedback,
          CAST(1 AS BIT) AS sessionEnded
        FROM dbo.MentorshipSessions s
        INNER JOIN dbo.MentorshipRequests r ON r.MentorshipRequestId = s.MentorshipRequestId
        INNER JOIN dbo.CompanyMentors m ON m.CompanyMentorId = r.CompanyMentorId
        WHERE s.MentorshipSessionId = @id
          AND DATEADD(MINUTE, s.DurationMinutes, s.StartsAt) <= SYSUTCDATETIME()
          AND ((@accountType = N'college' AND LOWER(r.CollegeEmail) = LOWER(@email))
            OR (@accountType = N'company' AND LOWER(m.CompanyEmail) = LOWER(@email)))
      `);
    if (!result.recordset[0]) {
      return res.status(409).json({ error: "Feedback is available to session participants after the meeting ends." });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    sendServerError(res, error, "Unable to save mentorship feedback.");
  }
});

app.get("/api/data/:resource", (req, res, next) => {
  if (req.params.resource === "opportunities") return next();
  return requireAdmin(req, res, next);
}, async (req, res) => {
  const { resource } = req.params;
  const table = getDataTable(resource);
  if (!table) return res.status(404).json({ error: "Unknown data resource." });
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT * FROM dbo.${table} ORDER BY 1 DESC`);
    if (resource === "opportunities") return res.json(result.recordset.map(fromOpportunityRow));
    if (resource === "driveRequests" || resource === "verificationRequests" ||
        resource === "opportunityReports" || resource === "organizationReports") {
      return res.json(result.recordset.map((row) => fromGenericRow(resource, row)));
    }
    res.json(result.recordset);
  } catch (error) {
    sendServerError(res, error, "Unable to load application data.");
  }
});

app.put("/api/data/:resource", requireAuth, async (req, res) => {
  const { resource } = req.params;
  const table = getDataTable(resource);
  if (!table || !Array.isArray(req.body)) {
    return res.status(400).json({ error: "A valid data collection is required." });
  }
  if (resource === "savedOpportunities" || resource === "notificationPreferences") {
    return res.status(400).json({ error: "Use the dedicated endpoint for this resource." });
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  try {
    await transaction.begin();
    await new sql.Request(transaction)
      .input("resource", sql.NVarChar(100), `campusxcompany:data:${resource}`)
      .query(`EXEC sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000`);
    let incoming = req.body;
    if (req.account.role !== "admin") {
      const existingResult = await new sql.Request(transaction).query(`SELECT * FROM dbo.${table}`);
      const existingRows = existingResult.recordset;
      const existingIds = new Set(existingRows.map((row) => String(row.ExternalId)));
      if (resource === "opportunities") {
        const accountResult = await new sql.Request(transaction)
          .input("email", sql.NVarChar(320), req.account.email)
          .query("SELECT TOP 1 AccountType, OrganizationName FROM dbo.Signups WHERE LOWER(Email) = LOWER(@email) AND AccountStatus = N'active'");
        const account = accountResult.recordset[0];
        const companyName = account?.AccountType === "company" ? account.OrganizationName : "";
        const byId = new Map(existingRows.map((row) => [String(row.ExternalId), row]));
        const updatedByOwner = new Map();
        const newByOwner = [];
        if (companyName) {
          for (const item of req.body) {
            if (!item || String(item.company || "").toLowerCase() !== String(companyName).toLowerCase()) continue;
            const stored = byId.get(String(item.id));
            if (stored && String(stored.CompanyName).toLowerCase() === String(companyName).toLowerCase()) {
              const current = fromOpportunityRow(stored);
              const requestedStatus = ["closed", "pending"].includes(item.status) ? item.status : current.status;
              updatedByOwner.set(String(item.id), {
                ...item,
                verified: requestedStatus === "verified" && current.verified,
                status: requestedStatus
              });
            } else if (!existingIds.has(String(item.id))) {
              newByOwner.push({ ...item, verified: false, status: "pending" });
            }
          }
        }
        incoming = existingRows.map((row) => updatedByOwner.get(String(row.ExternalId)) || fromOpportunityRow(row));
        incoming.push(...newByOwner);
      } else {
        // Submission collections are append-only for regular accounts; only admins
        // can change review state or remove an existing submission.
        const additions = req.body.filter((item) => item && !existingIds.has(String(item.id)));
        if (resource === "driveRequests") additions.forEach((item) => { item.adminStatus = "pending"; });
        if (resource === "verificationRequests") additions.forEach((item) => { item.status = "pending"; });
        if (["opportunityReports", "organizationReports"].includes(resource)) {
          additions.forEach((item) => { item.status = "pending"; item.reviewedAt = null; });
        }
        const canonicalExisting = existingRows.map((row) => fromGenericRow(resource, row));
        incoming = [...canonicalExisting, ...additions];
      }
    }
    const rows = incoming.map((item) => toGenericRow(resource, item)).filter(Boolean);
    await new sql.Request(transaction).query(`DELETE FROM dbo.${table}`);
    for (const row of rows) {
      const request = new sql.Request(transaction);
      if (resource === "opportunities") {
        await request.input("externalId", sql.NVarChar(100), row.externalId)
          .input("type", sql.NVarChar(20), row.opportunityType)
          .input("title", sql.NVarChar(200), row.title)
          .input("company", sql.NVarChar(200), row.companyName)
          .input("location", sql.NVarChar(200), row.location)
          .input("mode", sql.NVarChar(50), row.workMode)
          .input("openings", sql.Int, row.openings)
          .input("salary", sql.NVarChar(100), row.salary)
          .input("duration", sql.NVarChar(100), row.duration)
          .input("description", sql.NVarChar(sql.MAX), row.description)
          .input("eligibility", sql.NVarChar(sql.MAX), row.eligibility)
          .input("skills", sql.NVarChar(sql.MAX), row.skillsJson)
          .input("expiry", sql.Date, row.expiryDate)
          .input("status", sql.NVarChar(30), row.status)
          .input("verified", sql.Bit, row.isVerified)
          .query(`
            INSERT INTO dbo.Opportunities
              (ExternalId, OpportunityType, Title, CompanyName, Location, WorkMode, Openings, Salary,
               Duration, Description, Eligibility, SkillsJson, ExpiryDate, Status, IsVerified)
            VALUES (@externalId, @type, @title, @company, @location, @mode, @openings, @salary,
               @duration, @description, @eligibility, @skills, @expiry, @status, @verified)
          `);
      } else if (resource === "driveRequests") {
        await request.input("externalId", sql.NVarChar(100), row.externalId)
          .input("company", sql.NVarChar(200), row.companyName)
          .input("college", sql.NVarChar(200), row.collegeName)
          .input("date", sql.Date, row.driveDate)
          .input("students", sql.Int, row.expectedStudents)
          .input("message", sql.NVarChar(2000), row.message)
          .input("adminStatus", sql.NVarChar(30), row.adminStatus)
          .input("status", sql.NVarChar(30), row.requestStatus)
          .query(`
            INSERT INTO dbo.DriveRequests
              (ExternalId, CompanyName, CollegeName, DriveDate, ExpectedStudents, Message, AdminStatus, RequestStatus)
            VALUES (@externalId, @company, @college, @date, @students, @message, @adminStatus, @status)
          `);
      } else if (resource === "verificationRequests") {
        await request.input("externalId", sql.NVarChar(100), row.externalId)
          .input("accountType", sql.NVarChar(20), row.accountType)
          .input("organization", sql.NVarChar(200), row.organizationName)
          .input("email", sql.NVarChar(320), row.contactEmail)
          .input("location", sql.NVarChar(200), row.location)
          .input("registration", sql.NVarChar(100), row.registrationNumber)
          .input("website", sql.NVarChar(500), row.website)
          .input("note", sql.NVarChar(2000), row.note)
          .input("status", sql.NVarChar(30), row.status)
          .input("submittedAt", sql.DateTime2, row.submittedAt)
          .input("documents", sql.NVarChar(sql.MAX), row.documentsJson)
          .query(`
            INSERT INTO dbo.VerificationRequests
              (ExternalId, AccountType, OrganizationName, ContactEmail, Location, RegistrationNumber,
               Website, Note, Status, SubmittedAt, DocumentsJson)
            VALUES (@externalId, @accountType, @organization, @email, @location, @registration,
               @website, @note, @status, @submittedAt, @documents)
          `);
      } else {
        const isOpportunity = resource === "opportunityReports";
        await request.input("externalId", sql.NVarChar(100), row.externalId)
          .input("accountType", sql.NVarChar(20), row.accountType || null)
          .input("organization", sql.NVarChar(200), row.organizationName || null)
          .input("opportunityId", sql.Int, row.opportunityId || null)
          .input("title", sql.NVarChar(200), row.opportunityTitle || null)
          .input("company", sql.NVarChar(200), row.companyName || null)
          .input("type", sql.NVarChar(20), row.opportunityType || null)
          .input("reportedBy", sql.NVarChar(200), row.reportedBy)
          .input("reporterEmail", sql.NVarChar(320), row.reporterEmail)
          .input("reason", sql.NVarChar(100), row.reason)
          .input("details", sql.NVarChar(2000), row.details)
          .input("status", sql.NVarChar(30), row.status)
          .input("reportedAt", sql.DateTime2, row.reportedAt)
          .query(isOpportunity
            ? `INSERT INTO dbo.OpportunityReports
                (ExternalId, OpportunityId, OpportunityTitle, CompanyName, OpportunityType, ReportedBy,
                 ReporterEmail, Reason, Details, Status, ReportedAt)
               VALUES (@externalId, @opportunityId, @title, @company, @type, @reportedBy,
                 @reporterEmail, @reason, @details, @status, @reportedAt)`
            : `INSERT INTO dbo.OrganizationReports
                (ExternalId, AccountType, OrganizationName, ReportedBy, ReporterEmail, Reason, Details, Status, ReportedAt)
               VALUES (@externalId, @accountType, @organization, @reportedBy, @reporterEmail,
                 @reason, @details, @status, @reportedAt)`);
      }
    }
    await transaction.commit();
    res.json({ ok: true, count: rows.length });
  } catch (error) {
    await transaction.rollback().catch(() => {});
    sendServerError(res, error, "Unable to save application data.");
  }
});

app.put("/api/data/saved-opportunities/:email", async (req, res) => {
  if (!Array.isArray(req.body)) return res.status(400).json({ error: "Saved opportunity IDs are required." });
  try {
    const pool = await getPool();
    const email = decodeURIComponent(req.params.email).toLowerCase();
    await pool.request().input("email", sql.NVarChar(320), email)
      .query("DELETE FROM dbo.SavedOpportunities WHERE CollegeEmail = @email");
    for (const opportunityId of req.body) {
      await pool.request().input("email", sql.NVarChar(320), email)
        .input("opportunityId", sql.Int, Number(opportunityId))
        .query("INSERT INTO dbo.SavedOpportunities (CollegeEmail, OpportunityId) VALUES (@email, @opportunityId)");
    }
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, "Unable to save bookmarked opportunities.");
  }
});

app.get("/api/data/saved-opportunities/:email", async (req, res) => {
  try {
    const result = await (await getPool()).request()
      .input("email", sql.NVarChar(320), decodeURIComponent(req.params.email).toLowerCase())
      .query("SELECT OpportunityId FROM dbo.SavedOpportunities WHERE CollegeEmail = @email");
    res.json(result.recordset.map((row) => String(row.OpportunityId)));
  } catch (error) {
    sendServerError(res, error, "Unable to load bookmarked opportunities.");
  }
});

app.get("/api/data/notifications/:scope", requireAuth, async (req, res) => {
  const { scope } = req.params;
  if (!["college", "company"].includes(scope) || scope !== req.account.accountType) {
    return res.status(403).json({ error: "You cannot view these notification preferences." });
  }

  try {
    const result = await (await getPool()).request()
      .input("scope", sql.NVarChar(30), scope)
      .input("email", sql.NVarChar(320), req.account.email)
      .query(`
        SELECT TOP (1) ReadNotificationIdsJson AS readIds,
          DismissedNotificationIdsJson AS dismissedIds
        FROM dbo.NotificationPreferences
        WHERE AccountScope = @scope AND AccountEmail = @email
      `);
    const preferences = result.recordset[0];
    if (!preferences) return res.json({ readIds: [], dismissedIds: [] });

    const readIds = JSON.parse(preferences.readIds);
    const dismissedIds = JSON.parse(preferences.dismissedIds);
    if (!Array.isArray(readIds) || !Array.isArray(dismissedIds) ||
        [...readIds, ...dismissedIds].some((id) => typeof id !== "string")) {
      throw new Error("Stored notification preferences are invalid.");
    }
    res.json({ readIds, dismissedIds });
  } catch (error) {
    sendServerError(res, error, "Unable to load notification preferences.");
  }
});

app.put("/api/data/notifications/:scope", requireAuth, async (req, res) => {
  const { scope } = req.params;
  const { readIds, dismissedIds } = req.body || {};
  const validIds = (ids) =>
    Array.isArray(ids) &&
    ids.length <= 500 &&
    ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 256);
  if (!["college", "company"].includes(scope) || scope !== req.account.accountType) {
    return res.status(403).json({ error: "You cannot update these notification preferences." });
  }
  if (!validIds(readIds) || !validIds(dismissedIds)) {
    return res.status(400).json({ error: "Notification preference IDs must be lists of up to 500 valid IDs." });
  }

  try {
    await (await getPool()).request()
      .input("scope", sql.NVarChar(30), scope)
      .input("email", sql.NVarChar(320), req.account.email)
      .input("readIds", sql.NVarChar(sql.MAX), JSON.stringify(readIds))
      .input("dismissedIds", sql.NVarChar(sql.MAX), JSON.stringify(dismissedIds))
      .query(`
        MERGE dbo.NotificationPreferences AS target
        USING (SELECT @scope AS AccountScope, @email AS AccountEmail) AS source
        ON target.AccountScope = source.AccountScope
          AND ISNULL(target.AccountEmail, N'') = ISNULL(source.AccountEmail, N'')
        WHEN MATCHED THEN UPDATE SET ReadNotificationIdsJson = @readIds,
          DismissedNotificationIdsJson = @dismissedIds, UpdatedAt = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN INSERT
          (AccountScope, AccountEmail, ReadNotificationIdsJson, DismissedNotificationIdsJson)
          VALUES (@scope, @email, @readIds, @dismissedIds);
      `);
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, "Unable to save notification preferences.");
  }
});

initializeDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`API running on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Unable to initialize the database schema.", error);
    process.exitCode = 1;
  });
