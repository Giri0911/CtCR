import assert from "node:assert/strict";
import test from "node:test";
import {
  parseStudentRosterCsv,
  studentRosterCsvTemplate
} from "../src/Data/studentRosterCsv.js";

test("parses the downloadable template and quoted comma-separated skills", () => {
  const [student] = parseStudentRosterCsv(studentRosterCsvTemplate);

  assert.equal(student.studentName, "Example Student");
  assert.equal(student.studentNumber, "STU001");
  assert.equal(student.cgpa, "8.5");
  assert.deepEqual(student.technicalSkills, ["Python", "SQL"]);
  assert.deepEqual(student.softSkills, ["Communication", "teamwork"]);
  assert.equal(student.isPublic, false);
});

test("accepts escaped quotes and commas inside quoted fields", () => {
  const [student] = parseStudentRosterCsv(
    'studentName,programName,graduationYear,bio\r\n"Taylor, ""TJ"" Lee",Computer Science,2027,"Built a ""great"" app"'
  );

  assert.equal(student.studentName, 'Taylor, "TJ" Lee');
  assert.equal(student.bio, 'Built a "great" app');
});

test("rejects malformed, unsupported, or incomplete CSV data", () => {
  assert.throws(
    () => parseStudentRosterCsv("studentName,programName,graduationYear\nTaylor,CS"),
    /columns/
  );
  assert.throws(
    () => parseStudentRosterCsv("studentName,programName,graduationYear,badColumn\nTaylor,CS,2027,x"),
    /Unknown CSV column/
  );
  assert.throws(
    () => parseStudentRosterCsv('studentName,programName,graduationYear\n"Taylor,CS,2027'),
    /unclosed quoted field/
  );
});
