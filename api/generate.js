// api/generate.js
import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';
import {
  VERIFIED_SCHOLARSHIP_REGISTRY,
  selectRelevantRegistryScholarships,
} from '../server/scholarshipRegistry.js';

let db = null;
const hasAdminConfig = Boolean(
  process.env.FIREBASE_PROJECT_ID &&
  process.env.FIREBASE_CLIENT_EMAIL &&
  process.env.FIREBASE_PRIVATE_KEY
);

if (hasAdminConfig) {
  try {
    if (!admin.apps || admin.apps.length === 0) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
    }
    db = admin.firestore();
  } catch (err) {
    console.warn('Firebase Admin initialization skipped:', err.message);
    db = null;
  }
}

// In-memory fallbacks when Firebase Admin credentials are not configured
const memoryUsers = new Map();
const universityCache = new Map();
const scholarshipCache = new Map();
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

function slugify(value = '') {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'any';
}

function buildUniversityCacheKey({ country, rankingTier, subject, languageFilter }) {
  const langMap = {
    'MOI Accepted (No IELTS/TOEFL)': 'moi',
    'IELTS / TOEFL Required': 'ielts-toefl',
    'Language Waiver / Flexible': 'waiver',
    'Any': 'any',
  };
  const langSlug = langMap[languageFilter] || slugify(languageFilter);
  return `${slugify(country)}_${slugify(rankingTier)}_${slugify(subject)}_${langSlug}`;
}

function buildScholarshipCacheKey({ query, filters = {}, profile = {} }) {
  return [
    slugify(query || 'personalized'),
    slugify(filters.country || profile.preferredDestinations || 'any'),
    slugify(filters.degreeLevel || profile.targetDegree || 'any'),
    slugify(filters.subject || profile.academicDiscipline || 'any'),
    slugify(filters.fundingType || profile.fundingPreference || 'any'),
    slugify(profile.nationality || 'any'),
    slugify(profile.cgpa || 'any'),
    slugify(profile.englishTestType || 'any'),
  ].join('_');
}

function extractJSONObject(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // Fallback to brace extraction
  }

  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const obj = JSON.parse(match[0]);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeStringArray(val) {
  if (Array.isArray(val)) {
    return val.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof val === 'string' && val.trim()) {
    return val.split(/[\n;]+/).map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function extractJSONArray(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      for (const key of Object.keys(parsed)) {
        if (Array.isArray(parsed[key])) return parsed[key];
      }
    }
  } catch {
    // Fallback to bracket extraction
  }

  const match = cleaned.match(/\[[\s\S]*\]/);
  if (match) {
    try {
      const arr = JSON.parse(match[0]);
      if (Array.isArray(arr)) return arr;
    } catch {
      return null;
    }
  }
  return null;
}

function extractGroundingSources(interaction) {
  const seen = new Set();
  const sources = [];

  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block?.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann?.type === 'url_citation' && ann?.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ uri: ann.url, title: ann.title || ann.url });
            }
          }
        }
      }
    }
  }

  return sources;
}

async function getUserQuotaState(uid) {
  if (db) {
    const userRef = db.collection('users').doc(uid);
    const userDoc = await userRef.get();
    if (userDoc.exists) {
      const data = userDoc.data();
      return {
        tier: data.tier || 'free',
        draftsUsed: data.drafts_used_this_week || 0,
        userRef,
      };
    }
    await userRef.set({ tier: 'free', drafts_used_this_week: 0, email: 'New Commander' });
    return { tier: 'free', draftsUsed: 0, userRef };
  }

  const existing = memoryUsers.get(uid) || { tier: 'free', drafts_used_this_week: 0 };
  memoryUsers.set(uid, existing);
  return {
    tier: existing.tier,
    draftsUsed: existing.drafts_used_this_week,
    userRef: null,
  };
}

async function deductUserQuota(uid, tier, userRef) {
  if (tier !== 'free') return;
  if (db && userRef) {
    await userRef.update({
      drafts_used_this_week: admin.firestore.FieldValue.increment(1),
    });
  } else {
    const existing = memoryUsers.get(uid) || { tier: 'free', drafts_used_this_week: 0 };
    existing.drafts_used_this_week += 1;
    memoryUsers.set(uid, existing);
  }
}

const MODEL_COOLDOWN_MS = 5 * 60 * 1000;
let hydrogenBlockedUntil = 0;
let groundedSearchBlockedUntil = 0;

function withTimeout(promise, ms, label = 'AI request') {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(`${label} timed out after ${Math.round(ms / 1000)}s`);
      err.code = 'UPSTREAM_TIMEOUT';
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

async function callGeminiInteractionWithRetry(ai, params, timeoutMs = 35000) {
  const delays = [750, 1500];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await withTimeout(
        ai.interactions.create({ ...params, store: false }),
        timeoutMs,
        `Model ${params.model}`
      );
    } catch (error) {
      if (attempt === 2) throw error;
      const msg = String(error?.message || '');
      const status = Number(error?.status || error?.statusCode) || 0;
      if (
        status === 503 ||
        status === 500 ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE')
      ) {
        console.info(`Transient upstream status (${status || 'retryable'}); retrying attempt ${attempt + 1}...`);
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      } else {
        throw error;
      }
    }
  }
}

function isRecoverableModelError(error) {
  const msg = String(error?.message || '');
  const status = Number(error?.status || error?.statusCode) || 0;
  return (
    status === 429 ||
    status === 404 ||
    status === 403 ||
    status === 503 ||
    status === 500 ||
    status === 504 ||
    error?.code === 'UPSTREAM_TIMEOUT' ||
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('timed out')
  );
}

