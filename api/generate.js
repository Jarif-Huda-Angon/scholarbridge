// api/generate.js
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { verifyProfEmailFromOfficialPages } from './profEmailLookup.js';
import {
  VERIFIED_SCHOLARSHIP_REGISTRY,
  selectRelevantRegistryScholarships,
} from '../server/scholarshipRegistry.js';
import {
  VERIFIED_SUB_PROGRAMS,
  getCatalogProgramsForProfile,
  getUmbrellaCounts,
  findUmbrellaKeyForScholarship,
} from '../server/programCatalog.js';

let appletConfig = {};
try {
  appletConfig = JSON.parse(
    fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8')
  );
} catch {
  try {
    appletConfig = JSON.parse(
      fs.readFileSync(`${process.cwd()}/firebase-applet-config.json`, 'utf8')
    );
  } catch (err) {
    console.warn('Could not read firebase-applet-config.json:', err.message);
  }
}

const envProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
const clientProjectId = (appletConfig.projectId || '').trim();
const resolvedProjectId = clientProjectId || envProjectId;
const resolvedDatabaseId =
  process.env.FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId || '';

const hasAdminCert = Boolean(
  envProjectId &&
  process.env.FIREBASE_CLIENT_EMAIL &&
  process.env.FIREBASE_PRIVATE_KEY
);

let adminApp = null;
let adminAuth = null;
let db = null;

try {
  const existingApps = getApps();
  const defaultApp = existingApps.find((a) => a.name === '[DEFAULT]') || null;

  if (hasAdminCert) {
    if (clientProjectId && envProjectId !== clientProjectId) {
      console.warn(
        `FIREBASE_PROJECT_ID (${envProjectId}) differs from firebase-applet-config.json projectId (${clientProjectId}); verifying ID tokens against ${clientProjectId}.`
      );
    }
    const normalizedPrivateKey = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
    adminApp =
      defaultApp ||
      initializeApp({
        credential: cert({
          projectId: envProjectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: normalizedPrivateKey,
        }),
      });
    // Only bind Admin Firestore when the service account matches the active client project.
    if (!clientProjectId || envProjectId === clientProjectId) {
      db = resolvedDatabaseId
        ? getFirestore(adminApp, resolvedDatabaseId)
        : getFirestore(adminApp);
    }
  } else if (resolvedProjectId) {
    // Public-key ID token verification only needs projectId (no service account key required).
    adminApp = defaultApp || initializeApp({ projectId: resolvedProjectId });
  }

  if (clientProjectId && hasAdminCert && envProjectId !== clientProjectId) {
    const verifierApp =
      existingApps.find((a) => a.name === 'token-verifier') ||
      initializeApp({ projectId: clientProjectId }, 'token-verifier');
    adminAuth = getAuth(verifierApp);
  } else if (adminApp) {
    adminAuth = getAuth(adminApp);
  }
} catch (err) {
  console.warn('Firebase Admin initialization error:', err.message);
  adminAuth = null;
  db = null;
}

// In-memory fallbacks when Firebase Admin credentials are not configured
const memoryUsers = new Map();
const universityCache = new Map();
const scholarshipCache = new Map();
const programResearchCache = new Map();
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
      drafts_used_this_week: FieldValue.increment(1),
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

