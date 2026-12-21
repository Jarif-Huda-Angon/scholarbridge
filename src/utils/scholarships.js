export const SCHOLARSHIP_STATUSES = [
  'Saved',
  'Planning to Apply',
  'Preparing Documents',
  'Application Submitted',
  'Accepted',
  'Rejected',
];

export const LEGACY_SCHOLARSHIP_STATUS_MAP = {
  Discovery: 'Saved',
  Drafting: 'Preparing Documents',
  Applied: 'Application Submitted',
  Won: 'Accepted',
  'Deadline Passed': 'Deadline Passed',
};

export const DEGREE_LEVEL_OPTIONS = [
  "Bachelor's",
  "Master's",
  'MSc',
  'PhD',
];

export const CURRENT_DEGREE_LEVEL_OPTIONS = [
  'B.Sc',
  'M.Tech',
  'M.Sc',
];

export const DEFAULT_PREFERRED_DESTINATIONS = 'United States, Germany, Other European Countries';

export const FUNDING_TYPE_OPTIONS = [
  'Fully Funded',
  'Tuition Waiver + Stipend',
  'Tuition Waiver',
  'Partial Funding',
  'Research Grant',
];

export const ENGLISH_TEST_OPTIONS = [
  'Not Taken Yet',
  'IELTS',
  'TOEFL iBT',
  'MOI (Medium of Instruction)',
  'Duolingo English Test',
  'Cambridge / PTE',
  'Native / Exempt',
];

export const STANDARDIZED_TEST_OPTIONS = [
  'None',
  'GRE General',
  'GMAT',
  'SAT / ACT',
  'Other',
];

export const DEADLINE_WINDOW_OPTIONS = [
  { value: 'All', label: 'All Open & Upcoming' },
  { value: 'within_30', label: 'Closing in 30 Days' },
  { value: 'within_90', label: 'Closing in 90 Days' },
];

export const SCHOLARSHIP_EXAMPLE_PROMPTS = [
  "Find fully funded Master's scholarships in Data Science or Artificial Intelligence in Europe for students from Bangladesh.",
  "Find government and university-funded PhD fellowships in Computer Science with MOI or IELTS support.",
  "Find fully funded graduate scholarships in Germany, the UK, or Japan matching my CGPA and background.",
];

export const SCHOLARSHIP_COUNSELOR_PROMPTS = [
  "Which of these accept MOI instead of IELTS with my current profile?",
  "Can I apply directly to US PhD assistantships after my Bachelor's with my CGPA?",
  "Which scholarships am I ineligible for right now and why?",
  "Build me a 90-day preparation plan to maximize my funded offers.",
];

export const DESTINATION_GROUPS = [
  {
    label: 'Priority Destinations',
    options: ['United States', 'Germany', 'Other European Countries', 'United Kingdom'],
  },
  {
    label: 'European Countries',
    options: [
      'Netherlands', 'France', 'Sweden', 'Switzerland', 'Finland',
      'Italy', 'Denmark', 'Norway', 'Austria', 'Belgium',
      'Ireland', 'Spain', 'Portugal', 'Poland', 'Czech Republic', 'Hungary',
    ],
  },
  {
    label: 'North America, Asia & Oceania',
    options: ['Canada', 'Japan', 'Australia', 'South Korea', 'Singapore', 'China', 'New Zealand', 'Malaysia', 'Taiwan', 'Saudi Arabia'],
  },
];

const DESTINATION_ALIASES = {
  us: 'United States',
  usa: 'United States',
  'u.s.': 'United States',
  uk: 'United Kingdom',
  'u.k.': 'United Kingdom',
  britain: 'United Kingdom',
  'great britain': 'United Kingdom',
};

export const canonicalizeDestination = (raw = '') => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  return DESTINATION_ALIASES[trimmed.toLowerCase()] || trimmed;
};