async function generateWithFallback(ai, { contents, config = {}, allowUngroundedFallback = false }) {
  const systemInstruction = config?.systemInstruction;
  const useSearch = Boolean(config?.tools?.some((t) => t.googleSearch || t.type === 'google_search'));
  const now = Date.now();
  const baseTools = useSearch ? [{ type: 'google_search' }] : undefined;

  const attempts = [];
  if (now >= hydrogenBlockedUntil && (!useSearch || now >= groundedSearchBlockedUntil)) {
    attempts.push({ model: 'gemini-4-hydrogen', tools: baseTools, grounded: useSearch });
  }
  if (!useSearch || now >= groundedSearchBlockedUntil) {
    attempts.push({ model: 'gemini-3.5-flash-lite', tools: baseTools, grounded: useSearch });
  }

  if ((allowUngroundedFallback && useSearch) || attempts.length === 0) {
    attempts.push({
      model: 'gemini-3.5-flash-lite',
      tools: undefined,
      grounded: false,
    });
  }

  let lastError = null;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const interaction = await callGeminiInteractionWithRetry(ai, {
        model: attempt.model,
        input: contents,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        ...(attempt.tools ? { tools: attempt.tools } : {}),
      });
      return {
        response: {
          text: interaction?.output_text || '',
          interaction,
        },
        modelUsed: attempt.model,
        grounded: attempt.grounded,
      };
    } catch (error) {
      lastError = error;
      const status = Number(error?.status || error?.statusCode) || 0;
      const msg = String(error?.message || '');
      if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        if (attempt.model === 'gemini-4-hydrogen') {
          hydrogenBlockedUntil = Date.now() + MODEL_COOLDOWN_MS;
        }
        if (attempt.grounded) {
          groundedSearchBlockedUntil = Date.now() + MODEL_COOLDOWN_MS;
        }
      }
      const isLast = i === attempts.length - 1;
      if (!isLast && isRecoverableModelError(error)) {
        console.warn(`Model ${attempt.model} (grounded=${attempt.grounded}) unavailable (${error?.status || error?.message}); trying fallback...`);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function mapGeminiApiError(error) {
  const msg = String(error?.message || '');
  const status = Number(error?.status || error?.statusCode) || 0;

  if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'Gemini API quota or rate limit exceeded (429 RESOURCE_EXHAUSTED). Wait a minute and retry, or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (status === 503 || msg.includes('503') || msg.includes('UNAVAILABLE')) {
    return {
      status: 503,
      error: 'UPSTREAM_UNAVAILABLE',
      message: 'Gemini AI is temporarily busy (503). Please try again in a few seconds.',
    };
  }
  if (status === 403 || msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      error: 'PERMISSION_DENIED',
      message: 'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (status === 400 || msg.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      error: 'API_KEY_INVALID',
      message: 'Invalid Gemini API key. Please check your key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    error: 'AI_GENERATION_FAILED',
    message: msg || 'Gemini AI request failed. Please try again.',
  };
}

async function handleUniversityScout(req, res, uid) {
  const { filters = {}, profile = {}, forceRefresh = false } = req.body || {};
  const country = String(filters.country || '').trim();
  const rankingTier = String(filters.rankingTier || '101–300').trim();
  const subject = String(filters.subject || 'Computer Science').trim();
  const languageFilter = String(filters.languageFilter || 'Any').trim();

  if (!country || !subject) {
    return res.status(400).json({ error: 'Country and Subject/Department are required.' });
  }

  const cacheKey = buildUniversityCacheKey({ country, rankingTier, subject, languageFilter });

  // Stage 2: Smart Cache Layer (< 14 days old)
  if (!forceRefresh) {
    if (db) {
      try {
        const cacheDoc = await db.collection('university_cache').doc(cacheKey).get();
        if (cacheDoc.exists) {
          const cachedData = cacheDoc.data();
          if (cachedData?.cachedAt && Date.now() - cachedData.cachedAt < FOURTEEN_DAYS_MS) {
            return res.status(200).json({
              universities: cachedData.universities || [],
              sources: cachedData.sources || [],
              cached: true,
              grounded: cachedData.grounded !== false,
              modelUsed: cachedData.modelUsed || 'gemini-4-hydrogen',
              cachedAt: cachedData.cachedAt,
              cacheKey,
            });
          }
        }
      } catch (cacheErr) {
        console.warn('Firestore university_cache read skipped:', cacheErr.message);
      }
    } else {
      const memCached = universityCache.get(cacheKey);
      if (memCached && Date.now() - memCached.cachedAt < FOURTEEN_DAYS_MS) {
        return res.status(200).json({
          universities: memCached.universities,
          sources: memCached.sources,
          cached: true,
          grounded: memCached.grounded !== false,
          modelUsed: memCached.modelUsed || 'gemini-4-hydrogen',
          cachedAt: memCached.cachedAt,
          cacheKey,
        });
      }
    }
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.' });
  }

  const { tier, draftsUsed, userRef } = await getUserQuotaState(uid);
  if (tier === 'free' && draftsUsed >= 10) {
    return res.status(403).json({ error: 'LIMIT_REACHED' });
  }

  // Stage 3: Live Verification Engine with Google Search Grounding (with Free-Tier Flash Lite fallback)
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const degree = profile.targetDegree || 'PhD';
  const cgpa = profile.cgpa ? `Student CGPA: ${profile.cgpa}.` : 'Student CGPA not specified.';
  const research = profile.ongoingResearch ? `Research focus: ${profile.ongoingResearch}.` : '';

  const systemInstruction = [
    'You are an academic admissions verification engine.',
    'Use Google Search when available to verify live university rankings (QS or THE), official graduate Medium of Instruction (MOI) / English proficiency policies, and department-specific graduate application deadlines.',
    'Respond ONLY with a valid JSON array of 4 to 5 university objects. Do not include markdown fences or explanatory prose outside the JSON array.',
  ].join(' ');

  const scoutPrompt = `Find 4 to 5 real, accredited universities matching these exact criteria:
- Country: ${country}
- Target QS/THE World Ranking Bracket: ${rankingTier}
- Subject / Department: ${subject}
- English / Language Requirement Filter: ${languageFilter}
- Applicant Profile: Target Degree(s) = ${degree} (if multiple degrees are listed such as MSc and PhD, include direct-entry PhD after BSc where applicable as well as Master's/MSc pathways). ${cgpa} ${research}

For EVERY university, include 3 verification checks:
1. Ranking Verification: Confirm the university falls inside or directly adjacent to the ${rankingTier} bracket on current QS or THE rankings, and include the exact rank string (e.g., "QS #380 (301–500)").
2. MOI & Language Verification: Check the university's official graduate admissions English language policy for ${degree} applicants in ${subject} and classify strictly as one of: "MOI Verified", "Conditional MOI", or "IELTS Required", plus a concise 1-line policy summary.
3. Program-Specific Deadline: Pull the upcoming graduate intake deadline (e.g., "Fall 2027: Jan 15, 2027" or "Spring 2027: Oct 31, 2026") for the ${subject} department.

Return STRICTLY a JSON array where each object has these exact keys:
- "name": string (official university name)
- "country": string
- "department": string (exact matching department/program)
- "ranking": string (e.g. "QS #380 (301–500)")
- "rankingTier": string ("${rankingTier}")
- "moiStatus": "MOI Verified" | "Conditional MOI" | "IELTS Required"
- "moiSummary": string (1-line verified policy summary)
- "deadline": string (specific upcoming program intake deadline)
- "officialUrl": string (official admissions or department URL)
- "matchReason": string (1-2 sentences tying the university/program to the applicant's degree, CGPA, and research focus)`;

  const { response, modelUsed, grounded } = await generateWithFallback(ai, {
    contents: scoutPrompt,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
    allowUngroundedFallback: true,
  });

  const rawText = response?.text || '';
  const sources = extractGroundingSources(response?.interaction);
  let universities = extractJSONArray(rawText);

  if (!Array.isArray(universities) || universities.length === 0) {
    return res.status(502).json({
      error: 'SCOUT_PARSE_FAILED',
      message: 'Could not parse structured university results from model response.',
      rawText,
      sources,
    });
  }

  // Normalize fields & enrich officialUrl from groundingMetadata chunks when needed
  universities = universities.map((uni, idx) => {
    const cleanName = String(uni?.name || 'Unknown University').trim();
    const tokens = cleanName.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const matchedSource = sources.find((s) =>
      tokens.some((tok) => s.uri.toLowerCase().includes(tok) || (s.title || '').toLowerCase().includes(tok))
    ) || sources[idx] || sources[0];

    const validUrl =
      typeof uni?.officialUrl === 'string' && /^https?:\/\//i.test(uni.officialUrl.trim())
        ? uni.officialUrl.trim()
        : matchedSource?.uri || '';

    const normalizedMoi =
      uni?.moiStatus === 'MOI Verified' || uni?.moiStatus === 'Conditional MOI' || uni?.moiStatus === 'IELTS Required'
        ? uni.moiStatus
        : 'Conditional MOI';

    return {
      name: cleanName,
      country: String(uni?.country || country).trim(),
      department: String(uni?.department || subject).trim(),
      ranking: String(uni?.ranking || `${rankingTier} Tier`).trim(),
      rankingTier: String(uni?.rankingTier || rankingTier).trim(),
      moiStatus: normalizedMoi,
      moiSummary: String(uni?.moiSummary || 'Check official graduate admissions page for exact English test waiver rules.').trim(),
      deadline: String(uni?.deadline || 'Check department portal').trim(),
      officialUrl: validUrl,
      sourceTitle: matchedSource?.title || '',
      matchReason: String(uni?.matchReason || '').trim(),
    };
  });

  const cachePayload = {
    universities,
    sources,
    grounded,
    modelUsed,
    cachedAt: Date.now(),
    cacheKey,
    filters: { country, rankingTier, subject, languageFilter },
  };

  // Only persist 14-day verified cache when live search grounding succeeded
  if (grounded) {
    if (db) {
      try {
        await db.collection('university_cache').doc(cacheKey).set(cachePayload);
      } catch (cacheWriteErr) {
        console.warn('Firestore university_cache write skipped:', cacheWriteErr.message);
      }
    }
    universityCache.set(cacheKey, cachePayload);
  }

  await deductUserQuota(uid, tier, userRef);

  return res.status(200).json({
    universities,
    sources,
    cached: false,
    grounded,
    modelUsed,
    cachedAt: cachePayload.cachedAt,
    cacheKey,
  });
}