async function callGeminiInteractionWithRetry(ai, params, timeoutMs = 75000) {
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
    const currentNow = Date.now();
    if (
      (attempt.model === 'gemini-4-hydrogen' && currentNow < hydrogenBlockedUntil) ||
      (attempt.grounded && currentNow < groundedSearchBlockedUntil)
    ) {
      continue;
    }
    const perAttemptTimeout = attempt.grounded ? 12000 : 75000;
    try {
      const interaction = await callGeminiInteractionWithRetry(
        ai,
        {
          model: attempt.model,
          input: contents,
          ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
          ...(attempt.tools ? { tools: attempt.tools } : {}),
        },
        perAttemptTimeout
      );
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
      const isQuotaOrTimeout =
        status === 429 ||
        status === 504 ||
        error?.code === 'UPSTREAM_TIMEOUT' ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');

      if (isQuotaOrTimeout) {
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
  if (status === 504 || error?.code === 'UPSTREAM_TIMEOUT' || msg.includes('timed out')) {
    return {
      status: 504,
      error: 'UPSTREAM_TIMEOUT',
      message: 'The AI counselor took too long to respond. Please retry or narrow your query slightly.',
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

function parseCompactCriterionEntry(entry, defaultLabel) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const raw = entry.trim();
    if (!raw) return null;
    const pipeIdx = raw.indexOf('|');
    const colonIdx = raw.indexOf(':');
    const sepIdx = pipeIdx !== -1 ? pipeIdx : colonIdx;
    if (sepIdx !== -1) {
      const rawStatus = raw.slice(0, sepIdx).trim();
      const detail = raw.slice(sepIdx + 1).trim() || 'Confirm on official portal.';
      const status = ['Met', 'Needs Confirmation', 'Not Met'].includes(rawStatus)
        ? rawStatus
        : 'Needs Confirmation';
      return { criterion: defaultLabel, status, detail };
    }
    return { criterion: defaultLabel, status: 'Needs Confirmation', detail: raw };
  }
  if (typeof entry === 'object' && entry.detail) {
    const status = ['Met', 'Needs Confirmation', 'Not Met'].includes(String(entry.status || '').trim())
      ? String(entry.status).trim()
      : 'Needs Confirmation';
    return {
      criterion: String(entry.criterion || defaultLabel).trim(),
      status,
      detail: String(entry.detail).trim(),
    };
  }
  return null;
}

function buildNormalizedCriteriaEvaluation(rawCriteria, rawItem, profile = {}) {
  const provided = Array.isArray(rawCriteria) ? rawCriteria : [];

  return ELEVEN_CRITERIA_LABELS.map((label, idx) => {
    const parsed = parseCompactCriterionEntry(provided[idx], label);
    if (parsed) return parsed;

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
  const criteriaEvaluation = buildNormalizedCriteriaEvaluation(
    raw?.criteriaEvaluation || raw?.criteriaStatuses,
    raw,
    profile
  );

  let satisfiedRequirements = normalizeStringArray(raw?.satisfiedRequirements);
  if (satisfiedRequirements.length === 0) {
    satisfiedRequirements = criteriaEvaluation
      .filter((c) => c.status === 'Met')
      .map((c) => `${c.criterion.replace(/^\d+\.\s*/, '')}: ${c.detail}`);
  }

  let uncertainRequirements = normalizeStringArray(raw?.uncertainRequirements);
  if (uncertainRequirements.length === 0) {
    uncertainRequirements = criteriaEvaluation
      .filter((c) => c.status === 'Needs Confirmation')
      .map((c) => `${c.criterion.replace(/^\d+\.\s*/, '')}: ${c.detail}`);
  }

  let unmetRequirements = normalizeStringArray(raw?.unmetRequirements);
  if (unmetRequirements.length === 0) {
    unmetRequirements = criteriaEvaluation
      .filter((c) => c.status === 'Not Met')
      .map((c) => `${c.criterion.replace(/^\d+\.\s*/, '')}: ${c.detail}`);
  }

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
  // - Never Strong Match if unverified without either live search OR verified registry backing, or if major gaps exist
  if (unmetRequirements.length > 0) {
    classification = 'Not Eligible';
    matchPercentage = Math.min(matchPercentage, 48);
  } else if ((!grounded && !registryVerified) || uncertainRequirements.length > 4) {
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
  const registryCandidates = selectRelevantRegistryScholarships({ query: cleanQuery, filters, profile }).slice(0, 10);
  const registryContext = registryCandidates
    .map(
      (c, i) =>
        `${i + 1}. ${c.name} (${c.country}) | ${c.degreeLevels.join('/')} | ${c.amount} | GPA: ${c.academicRequirements} | Lang: ${c.languageRequirements} | URL: ${c.officialUrl}`
    )
    .join('\n');

  const profileSummary = [
    `Full Name: ${profile.fullName || 'Student'}`,
    `Nationality: ${profile.nationality || 'Unknown'}`,
    `Residence / Study: ${profile.residenceCountry || 'Unknown'} / ${profile.currentStudyCountry || 'Unknown'}`,
    `Qualification: ${profile.highestQualification || 'Unknown'} (${profile.currentDegreeLevel || 'Unknown'})`,
    `Discipline: ${profile.academicDiscipline || 'Unknown'}`,
    `Institution: ${profile.currentInstitution || 'Unknown'}`,
    `CGPA: ${profile.cgpa || 'Unknown'} | Grad Year: ${profile.graduationYear || 'Unknown'}`,
    `English: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore || ''}`.trim(),
    `Tests: ${profile.standardizedTestType || 'None'} ${profile.standardizedScore || ''}`.trim(),
    `Research: ${profile.ongoingResearch || 'Unknown'}`,
    `Destinations: ${profile.preferredDestinations || country || 'Any'}`,
    `Target Degree: ${degreeLevel || profile.targetDegree || 'Any'} | Funding: ${fundingType || profile.fundingPreference || 'Any'}`,
    profile.cvSummary ? `CV: ${String(profile.cvSummary).slice(0, 350)}` : '',
  ].filter(Boolean).join('\n- ');

  const systemInstruction = [
    'You are an expert human International Scholarship & Academic Admissions Counselor.',
    `Today is ${todayIso}. Recommend 6 to 8 currently OPEN or UPCOMING (closing >= ${todayIso}) scholarships globally from government, consortium, and university-funded sources. NEVER return closed/expired scholarships.`,
    'Evaluate all 11 criteria (1.Nationality, 2.Qualification, 3.GPA/CGPA, 4.Discipline, 5.Degree, 6.Language/IELTS/MOI, 7.Age, 8.GradYear/Experience, 9.Destination, 10.Funding, 11.Programme Rules). Mark "Not Met" ONLY for confirmed disqualifiers (never for pending English/GRE tests—use "Needs Confirmation"). Never mark Strong Match based solely on field/degree.',
    'Keep every field ultra-concise (short phrases/1 sentence) so JSON generates cleanly and fast. Return ONLY valid JSON, no markdown fences.',
  ].join(' ');

  const prompt = `Search across the Verified Registry and real university-funded fellowships/assistantships worldwide to recommend 6 to 8 open/upcoming (closing >= ${todayIso}) opportunities for this student.

Request: "${cleanQuery || 'Analyze my academic history and recommend the best open scholarships worldwide.'}"
Filters: Country=${country || profile.preferredDestinations || 'Worldwide'} | Degree=${degreeLevel || profile.targetDegree || 'Any'} | Subject=${subject || profile.academicDiscipline || 'Any'} | Funding=${fundingType || profile.fundingPreference || 'Any'}

Profile:
- ${profileSummary}

Verified Registry:
${registryContext}

Return STRICTLY valid JSON:
{
  "counselorBrief": {
    "summary": "2 concise sentences referencing nationality, CGPA, English/MOI status, and destinations.",
    "profileStrengths": ["2 short bullets"],
    "profileGaps": ["2 short bullets"],
    "recommendedStrategy": "1-2 sentence actionable plan."
  },
  "scholarships": [
    {
      "name": "string",
      "provider": "string",
      "country": "string",
      "degreeLevels": ["string"],
      "eligibleDisciplines": ["string"],
      "fundingCoverage": "Fully Funded | Tuition Waiver + Stipend | Tuition Waiver | Partial Funding | Research Grant",
      "amount": "short string",
      "overview": "1 concise sentence",
      "academicRequirements": "short string",
      "languageRequirements": "short string",
      "closingDate": "YYYY-MM-DD or clear upcoming cycle window",
      "deadlineStatus": "Open | Upcoming | Check Official Site",
      "officialUrl": "https://...",
      "classification": "Strong Match | Potential Match | Not Eligible",
      "matchPercentage": number,
      "whyItMatches": "1 concise sentence explaining profile fit",
      "additionalInfoNeeded": ["1-2 short items"],
      "applicationProcedure": ["3 ultra-short steps"],
      "criteriaStatuses": [
        "Met | 4-7 word note",
        "Met | 4-7 word note",
        "Needs Confirmation | 4-7 word note",
        "Met | 4-7 word note",
        "Met | 4-7 word note",
        "Needs Confirmation | 4-7 word note",
        "Needs Confirmation | 4-7 word note",
        "Met | 4-7 word note",
        "Met | 4-7 word note",
        "Met | 4-7 word note",
        "Needs Confirmation | 4-7 word note"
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

const ALLOWED_CHAT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_CHAT_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8 MB decoded

function sanitizeChatAttachment(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'Invalid attachment payload.' };
  const rawMime = String(raw.mimeType || raw.mime_type || '').trim().toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_CHAT_MIME_TYPES.has(mimeType)) {
    return {
      error: `Unsupported file type (${rawMime || 'unknown'}). Upload a PDF, PNG, JPG, or WebP file.`,
    };
  }

  let data = String(raw.data || '').trim();
  const commaIdx = data.indexOf(',');
  if (data.startsWith('data:') && commaIdx !== -1) {
    data = data.slice(commaIdx + 1).trim();
  }
  data = data.replace(/\s+/g, '');

  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data)) {
    return { error: 'Uploaded file data is corrupted or invalid.' };
  }

  const estimatedBytes = Math.floor((data.length * 3) / 4);
  if (estimatedBytes > MAX_ATTACHMENT_BYTES) {
    return { error: 'Each uploaded file must be 8 MB or smaller.' };
  }

  const name = String(raw.name || (mimeType === 'application/pdf' ? 'document.pdf' : 'image')).trim().slice(0, 120);
  return {
    name,
    mimeType,
    data,
    sizeBytes: estimatedBytes,
    blockType: mimeType === 'application/pdf' ? 'document' : 'image',
  };
}

async function handleScholarshipAppChat(req, res, uid) {
  const {
    scholarship = {},
    question = '',
    history = [],
    attachments = [],
    profile = {},
  } = req.body || {};

  const cleanName = String(scholarship?.name || '').trim();
  if (!cleanName) {
    return res.status(400).json({ error: 'Scholarship context is required.' });
  }

  const rawAttachments = Array.isArray(attachments) ? attachments : [];
  if (rawAttachments.length > MAX_CHAT_ATTACHMENTS) {
    return res.status(400).json({ error: `You can upload up to ${MAX_CHAT_ATTACHMENTS} files per message.` });
  }

  const cleanAttachments = [];
  for (const att of rawAttachments) {
    const parsed = sanitizeChatAttachment(att);
    if (parsed.error) {
      return res.status(400).json({ error: 'INVALID_ATTACHMENT', message: parsed.error });
    }
    cleanAttachments.push(parsed);
  }

  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion && cleanAttachments.length === 0) {
    return res.status(400).json({ error: 'Please enter a question or attach a PDF/image to review.' });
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
  const applicantName = String(profile.fullName || '').trim();
  const checklistText = Array.isArray(scholarship.checklistItems) && scholarship.checklistItems.length > 0
    ? scholarship.checklistItems
        .slice(0, 20)
        .map((item) => `[${item.completed ? 'x' : ' '}] ${item.label || item.title || item}`)
        .join('\n')
    : 'Not generated yet.';

  const requiredDocsText = Array.isArray(scholarship.requiredDocuments) && scholarship.requiredDocuments.length > 0
    ? scholarship.requiredDocuments.join('; ')
    : 'Not specified yet — verify on official portal.';

  const criteriaText = Array.isArray(scholarship.criteriaEvaluation) && scholarship.criteriaEvaluation.length > 0
    ? scholarship.criteriaEvaluation
        .slice(0, 11)
        .map((c) => `- ${c.criterion}: ${c.status} (${c.detail})`)
        .join('\n')
    : 'No 11-criteria audit saved yet.';

  const conversationHistory = (Array.isArray(history) ? history : [])
    .slice(-10)
    .map((m) => {
      const role = m?.role === 'user' ? 'Student' : 'Application Guide';
      const filesNote = Array.isArray(m?.attachments) && m.attachments.length > 0
        ? ` [Attached earlier: ${m.attachments.map((f) => f.name).join(', ')}]`
        : '';
      return `${role}${filesNote}: ${String(m?.text || '').slice(0, 1200)}`;
    })
    .join('\n\n');

  const systemInstruction = [
    `You are a dedicated, senior Scholarship Application Guide specifically assigned to help the student complete their application for "${cleanName}" (today is ${todayIso}).`,
    applicantName
      ? `The student's name is ${applicantName}.`
      : 'Do not invent or assume a personal name for the student.',
    'Guide them through every stage of the application process: (1) Eligibility & Track Selection, (2) Document Preparation & Review (CV, Transcript, MOI/IELTS, SOP/Motivation Letter, LORs, Research Proposal), (3) Application Portal Form Completion & Error Troubleshooting, and (4) Submission & Interview Prep.',
    'When the student uploads a PDF or image (such as a CV, transcript, MOI certificate, SOP draft, recommendation letter, official call PDF, or portal screenshot), carefully read and inspect the actual document/image contents. Give concrete, line-by-line or field-by-field feedback, call out exact strengths and issues, and explain what to fix before uploading to the official portal.',
    'Be honest and practical: never guarantee admission or scholarship funding, clearly flag anything that must be verified on the official portal, and end complex guidance with clear next action steps.',
    'Whenever you provide concrete next action steps, assign a realistic target deadline (YYYY-MM-DD, on or after today and before the scholarship closing deadline when known) to each step, AND append a single machine-readable block at the very end of your message in this exact format: <ACTION_TASKS_JSON>[{"title":"Short step title","detail":"1 concise sentence explaining what to do","dueDate":"YYYY-MM-DD"}]</ACTION_TASKS_JSON>. Include 2 to 5 concrete actionable steps. Do NOT mention this tag to the user.',
    'Format replies clearly with concise headings, bullet points, and bold labels where helpful.',
  ].join(' ');

  const effectiveQuestion = cleanQuestion || 'Please carefully analyze the attached file(s) for this scholarship application, highlight key findings or issues, and tell me exact next steps.';

  const contextPrompt = `=== TARGET SCHOLARSHIP APPLICATION ===
- Name: ${cleanName}
- Provider: ${scholarship.provider || 'Official Provider'}
- Country: ${scholarship.country || 'International'}
- Degree Levels: ${(scholarship.degreeLevels || []).join(', ') || 'Verify'}
- Disciplines: ${(scholarship.eligibleDisciplines || []).join(', ') || 'Verify'}
- Funding Coverage: ${scholarship.fundingCoverage || scholarship.amount || 'Verify on official site'}
- Closing Deadline: ${scholarship.closingDate || scholarship.resultDate || 'Check official portal'} (Status: ${scholarship.deadlineStatus || 'Check Official Site'})
- Academic Requirements: ${scholarship.academicRequirements || 'Verify on official portal'}
- Language / MOI Rules: ${scholarship.languageRequirements || 'Verify on official portal'}
- Official URL: ${scholarship.officialUrl || scholarship.portalUrl || 'Not recorded'}
- Current Tracker Stage: ${scholarship.status || 'Saved'}
- Match Assessment: ${scholarship.classification || 'Unscored'}${typeof scholarship.matchPercentage === 'number' ? ` (${scholarship.matchPercentage}%)` : ''}
- Required Documents: ${requiredDocsText}

11-Criteria Audit:
${criteriaText}

Application Checklist Progress:
${checklistText}

=== STUDENT DOCUMENT VAULT PROFILE ===
- Full Name: ${profile.fullName || 'Unspecified'}
- Nationality: ${profile.nationality || 'Unspecified'} | Residence: ${profile.residenceCountry || 'Unspecified'} | Study Country: ${profile.currentStudyCountry || 'Unspecified'}
- Highest Qualification: ${profile.highestQualification || 'Unspecified'} (${profile.currentDegreeLevel || 'Unspecified'}) from ${profile.currentInstitution || 'Unspecified'}
- Discipline: ${profile.academicDiscipline || 'Unspecified'} | CGPA: ${profile.cgpa || 'Unspecified'} | Graduation Year: ${profile.graduationYear || 'Unspecified'}
- English Status: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore || ''}
- Standardized Tests: ${profile.standardizedTestType || 'None'} ${profile.standardizedScore || ''}
- Research Focus: ${profile.ongoingResearch || 'Unspecified'}
- Preferred Destinations: ${profile.preferredDestinations || 'Unspecified'}
- Target Degrees: ${profile.targetDegree || 'Unspecified'} | Funding Goal: ${profile.fundingPreference || 'Unspecified'}
- Vault Documents Attached: CV=${profile.cvSummary ? 'Yes' : 'Missing'} | SOP=${profile.hasSop || profile.sopSummary ? 'Yes' : 'Missing'} | Research Proposal=${profile.hasProposal || profile.proposalSummary ? 'Yes' : 'Missing'}
${profile.cvSummary ? `- CV Content:\n${String(profile.cvSummary).slice(0, 3500)}` : ''}
${profile.sopSummary ? `- SOP Draft Excerpt:\n${String(profile.sopSummary).slice(0, 1200)}` : ''}
${profile.proposalSummary ? `- Research Proposal Excerpt:\n${String(profile.proposalSummary).slice(0, 1200)}` : ''}

${conversationHistory ? `=== CONVERSATION HISTORY ===\n${conversationHistory}\n` : ''}${cleanAttachments.length > 0 ? `=== ATTACHED FILES IN THIS MESSAGE ===\n${cleanAttachments.map((f, i) => `${i + 1}. ${f.name} (${f.mimeType})`).join('\n')}\n` : ''}
=== STUDENT MESSAGE ===
${effectiveQuestion}`;

  const inputBlocks = [
    ...cleanAttachments.map((f) => ({
      type: f.blockType,
      mime_type: f.mimeType,
      data: f.data,
    })),
    {
      type: 'text',
      text: contextPrompt,
    },
  ];

  const { response, modelUsed } = await generateWithFallback(ai, {
    contents: inputBlocks,
    config: { systemInstruction },
    allowUngroundedFallback: false,
  });

  await deductUserQuota(uid, tier, userRef);

  let rawAnswer = (response?.text || '').trim();
  const suggestedTasks = [];
  const tasksTagMatch = rawAnswer.match(/<ACTION_TASKS_JSON>\s*([\s\S]*?)\s*<\/ACTION_TASKS_JSON>/i);
  if (tasksTagMatch) {
    rawAnswer = rawAnswer.replace(tasksTagMatch[0], '').trim();
    const parsedArr = extractJSONArray(tasksTagMatch[1]);
    if (Array.isArray(parsedArr)) {
      const todayMs = Date.parse(todayIso);
      for (const item of parsedArr.slice(0, 5)) {
        const title = String(item?.title || '').trim().slice(0, 120);
        if (!title) continue;
        const detail = String(item?.detail || '').trim().slice(0, 240);
        const rawDue = String(item?.dueDate || '').trim();
        let dueDate = '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawDue)) {
          const parsedDue = Date.parse(rawDue);
          if (!Number.isNaN(parsedDue) && parsedDue >= todayMs) {
            dueDate = rawDue;
          }
        }
        if (!dueDate) {
          const fallback = new Date(todayMs + (suggestedTasks.length + 1) * 2 * 24 * 60 * 60 * 1000);
          dueDate = fallback.toISOString().slice(0, 10);
        }
        suggestedTasks.push({ title, detail, dueDate });
      }
    }
  }

  return res.status(200).json({
    answer: rawAnswer,
    suggestedTasks,
    modelUsed,
    attachmentsAnalyzed: cleanAttachments.map((f) => ({
      name: f.name,
      mimeType: f.mimeType,
    })),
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

async function handleProgramCatalog(req, res) {
  const { umbrellaKey = 'all', moiFilter = 'all', query = '', profile = {} } = req.body || {};
  const programs = getCatalogProgramsForProfile({
    umbrellaKey,
    moiFilter,
    query,
    profile,
  });

  const allForCounts = getCatalogProgramsForProfile({ umbrellaKey, moiFilter: 'all', query, profile });
  const moiCounts = {
    all: allForCounts.length,
    moi_accepted: allForCounts.filter((p) => p.moiStatus === 'moi_accepted').length,
    conditional: allForCounts.filter((p) => p.moiStatus === 'conditional').length,
    ielts_required: allForCounts.filter((p) => p.moiStatus === 'ielts_required').length,
  };

  return res.status(200).json({
    programs,
    umbrellas: getUmbrellaCounts(),
    totalCatalogCount: VERIFIED_SUB_PROGRAMS.length,
    moiCounts,
  });
}

function buildProgramResearchCacheKey({ umbrellaKey, customQuery, moiPreference, profile }) {
  return [
    slugify(umbrellaKey || 'all'),
    slugify(moiPreference || 'all'),
    slugify(customQuery || 'default'),
    slugify(profile.nationality || 'any'),
    slugify(profile.cgpa || 'any'),
    slugify(profile.englishTestType || 'any'),
    slugify(String(profile.cvSummary || '').slice(0, 120) || 'nocv'),
  ].join('_');
}

function findMatchingSubProgram(name = '', acronym = '', officialUrl = '') {
  const cleanName = String(name || '').toLowerCase().trim();
  const cleanAcronym = String(acronym || '').toLowerCase().trim();
  const cleanUrl = String(officialUrl || '').toLowerCase().trim();

  return (
    VERIFIED_SUB_PROGRAMS.find((entry) => {
      if (cleanAcronym && entry.acronym.toLowerCase() === cleanAcronym) return true;
      if (cleanName && (entry.programName.toLowerCase().includes(cleanName) || cleanName.includes(entry.programName.toLowerCase()))) return true;
      if (cleanName && entry.acronym.length >= 3 && new RegExp(`\\b${entry.acronym.toLowerCase()}\\b`).test(cleanName)) return true;
      try {
        if (cleanUrl && entry.officialUrl && cleanUrl.includes(new URL(entry.officialUrl).hostname)) return true;
      } catch {
        // ignore invalid url
      }
      return false;
    }) || null
  );
}

async function handleProgramDeepResearch(req, res, uid) {
  const {
    umbrellaKey = 'all',
    umbrellaName = '',
    customQuery = '',
    moiPreference = 'prefer_moi',
    profile = {},
    count = 10,
    forceRefresh = false,
  } = req.body || {};

  const targetCount = Math.max(6, Math.min(12, Number(count) || 10));
  const resolvedUmbrellaKey = umbrellaKey && umbrellaKey !== 'all'
    ? umbrellaKey
    : findUmbrellaKeyForScholarship({ name: umbrellaName }) || 'all';

  const cacheKey = buildProgramResearchCacheKey({
    umbrellaKey: resolvedUmbrellaKey,
    customQuery,
    moiPreference,
    profile,
  });

  if (!forceRefresh) {
    const cached = programResearchCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < FOURTEEN_DAYS_MS) {
      return res.status(200).json({ ...cached, cached: true });
    }
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY_MISSING',
      message: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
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
  const nationality = profile.nationality || 'International student';
  const catalogPool = getCatalogProgramsForProfile({
    umbrellaKey: resolvedUmbrellaKey,
    profile,
    moiFilter: 'all',
    query: '',
  }).slice(0, 20);

  const catalogReference = catalogPool
    .map(
      (p, i) =>
        `${i + 1}. [${p.acronym}] ${p.programName} (${p.countries}) | Umbrella: ${p.umbrellaName} | MOI: ${p.moiStatus} | Deadline: ${p.deadline} | URL: ${p.officialUrl}`
    )
    .join('\n');

  const fullProfileText = [
    `Full Name: ${profile.fullName || 'Applicant'}`,
    `Nationality / Location: ${nationality} / ${profile.residenceCountry || nationality}`,
    `Highest Degree & Institution: ${profile.highestQualification || 'Not specified'} — ${profile.currentInstitution || 'Not specified'} (Grad Year: ${profile.graduationYear || 'Unspecified'})`,
    `CGPA / GPA: ${profile.cgpa || 'Not specified'}`,
    `English Proficiency Status: ${profile.englishTestType || 'Not Taken Yet'} ${profile.englishScore ? `(${profile.englishScore})` : ''}`.trim(),
    `Standardized Tests: ${profile.standardizedTestType || 'None'} ${profile.standardizedScore ? `(${profile.standardizedScore})` : ''}`.trim(),
    `Target Degree: ${profile.targetDegree || "Master's / MSc"}`,
    `Target Fields / Discipline: ${profile.academicDiscipline || 'Computer Science, AI, Data Science'}`,
    `Preferred Destinations: ${profile.preferredDestinations || 'Europe, Worldwide'}`,
    `Funding Preference: ${profile.fundingPreference || 'Fully Funded'}`,
    `Research Interests & Experience: ${profile.ongoingResearch || 'Not specified'}`,
    profile.cvSummary ? `Full CV / Publications / Startups / Projects:\n${String(profile.cvSummary).slice(0, 3200)}` : '',
    profile.sopSummary ? `SOP Context:\n${String(profile.sopSummary).slice(0, 700)}` : '',
    profile.proposalSummary ? `Research Proposal Context:\n${String(profile.proposalSummary).slice(0, 600)}` : '',
  ].filter(Boolean).join('\n');

  const moiInstruction =
    moiPreference === 'moi_accepted'
      ? `Strongly prioritize programmes where Medium of Instruction (MOI) is accepted for ${nationality}, and clearly flag any programme where MOI is NOT accepted.`
      : moiPreference === 'ielts_required'
        ? 'Include top programmes accepting IELTS/TOEFL scores.'
        : `Include the strongest matches across MOI-friendly and IELTS-required tracks, and clearly flag whether MOI is accepted for ${nationality}.`;

  const scopeDesc = resolvedUmbrellaKey !== 'all'
    ? `ONLY inside the "${umbrellaName || catalogPool[0]?.umbrellaName || resolvedUmbrellaKey}" umbrella (list distinct individual programmes/tracks under it!)`
    : 'Across Erasmus Mundus Joint Masters (EMJM), European English-taught MSc programs, and applied AI / Research Master’s or Direct PhD tracks';

  const systemInstruction = [
    `You are an experienced graduate admissions advisor advising an applicant on ${todayIso}.`,
    `Search and evaluate ${targetCount} real, currently open/upcoming 2027–2028 / 2027–2029 programmes ${scopeDesc}.`,
    'ONLY use official consortium or university URLs (never third-party blogs).',
    'For every programme, be brutally honest about the exact MOI rule for the applicant’s nationality ("moi_accepted", "conditional", or "ielts_required"). Never claim MOI is accepted when a programme mandates IELTS/TOEFL.',
    'Explain Selection Weighting (grades vs. research/publications/industry experience) and write ONE crisp, specific sentence explaining why this exact student’s CV/profile (reference their actual CGPA, papers, citations, apps, startups, or research from their Vault!) is competitive or what gap to close.',
    'Keep each string concise so all JSON items return quickly. Respond ONLY with valid JSON, no markdown fences.',
  ].join(' ');

  const prompt = `Applicant Profile & Document Vault:
${fullProfileText}

Research Scope: ${scopeDesc}
MOI Guidance: ${moiInstruction}
${customQuery ? `Custom Request: "${customQuery}"` : ''}

Verified Official Catalog Candidates (prefer these verified URLs and add other real official tracks if helpful):
${catalogReference}

Return STRICTLY valid JSON:
{
  "advisorSummary": "2-3 concise sentences summarizing this student's competitiveness (mentioning real details from their CV/CGPA/publications/MOI status) and concrete next step.",
  "programs": [
    {
      "acronym": "short code (e.g. EMAI, BDMA, ELTE, Padua)",
      "programName": "Official Programme Name & University/Consortium",
      "umbrellaName": "Parent scholarship/umbrella name",
      "countries": "Country or Countries",
      "officialUrl": "https://official-university-or-consortium-url",
      "deadline": "Upcoming 2027-2028/2027-2029 deadline window",
      "fundingType": "Concise funding type (full stipend / tuition waiver / partial)",
      "moiStatus": "moi_accepted | conditional | ielts_required",
      "moiRuleForNationality": "Exact 1-sentence MOI rule specifically for ${nationality}",
      "selectionWeighting": "Grades % vs Research/Experience % breakdown (1 concise line)",
      "competitiveReason": "1 crisp sentence referencing this student's actual CGPA, publications, startups/projects, or research fit",
      "targetFields": ["3-4 tags"],
      "matchPercentage": 85,
      "matchTier": "Strong Match | Potential Match | Needs IELTS / TOEFL | Reach / Verify"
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
  const rawPrograms = Array.isArray(parsedObj?.programs)
    ? parsedObj.programs
    : extractJSONArray(rawText);

  if (!Array.isArray(rawPrograms) || rawPrograms.length === 0) {
    return res.status(502).json({
      error: 'PROGRAM_RESEARCH_PARSE_FAILED',
      message: 'Could not parse structured program comparison results. Please retry.',
    });
  }

  const verifiedAt = Date.now();
  const programs = rawPrograms.slice(0, 12).map((item, idx) => {
    const matched = findMatchingSubProgram(item?.programName, item?.acronym, item?.officialUrl);
    const rawMoi = String(item?.moiStatus || '').toLowerCase().trim();
    const moiStatus = ['moi_accepted', 'conditional', 'ielts_required'].includes(rawMoi)
      ? rawMoi
      : matched?.moiStatus || 'conditional';

    const rawUrl = String(item?.officialUrl || '').trim();
    const officialUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : matched?.officialUrl || sources[idx]?.uri || '';

    const rawScore = Number(item?.matchPercentage);
    const matchPercentage = Number.isFinite(rawScore)
      ? Math.max(40, Math.min(98, Math.round(rawScore)))
      : 78;

    let matchTier = String(item?.matchTier || '').trim();
    if (!['Strong Match', 'Potential Match', 'Needs IELTS / TOEFL', 'Reach / Verify'].includes(matchTier)) {
      matchTier = matchPercentage >= 84 ? 'Strong Match' : moiStatus === 'ielts_required' ? 'Needs IELTS / TOEFL' : 'Potential Match';
    }

    return {
      id: matched?.id || `ai_prog_${slugify(item?.acronym || item?.programName)}_${idx}`,
      acronym: String(item?.acronym || matched?.acronym || '').trim(),
      programName: String(item?.programName || matched?.programName || 'Unnamed Programme').trim(),
      umbrellaKey: matched?.umbrellaKey || resolvedUmbrellaKey || 'all',
      umbrellaName: String(item?.umbrellaName || matched?.umbrellaName || umbrellaName || 'Matched Graduate Programme').trim(),
      countries: String(item?.countries || matched?.countries || 'Europe').trim(),
      universities: matched?.universities || '',
      degreeLevel: matched?.degreeLevel || profile.targetDegree || "Master's / MSc",
      officialUrl,
      deadline: String(item?.deadline || matched?.deadline || 'Verify 2027–2028 cycle on portal').trim(),
      deadlineCycle: matched?.deadlineCycle || '2027–2028 / 2027–2029 Intake',
      fundingType: String(item?.fundingType || matched?.fundingType || 'Check official portal').trim(),
      moiStatus,
      moiRuleForNationality: String(item?.moiRuleForNationality || matched?.moiRule || 'Verify MOI rule directly on official portal.').trim(),
      selectionWeighting: String(item?.selectionWeighting || matched?.selectionWeighting || 'Holistic academic & research evaluation.').trim(),
      competitiveReason: String(item?.competitiveReason || matched?.competitivenessAngle || '').trim(),
      targetFields: normalizeStringArray(item?.targetFields).length > 0
        ? normalizeStringArray(item?.targetFields)
        : matched?.targetFields || [],
      matchPercentage,
      matchTier,
      sourceVerified: Boolean(matched || grounded),
      isAiDeepResearch: true,
    };
  });

  await deductUserQuota(uid, tier, userRef);

  const resultPayload = {
    advisorSummary: String(parsedObj?.advisorSummary || '').trim(),
    programs,
    sources,
    grounded,
    modelUsed,
    umbrellaKey: resolvedUmbrellaKey,
    cachedAt: verifiedAt,
    cached: false,
  };

  programResearchCache.set(cacheKey, resultPayload);
  return res.status(200).json(resultPayload);
}

async function handleFindProfEmail(req, res) {
  const { name, university, department = '', country = '' } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanUni = String(university || '').trim();
  if (!cleanName || !cleanUni) {
    return res.status(400).json({ error: 'INVALID_INPUT', message: 'Professor name and university are required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_SECRET_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY_MISSING', message: 'Gemini API key is not configured.' });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${cleanName} ${cleanUni} ${department} official email`)}`;

  // 1) Try Gemini grounded web search first when not currently quota-blocked
  if (Date.now() >= groundedSearchBlockedUntil) {
    try {
      const groundedPrompt = `Search the official university faculty directory or lab homepage for Professor ${cleanName} at ${cleanUni}${department ? ` (${department})` : ''}${country ? `, ${country}` : ''}.
Find their official publicly listed academic email address.
CRITICAL RULES:
- Return ONLY a valid email address that actually appears on an official university/faculty web page in search results.
- NEVER guess or fabricate an email pattern.
- Respond STRICTLY as a single JSON object:
{"email":"verified@university.edu or empty string","sourceUrl":"https://... or empty string","sourceTitle":"page title or empty string","note":"short explanation"}`;

      const { response, grounded } = await generateWithFallback(ai, {
        contents: groundedPrompt,
        config: {
          systemInstruction: 'You are a factual academic directory lookup API. Respond strictly with valid JSON. Never guess unverified email addresses.',
          tools: [{ googleSearch: {} }],
        },
        allowUngroundedFallback: false,
      });

      const sources = extractGroundingSources(response?.interaction);
      const rawText = String(response?.text || '').trim();
      const match = rawText.match(/\{[\s\S]*\}/);
      let parsed = null;
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch {
          parsed = null;
        }
      }

      const rawEmail = String(parsed?.email || '').trim();
      if (grounded && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        const sourceUrl =
          (parsed?.sourceUrl && /^https?:\/\//i.test(parsed.sourceUrl.trim()) ? parsed.sourceUrl.trim() : '') ||
          sources[0]?.uri ||
          '';
        const sourceTitle = String(parsed?.sourceTitle || sources[0]?.title || 'Official Directory').trim();
        return res.status(200).json({
          email: rawEmail,
          verified: true,
          grounded: true,
          sourceUrl,
          sourceTitle,
          searchUrl,
          note: String(parsed?.note || `Verified via ${sourceTitle}`).trim(),
        });
      }
    } catch {
      // Fall through to live official university page verification
    }
  }

  // 2) Live Official Faculty Page Verification (works even without Gemini Search grounding quota)
  // Ask the model for candidate official HTTPS faculty directory/profile URLs, then fetch and verify live HTML.
  const urlPrompt = `List up to 6 likely official HTTPS university faculty profile, lab homepage, or department directory URLs for Professor ${cleanName} at ${cleanUni}${department ? ` (${department})` : ''}${country ? `, ${country}` : ''}.
Also provide the university's official root domain (e.g. "bu.edu", "sjsu.edu", "mit.edu").
Respond STRICTLY as a single JSON object (no markdown):
{"domain":"university.edu","candidateUrls":["https://..."]}`;

  let candidateUrls = [];
  let expectedDomain = '';

  try {
    const { response } = await generateWithFallback(ai, {
      contents: urlPrompt,
      config: {
        systemInstruction: 'You are a JSON API that returns official university faculty profile URLs. Output valid JSON only.',
      },
      allowUngroundedFallback: false,
    });
    const rawText = String(response?.text || '').trim();
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      expectedDomain = String(parsed?.domain || '').trim();
      candidateUrls = Array.isArray(parsed?.candidateUrls) ? parsed.candidateUrls : [];
    }
  } catch {
    // ignore and still return helpful directory search link
  }

  const verifiedMatch = await verifyProfEmailFromOfficialPages({
    name: cleanName,
    expectedDomain,
    candidateUrls,
  });

  if (verifiedMatch?.email) {
    return res.status(200).json({
      email: verifiedMatch.email,
      verified: true,
      grounded: true,
      sourceUrl: verifiedMatch.sourceUrl,
      sourceTitle: verifiedMatch.sourceTitle,
      searchUrl,
      note: `Verified directly on ${verifiedMatch.sourceTitle}.`,
    });
  }

  return res.status(200).json({
    email: '',
    verified: false,
    grounded: false,
    sourceUrl: '',
    sourceTitle: '',
    searchUrl,
    note: 'Could not read an official email automatically from the university page — click Search Directory to grab it in one click.',
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Strictly require & verify Firebase Auth Bearer ID token; never trust req.body.uid.
  const authHeader = String(req.headers?.authorization || '');
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = bearerMatch ? bearerMatch[1].trim() : '';

  if (!idToken) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication required. Please sign in with your Google or cloud account.',
    });
  }

  if (!adminAuth) {
    return res.status(500).json({
      error: 'AUTH_MISCONFIGURED',
      message: 'Server authentication verification is not configured.',
    });
  }

  let decodedToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(idToken);
  } catch (err) {
    const reason = typeof err?.code === 'string' && err.code ? err.code : 'invalid_token';
    console.warn('verifyIdToken failed:', reason, err?.message || err);
    return res.status(401).json({
      error: 'INVALID_TOKEN',
      reason,
      message: 'Invalid or expired authentication token. Please sign in again.',
    });
  }

  const uid = decodedToken?.uid;
  if (!uid) {
    return res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'Invalid authentication token payload.',
    });
  }

  const { action, prompt, systemPrompt } = req.body || {};
  if (action === 'program_catalog') {
    try {
      return await handleProgramCatalog(req, res);
    } catch (err) {
      console.error('Program Catalog Error:', err.message);
      return res.status(500).json({ error: 'CATALOG_FAILED', message: err.message });
    }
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
    if (action === 'program_deep_research') {
      return await handleProgramDeepResearch(req, res, uid);
    }
    if (action === 'scholarship_app_chat') {
      return await handleScholarshipAppChat(req, res, uid);
    }
    if (action === 'find_prof_email') {
      return await handleFindProfEmail(req, res);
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