export const parseMultiValueList = (value, { canonicalize = false } = {}) => {
  const rawList = Array.isArray(value)
    ? value
    : String(value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  const seen = new Set();
  const result = [];
  for (const item of rawList) {
    const clean = canonicalize ? canonicalizeDestination(item) : String(item).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
};

export const toggleMultiValueItem = (currentValue, item, options = {}) => {
  const list = parseMultiValueList(currentValue, options);
  const cleanItem = options.canonicalize ? canonicalizeDestination(item) : String(item || '').trim();
  if (!cleanItem) return list.join(', ');
  const key = cleanItem.toLowerCase();
  const exists = list.some((x) => x.toLowerCase() === key);
  const next = exists ? list.filter((x) => x.toLowerCase() !== key) : [...list, cleanItem];
  return next.join(', ');
};

export const addMultiValueItem = (currentValue, item, options = {}) => {
  const list = parseMultiValueList(currentValue, options);
  const cleanItem = options.canonicalize ? canonicalizeDestination(item) : String(item || '').trim();
  if (!cleanItem) return list.join(', ');
  if (list.some((x) => x.toLowerCase() === cleanItem.toLowerCase())) return list.join(', ');
  return [...list, cleanItem].join(', ');
};

export const normalizeScholarshipStatus = (status) => {
  if (!status) return 'Saved';
  if (SCHOLARSHIP_STATUSES.includes(status)) return status;
  return LEGACY_SCHOLARSHIP_STATUS_MAP[status] || 'Saved';
};

export const parseScholarshipDeadline = (sch) => {
  const candidates = [sch?.closingDate, sch?.resultDate];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || /unknown|verify|check|tbd|rolling|ongoing|year-round/i.test(trimmed)) continue;

    // Month + Year only (e.g. "December 2026") -> end of that month
    const monthYearMatch = trimmed.match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (monthYearMatch) {
      const parsedMonth = Date.parse(`${monthYearMatch[1]} 1, ${monthYearMatch[2]}`);
      if (!Number.isNaN(parsedMonth)) {
        const d = new Date(parsedMonth);
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59, 999);
      }
    }

    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return parsed + (24 * 60 * 60 * 1000) - 1;
      }
      return parsed;
    }
  }
  return null;
};

export const isScholarshipClosed = (sch, nowMs = Date.now()) => {
  if (!sch) return true;
  const normalizedStatus = normalizeScholarshipStatus(sch.status);
  if (normalizedStatus === 'Accepted' || normalizedStatus === 'Rejected') return false;
  if (normalizedStatus === 'Deadline Passed') return true;
  if (String(sch.deadlineStatus || '').trim().toLowerCase() === 'closed') return true;
  const ts = parseScholarshipDeadline(sch);
  if (ts !== null && ts < nowMs) return true;
  return false;
};