function parseClosingDateMs(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /unknown|verify|check|tbd|rolling|ongoing|year-round/i.test(trimmed)) return null;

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
  if (Number.isNaN(parsed)) return null;
  // Treat YYYY-MM-DD as end of that calendar day UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return parsed + (24 * 60 * 60 * 1000) - 1;
  }
  return parsed;
}

function isScholarshipClosedServer(item, nowMs = Date.now()) {
  if (!item) return true;
  if (String(item.deadlineStatus || '').trim().toLowerCase() === 'closed') return true;
  if (String(item.status || '').trim().toLowerCase() === 'deadline passed') return true;
  const closingMs = parseClosingDateMs(item.closingDate || item.resultDate);
  if (closingMs !== null && closingMs < nowMs) return true;
  return false;
}

const ELEVEN_CRITERIA_LABELS = [
  '1. Nationality & Eligible Countries',
  '2. Academic Qualification',
  '3. Minimum GPA / CGPA Requirements',
  '4. Academic Discipline',
  '5. Degree Level',
  '6. Language Proficiency Requirements',
  '7. Age Restrictions',
  '8. Graduation Year & Experience',
  '9. Preferred Study Destination',
  '10. Funding Preferences',
  '11. Programme-Specific Requirements',
];

function findMatchingRegistryItem(rawName = '', rawUrl = '') {
  const cleanName = String(rawName || '').toLowerCase().trim();
  const cleanUrl = String(rawUrl || '').toLowerCase().trim();
  if (!cleanName && !cleanUrl) return null;

  return (
    VERIFIED_SCHOLARSHIP_REGISTRY.find((entry) => {
      const entryName = entry.name.toLowerCase();
      if (cleanName && (entryName.includes(cleanName) || cleanName.includes(entryName))) return true;
      const keyTokens = entryName
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      const overlap = keyTokens.filter((tok) => cleanName.includes(tok));
      if (keyTokens.length >= 2 && overlap.length >= 2) return true;
      if (cleanUrl && entry.officialUrl && cleanUrl.includes(new URL(entry.officialUrl).hostname)) return true;
      return false;
    }) || null
  );
}

