export const studentRosterCsvTemplate = [
  "studentName,studentNumber,programName,graduationYear,cgpa,resumeUrl,placementStatus,technicalSkills,softSkills,bio",
  "Example Student,STU001,B.Tech Computer Science,2027,8.5,https://example.com/resume.pdf,not_placed,\"Python, SQL\",\"Communication, teamwork\","
].join("\r\n");

const rosterCsvColumns = new Map([
  ["studentname", "studentName"],
  ["studentnumber", "studentNumber"],
  ["studentid", "studentNumber"],
  ["programname", "programName"],
  ["graduationyear", "graduationYear"],
  ["cgpa", "cgpa"],
  ["resumeurl", "resumeUrl"],
  ["placementstatus", "placementStatus"],
  ["technicalskills", "technicalSkills"],
  ["softskills", "softSkills"],
  ["bio", "bio"]
]);

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let insideQuotes = false;
  let afterQuotedCell = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (insideQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
        afterQuotedCell = true;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      insideQuotes = true;
      afterQuotedCell = false;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
      afterQuotedCell = false;
    } else if (character === "\n" || character === "\r") {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      afterQuotedCell = false;
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else if (afterQuotedCell && /\s/.test(character)) {
      continue;
    } else if (afterQuotedCell || character === '"') {
      throw new Error("The CSV has unexpected text around a quoted field.");
    } else {
      cell += character;
    }
  }

  if (insideQuotes) throw new Error("The CSV file has an unclosed quoted field.");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

export function parseStudentRosterCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("The CSV needs a header row and at least one student.");

  const headers = rows[0].map((header) => {
    const key = header.trim().toLowerCase().replace(/[\s_-]+/g, "");
    const field = rosterCsvColumns.get(key);
    if (!field) throw new Error(`Unknown CSV column: ${header || "(blank)"}. Download the template for supported columns.`);
    return field;
  });
  if (new Set(headers).size !== headers.length) throw new Error("The CSV contains duplicate columns.");
  for (const requiredField of ["studentName", "programName", "graduationYear"]) {
    if (!headers.includes(requiredField)) {
      throw new Error(`The CSV is missing the required ${requiredField} column.`);
    }
  }
  if (rows.length - 1 > 100) throw new Error("Import no more than 100 students at a time.");

  return rows.slice(1).map((cells, index) => {
    if (cells.length !== headers.length) {
      throw new Error(`CSV row ${index + 2} has ${cells.length} columns; expected ${headers.length}.`);
    }
    const record = Object.fromEntries(headers.map((header, column) => [header, cells[column].trim()]));
    const splitSkills = (value) => (value || "").split(",").map((skill) => skill.trim()).filter(Boolean);
    return {
      studentName: record.studentName,
      studentNumber: record.studentNumber || "",
      programName: record.programName,
      graduationYear: Number(record.graduationYear),
      cgpa: record.cgpa || null,
      resumeUrl: record.resumeUrl || "",
      placementStatus: record.placementStatus || "not_placed",
      technicalSkills: splitSkills(record.technicalSkills),
      softSkills: splitSkills(record.softSkills),
      bio: record.bio || "",
      projects: [],
      isPublic: false
    };
  });
}
