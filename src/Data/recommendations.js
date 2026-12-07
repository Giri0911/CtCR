const disciplineSignals = [
  {
    aliases: [
      "computer science",
      "computer engineering",
      "software engineering",
      "information technology",
      "information systems",
      "computer applications",
      "it",
      "bca",
      "mca"
    ],
    signals: [
      "computer",
      "software",
      "developer",
      "development",
      "programming",
      "web",
      "frontend",
      "front end",
      "backend",
      "back end",
      "cloud",
      "technology"
    ]
  },
  {
    aliases: [
      "data science",
      "data analytics",
      "analytics",
      "statistics",
      "artificial intelligence",
      "machine learning",
      "ai"
    ],
    signals: [
      "data",
      "analytics",
      "analyst",
      "statistics",
      "artificial intelligence",
      "machine learning",
      "python",
      "ai"
    ]
  },
  {
    aliases: ["electrical", "electronics", "energy", "power engineering"],
    signals: ["electrical", "electronics", "energy", "power", "renewable", "embedded", "control"]
  },
  {
    aliases: ["mechanical", "manufacturing", "industrial engineering", "automotive"],
    signals: ["mechanical", "manufacturing", "industrial", "automotive", "production", "supply chain"]
  },
  {
    aliases: ["civil engineering", "construction", "architecture"],
    signals: ["civil", "construction", "infrastructure", "architecture", "structural"]
  },
  {
    aliases: ["business", "commerce", "finance", "accounting", "marketing", "bba", "mba"],
    signals: ["business", "commerce", "finance", "accounting", "sales", "marketing", "operations", "analyst"]
  },
  {
    aliases: ["design", "user experience", "ux", "ui", "multimedia"],
    signals: ["design", "user experience", "ux", "ui", "product", "frontend", "creative"]
  },
  {
    aliases: ["healthcare", "medicine", "nursing", "biomedical", "pharmacy"],
    signals: ["healthcare", "medical", "nursing", "biomedical", "pharmacy", "clinical"]
  },
  {
    aliases: ["agriculture", "agricultural", "food science"],
    signals: ["agriculture", "agricultural", "food", "farming", "sustainability"]
  },
  {
    aliases: ["human resources", "hr", "psychology"],
    signals: ["human resources", "recruitment", "people", "talent", "psychology"]
  }
];

const genericProgramWords = new Set([
  "b",
  "btech",
  "mtech",
  "degree",
  "course",
  "program",
  "programs",
  "engineering",
  "science",
  "studies",
  "undergraduate",
  "postgraduate",
  "diploma",
  "certificate",
  "other"
]);

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function containsPhrase(text, phrase) {
  const normalizedPhrase = normalizeText(phrase);
  return normalizedPhrase.length > 0 && ` ${text} `.includes(` ${normalizedPhrase} `);
}

function getProgramSignals(programName) {
  const normalizedProgram = normalizeText(programName);
  const signals = new Set(
    normalizedProgram
      .split(" ")
      .filter((word) => word.length >= 4 && !genericProgramWords.has(word))
  );

  disciplineSignals.forEach((discipline) => {
    if (discipline.aliases.some((alias) => containsPhrase(normalizedProgram, alias))) {
      discipline.signals.forEach((signal) => signals.add(signal));
    }
  });

  return signals;
}

export function getCollegeProgramNames(profile) {
  const listedPrograms = Array.isArray(profile?.programEnrollments)
    ? profile.programEnrollments
      .map((program) => typeof program?.programName === "string" ? program.programName.trim() : "")
      .filter(Boolean)
    : [];
  const writtenPrograms = typeof profile?.academicPrograms === "string"
    ? profile.academicPrograms.split(/[,;\n|]/).map((program) => program.trim()).filter(Boolean)
    : [];
  const uniquePrograms = new Map();

  [...listedPrograms, ...writtenPrograms].forEach((program) => {
    const normalized = normalizeText(program);
    if (normalized && !uniquePrograms.has(normalized)) uniquePrograms.set(normalized, program);
  });

  return [...uniquePrograms.values()];
}

function getOpportunityText(opportunity) {
  return normalizeText([
    opportunity?.title,
    opportunity?.company,
    opportunity?.industry,
    opportunity?.location,
    opportunity?.description,
    opportunity?.eligibility,
    opportunity?.department,
    opportunity?.requiredDepartment,
    Array.isArray(opportunity?.skills) ? opportunity.skills.join(" ") : opportunity?.skills
  ].filter(Boolean).join(" "));
}

function matchProgramToOpportunity(programName, opportunityText) {
  const normalizedProgram = normalizeText(programName);
  if (!normalizedProgram || !opportunityText) return { score: 0, signals: [] };
  if (containsPhrase(opportunityText, normalizedProgram)) {
    return { score: 100, signals: [programName] };
  }

  const signals = getProgramSignals(programName);
  const matchedSignals = [...signals].filter((signal) => containsPhrase(opportunityText, signal));
  if (matchedSignals.length === 0) return { score: 0, signals: [] };

  const score = Math.min(85, 25 + matchedSignals.length * 15);
  return { score, signals: matchedSignals.slice(0, 4) };
}

export function matchOpportunityToCollege(opportunity, profile) {
  const programNames = getCollegeProgramNames(profile);
  const opportunityText = getOpportunityText(opportunity);
  const matches = programNames
    .map((programName) => ({
      programName,
      ...matchProgramToOpportunity(programName, opportunityText)
    }))
    .filter((match) => match.score > 0)
    .sort((first, second) => second.score - first.score);

  if (matches.length === 0) {
    return { score: 0, matchedProgram: "", signals: [] };
  }
  return {
    score: matches[0].score,
    matchedProgram: matches[0].programName,
    signals: matches[0].signals
  };
}

export function matchCompanyToCollege(company, opportunities, profile) {
  const companyOpportunities = opportunities
    .filter((opportunity) => opportunity.company === company.name)
    .map((opportunity) => ({
      opportunity,
      match: matchOpportunityToCollege(opportunity, profile)
    }))
    .sort((first, second) => second.match.score - first.match.score);
  const bestOpportunity = companyOpportunities[0];
  const industryMatch = matchOpportunityToCollege({
    company: company.name,
    industry: company.industry,
    title: company.industry,
    description: company.description,
    skills: company.hiringDepartments
  }, profile);

  if (bestOpportunity?.match.score >= industryMatch.score && bestOpportunity.match.score > 0) {
    return {
      ...bestOpportunity.match,
      reason: `Relevant role: ${bestOpportunity.opportunity.title}`
    };
  }
  if (industryMatch.score > 0) {
    return {
      ...industryMatch,
      reason: `Industry fit: ${company.industry}`
    };
  }
  return { score: 0, matchedProgram: "", signals: [], reason: "" };
}