function buildNormalizedCriteriaEvaluation(rawCriteria, rawItem, profile = {}) {
  const provided = Array.isArray(rawCriteria) ? rawCriteria : [];
  if (provided.length >= 11) {
    return provided.slice(0, 11).map((c, idx) => ({
      criterion: String(c?.criterion || ELEVEN_CRITERIA_LABELS[idx]).trim(),
      status: ['Met', 'Needs Confirmation', 'Not Met'].includes(String(c?.status || '').trim())
        ? String(c.status).trim()
        : 'Needs Confirmation',
      detail: String(c?.detail || 'Confirm on official portal.').trim(),
    }));
  }

  return ELEVEN_CRITERIA_LABELS.map((label, idx) => {
    const match = provided[idx];
    if (match && match.detail) {
      return {
        criterion: String(match.criterion || label).trim(),
        status: ['Met', 'Needs Confirmation', 'Not Met'].includes(String(match.status || '').trim())
          ? String(match.status).trim()
          : 'Needs Confirmation',
        detail: String(match.detail).trim(),
      };
    }

    const fallbackDetails = [
      `Applicant: ${profile.nationality || 'Unspecified'} vs Eligible: ${rawItem?.eligibleNationalities || 'Verify on portal'}`,
      `Applicant: ${profile.highestQualification || 'Unspecified'} vs Required: ${rawItem?.eligibleAcademicBackgrounds || 'Verify on portal'}`,
      `Applicant CGPA: ${profile.cgpa || 'Unspecified'} vs Rule: ${rawItem?.academicRequirements || 'Verify on portal'}`,
      `Applicant Field: ${profile.academicDiscipline || 'Unspecified'} vs Eligible: ${(rawItem?.eligibleDisciplines || []).join(', ') || 'Verify'}`,
      `Applicant Target: ${profile.targetDegree || 'Unspecified'} vs Programme: ${(rawItem?.degreeLevels || []).join(' / ') || 'Verify'}`,
      `Applicant English: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore || ''} vs Rule: ${rawItem?.languageRequirements || 'Verify'}`,
      `Notes: ${rawItem?.ageOrGraduationNotes || 'Verify age limits on official portal'}`,
      `Graduation Year: ${profile.graduationYear || 'Unspecified'} · Work/research experience evaluated per programme rules`,
      `Destination: ${rawItem?.country || 'International'} vs Preferred: ${profile.preferredDestinations || 'Flexible'}`,
      `Coverage: ${rawItem?.fundingCoverage || rawItem?.amount || 'Verify'} vs Goal: ${profile.fundingPreference || 'Any'}`,
      `Check documents & nomination rules on official programme page`,
    ];

    return {
      criterion: label,
      status: 'Needs Confirmation',
      detail: fallbackDetails[idx] || 'Verify on official portal.',
    };
  });
}