export const getDeadlineReminderInfo = (sch, nowMs = Date.now()) => {
  const normalizedStatus = normalizeScholarshipStatus(sch?.status);
  if (normalizedStatus === 'Accepted' || normalizedStatus === 'Rejected' || normalizedStatus === 'Application Submitted') {
    return { type: 'terminal', daysLeft: null, label: normalizedStatus };
  }

  if (sch?.deadlineStatus === 'Closed' || normalizedStatus === 'Deadline Passed') {
    return { type: 'closed', daysLeft: -1, label: 'Deadline Passed' };
  }

  const ts = parseScholarshipDeadline(sch);
  if (!ts) {
    return { type: 'unknown', daysLeft: null, label: sch?.deadlineStatus || 'Check Official Site' };
  }

  const diffDays = Math.ceil((ts - nowMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { type: 'closed', daysLeft: diffDays, label: `Closed ${Math.abs(diffDays)}d ago` };
  }
  if (diffDays === 0) {
    return { type: 'urgent', daysLeft: 0, label: 'Closes today' };
  }
  if (diffDays <= 14) {
    return { type: 'urgent', daysLeft: diffDays, label: `Closes in ${diffDays}d` };
  }
  if (diffDays <= 45) {
    return { type: 'soon', daysLeft: diffDays, label: `${diffDays}d remaining` };
  }
  return { type: 'open', daysLeft: diffDays, label: `${diffDays}d remaining` };
};

export const normalizeScholarshipRecord = (sch = {}) => {
  const normalizedStatus = normalizeScholarshipStatus(sch.status);
  const officialUrl = sch.officialUrl || sch.portalUrl || '';
  return {
    ...sch,
    status: normalizedStatus,
    officialUrl,
    portalUrl: sch.portalUrl || officialUrl,
    degreeLevels: Array.isArray(sch.degreeLevels) ? sch.degreeLevels : [],
    eligibleDisciplines: Array.isArray(sch.eligibleDisciplines) ? sch.eligibleDisciplines : [],
    requiredDocuments: Array.isArray(sch.requiredDocuments) ? sch.requiredDocuments : [],
    applicationProcedure: Array.isArray(sch.applicationProcedure) ? sch.applicationProcedure : [],
    sourceLinks: Array.isArray(sch.sourceLinks) ? sch.sourceLinks : [],
    satisfiedRequirements: Array.isArray(sch.satisfiedRequirements) ? sch.satisfiedRequirements : [],
    uncertainRequirements: Array.isArray(sch.uncertainRequirements) ? sch.uncertainRequirements : [],
    unmetRequirements: Array.isArray(sch.unmetRequirements) ? sch.unmetRequirements : [],
    additionalInfoNeeded: Array.isArray(sch.additionalInfoNeeded) ? sch.additionalInfoNeeded : [],
    criteriaEvaluation: Array.isArray(sch.criteriaEvaluation) ? sch.criteriaEvaluation : [],
    checklistItems: Array.isArray(sch.checklistItems) ? sch.checklistItems : [],
    registryVerified: Boolean(sch.registryVerified),
    isFavorite: Boolean(sch.isFavorite),
  };
};

export const matchesSubjectQuery = (item, rawSubjectQuery = '') => {
  const cleaned = String(rawSubjectQuery || '').trim().toLowerCase();
  if (!cleaned) return true;

  const rawTokens = cleaned
    .split(/[,;/|]+|\s+\bor\b\s+|\s+\band\b\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) return true;

  const haystack = [
    item?.name,
    item?.provider,
    item?.overview,
    ...(item?.eligibleDisciplines || []),
    item?.eligibleAcademicBackgrounds,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (haystack.includes('all disciplines') || haystack.includes('all academic') || haystack.includes('all fields')) {
    return true;
  }

  const expandSynonyms = (tok) => {
    if (tok === 'ai') return ['ai', 'artificial intelligence', 'machine learning', 'deep learning'];
    if (tok === 'ml') return ['ml', 'machine learning', 'artificial intelligence'];
    if (tok === 'cs') return ['cs', 'computer science', 'computing'];
    if (tok === 'ds') return ['ds', 'data science', 'data analytics'];
    if (tok === 'ee' || tok === 'eee') return ['electrical', 'electronic', 'eee'];
    return [tok];
  };

  return rawTokens.some((tok) => expandSynonyms(tok).some((term) => haystack.includes(term)));
};

export const getScholarshipProfileRequirements = (vault = {}) => [
  { key: 'nationality', label: 'Nationality', met: Boolean(vault.nationality?.trim()) },
  { key: 'highestQualification', label: 'Highest Completed Qualification', met: Boolean(vault.highestQualification?.trim()) },
  { key: 'academicDiscipline', label: 'Academic Discipline / Field', met: Boolean(vault.academicDiscipline?.trim()) },
  { key: 'cgpa', label: 'CGPA / GPA / Percentage', met: Boolean(vault.cgpa?.trim()) },
  { key: 'targetDegree', label: 'Preferred Degree Level', met: Boolean(vault.targetDegree?.trim()) },
  { key: 'englishTestType', label: 'English Language Proficiency', met: Boolean(vault.englishTestType?.trim()) },
  { key: 'fundingPreference', label: 'Funding Preference', met: Boolean(vault.fundingPreference?.trim()) },
];

export const normalizeExternalUrl = (url) => {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Reject explicit non-HTTP(S) schemes such as javascript:, data:, vbscript:, file:, etc.
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return '';
  return `https://${trimmed}`;
};

export const UMBRELLA_PROGRAM_META = [
  { key: 'erasmus_emjm', label: 'Erasmus Mundus Joint Masters (EMJM)', shortLabel: 'EMJM Programs', count: 24, match: ['erasmus', 'emjm'] },
  { key: 'stipendium_hungaricum', label: 'Stipendium Hungaricum Scholarship', shortLabel: 'Hungary Tracks', count: 5, match: ['stipendium hungaricum', 'tempus', 'hungary'] },
  { key: 'daad_germany', label: 'DAAD & German English-Taught MSc Programs', shortLabel: 'Germany MSc', count: 5, match: ['daad', 'deutschlandstipendium', 'max planck', 'helmholtz'] },
  { key: 'finland_masters', label: 'Finland Scholarship & Finnish University Grants', shortLabel: 'Finland MSc', count: 4, match: ['finland', 'aalto', 'helsinki'] },
  { key: 'nl_masters', label: 'NL Scholarship & Dutch University Grants', shortLabel: 'Dutch MSc', count: 3, match: ['nl scholarship', 'dutch', 'tu delft', 'twente', 'uva'] },
  { key: 'italy_iyt_dsu', label: 'Invest Your Talent in Italy & Regional DSU', shortLabel: 'Italy MSc', count: 4, match: ['italy', 'iyt', 'dsu', 'invest your talent'] },
  { key: 'mext_japan', label: 'MEXT Scholarship — University Recommendation (Japan)', shortLabel: 'Japan / MEXT', count: 4, match: ['mext', 'japan'] },
  { key: 'us_direct_phd', label: 'US Funded CS/AI Graduate & Direct PhD Tracks', shortLabel: 'US Direct PhD', count: 3, match: ['direct-entry phd', 'us university', 'fulbright', 'knight-hennessy'] },
];

export const getUmbrellaProgramMeta = (scholarship = {}) => {
  const hay = `${scholarship?.name || ''} ${scholarship?.provider || ''} ${scholarship?.country || ''}`.toLowerCase();
  return UMBRELLA_PROGRAM_META.find((u) => u.match.some((kw) => hay.includes(kw))) || null;
};

export const MOI_FILTER_OPTIONS = [
  { value: 'all', label: 'All English Rules' },
  { value: 'moi_accepted', label: 'MOI Accepted' },
  { value: 'conditional', label: 'Case-by-Case / Verify' },
  { value: 'ielts_required', label: 'IELTS / TOEFL Required' },
];

export const getMoiStatusMeta = (status) => {
  if (status === 'moi_accepted') {
    return {
      label: 'MOI Accepted',
      tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
    };
  }
  if (status === 'ielts_required') {
    return {
      label: 'IELTS / TOEFL Req.',
      tone: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
    };
  }
  return {
    label: 'Verify / Case-by-Case',
    tone: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
  };
};

export const subProgramToScholarshipRecord = (prog = {}, initialStage = 'Saved') => {
  const title = prog.acronym && !String(prog.programName || '').includes(prog.acronym)
    ? `${prog.acronym} — ${prog.programName}`
    : prog.programName || prog.acronym || 'Matched Graduate Programme';

  return normalizeScholarshipRecord({
    id: `sub_${prog.id || Date.now()}`,
    name: title,
    provider: prog.universities || prog.umbrellaName || 'Consortium / University',
    country: prog.countries || 'Europe',
    degreeLevels: [prog.degreeLevel || "Master's / MSc"],
    eligibleDisciplines: Array.isArray(prog.targetFields) ? prog.targetFields : [],
    fundingCoverage: prog.fundingType || 'Scholarship / Waiver',
    amount: prog.fundingType || 'Check official portal',
    overview: prog.selectionWeighting ? `Selection Weighting: ${prog.selectionWeighting}` : '',
    languageRequirements: prog.moiRuleForNationality || prog.moiRule || 'Verify on official portal',
    closingDate: prog.deadline || 'Verify on official portal',
    deadlineStatus: 'Upcoming',
    officialUrl: prog.officialUrl || '',
    portalUrl: prog.officialUrl || '',
    sourceLinks: prog.officialUrl ? [prog.officialUrl] : [],
    classification: prog.matchTier === 'Strong Match' ? 'Strong Match' : 'Potential Match',
    matchPercentage: typeof prog.matchPercentage === 'number' ? prog.matchPercentage : 80,
    whyItMatches: prog.competitiveReason || '',
    satisfiedRequirements: prog.moiStatus === 'moi_accepted' ? ['MOI-friendly track flagged for review'] : [],
    uncertainRequirements: prog.moiStatus !== 'moi_accepted' ? [prog.moiRuleForNationality || prog.moiRule || 'Confirm English language rule'] : [],
    unmetRequirements: [],
    additionalInfoNeeded: [],
    status: initialStage,
    registryVerified: Boolean(prog.sourceVerified),
    grounded: Boolean(prog.sourceVerified),
    lastVerifiedAt: Date.now(),
  });
};

export const programsToMarkdownTable = (programs = [], nationality = 'International') => {
  const header = `| Program & Country | Official URL | Deadline | Funding Type | MOI Rule (${nationality}) | Selection Weighting | Why Your Profile Fits |\n|---|---|---|---|---|---|---|`;
  const cleanCell = (v) => String(v || '—').replace(/\|/g, '/').replace(/\n+/g, ' ').trim();
  const rows = programs.map((p) => {
    const label = p.acronym ? `**${cleanCell(p.acronym)}** — ${cleanCell(p.programName)} (${cleanCell(p.countries)})` : `${cleanCell(p.programName)} (${cleanCell(p.countries)})`;
    return `| ${label} | ${cleanCell(p.officialUrl)} | ${cleanCell(p.deadline)} | ${cleanCell(p.fundingType)} | ${cleanCell(p.moiRuleForNationality || p.moiRule)} | ${cleanCell(p.selectionWeighting)} | ${cleanCell(p.competitiveReason)} |`;
  });
  return [header, ...rows].join('\n');
};

export const programsToCsv = (programs = []) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  const cols = [
    'Acronym', 'Program Name', 'Umbrella', 'Countries', 'Match %', 'MOI Status',
    'MOI Rule', 'Deadline', 'Funding Type', 'Selection Weighting', 'Why Profile Fits', 'Official URL',
  ];
  const lines = [cols.map(esc).join(',')];
  for (const p of programs) {
    lines.push([
      p.acronym || '',
      p.programName || '',
      p.umbrellaName || '',
      p.countries || '',
      p.matchPercentage ?? '',
      getMoiStatusMeta(p.moiStatus).label,
      p.moiRuleForNationality || p.moiRule || '',
      p.deadline || '',
      p.fundingType || '',
      p.selectionWeighting || '',
      p.competitiveReason || '',
      p.officialUrl || '',
    ].map(esc).join(','));
  }
  return lines.join('\n');
};

