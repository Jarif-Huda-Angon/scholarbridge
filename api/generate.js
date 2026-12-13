// api/generate.js
import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';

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

function extractGroundingSources(response) {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set();
  const sources = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ uri, title });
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

async function callGeminiWithRetry(ai, requestParams) {
  const delays = [750, 1500];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await ai.models.generateContent(requestParams);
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
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('NOT_FOUND')
  );
}

async function generateWithFallback(ai, { contents, config, allowUngroundedFallback = false }) {
  const attempts = [
    { model: 'gemini-4-hydrogen', config, grounded: Boolean(config?.tools?.length) },
    { model: 'gemini-3.5-flash-lite', config, grounded: Boolean(config?.tools?.length) },
  ];

  if (allowUngroundedFallback && config?.tools?.length) {
    const { tools: _ignoredTools, ...configWithoutTools } = config;
    attempts.push({
      model: 'gemini-3.5-flash-lite',
      config: configWithoutTools,
      grounded: false,
    });
  }

  let lastError = null;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const response = await callGeminiWithRetry(ai, {
        model: attempt.model,
        contents,
        config: attempt.config,
      });
      return {
        response,
        modelUsed: attempt.model,
        grounded: attempt.grounded,
      };
    } catch (error) {
      lastError = error;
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
- Applicant Profile: Target Degree = ${degree}. ${cgpa} ${research}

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
  const sources = extractGroundingSources(response);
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