function normalizeScholarshipItem(raw, idx, sources, grounded, verifiedAt, fallbackCountry, profile = {}) {
  const name = String(raw?.name || 'Unnamed Scholarship').trim();
  const registryMatch = findMatchingRegistryItem(name, raw?.officialUrl);
  const tokens = name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const matchedSource =
    sources.find((s) =>
      tokens.some((tok) => s.uri.toLowerCase().includes(tok) || (s.title || '').toLowerCase().includes(tok))
    ) || sources[idx] || sources[0];

  const rawOfficialUrl = String(raw?.officialUrl || '').trim();
  const officialUrl = /^https?:\/\//i.test(rawOfficialUrl)
    ? rawOfficialUrl
    : registryMatch?.officialUrl || matchedSource?.uri || '';

  const registryVerified = Boolean(registryMatch);
  const satisfiedRequirements = normalizeStringArray(raw?.satisfiedRequirements);
  const uncertainRequirements = normalizeStringArray(raw?.uncertainRequirements);
  const unmetRequirements = normalizeStringArray(raw?.unmetRequirements);
  const additionalInfoNeeded = normalizeStringArray(raw?.additionalInfoNeeded);

  if (!grounded && !registryVerified && !uncertainRequirements.some((r) => r.toLowerCase().includes('official portal'))) {
    uncertainRequirements.push('Confirm current cycle dates and programme-specific cutoffs directly on the official portal.');
  }

  let classification = String(raw?.classification || '').trim();
  if (!['Strong Match', 'Potential Match', 'Not Eligible'].includes(classification)) {
    classification = unmetRequirements.length > 0 ? 'Not Eligible' : 'Potential Match';
  }

  let matchPercentage = Number(raw?.matchPercentage);
  if (!Number.isFinite(matchPercentage)) {
    matchPercentage = classification === 'Strong Match' ? 89 : classification === 'Potential Match' ? 72 : 30;
  }
  matchPercentage = Math.max(0, Math.min(100, Math.round(matchPercentage)));

  // Deterministic safeguard:
  // - Any confirmed unmet mandatory requirement => Not Eligible
  // - Never Strong Match if unverified without either live search OR verified registry backing, or if critical gaps exist
  if (unmetRequirements.length > 0) {
    classification = 'Not Eligible';
    matchPercentage = Math.min(matchPercentage, 48);
  } else if ((!grounded && !registryVerified) || uncertainRequirements.length > 2) {
    if (classification === 'Strong Match') {
      classification = 'Potential Match';
    }
    matchPercentage = Math.min(matchPercentage, 84);
  }

  const closingDate = String(
    raw?.closingDate || raw?.deadline || registryMatch?.typicalCycle || 'Check Official Site'
  ).trim();
  const openingDate = String(raw?.openingDate || 'Verify cycle on official site').trim();
  const closingMs = parseClosingDateMs(closingDate);

  const rawDeadlineStatus = String(raw?.deadlineStatus || '').trim();
  let deadlineStatus = ['Open', 'Upcoming', 'Closed', 'Check Official Site'].includes(rawDeadlineStatus)
    ? rawDeadlineStatus
    : 'Upcoming';
  if (closingMs !== null && closingMs < verifiedAt) {
    deadlineStatus = 'Closed';
  }

  const sourceLinks = Array.isArray(raw?.sourceLinks) && raw.sourceLinks.length > 0
    ? raw.sourceLinks.filter((u) => /^https?:\/\//i.test(String(u))).slice(0, 4)
    : [officialUrl, registryMatch?.officialUrl, matchedSource?.uri].filter((u, i, arr) => u && arr.indexOf(u) === i);

  const criteriaEvaluation = buildNormalizedCriteriaEvaluation(raw?.criteriaEvaluation, raw, profile);

  return {
    id: `disc_${slugify(name)}_${idx}`,
    name,
    provider: String(raw?.provider || registryMatch?.provider || 'Official Scholarship Provider').trim(),
    country: String(raw?.country || registryMatch?.country || fallbackCountry || 'International').trim(),
    degreeLevels: normalizeStringArray(raw?.degreeLevels).length > 0
      ? normalizeStringArray(raw?.degreeLevels)
      : registryMatch?.degreeLevels || [],
    eligibleDisciplines: normalizeStringArray(raw?.eligibleDisciplines).length > 0
      ? normalizeStringArray(raw?.eligibleDisciplines)
      : registryMatch?.eligibleDisciplines || [],
    fundingCoverage: String(raw?.fundingCoverage || registryMatch?.fundingCoverage || 'Unknown — verify on official site').trim(),
    amount: String(raw?.amount || raw?.fundingCoverage || registryMatch?.amount || 'Check Official Site').trim(),
    tuitionCoverage: String(raw?.tuitionCoverage || registryMatch?.tuitionCoverage || 'Unknown — verify on official site').trim(),
    monthlyStipend: String(raw?.monthlyStipend || registryMatch?.monthlyStipend || 'Unknown — verify on official site').trim(),
    travelAccommodation: String(raw?.travelAccommodation || registryMatch?.travelAccommodation || 'Unknown — verify on official site').trim(),
    overview: String(raw?.overview || '').trim(),
    eligibleNationalities: String(raw?.eligibleNationalities || registryMatch?.eligibleNationalities || 'Unknown — verify on official site').trim(),
    eligibleAcademicBackgrounds: String(raw?.eligibleAcademicBackgrounds || registryMatch?.eligibleAcademicBackgrounds || 'Unknown — verify on official site').trim(),
    academicRequirements: String(raw?.academicRequirements || registryMatch?.academicRequirements || 'Unknown — verify on official site').trim(),
    languageRequirements: String(raw?.languageRequirements || registryMatch?.languageRequirements || 'Unknown — verify on official site').trim(),
    ageOrGraduationNotes: String(raw?.ageOrGraduationNotes || registryMatch?.ageOrGraduationNotes || 'Not specified — verify on official site').trim(),
    requiredDocuments: normalizeStringArray(raw?.requiredDocuments).length > 0
      ? normalizeStringArray(raw?.requiredDocuments)
      : registryMatch?.requiredDocuments || [],
    applicationProcedure: normalizeStringArray(raw?.applicationProcedure),
    openingDate,
    closingDate,
    resultDate: /^\d{4}-\d{2}-\d{2}$/.test(closingDate) ? closingDate : '',
    deadlineStatus,
    officialUrl,
    portalUrl: officialUrl,
    sourceTitle: matchedSource?.title || (registryVerified ? `${registryMatch.provider} Official Portal` : ''),
    sourceLinks,
    grounded: grounded || registryVerified,
    registryVerified,
    lastVerifiedAt: verifiedAt,
    classification,
    matchPercentage,
    whyItMatches: String(raw?.whyItMatches || '').trim(),
    satisfiedRequirements,
    uncertainRequirements,
    unmetRequirements,
    additionalInfoNeeded,
    criteriaEvaluation,
    verificationMap: {
      deadline: (grounded || registryVerified) && !/unknown|verify|check/i.test(closingDate),
      funding: (grounded || registryVerified) && !/unknown|verify|check/i.test(String(raw?.fundingCoverage || registryMatch?.fundingCoverage || '')),
      eligibility: (grounded || registryVerified) && uncertainRequirements.length === 0,
      sourceUrl: Boolean(officialUrl),
    },
  };
}

async function handleScholarshipScout(req, res, uid) {
  const { query = '', filters = {}, profile = {}, forceRefresh = false } = req.body || {};
  const cleanQuery = String(query || '').trim();
  const country = String(filters.country || '').trim();
  const degreeLevel = String(filters.degreeLevel || '').trim();
  const subject = String(filters.subject || '').trim();
  const fundingType = String(filters.fundingType || '').trim();

  const cacheKey = buildScholarshipCacheKey({ query: cleanQuery, filters, profile });

  if (!forceRefresh) {
    const nowMs = Date.now();
    if (db) {
      try {
        const cacheDoc = await db.collection('scholarship_cache').doc(cacheKey).get();
        if (cacheDoc.exists) {
          const cachedData = cacheDoc.data();
          if (cachedData?.cachedAt && nowMs - cachedData.cachedAt < FOURTEEN_DAYS_MS) {
            const openCached = (cachedData.scholarships || []).filter((s) => !isScholarshipClosedServer(s, nowMs));
            if (openCached.length > 0) {
              return res.status(200).json({
                counselorBrief: cachedData.counselorBrief || null,
                scholarships: openCached,
                sources: cachedData.sources || [],
                cached: true,
                grounded: cachedData.grounded !== false,
                modelUsed: cachedData.modelUsed || 'gemini-4-hydrogen',
                cachedAt: cachedData.cachedAt,
                cacheKey,
              });
            }
          }
        }
      } catch (cacheErr) {
        console.warn('Firestore scholarship_cache read skipped:', cacheErr.message);
      }
    } else {
      const memCached = scholarshipCache.get(cacheKey);
      if (memCached && nowMs - memCached.cachedAt < FOURTEEN_DAYS_MS) {
        const openCached = (memCached.scholarships || []).filter((s) => !isScholarshipClosedServer(s, nowMs));
        if (openCached.length > 0) {
          return res.status(200).json({
            counselorBrief: memCached.counselorBrief || null,
            scholarships: openCached,
            sources: memCached.sources,
            cached: true,
            grounded: memCached.grounded !== false,
            modelUsed: memCached.modelUsed || 'gemini-4-hydrogen',
            cachedAt: memCached.cachedAt,
            cacheKey,
          });
        }
      }
    }
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.' });
  }

  const { tier, draftsUsed, userRef } = await getUserQuotaState(uid);
  if (tier === 'free' && draftsUsed >= 10) {
    return res.status(403).json({ error: 'LIMIT_REACHED' });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const registryCandidates = selectRelevantRegistryScholarships({ query: cleanQuery, filters, profile });
  const registryContext = registryCandidates
    .map(
      (c, i) =>
        `${i + 1}. ${c.name} (${c.country}) | Degrees: ${c.degreeLevels.join('/')} | Funding: ${c.amount} | GPA/Academic: ${c.academicRequirements} | Language: ${c.languageRequirements} | Age/Grad: ${c.ageOrGraduationNotes} | Cycle: ${c.typicalCycle} | URL: ${c.officialUrl}`
    )
    .join('\n');

  const profileSummary = [
    `Full Name: ${profile.fullName || 'Student'}`,
    `Nationality: ${profile.nationality || 'Unknown'}`,
    `Country of Residence: ${profile.residenceCountry || 'Unknown'}`,
    `Current Country of Study: ${profile.currentStudyCountry || 'Unknown'}`,
    `Highest Completed Qualification: ${profile.highestQualification || 'Unknown'}`,
    `Current Degree Level: ${profile.currentDegreeLevel || 'Unknown'}`,
    `Academic Discipline / Field: ${profile.academicDiscipline || 'Unknown'}`,
    `Current Institution: ${profile.currentInstitution || 'Unknown'}`,
    `CGPA / GPA / Percentage: ${profile.cgpa || 'Unknown'}`,
    `Graduation Year: ${profile.graduationYear || 'Unknown'}`,
    `English Proficiency: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore ? `(${profile.englishScore})` : ''}`.trim(),
    `Standardized Tests (GRE/GMAT): ${profile.standardizedTestType || 'None'} ${profile.standardizedScore ? `(${profile.standardizedScore})` : ''}`.trim(),
    `Research Interests & Experience: ${profile.ongoingResearch || 'Unknown'}`,
    `Preferred Destinations: ${profile.preferredDestinations || country || 'Any'}`,
    `Target Degree Level: ${degreeLevel || profile.targetDegree || 'Any'}`,
    `Funding Preference: ${fundingType || profile.fundingPreference || 'Any'}`,
    profile.cvSummary ? `CV Highlights: ${String(profile.cvSummary).slice(0, 700)}` : '',
  ].filter(Boolean).join('\n- ');

  const systemInstruction = [
    'You are an expert human International Scholarship & Academic Admissions Counselor.',
    `Today is ${todayIso}. Your job is to evaluate the student's complete academic history and Document Vault like a dedicated advisor searching globally across government scholarships, international consortia, and university-funded fellowships/assistantships.`,
    `CRITICAL DEADLINE RULE: ONLY recommend scholarships that are currently OPEN, UPCOMING (closing on or after ${todayIso} / 2027 intake cycles), or rolling/ongoing. NEVER return scholarships whose deadline has already passed.`,
    'NEVER classify a student as eligible based only on field of study or degree level. Explicitly audit all 11 eligibility criteria (nationality, academic qualification, GPA/CGPA, discipline, degree level, language/IELTS/MOI, age restrictions, graduation year & work/research experience, study destination, funding preference, programme-specific rules).',
    'Be rigorously honest: if a student has "English: Not Taken Yet", distinguish clearly between scholarships that accept MOI (University English Proficiency Letter) vs scholarships requiring IELTS/TOEFL; if a scholarship requires 2+ years work experience (e.g., DAAD EPOS, Chevening, Swedish Institute) or a higher GPA (e.g., ETH ESOP / Clarendon 3.7+), flag that honestly in unmetRequirements or uncertainRequirements!',
    'Never fabricate URLs, stipends, or eligibility rules. Prefer verified official URLs from the Verified Registry Context or Google Search; if a cycle-specific closing date is not verified for the current year, state the typical annual window or "Upcoming — verify exact date on official site".',
    'Respond ONLY with a valid JSON object matching the exact schema below. Do not include markdown fences or text outside the JSON object.',
  ].join(' ');

  const prompt = `Act as this student's personal academic counselor. Search across BOTH the Verified Official Global Scholarship Registry below AND additional real university-funded fellowships/assistantships worldwide (such as specific US R1 PhD/MS assistantships, UK/German/European university awards, and Asian/global scholarships) to deliver 9 to 12 diverse, currently open or upcoming (closing >= ${todayIso}) opportunities matching their profile and request.

Student's Natural-Language Request: "${cleanQuery || 'Analyze my complete academic history and recommend the best open scholarships worldwide for my background.'}"
Active Search Scope:
- Country / Region Scope: ${country || profile.preferredDestinations || 'Worldwide (prioritize preferred destinations + top global fits)'}
- Target Degree Level(s): ${degreeLevel || profile.targetDegree || 'Any'} (Note: if student targets US and holds a 4-yr Bachelor's, explicitly consider direct-entry US PhD Assistantships alongside Master's!)
- Subject / Discipline: ${subject || profile.academicDiscipline || 'Any'}
- Funding Coverage Goal: ${fundingType || profile.fundingPreference || 'Any'}

Complete Student Academic History & Document Vault:
- ${profileSummary}

Verified Official Global Scholarship Registry Context (use these verified URLs & rules when relevant, AND supplement with real university-level awards):
${registryContext}

Return STRICTLY a valid JSON object with two top-level keys:
{
  "counselorBrief": {
    "summary": "3-4 sentence human-counselor executive assessment tailored to their exact nationality, degree, CGPA, English/MOI status, and destinations.",
    "profileStrengths": ["2-3 concrete strengths from their profile/CV"],
    "profileGaps": ["2-3 concrete gaps or missing tests/documents impacting eligibility right now"],
    "recommendedStrategy": "2-3 sentence actionable game plan (e.g., immediate MOI-friendly targets vs IELTS-unlocked targets vs direct US PhD/RA pathways)."
  },
  "scholarships": [
    // 9 to 12 open/upcoming scholarships ordered from strongest fit / highest strategic value to reach/unmet learning targets
    {
      "name": "string",
      "provider": "string",
      "country": "string",
      "degreeLevels": ["string"],
      "eligibleDisciplines": ["string"],
      "fundingCoverage": "Fully Funded | Tuition Waiver + Stipend | Tuition Waiver | Partial Funding | Research Grant",
      "amount": "string",
      "tuitionCoverage": "string",
      "monthlyStipend": "string",
      "travelAccommodation": "string",
      "overview": "2-3 sentence objective overview",
      "eligibleNationalities": "string",
      "eligibleAcademicBackgrounds": "string",
      "academicRequirements": "string",
      "languageRequirements": "string",
      "ageOrGraduationNotes": "string",
      "requiredDocuments": ["string"],
      "applicationProcedure": ["string"],
      "openingDate": "string",
      "closingDate": "YYYY-MM-DD when known for current/2027 cycle, or clear upcoming window e.g. 'Annual: Oct–Jan (Upcoming 2027 cycle)'",
      "deadlineStatus": "Open | Upcoming | Check Official Site",
      "officialUrl": "https://...",
      "classification": "Strong Match | Potential Match | Not Eligible",
      "matchPercentage": number,
      "whyItMatches": "2-3 sentence counselor explanation",
      "satisfiedRequirements": ["string"],
      "uncertainRequirements": ["string"],
      "unmetRequirements": ["string"],
      "additionalInfoNeeded": ["string"],
      "criteriaEvaluation": [
        // MUST contain all 11 criteria in order 1..11
        {
          "criterion": "1. Nationality & Eligible Countries",
          "status": "Met | Needs Confirmation | Not Met",
          "detail": "Specific comparison against student profile"
        }
      ]
    }
  ]
}`;

  const { response, modelUsed, grounded } = await generateWithFallback(ai, {
    contents: prompt,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
    allowUngroundedFallback: true,
  });

  const rawText = response?.text || '';
  const sources = extractGroundingSources(response?.interaction);
  const parsedObj = extractJSONObject(rawText);
  const parsedArr = Array.isArray(parsedObj?.scholarships)
    ? parsedObj.scholarships
    : extractJSONArray(rawText);

  if (!Array.isArray(parsedArr) || parsedArr.length === 0) {
    return res.status(502).json({
      error: 'SCHOLARSHIP_PARSE_FAILED',
      message: 'Could not parse structured scholarship matches from the counselor engine.',
      rawText,
      sources,
    });
  }

  const verifiedAt = Date.now();
  const scholarships = parsedArr
    .map((item, idx) =>
      normalizeScholarshipItem(item, idx, sources, grounded, verifiedAt, country, profile)
    )
    .filter((item) => !isScholarshipClosedServer(item, verifiedAt));

  const counselorBrief = parsedObj?.counselorBrief
    ? {
        summary: String(parsedObj.counselorBrief.summary || '').trim(),
        profileStrengths: normalizeStringArray(parsedObj.counselorBrief.profileStrengths),
        profileGaps: normalizeStringArray(parsedObj.counselorBrief.profileGaps),
        recommendedStrategy: String(parsedObj.counselorBrief.recommendedStrategy || '').trim(),
      }
    : null;

  const cachePayload = {
    counselorBrief,
    scholarships,
    sources,
    grounded,
    modelUsed,
    cachedAt: verifiedAt,
    cacheKey,
    filters: { query: cleanQuery, country, degreeLevel, subject, fundingType },
  };

  if (grounded || scholarships.some((s) => s.registryVerified)) {
    if (db) {
      try {
        await db.collection('scholarship_cache').doc(cacheKey).set(cachePayload);
      } catch (cacheWriteErr) {
        console.warn('Firestore scholarship_cache write skipped:', cacheWriteErr.message);
      }
    }
    scholarshipCache.set(cacheKey, cachePayload);
  }

  await deductUserQuota(uid, tier, userRef);

  return res.status(200).json({
    counselorBrief,
    scholarships,
    sources,
    cached: false,
    grounded,
    modelUsed,
    cachedAt: verifiedAt,
    cacheKey,
  });
}

async function handleScholarshipCounselor(req, res, uid) {
  const {
    question = '',
    history = [],
    profile = {},
    scholarships = [],
  } = req.body || {};

  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) {
    return res.status(400).json({ error: 'Please enter a counselor question.' });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.' });
  }

  const { tier, draftsUsed, userRef } = await getUserQuotaState(uid);
  if (tier === 'free' && draftsUsed >= 10) {
    return res.status(403).json({ error: 'LIMIT_REACHED' });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const scholarshipContext = (Array.isArray(scholarships) ? scholarships : [])
    .slice(0, 12)
    .map(
      (s, idx) =>
        `${idx + 1}. ${s.name} (${s.country}) | ${s.classification} (${s.matchPercentage}%) | Funding: ${s.fundingCoverage || s.amount} | Deadline: ${s.closingDate} | Language: ${s.languageRequirements} | Unmet: ${(s.unmetRequirements || []).join('; ') || 'None'}`
    )
    .join('\n');

  const conversationHistory = (Array.isArray(history) ? history : [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Counselor'}: ${m.text}`)
    .join('\n');

  const systemInstruction = [
    `You are a senior International Scholarship & Admissions Counselor advising a student on ${todayIso}.`,
    'You know the student’s full academic history, Document Vault, and currently discovered scholarships.',
    'Give clear, honest, practical, step-by-step guidance—never guarantee admission or funding, always point out specific eligibility rules (CGPA, IELTS vs MOI, work experience, age, deadlines), and suggest concrete next actions.',
  ].join(' ');

  const prompt = `Student Academic History & Document Vault:
- Name: ${profile.fullName || 'Student'}
- Nationality: ${profile.nationality || 'Unspecified'} | Residence: ${profile.residenceCountry || 'Unspecified'}
- Qualification: ${profile.highestQualification || 'Unspecified'} (${profile.currentDegreeLevel || 'Unspecified'}) from ${profile.currentInstitution || 'Unspecified'}
- Discipline: ${profile.academicDiscipline || 'Unspecified'} | CGPA: ${profile.cgpa || 'Unspecified'} | Graduation Year: ${profile.graduationYear || 'Unspecified'}
- English Test: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore || ''}
- Standardized Test: ${profile.standardizedTestType || 'None'} ${profile.standardizedScore || ''}
- Research Interests: ${profile.ongoingResearch || 'Unspecified'}
- Preferred Destinations: ${profile.preferredDestinations || 'Unspecified'}
- Target Degrees: ${profile.targetDegree || 'Unspecified'}
- Funding Goal: ${profile.fundingPreference || 'Unspecified'}
${profile.cvSummary ? `- CV Highlights: ${String(profile.cvSummary).slice(0, 500)}` : ''}

Current Scholarships in Workspace:
${scholarshipContext || 'None loaded yet.'}

${conversationHistory ? `Recent Conversation:\n${conversationHistory}\n` : ''}
Student Question: "${cleanQuestion}"

Respond like a warm, thorough human academic counselor using concise structured paragraphs or bullet points.`;

  const { response, modelUsed } = await generateWithFallback(ai, {
    contents: prompt,
    config: { systemInstruction },
    allowUngroundedFallback: false,
  });

  await deductUserQuota(uid, tier, userRef);

  return res.status(200).json({
    answer: (response?.text || '').trim(),
    modelUsed,
  });
}

async function handleScholarshipReadiness(req, res, uid) {
  const { scholarship = {}, profile = {} } = req.body || {};
  if (!scholarship?.name) {
    return res.status(400).json({ error: 'Scholarship details are required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.' });
  }

  const { tier, draftsUsed, userRef } = await getUserQuotaState(uid);
  if (tier === 'free' && draftsUsed >= 10) {
    return res.status(403).json({ error: 'LIMIT_REACHED' });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemInstruction = 'You are a meticulous international scholarship admissions advisor. Respond ONLY with a valid JSON object matching the requested schema. No markdown fences.';
  const prompt = `Analyze this student's Document Vault against the target scholarship and generate a tailored eligibility explanation, gap assessment, readiness tips, and personalized application document checklist.

Scholarship:
- Name: ${scholarship.name}
- Provider: ${scholarship.provider || 'Unknown'}
- Country: ${scholarship.country || 'Unknown'}
- Academic Requirements: ${scholarship.academicRequirements || 'Unknown'}
- Language Requirements: ${scholarship.languageRequirements || 'Unknown'}
- Required Documents Listed: ${(scholarship.requiredDocuments || []).join(', ') || 'Standard application documents'}
- Closing Date: ${scholarship.closingDate || scholarship.resultDate || 'Unknown'}

Student Profile & Vault:
- Nationality: ${profile.nationality || 'Unspecified'}
- Highest Qualification: ${profile.highestQualification || 'Unspecified'}
- Discipline: ${profile.academicDiscipline || 'Unspecified'}
- CGPA: ${profile.cgpa || 'Unspecified'}
- Graduation Year: ${profile.graduationYear || 'Unspecified'}
- English Test: ${profile.englishTestType || 'Unspecified'} ${profile.englishScore || ''}
- Standardized Test: ${profile.standardizedTestType || 'None'} ${profile.standardizedScore || ''}
- Research Interests: ${profile.ongoingResearch || 'Unspecified'}
- Has CV Text: ${profile.cvSummary ? 'Yes' : 'No'}
- Has SOP Draft: ${profile.hasSop ? 'Yes' : 'No'}
- Has Research Proposal: ${profile.hasProposal ? 'Yes' : 'No'}

Return STRICTLY a JSON object with these exact keys:
- "eligibilityExplanation": string (clear 2-3 sentence assessment referencing student profile vs requirements, never guaranteeing admission/award)
- "missingQualifications": string[] (specific gaps or unconfirmed requirements to check)
- "readinessTips": string[] (3-5 concrete, actionable steps to strengthen the application)
- "documentChecklist": Array<{ "label": string, "category": string, "required": boolean, "notes": string }> (5-8 tailored documents/steps for this specific scholarship)`;

  const { response, modelUsed } = await generateWithFallback(ai, {
    contents: prompt,
    config: { systemInstruction },
    allowUngroundedFallback: false,
  });

  const parsed = extractJSONObject(response?.text || '');
  if (!parsed) {
    return res.status(502).json({
      error: 'READINESS_PARSE_FAILED',
      message: 'Could not parse AI readiness checklist response.',
    });
  }

  await deductUserQuota(uid, tier, userRef);

  const documentChecklist = Array.isArray(parsed.documentChecklist)
    ? parsed.documentChecklist.map((item, idx) => ({
        id: `chk_${Date.now()}_${idx}`,
        label: String(item?.label || 'Required Document').trim(),
        category: String(item?.category || 'Document').trim(),
        required: item?.required !== false,
        notes: String(item?.notes || '').trim(),
        completed: false,
      }))
    : [];

  return res.status(200).json({
    eligibilityExplanation: String(parsed.eligibilityExplanation || '').trim(),
    missingQualifications: normalizeStringArray(parsed.missingQualifications),
    readinessTips: normalizeStringArray(parsed.readinessTips),
    documentChecklist,
    generatedAt: Date.now(),
    modelUsed,
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { action, prompt, systemPrompt, uid } = req.body || {};
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized: No User ID provided.' });
  }

  try {
    if (action === 'university_scout') {
      return await handleUniversityScout(req, res, uid);
    }
    if (action === 'scholarship_scout') {
      return await handleScholarshipScout(req, res, uid);
    }
    if (action === 'scholarship_readiness') {
      return await handleScholarshipReadiness(req, res, uid);
    }
    if (action === 'scholarship_counselor') {
      return await handleScholarshipCounselor(req, res, uid);
    }

    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Missing prompt.' });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.' });
    }

    const { tier, draftsUsed, userRef } = await getUserQuotaState(uid);
    if (tier === 'free' && draftsUsed >= 10) {
      return res.status(403).json({ error: 'LIMIT_REACHED' });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const { response, modelUsed } = await generateWithFallback(ai, {
      contents: prompt,
      config: systemPrompt ? { systemInstruction: systemPrompt } : undefined,
      allowUngroundedFallback: false,
    });

    const textResponse = response?.text || '';
    await deductUserQuota(uid, tier, userRef);

    return res.status(200).json({ text: textResponse, modelUsed });
  } catch (error) {
    const mapped = mapGeminiApiError(error);
    if (mapped.status >= 500) {
      console.error('Backend AI Error:', mapped.message);
    } else {
      console.warn(`Upstream Gemini API ${mapped.status} (${mapped.error})`);
    }
    return res.status(mapped.status).json({ error: mapped.error, message: mapped.message });
  }
}