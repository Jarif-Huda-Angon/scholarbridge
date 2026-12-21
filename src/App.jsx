import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search, BookOpen, User, CheckCircle, AlertTriangle,
  Copy, X, GraduationCap, BarChart3, LayoutDashboard,
  Briefcase, Globe, FileText, Plus, Send, Calendar,
  Building2, BrainCircuit, MessageSquare, PenTool, UploadCloud,
  Loader2, Sparkles, Menu, UserPlus, GitBranch, Save, ChevronRight,
  PieChart, TrendingUp, Clock, Award, Bell,
  Mail, Lock, LogOut, ExternalLink, ShieldCheck, RefreshCw, ArrowRight, Trash2
} from 'lucide-react';

// --- FIREBASE AUTHENTICATION & FIRESTORE (with local fallback) ---
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  auth,
  db,
  isFirebaseConfigured,
  firebaseProjectId,
  firestoreDatabaseId,
  OperationType,
  handleFirestoreError,
  isPermissionDeniedError,
  getApiAuthHeaders,
} from './firebase';
import {
  buildWorkspaceWritePayload,
  formatWorkspaceSyncError,
  inspectWorkspaceWritePayload,
  isTokenEmailVerifiedMismatch,
  shouldRetryWithTokenRefresh,
} from './utils/firestoreSync';
import LandingScreen from './LandingScreen';
import ScholarshipWorkspace from './components/ScholarshipWorkspace';
import CommandDashboard from './components/CommandDashboard';
import GmailOutreachBar from './components/GmailOutreachBar';
import {
  SCHOLARSHIP_STATUSES,
  DEGREE_LEVEL_OPTIONS,
  CURRENT_DEGREE_LEVEL_OPTIONS,
  DEFAULT_PREFERRED_DESTINATIONS,
  DESTINATION_GROUPS,
  FUNDING_TYPE_OPTIONS,
  ENGLISH_TEST_OPTIONS,
  STANDARDIZED_TEST_OPTIONS,
  addMultiValueItem,
  getScholarshipProfileRequirements,
  normalizeScholarshipRecord,
  normalizeScholarshipStatus,
  normalizeExternalUrl,
  parseMultiValueList,
  subProgramToScholarshipRecord,
  toggleMultiValueItem,
} from './utils/scholarships';

const LOCAL_SESSION_KEY = 'scholarbridge_local_session';
const LOCAL_USERS_KEY = 'scholarbridge_local_users';
const LOCAL_DATA_PREFIX = 'scholarbridge_workspace_';
const MOMENTUM_STORAGE_KEY = 'scholarbridge_momentum_streak_v1';

const getLocalDayKey = (ts = Date.now()) => {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getYesterdayDayKey = (ts = Date.now()) => {
  const d = new Date(ts);
  d.setDate(d.getDate() - 1);
  return getLocalDayKey(d.getTime());
};

const loadMomentumState = () => {
  try {
    const raw = localStorage.getItem(MOMENTUM_STORAGE_KEY);
    if (!raw) return { lastActionDate: null, streakDays: 0, actionsToday: 0, totalActions: 0 };
    const parsed = JSON.parse(raw);
    return {
      lastActionDate: typeof parsed?.lastActionDate === 'string' ? parsed.lastActionDate : null,
      streakDays: Math.max(0, Number(parsed?.streakDays) || 0),
      actionsToday: Math.max(0, Number(parsed?.actionsToday) || 0),
      totalActions: Math.max(0, Number(parsed?.totalActions) || 0),
    };
  } catch {
    return { lastActionDate: null, streakDays: 0, actionsToday: 0, totalActions: 0 };
  }
};

const EMAIL_PURPOSE_OPTIONS = [
  {
    id: 'research_collab_funding',
    label: 'Research + Collab + Funding (Recommended)',
    shortLabel: 'Collab & Funding',
    description: 'Start with their research, suggest collaboration, and eagerly ask about any funding/GRA/grant',
    instruction:
      'First engage thoughtfully with their research paper, then propose a genuine research collaboration connecting your background, and clearly ask whether they have any upcoming funded positions (GRA/RA/fellowship/lab grant) — politely expressing that you would be eager and grateful to apply and join their group if funding is available.',
  },
  {
    id: 'funding_grants',
    label: 'Ask for Specific Funding / Grants',
    shortLabel: 'Funding / Grants',
    description: 'Ask directly about GRA, TA, lab grants, fellowships, or funded seats',
    instruction:
      'Lead with genuine engagement in their research, connect your Document Vault strengths, and politely ask about specific funding opportunities in their lab such as a Graduate Research Assistantship (GRA), Teaching Assistantship (TA), lab grant, or funded fellowship — making clear you are eager to apply if funded support is available.',
  },
  {
    id: 'program_supervisor',
    label: 'Ask for Specific Program Supervisor',
    shortLabel: 'Program Supervisor',
    description: 'Request supervision for your target MSc/PhD or scholarship program',
    instruction:
      'Lead with their research work, connect your relevant background from the Document Vault, and respectfully ask if they are accepting graduate students as a supervisor/advisor for the specified target degree or scholarship program — noting you would gladly apply with their supervision and welcome any available funding guidance.',
  },
  {
    id: 'research_collab',
    label: 'Ask for Research Collaboration',
    shortLabel: 'Collaboration',
    description: 'Focus on joint research, datasets, or co-authored papers',
    instruction:
      'Lead with a specific technical/research insight from their paper, connect it to your ongoing research and publications/projects from the Document Vault, and propose a concrete way to collaborate on ongoing research or a future paper — while remaining politely open if they also have related lab openings.',
  },
  {
    id: 'any_opportunity',
    label: 'Ask for Any Opportunity',
    shortLabel: 'Any Opportunity',
    description: 'Open inquiry for any funded role, supervision, internship, or lab opening',
    instruction:
      'Lead with genuine appreciation and a specific observation from their research, connect your academic profile from the Document Vault, and politely ask if they have any suitable opportunity in their group — whether funded graduate admission, research assistantship, collaboration, or visiting research — stating you are eagerly open to contributing.',
  },
  {
    id: 'phd_ms_opportunity',
    label: 'Ask for PhD or MS Opportunity',
    shortLabel: 'PhD / MS Opportunity',
    description: 'Inquire directly about upcoming PhD or MS openings and lab funding',
    instruction:
      'Lead with genuine, specific engagement with their recent research paper, connect your academic preparation, publications, and projects from the Document Vault, and clearly ask whether they anticipate recruiting prospective PhD or MS students (or have funded GRA/TA/fellowship positions available) for the upcoming intake — warmly expressing that you would be eager to apply and contribute to their lab.',
  },
];

const getStoredLocalUser = () => {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getLocalUsers = () => {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

// --- SECURE API ENGINE (Routed to Express /api/generate with Firebase ID Token) ---
const fetchFromGemini = async (prompt, systemPrompt = "You are a helpful AI.") => {
  if (!isFirebaseConfigured || !auth?.currentUser) {
    return "Error: Cloud sign-in required. Please sign in with Google to use AI features.";
  }

  try {
    const headers = await getApiAuthHeaders();
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        systemPrompt,
      })
    });

    const data = await response.json();

    if (response.status === 403 && data.error === 'LIMIT_REACHED') {
      return "⚠️ Weekly limit reached. Please upgrade to Pro for unlimited access.";
    }

    if (!response.ok) throw new Error(data.message || data.error || 'Server Error');

    return data.text;
  } catch (error) {
    console.error("Secure Relay Error:", error);
    return error?.message || "Sorry, the backend encountered an error. Please try again.";
  }
};

const extractJSON = (text) => {
  try {
    const match = text.match(/\[[\s\S]*\]/);
    if (match) return JSON.parse(match[0]);
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const key in parsed) if (Array.isArray(parsed[key])) return parsed[key];
    }
    return parsed;
  } catch { return null; }
};

const getLocalWorkspace = (uid) => {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_DATA_PREFIX}${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveLocalWorkspaceBackup = (uid, payload) => {
  if (!uid || !payload) return;
  try {
    localStorage.setItem(`${LOCAL_DATA_PREFIX}${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota errors during backup mirror
  }
};

const ALLOWED_VAULT_KEYS = [
  'fullName', 'nationality', 'residenceCountry', 'currentStudyCountry',
  'highestQualification', 'currentDegreeLevel', 'academicDiscipline',
  'currentInstitution', 'graduationYear', 'cgpa', 'targetDegree',
  'englishTestType', 'englishScore', 'standardizedTestType', 'standardizedScore',
  'preferredDestinations', 'fundingPreference', 'ongoingResearch',
  'cvText', 'sopText', 'proposalText', 'googleScholar', 'github', 'customLinks',
];

const stripUndefinedDeep = (value) => {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stripUndefinedDeep(item)));
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    // Preserve Firestore FieldValue sentinels such as serverTimestamp()
    return value;
  }
  const cleaned = {};
  for (const [key, val] of Object.entries(value)) {
    if (val !== undefined) {
      cleaned[key] = stripUndefinedDeep(val);
    }
  }
  return cleaned;
};

const sanitizeVaultForFirestore = (rawVault = {}) => {
  const safe = {};
  for (const key of ALLOWED_VAULT_KEYS) {
    if (key === 'customLinks') {
      safe.customLinks = Array.isArray(rawVault?.customLinks)
        ? rawVault.customLinks.slice(0, 30).map((item) => stripUndefinedDeep(item))
        : [];
    } else {
      safe[key] = rawVault?.[key] !== undefined && rawVault?.[key] !== null ? String(rawVault[key]) : '';
    }
  }
  return safe;
};

const hasMeaningfulWorkspaceData = (data) => {
  if (!data || typeof data !== 'object') return false;
  const v = data.vaultData || {};
  const hasVaultContent = Object.entries(v).some(([key, val]) => {
    if (key === 'preferredDestinations') return false;
    if (Array.isArray(val)) return val.length > 0;
    return String(val || '').trim().length > 0;
  });
  if (hasVaultContent) return true;
  if (data.drafts && typeof data.drafts === 'object' && Object.keys(data.drafts).length > 0) return true;
  if (Array.isArray(data.professors) && data.professors.some((p) => p?.id && p.id !== 'p1')) return true;
  if (Array.isArray(data.targetUniversities) && data.targetUniversities.some((u) => u?.id && u.id !== 'u1')) return true;
  if (Array.isArray(data.targetCountries) && data.targetCountries.some((c) => c?.id && c.id !== 'c1')) return true;
  if (Array.isArray(data.scholarships) && data.scholarships.some((s) => s?.id && s.id !== 's1')) return true;
  return false;
};

const findLocalWorkspaceForMigration = (userEmail = '', uid = '') => {
  try {
    const candidateUids = new Set();
    if (uid) candidateUids.add(uid);
    const normalizedEmail = String(userEmail || '').trim().toLowerCase();
    if (normalizedEmail) {
      const localUsers = getLocalUsers();
      if (localUsers?.[normalizedEmail]?.uid) {
        candidateUids.add(localUsers[normalizedEmail].uid);
      }
      candidateUids.add(`local_${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`);
    }
    let best = null;
    for (const candidateUid of candidateUids) {
      const ws = getLocalWorkspace(candidateUid);
      if (ws && hasMeaningfulWorkspaceData(ws)) {
        if (!best || (ws.lastSync || 0) >= (best.lastSync || 0)) {
          best = ws;
        }
      }
    }
    return best;
  } catch {
    return null;
  }
};

const buildNewProf = (profData) => {
  const now = Date.now();
  return {
    ...profData,
    id: `p${now}_${Math.random().toString(36).slice(2, 7)}`,
    researchTags: Array.isArray(profData.researchTags) ? profData.researchTags : (profData.researchTags || '').split(',').map(t => t.trim()),
    matchScore: profData.matchScore || Math.floor(Math.random() * (99 - 75 + 1) + 75),
    lastContactedDate: profData.statusPhase === 'Contacted' ? now : null
  };
};

const buildNewScholarship = (schData) => normalizeScholarshipRecord({
  ...schData,
  id: schData.id || `s${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
});

// --- INITIAL DATABASE SCHEMA (Fallbacks for new users) ---
const initialProfessors = [
  { id: 'p1', name: 'Dr. Alan Turing', university: 'MIT', department: 'CSAIL', country: 'US', researchTags: ['LLM', 'Multi-Agent'], matchScore: 95, statusPhase: 'Draft Ready', lastContactedDate: Date.now() - (2 * 24 * 60 * 60 * 1000), latestPaper: 'Scalable LLM Orchestration in Edge Environments' }
];
const initialUniversities = [{ id: 'u1', name: 'MIT', country: 'US' }];
const initialCountries = [{ id: 'c1', name: 'US' }];
const initialScholarships = [
  normalizeScholarshipRecord({
    id: 's1',
    name: 'MEXT University Recommendation',
    provider: 'MEXT Japan',
    country: 'Japan',
    portalUrl: 'https://www.studyinjapan.go.jp/en/planning/scholarships/',
    officialUrl: 'https://www.studyinjapan.go.jp/en/planning/scholarships/',
    username: 'applicant_mext',
    password: '',
    resultDate: '2027-05-15',
    closingDate: '2027-05-15',
    deadlineStatus: 'Upcoming',
    amount: 'Full Tuition + Stipend',
    fundingCoverage: 'Fully Funded',
    degreeLevels: ["Master's", 'PhD'],
    status: 'Saved',
  })
];

const KANBAN_COLUMNS = ['Lead', 'Draft Ready', 'Contacted', 'Follow-up 1', 'Replied', 'Accepted', 'Rejected'];

const RANKING_TIERS = [
  { value: '1–100', label: '1–100 (Elite / Hyper-Competitive)' },
  { value: '101–300', label: '101–300 (Top-Tier Research)' },
  { value: '301–500', label: '301–500 (Strong Global Contenders)' },
  { value: '501–800', label: '501–800 (High-Acceptance & Funded Targets)' },
  { value: '801–1000', label: '801–1000 (Accessible / Safety Targets)' },
  { value: '1000+', label: '1000+ (Specialized / Regional & High-Scholarship Gems)' },
];

const SUBJECT_CHIPS = [
  'Computer Science (CS)',
  'Electrical & Electronic Engineering (EEE)',
  'Artificial Intelligence',
  'Cybersecurity',
  'Physics',
  'Data Science',
  'Mechanical Engineering',
  'Biotechnology',
];

const LANGUAGE_FILTERS = [
  'MOI Accepted (No IELTS/TOEFL)',
  'IELTS / TOEFL Required',
  'Language Waiver / Flexible',
  'Any',
];

const GLOBAL_COUNTRIES = [
  'United States', 'Germany', 'Other European Countries', 'United Kingdom',
  'France', 'Netherlands', 'Sweden', 'Switzerland', 'Finland',
  'Italy', 'Denmark', 'Norway', 'Austria', 'Belgium',
  'Ireland', 'Spain', 'Portugal', 'Poland', 'Czech Republic', 'Hungary',
  'Japan', 'Canada', 'Australia', 'China', 'South Korea',
  'Singapore', 'New Zealand', 'Malaysia', 'Taiwan', 'Saudi Arabia',
];

const EMPTY_VAULT = {
  fullName: '',
  nationality: '',
  residenceCountry: '',
  currentStudyCountry: '',
  highestQualification: '',
  currentDegreeLevel: '',
  academicDiscipline: '',
  currentInstitution: '',
  graduationYear: '',
  cgpa: '',
  targetDegree: '',
  englishTestType: '',
  englishScore: '',
  standardizedTestType: '',
  standardizedScore: '',
  preferredDestinations: DEFAULT_PREFERRED_DESTINATIONS,
  fundingPreference: '',
  ongoingResearch: '',
  cvText: '',
  sopText: '',
  proposalText: '',
  googleScholar: '',
  github: '',
  customLinks: [],
};

const matchCurrentDegreeOption = (raw = '') => {
  const cleaned = String(raw || '').toLowerCase().replace(/\./g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('bsc') || cleaned.includes('bachelor')) return 'B.Sc';
  if (cleaned.startsWith('mtech') || cleaned.includes('m tech')) return 'M.Tech';
  if (cleaned.startsWith('msc') || cleaned.includes('master of science')) return 'M.Sc';
  return '';
};

const hydrateVaultData = (raw = {}) => {
  const merged = { ...EMPTY_VAULT, ...(raw || {}) };
  if (!String(merged.preferredDestinations || '').trim()) {
    merged.preferredDestinations = DEFAULT_PREFERRED_DESTINATIONS;
  }
  return merged;
};

const getVaultRequirements = (vault = {}) => [
  { key: 'fullName', label: 'Full Name', met: Boolean(vault.fullName?.trim()) },
  { key: 'targetDegree', label: 'Target Degree (Bachelor, Master, MSc, or PhD)', met: Boolean(vault.targetDegree?.trim()) },
  { key: 'cgpa', label: 'Current CGPA', met: Boolean(vault.cgpa?.trim()) },
  { key: 'ongoingResearch', label: 'Ongoing Research / Interests', met: Boolean(vault.ongoingResearch?.trim()) },
  { key: 'cvText', label: 'CV Text Summary (20+ chars)', met: Boolean(vault.cvText?.trim() && vault.cvText.trim().length >= 20) },
];

// ==========================================
// 1. THE GATEKEEPER UI (LOGIN/SIGNUP)
// ==========================================
const AuthScreen = ({ initialSignUp = false, onBackToLanding, onLocalAuthSuccess }) => {
  const [isSignUp, setIsSignUp] = useState(initialSignUp);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const mapAuthError = (err) => {
    const code = err?.code || '';
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return `This domain (${host || 'current site'}) isn't authorized for sign-in yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Email/password sign-in is not enabled in Firebase Authentication yet. Use "Continue with Google" below, or enable Email/Password in Firebase Console.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Google sign-in popup was blocked by your browser. Allow pop-ups for this site and try again.';
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Google sign-in window was closed before completing.';
    }
    return (err?.message || 'Authentication failed.').replace('Firebase: ', '');
  };

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured || !auth) {
      setError('Cloud authentication is not configured.');
      return;
    }
    setError('');
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        if (isSignUp) {
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          if (userCredential?.user && !userCredential.user.emailVerified) {
            sendEmailVerification(userCredential.user).catch(() => {});
          }
        } else {
          await signInWithEmailAndPassword(auth, email, password);
        }
      } else {
        const normalizedEmail = email.trim().toLowerCase();
        const users = getLocalUsers();
        if (isSignUp) {
          if (users[normalizedEmail]) {
            throw new Error('An account with this email already exists.');
          }
          const newUser = { uid: `local_${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`, email: normalizedEmail, password };
          users[normalizedEmail] = newUser;
          localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
          const sessionUser = { uid: newUser.uid, email: newUser.email };
          localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(sessionUser));
          onLocalAuthSuccess?.(sessionUser);
        } else {
          const existing = users[normalizedEmail];
          if (existing && existing.password !== password) {
            throw new Error('Incorrect password.');
          }
          const sessionUser = existing
            ? { uid: existing.uid, email: existing.email }
            : { uid: `local_${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`, email: normalizedEmail };
          if (!existing) {
            users[normalizedEmail] = { ...sessionUser, password };
            localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
          }
          localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(sessionUser));
          onLocalAuthSuccess?.(sessionUser);
        }
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0A10] flex flex-col items-center justify-center relative overflow-hidden font-sans px-4">
      <div className="absolute top-6 left-6 right-6 sm:top-8 sm:left-8 sm:right-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToLanding}
          className="flex items-center space-x-2.5 text-left hover:opacity-90 transition-opacity"
        >
          <img src="/icon-192.png" alt="ScholarBridge logo" className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-md" />
          <span className="text-xl font-bold text-white tracking-wide">ScholarBridge</span>
        </button>
        {onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="text-xs sm:text-sm font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            ← Back to Home
          </button>
        )}
      </div>

      <div className="bg-[#13111C] border border-slate-800 rounded-2xl p-8 w-full max-w-[420px] relative shadow-2xl mt-12">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-400 to-purple-500 rounded-t-2xl"></div>

        <h2 className="text-3xl font-bold text-white mb-2 mt-2">
          {isSignUp ? 'Create account' : 'Welcome back'}
        </h2>
        <p className="text-slate-400 text-sm mb-6">
          {isSignUp ? 'Sign up to save your academic pipeline in the cloud.' : 'Sign in to sync your workspace across every device.'}
        </p>

        {error && <div className="bg-rose-500/10 border border-rose-500/50 text-rose-400 text-xs p-3 rounded-lg mb-5 leading-relaxed">{error}</div>}

        {isFirebaseConfigured && (
          <>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full bg-white hover:bg-slate-100 text-slate-900 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-3 text-sm shadow-sm disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 size={18} className="animate-spin text-slate-700" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-slate-800" />
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">or email</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>
          </>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-300 mb-1.5 block">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 transform -translate-y-1/2 text-slate-500" size={18} />
              <input
                type="email" required placeholder="name@university.edu"
                value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#1C1A27] border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm text-slate-200 focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-300 mb-1.5 block">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 transform -translate-y-1/2 text-slate-500" size={18} />
              <input
                type="password" required placeholder="••••••••"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#1C1A27] border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm text-slate-200 focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>
          </div>

          <button type="submit" disabled={loading || googleLoading} className="w-full bg-[#A855F7] hover:bg-[#9333EA] text-white font-bold py-3.5 rounded-xl mt-2 transition-colors flex justify-center items-center disabled:opacity-60">
            {loading ? <Loader2 size={18} className="animate-spin" /> : (isSignUp ? 'Create Account' : 'Sign In')}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-400">
          {isSignUp ? "Already have an account? " : "Don't have an account? "}
          <button onClick={() => { setIsSignUp(!isSignUp); setError(''); }} className="text-[#A855F7] font-bold hover:underline">
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 2. MAIN APPLICATION (THE SOFTWARE)
// ==========================================
export default function App() {
  // --- AUTHENTICATION STATE ---
  const [currentUser, setCurrentUser] = useState(() => (isFirebaseConfigured ? null : getStoredLocalUser()));
  const [isAuthLoading, setIsAuthLoading] = useState(() => isFirebaseConfigured);
  const [nowTs] = useState(() => Date.now());

  const [activeTab, setActiveTab] = useState('dashboard');
  const [authView, setAuthView] = useState('landing');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // --- PERSISTENT CLOUD STATE ---
  const [professors, setProfessors] = useState(() => {
    if (isFirebaseConfigured) return [];
    const localUser = getStoredLocalUser();
    return getLocalWorkspace(localUser?.uid)?.professors || initialProfessors;
  });
  const [targetUniversities, setTargetUniversities] = useState(() => {
    if (isFirebaseConfigured) return [];
    const localUser = getStoredLocalUser();
    return getLocalWorkspace(localUser?.uid)?.targetUniversities || initialUniversities;
  });
  const [targetCountries, setTargetCountries] = useState(() => {
    if (isFirebaseConfigured) return [];
    const localUser = getStoredLocalUser();
    return getLocalWorkspace(localUser?.uid)?.targetCountries || initialCountries;
  });
  const [scholarships, setScholarships] = useState(() => {
    if (isFirebaseConfigured) return [];
    const localUser = getStoredLocalUser();
    const rawList = getLocalWorkspace(localUser?.uid)?.scholarships || initialScholarships;
    return rawList.map(normalizeScholarshipRecord);
  });
  const [vaultData, setVaultData] = useState(() => {
    if (isFirebaseConfigured) return hydrateVaultData();
    const localUser = getStoredLocalUser();
    return hydrateVaultData(getLocalWorkspace(localUser?.uid)?.vaultData);
  });

  // UI Selection & Filter State
  const [selectedProf, setSelectedProf] = useState(null);
  const [selectedUni, setSelectedUni] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [draggedProfId, setDraggedProfId] = useState(null);
  const [filterCountry, setFilterCountry] = useState('All');
  const [filterUni, setFilterUni] = useState('');
  const [uniSearch, setUniSearch] = useState('');
  const [uniCountryFilter, setUniCountryFilter] = useState('All');
  const [crmModal, setCrmModal] = useState(null);

  // Form State
  const [newProfForm, setNewProfForm] = useState({ name: '', email: '', university: '', department: '', country: '', researchTags: '', latestPaper: '', statusPhase: 'Lead' });
  const [newUniName, setNewUniName] = useState('');
  const [newUniCountry, setNewUniCountry] = useState('');
  const [newCountryName, setNewCountryName] = useState('');
  const [newScholarshipForm, setNewScholarshipForm] = useState({ name: '', provider: '', country: '', amount: '', officialUrl: '', portalUrl: '', username: '', password: '', resultDate: '', status: 'Saved' });

  // Isolated AI & Persistent Draft State
  const [profAiQuery, setProfAiQuery] = useState('');
  const [profAiResults, setProfAiResults] = useState(null);
  const [isSearchingProfAI, setIsSearchingProfAI] = useState(false);

  const [uniHubAiResults, setUniHubAiResults] = useState(null);
  const [isSearchingUniHubAI, setIsSearchingUniHubAI] = useState(false);

  const [scholarshipDiscoveryState, setScholarshipDiscoveryState] = useState(null);
  const [isDiscoveringScholarships, setIsDiscoveringScholarships] = useState(false);
  const [isGeneratingScholarshipReadiness, setIsGeneratingScholarshipReadiness] = useState(false);
  const [scholarshipReadinessError, setScholarshipReadinessError] = useState('');
  const [programResearchState, setProgramResearchState] = useState(null);
  const [isRunningProgramResearch, setIsRunningProgramResearch] = useState(false);
  const [scholarshipSubTab, setScholarshipSubTab] = useState('discovery');
  const [scholarshipTabNonce, setScholarshipTabNonce] = useState(0);
  const [momentumState, setMomentumState] = useState(loadMomentumState);

  const [drafts, setDrafts] = useState(() => {
    if (isFirebaseConfigured) return {};
    const localUser = getStoredLocalUser();
    return getLocalWorkspace(localUser?.uid)?.drafts || {};
  });
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);
  const [draftPurpose, setDraftPurpose] = useState('research_collab_funding');
  const [draftTargetDetail, setDraftTargetDetail] = useState('');
  const [showDraftGoalMenu, setShowDraftGoalMenu] = useState(false);
  const [copyNotice, setCopyNotice] = useState('');
  const [syncState, setSyncState] = useState(() => (isFirebaseConfigured ? 'loading' : 'saved'));
  const [isWorkspaceLoaded, setIsWorkspaceLoaded] = useState(() => !isFirebaseConfigured);
  const [loadError, setLoadError] = useState('');
  const [syncDiagnostic, setSyncDiagnostic] = useState('');
  const [verificationNotice, setVerificationNotice] = useState('');
  const [isEmailVerified, setIsEmailVerified] = useState(true);
  const loadedUidRef = useRef(isFirebaseConfigured ? null : getStoredLocalUser()?.uid || null);
  const cloudDocExistsRef = useRef(false);
  const loadSeqRef = useRef(0);
  const writeChainRef = useRef(Promise.resolve());
  const skipNextAutoSaveRef = useRef(false);
  const useServerTimestampsRef = useRef(true);
  const [vaultSaveNotice, setVaultSaveNotice] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => {
    if (isFirebaseConfigured) return null;
    const localUser = getStoredLocalUser();
    return getLocalWorkspace(localUser?.uid)?.lastSync || null;
  });

  // AI University Scout State
  const [uniScoutFilters, setUniScoutFilters] = useState({
    country: 'Germany',
    rankingTier: '301–500',
    subject: 'Computer Science (CS)',
    languageFilter: 'MOI Accepted (No IELTS/TOEFL)',
  });
  const [uniScoutResults, setUniScoutResults] = useState(null);
  const [isScoutingUnis, setIsScoutingUnis] = useState(false);

  // Chat State
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [chatMessages, setChatMessages] = useState([{ role: 'assistant', text: "Dashboard and Cloud Sync are active. Ask me anything about your target universities, cold outreach, or funding strategy." }]);

  // ==========================================
  // CLOUD SYNC LOGIC (Firestore)
  // ==========================================

  const syncErrorContext = {
    projectId: firebaseProjectId,
    databaseId: firestoreDatabaseId,
  };

  const buildFirestorePayload = useCallback((workspace, userEmail, isCreate, syncTimestamp, includeServerTimestamps = true) => (
    buildWorkspaceWritePayload({
      workspace,
      userEmail,
      isCreate,
      syncTimestamp,
      serverTimestampValue: includeServerTimestamps ? serverTimestamp() : undefined,
      includeServerTimestamps,
      sanitizeVault: sanitizeVaultForFirestore,
      stripUndefined: stripUndefinedDeep,
    })
  ), []);

  const checkPayloadSizeOk = (workspace) => {
    try {
      const approxBytes = new Blob([JSON.stringify(workspace)]).size;
      return approxBytes <= 900 * 1024;
    } catch {
      return true;
    }
  };

  const ensureFreshVerifiedToken = useCallback(async (firebaseUser, forceRefresh = false) => {
    const activeUser = auth?.currentUser || firebaseUser;
    if (!activeUser || typeof activeUser.getIdToken !== 'function') {
      return Boolean(activeUser?.emailVerified);
    }

    if (forceRefresh) {
      if (typeof activeUser.reload === 'function') {
        try {
          await activeUser.reload();
        } catch {
          // Ignore transient reload errors and proceed to token refresh
        }
      }
      await activeUser.getIdToken(true);
    }

    let tokenResult = null;
    if (typeof activeUser.getIdTokenResult === 'function') {
      try {
        tokenResult = await activeUser.getIdTokenResult(false);
      } catch {
        tokenResult = null;
      }
    }

    if (isTokenEmailVerifiedMismatch(activeUser.emailVerified, tokenResult?.claims)) {
      await activeUser.getIdToken(true);
      if (typeof activeUser.getIdTokenResult === 'function') {
        try {
          tokenResult = await activeUser.getIdTokenResult(false);
        } catch {
          tokenResult = null;
        }
      }
    }

    return Boolean(
      tokenResult?.claims?.email_verified ?? activeUser.emailVerified
    );
  }, []);

  const logStructuredFirestoreError = useCallback((error, operationType, path) => {
    try {
      handleFirestoreError(error, operationType, path);
    } catch {
      // Structured JSON diagnostic already logged to console
    }
  }, []);

  const buildWriteDiagnosticTag = useCallback(async (docRef, payload, isCreateAttempt, targetUid, extraTags = []) => {
    const activeUser = auth?.currentUser;
    let claimVerified = 'missing';
    const providers = Array.isArray(activeUser?.providerData)
      ? activeUser.providerData.map((p) => p?.providerId).filter(Boolean)
      : [];
    if (activeUser && typeof activeUser.getIdTokenResult === 'function') {
      try {
        const res = await activeUser.getIdTokenResult(false);
        if (res?.claims && 'email_verified' in res.claims) {
          claimVerified = res.claims.email_verified;
        }
      } catch {
        claimVerified = 'error';
      }
    }
    let existingData = null;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) existingData = snap.data();
    } catch {
      existingData = null;
    }
    return inspectWorkspaceWritePayload({
      payload,
      existingData,
      isCreate: isCreateAttempt,
      targetUid,
      authUid: activeUser?.uid || '',
      profileVerified: Boolean(activeUser?.emailVerified),
      claimVerified,
      providers,
      databaseId: firestoreDatabaseId,
      extraTags,
    });
  }, []);

  const writeWorkspaceToCloud = useCallback((uid, userEmail, workspace, syncTimestamp, options = {}) => {
    const runWrite = async () => {
      const pathForWrite = `users/${uid}`;
      if (!checkPayloadSizeOk(workspace)) {
        const sizeErr = new Error('Your workspace data exceeds the 900 KB cloud limit. Please shorten very long pasted CV/SOP text.');
        sizeErr.code = 'payload-too-large';
        throw sizeErr;
      }

      const docRef = doc(db, 'users', uid);
      if (options.forceTokenRefresh && auth?.currentUser) {
        await ensureFreshVerifiedToken(auth.currentUser, true);
      }

      let lastAttemptPayload = null;
      let lastAttemptIsCreate = !cloudDocExistsRef.current;

      const attemptWrite = async (isCreateAttempt, includeServerTimestamps = useServerTimestampsRef.current) => {
        const firestorePayload = buildFirestorePayload(workspace, userEmail, isCreateAttempt, syncTimestamp, includeServerTimestamps);
        lastAttemptPayload = firestorePayload;
        lastAttemptIsCreate = isCreateAttempt;
        if (isCreateAttempt) {
          await setDoc(docRef, firestorePayload);
        } else {
          await setDoc(docRef, firestorePayload, { merge: true });
        }
        cloudDocExistsRef.current = true;
      };

      const attemptWithoutTimestampsFallback = async (isCreateAttempt) => {
        if (!useServerTimestampsRef.current) return { attempted: false, ok: false };
        try {
          await attemptWrite(isCreateAttempt, false);
          useServerTimestampsRef.current = false;
          console.warn('Firestore write succeeded without optional serverTimestamp fields; disabling serverTimestamp sentinels for this session.');
          return { attempted: true, ok: true };
        } catch (fallbackError) {
          return { attempted: true, ok: false, error: fallbackError };
        }
      };

      const probeAndMergeFields = async (mergePayload, extraTags) => {
        let existingSnapshotData = null;
        try {
          const snap = await getDoc(docRef);
          if (snap.exists()) existingSnapshotData = snap.data() || {};
        } catch {
          existingSnapshotData = null;
        }

        // 1. Check whether a minimal single-field update is allowed at all
        let emailOk = false;
        try {
          await setDoc(docRef, { email: mergePayload.email }, { merge: true });
          emailOk = true;
          extraTags.push('updEmail=ok');
        } catch (emailErr) {
          extraTags.push(`updEmail=${emailErr?.code || 'denied'}`);
          let updDocOk = false;
          try {
            await updateDoc(docRef, { lastSync: mergePayload.lastSync });
            updDocOk = true;
            extraTags.push('updDoc=ok');
          } catch (updDocErr) {
            extraTags.push(`updDoc=${updDocErr?.code || 'denied'}`);
          }
          if (existingSnapshotData) {
            const summary = Object.keys(existingSnapshotData).sort().map((k) => {
              const v = existingSnapshotData[k];
              if (v === null) return `${k}:null`;
              if (Array.isArray(v)) return `${k}:arr(${v.length})`;
              return `${k}:${typeof v}`;
            }).join(',');
            extraTags.push(`existing=[${summary}]`);
          }
          if (!updDocOk) {
            // Minimal update itself is denied; skip per-field spam
            return { ok: false, extraTags };
          }
        }

        // 2. Isolate which exact optional field(s) fail firestore.rules
        const failedFields = [];
        const fieldOrder = [
          'lastSync',
          'drafts',
          'targetCountries',
          'targetUniversities',
          'professors',
          'scholarships',
          'vaultData',
        ];
        for (const fieldKey of fieldOrder) {
          if (!(fieldKey in mergePayload)) continue;
          try {
            await setDoc(docRef, { [fieldKey]: mergePayload[fieldKey] }, { merge: true });
          } catch (fieldErr) {
            failedFields.push(`${fieldKey}(${fieldErr?.code || 'denied'})`);
            const val = mergePayload[fieldKey];
            const existingVal = existingSnapshotData?.[fieldKey];
            if (fieldKey === 'vaultData' && val && typeof val === 'object' && !Array.isArray(val)) {
              const badVaultKeys = [];
              for (const vk of Object.keys(val)) {
                try {
                  await setDoc(docRef, { vaultData: { [vk]: val[vk] } }, { merge: true });
                } catch (vkErr) {
                  const v = val[vk];
                  const shape = Array.isArray(v) ? `arr${v.length}` : typeof v === 'string' ? `s${v.length}` : typeof v;
                  badVaultKeys.push(`${vk}:${shape}(${vkErr?.code || 'denied'})`);
                }
              }
              if (badVaultKeys.length > 0) {
                extraTags.push(`badVault=${badVaultKeys.join(',')}`);
              } else {
                extraTags.push('badVault=none');
              }
            } else if (Array.isArray(val)) {
              extraTags.push(`${fieldKey}Len=${val.length}`);
              const existingEmpty = !Array.isArray(existingVal) || existingVal.length === 0;
              if (existingEmpty) {
                try {
                  await setDoc(docRef, { [fieldKey]: [] }, { merge: true });
                  extraTags.push(`${fieldKey}Empty=ok`);
                } catch (emptyErr) {
                  extraTags.push(`${fieldKey}Empty=${emptyErr?.code || 'denied'}`);
                }
              }
            } else if (fieldKey === 'drafts' && val && typeof val === 'object') {
              extraTags.push(`draftsLen=${Object.keys(val).length}`);
              const existingEmpty = !existingVal || typeof existingVal !== 'object' || Object.keys(existingVal).length === 0;
              if (existingEmpty) {
                try {
                  await setDoc(docRef, { drafts: {} }, { merge: true });
                  extraTags.push('draftsEmpty=ok');
                } catch (emptyErr) {
                  extraTags.push(`draftsEmpty=${emptyErr?.code || 'denied'}`);
                }
              }
            }
          }
        }

        if (failedFields.length === 0 && emailOk) {
          useServerTimestampsRef.current = false;
          console.warn('Firestore full merge was denied, but every field succeeded individually; marking sync saved.');
          return { ok: true, extraTags };
        }
        if (failedFields.length > 0) {
          extraTags.push(`badFields=${failedFields.join(',')}`);
        }
        return { ok: false, extraTags };
      };

      const attemptMinimalCreateAndMerge = async () => {
        const extraTags = [];
        try {
          await setDoc(docRef, {
            email: String(userEmail || '').slice(0, 254),
            tier: 'free',
            drafts_used_this_week: 0,
          });
          cloudDocExistsRef.current = true;
          extraTags.push('minCreate=ok');
        } catch (minCreateErr) {
          extraTags.push(`minCreate=${minCreateErr?.code || 'denied'}`);
          return { ok: false, extraTags };
        }

        // Minimal doc now exists; try merging the full workspace without optional timestamps
        const mergePayload = buildFirestorePayload(workspace, userEmail, false, syncTimestamp, false);
        try {
          await setDoc(docRef, mergePayload, { merge: true });
          useServerTimestampsRef.current = false;
          return { ok: true, extraTags };
        } catch {
          return probeAndMergeFields(mergePayload, extraTags);
        }
      };

      const handlePermissionDeniedExhausted = async (errObj, isCreateAttempt) => {
        const fb = await attemptWithoutTimestampsFallback(isCreateAttempt);
        if (fb.ok) return true;
        const extraTags = fb.attempted ? ['noTs=denied'] : [];
        if (isCreateAttempt && !cloudDocExistsRef.current) {
          const minRes = await attemptMinimalCreateAndMerge();
          if (minRes.ok) return true;
          extraTags.push(...minRes.extraTags);
        } else if (cloudDocExistsRef.current) {
          const mergePayload = buildFirestorePayload(workspace, userEmail, false, syncTimestamp, false);
          const probeRes = await probeAndMergeFields(mergePayload, extraTags);
          if (probeRes.ok) return true;
        }
        const diag = await buildWriteDiagnosticTag(docRef, lastAttemptPayload, lastAttemptIsCreate, uid, extraTags);
        errObj.syncDiagnostic = diag;
        console.error('Firestore Write Diagnostic:', diag);
        logStructuredFirestoreError(errObj, OperationType.WRITE, pathForWrite);
        return false;
      };

      const initialIsCreate = !cloudDocExistsRef.current;
      try {
        await attemptWrite(initialIsCreate);
      } catch (firstError) {
        if (shouldRetryWithTokenRefresh(firstError) && auth?.currentUser) {
          try {
            await ensureFreshVerifiedToken(auth.currentUser, true);
            let retryAsCreate = initialIsCreate;
            if (initialIsCreate) {
              // Guard against a concurrent create by another tab or backend quota init
              const latestSnap = await getDoc(docRef);
              if (latestSnap.exists()) {
                cloudDocExistsRef.current = true;
                retryAsCreate = false;
              }
            }
            try {
              await attemptWrite(retryAsCreate);
              return;
            } catch (retryWithTsError) {
              if (isPermissionDeniedError(retryWithTsError)) {
                const recovered = await handlePermissionDeniedExhausted(retryWithTsError, retryAsCreate);
                if (recovered) return;
              }
              throw retryWithTsError;
            }
          } catch (retryError) {
            if (isPermissionDeniedError(retryError) && !retryError.syncDiagnostic) {
              const diag = await buildWriteDiagnosticTag(docRef, lastAttemptPayload, lastAttemptIsCreate, uid);
              retryError.syncDiagnostic = diag;
              console.error('Firestore Write Diagnostic:', diag);
              logStructuredFirestoreError(retryError, OperationType.WRITE, pathForWrite);
            }
            throw retryError;
          }
        }

        if (isPermissionDeniedError(firstError)) {
          const recovered = await handlePermissionDeniedExhausted(firstError, initialIsCreate);
          if (recovered) return;
        }
        throw firstError;
      }
    };

    const next = writeChainRef.current.catch(() => {}).then(runWrite);
    writeChainRef.current = next;
    return next;
  }, [buildFirestorePayload, buildWriteDiagnosticTag, ensureFreshVerifiedToken, logStructuredFirestoreError]);

  const loadWorkspaceData = useCallback(async (uid, userEmail = '', firebaseUser = null, options = {}) => {
    const seq = ++loadSeqRef.current;
    setLoadError('');
    setSyncDiagnostic('');
    setIsWorkspaceLoaded(false);
    loadedUidRef.current = null;
    skipNextAutoSaveRef.current = false;

    if (isFirebaseConfigured && db) {
      setSyncState('loading');
      const activeUser = auth?.currentUser || firebaseUser;
      const verifiedProfile = Boolean(activeUser?.emailVerified);
      let tokenVerified = verifiedProfile;

      if (activeUser && (verifiedProfile || options.forceTokenRefresh)) {
        try {
          tokenVerified = await ensureFreshVerifiedToken(activeUser, Boolean(options.forceTokenRefresh));
        } catch {
          tokenVerified = verifiedProfile;
        }
      }
      if (seq !== loadSeqRef.current) return;
      setIsEmailVerified(tokenVerified);

      const pathForGet = `users/${uid}`;
      const docRef = doc(db, 'users', uid);
      let docSnap = null;

      // Phase 1: Read cloud document (isolated from initial write errors)
      try {
        try {
          docSnap = await getDoc(docRef);
        } catch (firstReadError) {
          if (shouldRetryWithTokenRefresh(firstReadError) && auth?.currentUser) {
            await ensureFreshVerifiedToken(auth.currentUser, true);
            docSnap = await getDoc(docRef);
          } else {
            throw firstReadError;
          }
        }
      } catch (readError) {
        if (seq !== loadSeqRef.current) return;
        if (isPermissionDeniedError(readError)) {
          logStructuredFirestoreError(readError, OperationType.GET, pathForGet);
        } else {
          console.error('Error loading data from cloud:', readError);
        }
        // Keep isWorkspaceLoaded = false so auto-save never overwrites cloud data on a failed read
        const fallback = findLocalWorkspaceForMigration(userEmail, uid);
        if (fallback) {
          setProfessors(Array.isArray(fallback.professors) ? fallback.professors : initialProfessors);
          setTargetUniversities(Array.isArray(fallback.targetUniversities) ? fallback.targetUniversities : initialUniversities);
          setTargetCountries(Array.isArray(fallback.targetCountries) ? fallback.targetCountries : initialCountries);
          setScholarships((Array.isArray(fallback.scholarships) ? fallback.scholarships : initialScholarships).map(normalizeScholarshipRecord));
          setDrafts(fallback.drafts || {});
          setVaultData(hydrateVaultData(fallback.vaultData));
          if (fallback.lastSync) setLastSyncedAt(fallback.lastSync);
        }
        setLoadError(formatWorkspaceSyncError(readError, 'load', { projectId: firebaseProjectId, databaseId: firestoreDatabaseId }));
        setSyncState('error');
        return;
      }

      if (seq !== loadSeqRef.current) return;

      const localMigration = findLocalWorkspaceForMigration(userEmail, uid);
      let workspaceToSync = null;

      if (docSnap.exists()) {
        cloudDocExistsRef.current = true;
        const data = docSnap.data();
        const cloudHasData = hasMeaningfulWorkspaceData(data);
        const source = (!cloudHasData && localMigration) ? localMigration : data;
        const shouldMigrateLocal = Boolean(!cloudHasData && localMigration);

        const nextProfs = Array.isArray(source.professors) ? source.professors : initialProfessors;
        const nextUnis = Array.isArray(source.targetUniversities) ? source.targetUniversities : initialUniversities;
        const nextCountries = Array.isArray(source.targetCountries) ? source.targetCountries : initialCountries;
        const nextScholarships = (Array.isArray(source.scholarships) ? source.scholarships : initialScholarships).map(normalizeScholarshipRecord);
        const nextDrafts = source.drafts && typeof source.drafts === 'object' ? source.drafts : {};
        const nextVault = hydrateVaultData(source.vaultData);
        const nextLastSync = source.lastSync || Date.now();

        setProfessors(nextProfs);
        setTargetUniversities(nextUnis);
        setTargetCountries(nextCountries);
        setScholarships(nextScholarships);
        setDrafts(nextDrafts);
        setVaultData(nextVault);
        setLastSyncedAt(nextLastSync);

        const hydratedPayload = {
          professors: nextProfs,
          targetUniversities: nextUnis,
          targetCountries: nextCountries,
          scholarships: nextScholarships,
          vaultData: nextVault,
          drafts: nextDrafts,
          lastSync: nextLastSync,
        };
        saveLocalWorkspaceBackup(uid, hydratedPayload);

        if (shouldMigrateLocal) {
          workspaceToSync = { ...hydratedPayload, lastSync: Date.now() };
        }
      } else {
        // First-time cloud workspace: auto-migrate any matching local browser data!
        cloudDocExistsRef.current = false;
        const source = localMigration || {};
        const nextProfs = Array.isArray(source.professors) ? source.professors : initialProfessors;
        const nextUnis = Array.isArray(source.targetUniversities) ? source.targetUniversities : initialUniversities;
        const nextCountries = Array.isArray(source.targetCountries) ? source.targetCountries : initialCountries;
        const nextScholarships = (Array.isArray(source.scholarships) ? source.scholarships : initialScholarships).map(normalizeScholarshipRecord);
        const nextDrafts = source.drafts && typeof source.drafts === 'object' ? source.drafts : {};
        const nextVault = hydrateVaultData(source.vaultData);
        const syncTs = Date.now();

        setProfessors(nextProfs);
        setTargetUniversities(nextUnis);
        setTargetCountries(nextCountries);
        setScholarships(nextScholarships);
        setDrafts(nextDrafts);
        setVaultData(nextVault);
        setLastSyncedAt(syncTs);

        const hydratedPayload = {
          professors: nextProfs,
          targetUniversities: nextUnis,
          targetCountries: nextCountries,
          scholarships: nextScholarships,
          vaultData: nextVault,
          drafts: nextDrafts,
          lastSync: syncTs,
        };
        saveLocalWorkspaceBackup(uid, hydratedPayload);
        workspaceToSync = hydratedPayload;
      }

      // Skip the redundant auto-save immediately triggered by setting hydrated state above
      skipNextAutoSaveRef.current = true;
      loadedUidRef.current = uid;
      setIsWorkspaceLoaded(true);

      if (!tokenVerified) {
        setSyncState('verify');
        return;
      }

      if (!workspaceToSync) {
        setLoadError('');
        setSyncState('saved');
        return;
      }

      // Phase 2: Initial cloud write / migration (kept separate so write errors never pretend to be load failures)
      try {
        await writeWorkspaceToCloud(uid, userEmail, workspaceToSync, workspaceToSync.lastSync);
        if (seq !== loadSeqRef.current) return;
        setLastSyncedAt(workspaceToSync.lastSync);
        setLoadError('');
        setSyncDiagnostic('');
        setSyncState('saved');
      } catch (writeError) {
        if (seq !== loadSeqRef.current) return;
        if (isPermissionDeniedError(writeError) && auth?.currentUser) {
          try {
            const refreshedClaim = await ensureFreshVerifiedToken(auth.currentUser, false);
            if (!refreshedClaim) {
              setIsEmailVerified(false);
              setLoadError('');
              setSyncDiagnostic('');
              setSyncState('verify');
              return;
            }
          } catch {
            // Fall through to honest sync error banner
          }
        }
        console.error('Initial Cloud Sync Error:', writeError);
        setSyncDiagnostic(writeError?.syncDiagnostic || '');
        setLoadError(formatWorkspaceSyncError(writeError, 'initial-save', { projectId: firebaseProjectId, databaseId: firestoreDatabaseId }));
        setSyncState('error');
      }
      return;
    }

    // Local-only fallback mode
    try {
      const raw = localStorage.getItem(`${LOCAL_DATA_PREFIX}${uid}`);
      if (raw) {
        const data = JSON.parse(raw);
        setProfessors(data.professors || initialProfessors);
        setTargetUniversities(data.targetUniversities || initialUniversities);
        setTargetCountries(data.targetCountries || initialCountries);
        setScholarships((data.scholarships || initialScholarships).map(normalizeScholarshipRecord));
        setDrafts(data.drafts || {});
        setVaultData(hydrateVaultData(data.vaultData));
        if (data.lastSync) setLastSyncedAt(data.lastSync);
        skipNextAutoSaveRef.current = true;
        loadedUidRef.current = uid;
        setIsWorkspaceLoaded(true);
        setSyncState('saved');
        return;
      }
    } catch (error) {
      console.error('Error loading local data:', error);
    }

    setProfessors(initialProfessors);
    setTargetUniversities(initialUniversities);
    setTargetCountries(initialCountries);
    setScholarships(initialScholarships);
    setDrafts({});
    setVaultData(hydrateVaultData());
    skipNextAutoSaveRef.current = true;
    loadedUidRef.current = uid;
    setIsWorkspaceLoaded(true);
    setSyncState('saved');
  }, [ensureFreshVerifiedToken, logStructuredFirestoreError, writeWorkspaceToCloud]);

  const showVaultSaveConfirmation = (status, message, at = Date.now()) => {
    setVaultSaveNotice({ status, message, at });
    if (window.__vaultSaveNoticeTimer) clearTimeout(window.__vaultSaveNoticeTimer);
    window.__vaultSaveNoticeTimer = setTimeout(() => {
      setVaultSaveNotice((prev) => (prev && prev.at === at ? null : prev));
    }, 4500);
  };

  const persistWorkspaceNow = async (options = {}) => {
    const showConfirm = Boolean(options?.showConfirm);
    const forceTokenRefresh = Boolean(options?.forceTokenRefresh);
    if (!currentUser) {
      if (showConfirm) {
        showVaultSaveConfirmation('error', 'Please sign in before saving your Document Vault.');
      }
      return false;
    }
    if (!isWorkspaceLoaded || loadedUidRef.current !== currentUser.uid) {
      if (showConfirm) {
        showVaultSaveConfirmation('error', 'Still loading your saved cloud workspace. Please wait a second or click Retry Sync.');
      }
      return false;
    }

    setSyncState('saving');
    const syncTimestamp = Date.now();
    const payload = {
      professors,
      targetUniversities,
      targetCountries,
      scholarships,
      vaultData,
      drafts,
      lastSync: syncTimestamp,
    };

    // Always keep a per-user local backup mirror
    saveLocalWorkspaceBackup(currentUser.uid, payload);

    if (isFirebaseConfigured && db) {
      const activeUser = auth?.currentUser || currentUser;
      let tokenVerified = Boolean(activeUser?.emailVerified);
      if (activeUser && (tokenVerified || forceTokenRefresh)) {
        try {
          tokenVerified = await ensureFreshVerifiedToken(activeUser, forceTokenRefresh);
        } catch {
          tokenVerified = Boolean(activeUser?.emailVerified);
        }
      }
      setIsEmailVerified(tokenVerified);
      if (!tokenVerified) {
        setLoadError('');
        setSyncState('verify');
        if (showConfirm) {
          showVaultSaveConfirmation('error', 'Saved locally for now. Verify your email address to sync to the cloud.', syncTimestamp);
        }
        return false;
      }
      try {
        await writeWorkspaceToCloud(currentUser.uid, currentUser.email || '', payload, syncTimestamp, { forceTokenRefresh });
        setLastSyncedAt(syncTimestamp);
        setLoadError('');
        setSyncDiagnostic('');
        setSyncState('saved');
        if (showConfirm) {
          showVaultSaveConfirmation(
            'saved',
            'Document Vault saved to the cloud & synced across every device.',
            syncTimestamp
          );
        }
        return true;
      } catch (error) {
        console.error('Cloud Sync Error:', error);
        const formattedErr = formatWorkspaceSyncError(error, 'save', syncErrorContext);
        setSyncDiagnostic(error?.syncDiagnostic || '');
        setLoadError(formattedErr);
        setSyncState('error');
        if (showConfirm) {
          showVaultSaveConfirmation('error', formattedErr, syncTimestamp);
        }
        return false;
      }
    } else {
      try {
        localStorage.setItem(`${LOCAL_DATA_PREFIX}${currentUser.uid}`, JSON.stringify(payload));
        setLastSyncedAt(syncTimestamp);
        setSyncState('saved');
        if (showConfirm) {
          showVaultSaveConfirmation(
            'saved',
            'Document Vault saved locally & synced across AI Discovery, Email Drafter, and Application Chats.',
            syncTimestamp
          );
        }
        return true;
      } catch (error) {
        console.error('Local Sync Error:', error);
        setSyncState('error');
        if (showConfirm) {
          showVaultSaveConfirmation('error', 'Could not save Document Vault (browser storage may be full).', syncTimestamp);
        }
        return false;
      }
    }
  };

  const handleResendVerification = async () => {
    if (!auth?.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationNotice('Verification email sent! Check your inbox and spam folder, then click "I\'ve Verified".');
    } catch (err) {
      setVerificationNotice(err?.message?.replace('Firebase: ', '') || 'Could not send verification email right now.');
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth?.currentUser) return;
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      setIsEmailVerified(verified);
      if (verified) {
        await auth.currentUser.getIdToken(true);
        setVerificationNotice('');
        await persistWorkspaceNow({ showConfirm: true, forceTokenRefresh: true });
      } else {
        setVerificationNotice('Your email is not verified yet. Open the link in your inbox, then try again.');
      }
    } catch (err) {
      setVerificationNotice(err?.message?.replace('Firebase: ', '') || 'Could not check verification status.');
    }
  };

  // 1. Listen for Auth & Load Data
  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        setCurrentUser(user);
        if (user) {
          setIsEmailVerified(Boolean(user.emailVerified));
          loadWorkspaceData(user.uid, user.email || '', user);
        } else {
          loadSeqRef.current += 1;
          loadedUidRef.current = null;
          cloudDocExistsRef.current = false;
          skipNextAutoSaveRef.current = false;
          setIsWorkspaceLoaded(false);
          setLoadError('');
          setVerificationNotice('');
        }
        setIsAuthLoading(false);
      });
      return () => unsubscribe();
    }
  }, [loadWorkspaceData]);

  // 2. Auto-Save to Cloud / Local Storage (Debounced & Guarded against pre-load overwrites)
  useEffect(() => {
    if (!currentUser || isAuthLoading || !isWorkspaceLoaded || loadedUidRef.current !== currentUser.uid) {
      return;
    }

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    const timeoutId = setTimeout(async () => {
      const syncTimestamp = Date.now();
      const payload = {
        professors,
        targetUniversities,
        targetCountries,
        scholarships,
        vaultData,
        drafts,
        lastSync: syncTimestamp,
      };

      saveLocalWorkspaceBackup(currentUser.uid, payload);

      if (isFirebaseConfigured && db) {
        if (!(auth?.currentUser?.emailVerified ?? currentUser.emailVerified)) {
          setSyncState('verify');
          return;
        }
        setSyncState('saving');
        try {
          await writeWorkspaceToCloud(currentUser.uid, currentUser.email || '', payload, syncTimestamp);
          setLastSyncedAt(syncTimestamp);
          setLoadError('');
          setSyncDiagnostic('');
          setSyncState('saved');
        } catch (error) {
          console.error('Cloud Sync Error:', error);
          setSyncDiagnostic(error?.syncDiagnostic || '');
          setLoadError(formatWorkspaceSyncError(error, 'save', { projectId: firebaseProjectId, databaseId: firestoreDatabaseId }));
          setSyncState('error');
        }
      } else {
        setLastSyncedAt(syncTimestamp);
        setSyncState('saved');
      }
    }, 1200);

    return () => clearTimeout(timeoutId);
  }, [professors, targetUniversities, targetCountries, scholarships, vaultData, drafts, currentUser, isAuthLoading, isWorkspaceLoaded, writeWorkspaceToCloud]);


  // ==========================================
  // GATEKEEPER RENDERING
  // ==========================================
  if (isAuthLoading) {
    return <div className="min-h-screen bg-[#0B0A10] flex items-center justify-center"><Loader2 className="animate-spin text-purple-500" size={32} /></div>;
  }

  if (!currentUser) {
    if (authView === 'landing') {
      return (
        <LandingScreen
          onSignIn={() => setAuthView('signin')}
          onGetStarted={() => setAuthView('signup')}
        />
      );
    }

    return (
      <AuthScreen
        key={authView}
        initialSignUp={authView === 'signup'}
        onBackToLanding={() => setAuthView('landing')}
        onLocalAuthSuccess={(user) => {
          setCurrentUser(user);
          loadWorkspaceData(user.uid, user.email || '');
        }}
      />
    );
  }

  const handleLogout = () => {
    // Disarm auto-save BEFORE clearing workspace state so logout can never wipe saved data
    loadSeqRef.current += 1;
    loadedUidRef.current = null;
    cloudDocExistsRef.current = false;
    skipNextAutoSaveRef.current = false;
    setIsWorkspaceLoaded(false);
    setLoadError('');
    setSyncDiagnostic('');
    setVerificationNotice('');
    setAuthView('landing');
    setActiveTab('dashboard');
    setVaultData(hydrateVaultData());
    setProfAiResults(null);
    setUniHubAiResults(null);
    setScholarshipDiscoveryState(null);
    setScholarshipReadinessError('');
    setUniScoutResults(null);
    setChatMessages([{ role: 'assistant', text: "Dashboard and Cloud Sync are active. Ask me anything about your target universities, cold outreach, or funding strategy." }]);
    if (isFirebaseConfigured && auth) {
      signOut(auth);
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      setCurrentUser(null);
    }
  };

  // --- HELPERS ---
  const isNeedsFollowUp = (prof) => {
    if (prof.statusPhase !== 'Contacted' && prof.statusPhase !== 'Follow-up 1') return false;
    if (!prof.lastContactedDate) return false;
    return ((nowTs - prof.lastContactedDate) / (1000 * 60 * 60 * 24)) > 7;
  };

  const vaultRequirements = getVaultRequirements(vaultData);
  const missingVaultRequirements = vaultRequirements.filter((req) => !req.met);
  const isVaultComplete = missingVaultRequirements.length === 0;
  const scholarshipProfileRequirements = getScholarshipProfileRequirements(vaultData);
  const missingScholarshipRequirements = scholarshipProfileRequirements.filter((req) => !req.met);

  const openScholarshipsTab = (subTab = 'discovery') => {
    setScholarshipSubTab(subTab || 'discovery');
    setScholarshipTabNonce((prev) => prev + 1);
    setActiveTab('scholarships');
  };

  const recordMomentumAction = () => {
    const today = getLocalDayKey();
    const yesterday = getYesterdayDayKey();
    setMomentumState((prev) => {
      let nextStreak = prev.streakDays;
      let nextToday = prev.actionsToday;
      if (prev.lastActionDate === today) {
        nextToday = prev.actionsToday + 1;
        nextStreak = Math.max(1, prev.streakDays);
      } else if (prev.lastActionDate === yesterday) {
        nextToday = 1;
        nextStreak = prev.streakDays + 1;
      } else {
        nextToday = 1;
        nextStreak = 1;
      }
      const next = {
        lastActionDate: today,
        streakDays: nextStreak,
        actionsToday: nextToday,
        totalActions: prev.totalActions + 1,
      };
      try {
        localStorage.setItem(MOMENTUM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const getActiveMomentumStats = () => {
    const today = getLocalDayKey(nowTs);
    const yesterday = getYesterdayDayKey(nowTs);
    const isAlive = momentumState.lastActionDate === today || momentumState.lastActionDate === yesterday;
    return {
      streakDays: isAlive ? momentumState.streakDays : 0,
      actionsToday: momentumState.lastActionDate === today ? momentumState.actionsToday : 0,
      totalActions: momentumState.totalActions,
    };
  };

  // --- DATA MODIFICATION (EDITABLE & DELETABLE ENTITIES) ---
  const handleProfUpdate = (profId, field, value) => {
    const targetProf = professors.find(p => p.id === profId);
    const isProgressMilestone =
      field === 'statusPhase' &&
      targetProf &&
      targetProf.statusPhase !== value &&
      ['Contacted', 'Follow-up 1', 'Replied', 'Accepted'].includes(value);

    const requiresDateUpdate =
      field === 'statusPhase' &&
      (value === 'Contacted' || value === 'Follow-up 1') &&
      targetProf?.statusPhase !== value;

    setProfessors(prev => prev.map(p => {
      if (p.id === profId) {
        return {
          ...p,
          [field]: value,
          lastContactedDate: requiresDateUpdate ? Date.now() : p.lastContactedDate,
        };
      }
      return p;
    }));
    if (selectedProf?.id === profId) {
      setSelectedProf(prev => (prev ? {
        ...prev,
        [field]: value,
        lastContactedDate: requiresDateUpdate ? Date.now() : prev.lastContactedDate,
      } : prev));
    }
    if (isProgressMilestone) recordMomentumAction();
  };

  const handleDeleteProf = (profId) => {
    setProfessors(prev => prev.filter(p => p.id !== profId));
    setDrafts(prev => {
      const next = { ...prev };
      delete next[profId];
      return next;
    });
    if (selectedProf?.id === profId) setSelectedProf(null);
    setConfirmDelete(null);
  };

  const handleUniUpdate = (uniId, field, value) => {
    setTargetUniversities(prev => prev.map(u => u.id === uniId ? { ...u, [field]: value } : u));
    if (selectedUni?.id === uniId) setSelectedUni(prev => ({ ...prev, [field]: value }));
  };

  const handleDeleteUni = (uniId) => {
    setTargetUniversities(prev => prev.filter(u => u.id !== uniId));
    if (selectedUni?.id === uniId) setSelectedUni(null);
    setConfirmDelete(null);
  };

  const handleDeleteCountry = (countryId) => {
    setTargetCountries(prev => prev.filter(c => c.id !== countryId));
    if (selectedCountry?.id === countryId) setSelectedCountry(null);
    setConfirmDelete(null);
  };

  const handleUpdateScholarshipField = (schId, field, value) => {
    const targetSch = scholarships.find((s) => s.id === schId);
    const isStatusMilestone =
      field === 'status' &&
      targetSch &&
      normalizeScholarshipStatus(targetSch.status) !== normalizeScholarshipStatus(value) &&
      ['Planning to Apply', 'Preparing Documents', 'Application Submitted'].includes(normalizeScholarshipStatus(value));
    const isChecklistCompletion =
      field === 'checklistItems' &&
      targetSch &&
      Array.isArray(value) &&
      value.filter((item) => item?.completed).length >
        (Array.isArray(targetSch.checklistItems) ? targetSch.checklistItems.filter((item) => item?.completed).length : 0);

    setScholarships((prev) =>
      prev.map((s) => (s.id === schId ? normalizeScholarshipRecord({ ...s, [field]: value }) : s))
    );
    if (isStatusMilestone || isChecklistCompletion) recordMomentumAction();
  };

  const handleToggleScholarshipFavorite = (schId) => {
    setScholarships((prev) =>
      prev.map((s) => (s.id === schId ? { ...s, isFavorite: !s.isFavorite } : s))
    );
  };

  const handleDeleteScholarship = (schId) => {
    setScholarships((prev) => prev.filter((s) => s.id !== schId));
    setConfirmDelete(null);
  };

  const handleVaultChange = (field, value) => {
    setVaultData((prev) => ({ ...prev, [field]: value }));
  };

  const executeAddProf = (profData) => {
    const newProf = buildNewProf(profData);
    setProfessors((prev) => [...prev, newProf]);

    if (newProf.country && !targetCountries.find((c) => c.name.toLowerCase() === newProf.country.toLowerCase())) {
      setTargetCountries((prev) => [...prev, { id: `c${Date.now()}`, name: newProf.country }]);
    }
    if (newProf.university && !targetUniversities.find((u) => u.name.toLowerCase() === newProf.university.toLowerCase())) {
      setTargetUniversities((prev) => [...prev, { id: `u${Date.now()}`, name: newProf.university, country: newProf.country }]);
    }
  };

  const handleManualAddProf = (e) => {
    e.preventDefault();
    executeAddProf(newProfForm);
    setNewProfForm({ name: '', email: '', university: '', department: '', country: '', researchTags: '', latestPaper: '', statusPhase: 'Lead' });
    setCrmModal(null);
  };

  const handleSaveDiscoveredScholarship = (schData, initialStage = 'Saved') => {
    const normalizedName = (schData?.name || '').trim().toLowerCase();
    const existing = scholarships.find(
      (s) => s.id === schData?.id || (normalizedName && s.name?.trim().toLowerCase() === normalizedName)
    );
    const stage = normalizeScholarshipStatus(initialStage);

    if (existing) {
      const nextStatus = initialStage !== 'Saved' ? stage : existing.status;
      const updated = normalizeScholarshipRecord({
        ...existing,
        ...schData,
        id: existing.id,
        status: nextStatus,
        isFavorite: schData.isFavorite !== undefined ? schData.isFavorite : existing.isFavorite,
      });
      setScholarships((prev) => prev.map((s) => (s.id === existing.id ? updated : s)));
      if (initialStage !== 'Saved' && normalizeScholarshipStatus(existing.status) !== stage) {
        recordMomentumAction();
      }
      return updated;
    }

    const isoDateMatch = typeof schData?.closingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(schData.closingDate.trim());
    const created = buildNewScholarship({
      ...schData,
      id: `s${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      status: stage,
      resultDate: schData?.resultDate || (isoDateMatch ? schData.closingDate.trim() : ''),
      amount: schData?.amount || schData?.fundingCoverage || '',
      portalUrl: schData?.portalUrl || schData?.officialUrl || '',
      officialUrl: schData?.officialUrl || schData?.portalUrl || '',
    });
    setScholarships((prev) => [...prev, created]);
    recordMomentumAction();
    return created;
  };

  const handleAddProgramToCrm = (prog) => {
    if (!prog) return null;
    const record = subProgramToScholarshipRecord(prog, 'Planning to Apply');
    const savedScholarship = handleSaveDiscoveredScholarship(record, 'Planning to Apply');

    const title = record.name;
    const rawCountries = String(prog.countries || '').split(/[,;/]+/).map((c) => c.trim()).filter(Boolean);
    const primaryCountry = rawCountries[0] || prog.countries || 'Europe';

    const alreadyInUnis = targetUniversities.some(
      (u) =>
        (u.name && u.name.trim().toLowerCase() === title.trim().toLowerCase()) ||
        (prog.programName && u.name && u.name.trim().toLowerCase() === String(prog.programName).trim().toLowerCase()) ||
        (prog.officialUrl && u.officialUrl && u.officialUrl.trim().toLowerCase() === String(prog.officialUrl).trim().toLowerCase())
    );

    if (!alreadyInUnis) {
      setTargetUniversities((prev) => [
        ...prev,
        {
          id: `u${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: title,
          country: primaryCountry,
          department: Array.isArray(prog.targetFields) && prog.targetFields.length > 0
            ? prog.targetFields.slice(0, 3).join(', ')
            : (prog.umbrellaName || 'Graduate Program'),
          ranking: prog.matchPercentage ? `${prog.matchPercentage}% Match` : '',
          moiStatus: prog.moiStatus || '',
          moiSummary: prog.moiRuleForNationality || prog.moiRule || '',
          deadline: prog.deadline || '',
          officialUrl: prog.officialUrl || '',
        },
      ]);
    }

    if (
      primaryCountry &&
      !targetCountries.some((c) => c.name?.trim().toLowerCase() === primaryCountry.trim().toLowerCase())
    ) {
      setTargetCountries((prev) => [...prev, { id: `c${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: primaryCountry }]);
    }

    return savedScholarship;
  };

  const handleManualAddScholarship = (e) => {
    e.preventDefault();
    handleSaveDiscoveredScholarship(
      {
        ...newScholarshipForm,
        officialUrl: newScholarshipForm.officialUrl || newScholarshipForm.portalUrl,
        portalUrl: newScholarshipForm.portalUrl || newScholarshipForm.officialUrl,
        fundingCoverage: newScholarshipForm.amount,
        closingDate: newScholarshipForm.resultDate,
        grounded: false,
      },
      newScholarshipForm.status || 'Saved'
    );
    setNewScholarshipForm({ name: '', provider: '', country: '', amount: '', officialUrl: '', portalUrl: '', username: '', password: '', resultDate: '', status: 'Saved' });
    setCrmModal(null);
  };

  // --- AI DISCOVERY ENGINES (Isolated per Feature) ---
  const runProfDiscovery = async (universityName = null, departmentName = null, target = 'modal', queryOverride = null) => {
    if (!isVaultComplete) {
      if (target === 'hub') {
        setUniHubAiResults('VAULT_INCOMPLETE');
      }
      return;
    }
    const queryText = queryOverride !== null ? queryOverride : profAiQuery;
    if (!universityName && !queryText.trim()) return;

    if (target === 'hub') {
      setIsSearchingUniHubAI(true);
      setUniHubAiResults(null);
    } else {
      setIsSearchingProfAI(true);
      setProfAiResults(null);
    }

    const systemPrompt = "You are a JSON API. Respond ONLY with a valid JSON array of objects. No markdown, no introductory text.";
    const cvSnippet = (vaultData.cvText || '').trim().slice(0, 500);
    const proposalSnippet = (vaultData.proposalText || '').trim().slice(0, 300);
    let prompt = `I am a prospective ${vaultData.targetDegree || 'graduate'} student (CGPA: ${vaultData.cgpa || 'N/A'}) researching ${vaultData.ongoingResearch}. ${cvSnippet ? `CV summary: ${cvSnippet}. ` : ''}${proposalSnippet ? `Research proposal context: ${proposalSnippet}. ` : ''}Suggest 3 highly relevant professors matching this background.
    Format STRICTLY as a JSON array with these exact keys: "name", "email" (only include the official publicly listed academic email if you are confident it is real, otherwise ""), "university", "department", "country", "latestPaper", "matchReason", "researchTags" (this must be an array of strings). `;

    if (universityName) {
      const existingProfs = professors.filter(p => p.university.toLowerCase() === universityName.toLowerCase());
      const excludedNames = existingProfs.map(p => p.name).join(', ');
      prompt += `Search ONLY at ${universityName}${departmentName ? ` in the ${departmentName} department` : ''}. `;
      if (excludedNames.length > 0) prompt += `DO NOT suggest these professors as I already have them: [${excludedNames}]. `;
    } else {
      prompt += `Base the search on this query: "${queryText}". `;
    }

    const result = await fetchFromGemini(prompt, systemPrompt);
    const parsed = extractJSON(result);
    if (target === 'hub') {
      setUniHubAiResults(parsed || result);
      setIsSearchingUniHubAI(false);
    } else {
      setProfAiResults(parsed || result);
      setIsSearchingProfAI(false);
    }
  };

  const searchUniversityAI = async (forceRefresh = false) => {
    if (!isVaultComplete) return;
    if (!uniScoutFilters.country?.trim() || !uniScoutFilters.subject?.trim()) return;
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setUniScoutResults({ error: 'Cloud sign-in required. Please sign in with Google to run AI university discovery.' });
      return;
    }

    setIsScoutingUnis(true);
    setUniScoutResults(null);

    try {
      const headers = await getApiAuthHeaders();
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'university_scout',
          forceRefresh,
          filters: uniScoutFilters,
          profile: {
            cgpa: vaultData.cgpa || '',
            targetDegree: vaultData.targetDegree || 'PhD',
            ongoingResearch: vaultData.ongoingResearch || '',
          },
        }),
      });

      const data = await response.json();

      if (response.status === 403 && data.error === 'LIMIT_REACHED') {
        setUniScoutResults({ error: 'Weekly free search limit reached. Upgrade to Pro for unlimited live-verified searches.' });
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'University discovery failed.');
      }

      setUniScoutResults({
        universities: data.universities || [],
        sources: data.sources || [],
        cached: Boolean(data.cached),
        grounded: data.grounded !== false,
        modelUsed: data.modelUsed || 'gemini-4-hydrogen',
        cachedAt: data.cachedAt || null,
        cacheKey: data.cacheKey || '',
      });
    } catch (err) {
      setUniScoutResults({ error: err.message || 'Could not reach the verification engine.' });
    } finally {
      setIsScoutingUnis(false);
    }
  };

  const saveScoutedUniversity = (uni) => {
    const exists = targetUniversities.some(
      (u) => u.name.toLowerCase() === uni.name.toLowerCase()
    );
    if (!exists) {
      setTargetUniversities((prev) => [
        ...prev,
        {
          id: `u${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: uni.name,
          country: uni.country,
          department: uni.department,
          ranking: uni.ranking,
          moiStatus: uni.moiStatus,
          moiSummary: uni.moiSummary,
          deadline: uni.deadline,
          officialUrl: uni.officialUrl,
        },
      ]);
    }
    if (
      uni.country &&
      !targetCountries.find((c) => c.name.toLowerCase() === uni.country.toLowerCase())
    ) {
      setTargetCountries((prev) => [...prev, { id: `c${Date.now()}`, name: uni.country }]);
    }
  };

  const launchProfessorFinderFromUni = (uni) => {
    const queryLabel = `${uni.name}${uni.department ? ` - ${uni.department}` : ''}`;
    setProfAiQuery(queryLabel);
    setCrmModal('findProf');
    runProfDiscovery(uni.name, uni.department, 'modal', queryLabel);
  };

  const buildVaultProfilePayload = () => ({
    fullName: vaultData.fullName || '',
    nationality: vaultData.nationality || '',
    residenceCountry: vaultData.nationality || '',
    currentStudyCountry: vaultData.nationality || '',
    highestQualification: vaultData.highestQualification || '',
    currentDegreeLevel: vaultData.currentDegreeLevel || '',
    academicDiscipline: vaultData.academicDiscipline || '',
    currentInstitution: vaultData.currentInstitution || '',
    graduationYear: vaultData.graduationYear || '',
    cgpa: vaultData.cgpa || '',
    targetDegree: vaultData.targetDegree || '',
    englishTestType: vaultData.englishTestType || '',
    englishScore: vaultData.englishScore || '',
    standardizedTestType: vaultData.standardizedTestType || '',
    standardizedScore: vaultData.standardizedScore || '',
    preferredDestinations: vaultData.preferredDestinations || '',
    fundingPreference: vaultData.fundingPreference || '',
    ongoingResearch: vaultData.ongoingResearch || '',
    cvSummary: (vaultData.cvText || '').trim().slice(0, 3500),
    sopSummary: (vaultData.sopText || '').trim().slice(0, 1200),
    proposalSummary: (vaultData.proposalText || '').trim().slice(0, 1200),
    hasSop: Boolean(vaultData.sopText?.trim()),
    hasProposal: Boolean(vaultData.proposalText?.trim()),
  });

  const runProgramDeepResearch = async ({
    umbrellaKey = 'all',
    umbrellaName = '',
    customQuery = '',
    moiPreference = 'prefer_moi',
    count = 10,
    forceRefresh = false,
  } = {}) => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setProgramResearchState({ error: 'Cloud sign-in required. Please sign in with Google to run deep programme research.' });
      return;
    }

    setIsRunningProgramResearch(true);
    setProgramResearchState((prev) => ({ ...(prev || {}), error: '' }));

    try {
      const headers = await getApiAuthHeaders();
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'program_deep_research',
          umbrellaKey,
          umbrellaName,
          customQuery,
          moiPreference,
          count,
          forceRefresh,
          profile: buildVaultProfilePayload(),
        }),
      });

      const data = await response.json();
      if (response.status === 403 && data.error === 'LIMIT_REACHED') {
        setProgramResearchState({
          error: 'Weekly free AI search limit reached. Upgrade to Pro for unlimited deep program audits.',
        });
        return;
      }
      if (!response.ok) {
        throw new Error(data.message || data.error || 'Program deep research failed.');
      }

      setProgramResearchState({
        advisorSummary: data.advisorSummary || '',
        programs: data.programs || [],
        sources: data.sources || [],
        grounded: Boolean(data.grounded),
        cached: Boolean(data.cached),
        modelUsed: data.modelUsed || '',
        umbrellaKey: data.umbrellaKey || umbrellaKey,
        cachedAt: data.cachedAt || Date.now(),
        error: '',
      });
      return true;
    } catch (err) {
      setProgramResearchState({
        error: err.message || 'Could not complete deep programme research.',
      });
      return false;
    } finally {
      setIsRunningProgramResearch(false);
    }
  };

  const handleSendScholarshipAppChat = async ({
    scholarship,
    question = '',
    history = [],
    attachments = [],
  }) => {
    const headers = await getApiAuthHeaders();

    const response = await fetch('/api/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'scholarship_app_chat',
        scholarship,
        question,
        history,
        attachments,
        profile: buildVaultProfilePayload(),
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.status === 403 && data.error === 'LIMIT_REACHED') {
      throw new Error('Weekly free AI limit reached. Upgrade to Pro for unlimited application chat messages.');
    }
    if (!response.ok) {
      throw new Error(data.message || data.error || 'Could not reach the Application Guide.');
    }
    return data;
  };

  const runScholarshipDiscovery = async ({ query = '', filters = {}, forceRefresh = false } = {}) => {
    if (missingScholarshipRequirements.length > 0) return;
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setScholarshipDiscoveryState({ error: 'Cloud sign-in required. Please sign in with Google to run AI scholarship discovery.' });
      return;
    }

    setIsDiscoveringScholarships(true);
    setScholarshipDiscoveryState(null);

    try {
      const headers = await getApiAuthHeaders();
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'scholarship_scout',
          query,
          filters,
          forceRefresh,
          profile: buildVaultProfilePayload(),
        }),
      });

      const data = await response.json();

      if (response.status === 403 && data.error === 'LIMIT_REACHED') {
        setScholarshipDiscoveryState({
          error: 'Weekly free search limit reached. Upgrade to Pro for unlimited live-verified scholarship searches.',
        });
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Scholarship discovery failed.');
      }

      setScholarshipDiscoveryState({
        counselorBrief: data.counselorBrief || null,
        scholarships: (data.scholarships || []).map(normalizeScholarshipRecord),
        sources: data.sources || [],
        cached: Boolean(data.cached),
        grounded: data.grounded !== false,
        modelUsed: data.modelUsed || 'gemini-4-hydrogen',
        lastVerifiedAt: data.cachedAt || data.lastVerifiedAt || null,
      });
    } catch (err) {
      setScholarshipDiscoveryState({
        error: err.message || 'Could not reach the scholarship discovery engine.',
      });
    } finally {
      setIsDiscoveringScholarships(false);
    }
  };

  const askScholarshipCounselor = async ({ question, history = [], scholarships: contextScholarships = [] }) => {
    const headers = await getApiAuthHeaders();

    const response = await fetch('/api/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'scholarship_counselor',
        question,
        history,
        scholarships: contextScholarships,
        profile: buildVaultProfilePayload(),
      }),
    });

    const data = await response.json();
    if (response.status === 403 && data.error === 'LIMIT_REACHED') {
      throw new Error('Weekly free AI limit reached. Upgrade to Pro for unlimited counselor guidance.');
    }
    if (!response.ok) {
      throw new Error(data.message || data.error || 'Counselor request failed.');
    }
    return data.answer;
  };

  const handleGenerateScholarshipReadiness = async (scholarship) => {
    if (!scholarship?.name) return;
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setScholarshipReadinessError('Cloud sign-in required. Please sign in with Google to generate a readiness checklist.');
      return;
    }

    setIsGeneratingScholarshipReadiness(true);
    setScholarshipReadinessError('');

    try {
      const headers = await getApiAuthHeaders();
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'scholarship_readiness',
          scholarship,
          profile: buildVaultProfilePayload(),
        }),
      });

      const data = await response.json();

      if (response.status === 403 && data.error === 'LIMIT_REACHED') {
        setScholarshipReadinessError('Weekly free AI limit reached. Upgrade to Pro for unlimited readiness coaching.');
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Could not generate readiness checklist.');
      }

      setScholarships((prev) =>
        prev.map((item) => {
          if (item.id !== scholarship.id) return item;
          const existingMap = new Map(
            (item.checklistItems || []).map((c) => [c.label?.toLowerCase(), Boolean(c.completed)])
          );
          const mergedChecklist = (data.documentChecklist || []).map((entry) => ({
            ...entry,
            completed: existingMap.get(entry.label?.toLowerCase()) ?? Boolean(entry.completed),
          }));
          return normalizeScholarshipRecord({
            ...item,
            checklistItems: mergedChecklist,
            aiReadinessAdvice: {
              eligibilityExplanation: data.eligibilityExplanation || '',
              missingQualifications: data.missingQualifications || [],
              readinessTips: data.readinessTips || [],
              generatedAt: data.generatedAt || new Date().toISOString(),
            },
          });
        })
      );
    } catch (err) {
      setScholarshipReadinessError(err.message || 'Failed to generate AI readiness breakdown.');
    } finally {
      setIsGeneratingScholarshipReadiness(false);
    }
  };

  const handleGenerateDraft = async (profId, overridePurpose = null) => {
    const prof = professors.find(p => p.id === profId);
    if (!prof) return;
    setIsDraftingEmail(true);
    setShowDraftGoalMenu(false);

    const activePurposeId = overridePurpose || draftPurpose || 'research_collab_funding';
    const purposeObj = EMAIL_PURPOSE_OPTIONS.find((opt) => opt.id === activePurposeId) || EMAIL_PURPOSE_OPTIONS[0];
    const customDetail = (draftTargetDetail || '').trim();

    const signOffName = (vaultData.fullName || '').trim() || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'Applicant');
    const vaultInstitution = (vaultData.currentInstitution || '').trim();
    const vaultQualification = (vaultData.highestQualification || vaultData.currentDegreeLevel || '').trim();
    const englishLine = vaultData.englishTestType
      ? `${vaultData.englishTestType}${vaultData.englishScore ? ` (${vaultData.englishScore})` : ''}`
      : 'Not specified';

    let countryFundingHint = 'Ask politely about available graduate funding, lab grants, assistantships, or scholarships.';
    if (prof.country === 'Japan') countryFundingHint = 'If appropriate for funding/supervision, naturally mention interest in the MEXT University Recommendation pathway or funded lab assistantships.';
    else if (prof.country === 'China') countryFundingHint = 'If appropriate for funding/supervision, naturally mention interest in the CSC Type B Scholarship or funded graduate positions.';
    else if (prof.country === 'US') countryFundingHint = 'If appropriate for funding/supervision, naturally mention interest in a Graduate Research Assistantship (GRA), TA, or funded MSc/Direct PhD opening.';
    else if (prof.country === 'Germany') countryFundingHint = 'If appropriate for funding/supervision, naturally mention interest in DAAD scholarships, HiWi/RA positions, or funded doctoral/master research.';
    else if (prof.country === 'UK') countryFundingHint = 'If appropriate for funding/supervision, naturally mention interest in departmental studentships, Commonwealth/Chevening pathways, or funded research positions.';

    const systemPrompt = [
      'You are writing a high-conversion, authentic academic outreach email AS a thoughtful university student/researcher who has personally read the professor’s recent research.',
      'STRICT RULES:',
      '1. Start with a crisp "Subject:" line tailored to their specific paper/topic and the student’s outreach goal.',
      '2. OPENING HOOK: Your very first body sentence MUST reference the professor’s specific research paper or focus area thoughtfully — proving you genuinely went through their work. NEVER start with "My name is...", "I hope this email finds you well", or generic flattery.',
      '3. BRIDGE TO STUDENT VAULT: Immediately tie their research insight to concrete, real details from the student’s Document Vault (degree, university, research, projects, publications, CV). NEVER invent facts, metrics, or papers not present in the Vault.',
      '4. CLEAR PURPOSE & FUNDING: Follow the exact outreach goal requested — sound warm, respectful, ambitious, and unmistakably written by a real university student. Avoid robotic buzzwords.',
      '5. Keep total length concise (160–210 words), well-paragraphed, natural, and ready to send with ZERO placeholders or square brackets.',
    ].join('\n');

    const prompt = `Write a personalized outreach email from a university student to Professor ${prof.name}${prof.department ? ` (${prof.department})` : ''} at ${prof.university}${prof.country ? `, ${prof.country}` : ''}.

=== PROFESSOR'S RESEARCH TO HOOK FIRST ===
- Recent Paper / Focus: ${prof.latestPaper || 'No specific paper recorded — reference their research tags carefully'}
- Research Tags: ${(prof.researchTags || []).join(', ') || 'Not specified'}

=== SELECTED OUTREACH GOAL: ${purposeObj.label} ===
- Core Goal Instruction: ${purposeObj.instruction}
${customDetail ? `- Specific Program / Grant / Scholarship to Mention: ${customDetail}` : ''}
- Regional Funding Context: ${countryFundingHint}

=== STUDENT DOCUMENT VAULT (WEAVE ONLY REAL FACTS) ===
- Name: ${signOffName}
- Highest Qualification: ${vaultQualification || 'University graduate / student'} ${vaultInstitution ? `from ${vaultInstitution}` : ''}
- Discipline: ${vaultData.academicDiscipline || 'Not specified'}
- CGPA: ${vaultData.cgpa || 'Not specified'} | Graduation Year: ${vaultData.graduationYear || 'Not specified'}
- Target Degree: ${vaultData.targetDegree || 'Graduate program'} | Funding Goal: ${vaultData.fundingPreference || 'Fully funded / funded opportunity'}
- English Proficiency: ${englishLine}
- Research Interests / Ongoing Work: ${vaultData.ongoingResearch || 'Not specified'}
- CV Highlights: ${(vaultData.cvText || '').trim().slice(0, 2200) || 'Not provided'}
${vaultData.sopText?.trim() ? `- SOP Context: ${vaultData.sopText.trim().slice(0, 600)}` : ''}
${vaultData.proposalText?.trim() ? `- Research Proposal Context: ${vaultData.proposalText.trim().slice(0, 600)}` : ''}

=== CLOSING ===
Conclude warmly by noting the CV is attached (mention SOP/proposal briefly only if present in Vault), inviting a brief 10–15 minute chat or email response at their convenience, and signing off cleanly as:
${signOffName}${vaultQualification || vaultInstitution ? `\n${[vaultQualification, vaultInstitution].filter(Boolean).join(' · ')}` : ''}`;

    const draftText = await fetchFromGemini(prompt, systemPrompt);
    setDrafts(prev => ({ ...prev, [profId]: draftText }));
    if (prof.statusPhase === 'Lead') handleProfUpdate(profId, 'statusPhase', 'Draft Ready');
    recordMomentumAction();
    setIsDraftingEmail(false);
  };

  const handleFindProfEmail = async (prof) => {
    const headers = await getApiAuthHeaders();
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'find_prof_email',
        name: prof?.name || '',
        university: prof?.university || '',
        department: prof?.department || '',
        country: prof?.country || '',
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || data?.error || 'Could not look up professor email.');
    }
    if (data?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email).trim())) {
      handleProfUpdate(prof.id, 'email', String(data.email).trim());
    }
    return data;
  };

  const handleDrop = (e, targetColumn) => {
    e.preventDefault();
    if (draggedProfId) handleProfUpdate(draggedProfId, 'statusPhase', targetColumn);
    setDraggedProfId(null);
  };

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopyNotice('Copied!');
    setTimeout(() => setCopyNotice(''), 2000);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const currentMessage = chatInput;
    setChatMessages(prev => [...prev, { role: 'user', text: currentMessage }]);
    setChatInput('');
    setIsTyping(true);
    const applicantName = (vaultData.fullName || '').trim();
    const context = chatMessages.map(m => `${m.role === 'user' ? 'User' : 'AI'}: ${m.text}`).join('\n');
    const systemPrompt = `You are ScholarBridge AI Co-Pilot, an academic outreach and admissions advisor. ${applicantName ? `The user's name is ${applicantName}.` : 'Do not assume or invent a personal name for the user; greet them warmly without using a placeholder name.'} Tailor advice to their profile when available (Degree: ${vaultData.targetDegree || 'unspecified'}, CGPA: ${vaultData.cgpa || 'unspecified'}, Research: ${vaultData.ongoingResearch || 'unspecified'}).`;
    const aiResponse = await fetchFromGemini(`History:\n${context}\n\nUser: ${currentMessage}\nAI:`, systemPrompt);
    setChatMessages(prev => [...prev, { role: 'assistant', text: aiResponse }]);
    setIsTyping(false);
  };

  // --- VIEWS ---
  const renderDashboard = () => (
    <CommandDashboard
      professors={professors}
      targetUniversities={targetUniversities}
      scholarships={scholarships}
      scholarshipDiscoveryState={scholarshipDiscoveryState}
      vaultProfile={buildVaultProfilePayload()}
      missingVaultCount={missingVaultRequirements.length}
      missingScholarshipCount={missingScholarshipRequirements.length}
      nowTs={nowTs}
      isNeedsFollowUp={isNeedsFollowUp}
      momentumStats={getActiveMomentumStats()}
      onOpenScholarships={openScholarshipsTab}
      onOpenOutreach={() => setActiveTab('outreach')}
      onOpenUniversities={() => setActiveTab('universities')}
      onOpenVault={() => setActiveTab('vault')}
      onUpdateScholarshipField={handleUpdateScholarshipField}
      onSelectProf={(prof) => {
        setActiveTab('outreach');
        setSelectedProf(prof);
      }}
    />
  );

  const renderKanban = () => {
    const filteredProfessors = professors.filter(p =>
      (filterCountry === 'All' || p.country === filterCountry) &&
      (filterUni === '' || p.university?.toLowerCase().includes(filterUni.toLowerCase()))
    );

    return (
      <div className="flex flex-col min-h-[calc(100vh-8rem)] md:h-[calc(100vh-6rem)] animate-in fade-in duration-500">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 space-y-4 lg:space-y-0">
          <div><h2 className="text-2xl font-bold text-slate-100">Professors CRM Pipeline</h2><p className="text-sm text-slate-400">Master Kanban Board for Outreach</p></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setCrmModal('addProf')} className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-3 py-2 rounded-lg text-sm font-bold flex items-center transition-colors"><UserPlus size={16} className="mr-2 text-emerald-400" /> Add Prof (Manual)</button>
            <button onClick={() => setCrmModal('findProf')} className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg text-sm font-bold flex items-center transition-colors shadow-lg shadow-indigo-500/20"><Search size={16} className="mr-2" /> Find Prof (AI)</button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-6 w-full sm:w-auto">
          <select value={filterCountry || ''} onChange={(e) => setFilterCountry(e.target.value)} className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 outline-none focus:border-indigo-500 cursor-pointer">
            {['All', ...new Set(professors.map(p => p.country).filter(Boolean))].map(c => <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>)}
          </select>
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500" size={16} />
            <input type="text" placeholder="Filter by University..." value={filterUni || ''} onChange={(e) => setFilterUni(e.target.value)} className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg block w-full pl-9 p-2.5 outline-none focus:border-indigo-500" />
          </div>
        </div>

        <div className="flex-1 flex overflow-x-auto space-x-4 pb-4 snap-x">
          {KANBAN_COLUMNS.map(column => (
            <div key={column} className="flex-shrink-0 w-[82vw] sm:w-80 bg-slate-900/50 rounded-xl border border-slate-800 flex flex-col snap-start" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }} onDrop={(e) => handleDrop(e, column)}>
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900 rounded-t-xl"><h3 className="font-bold text-sm text-slate-300 uppercase">{column}</h3><span className="bg-slate-800 text-slate-400 text-xs font-bold px-2 py-1 rounded-full tabular-nums">{filteredProfessors.filter(p => p.statusPhase === column).length}</span></div>
              <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-[150px]">
                {filteredProfessors.filter(p => p.statusPhase === column).map(prof => {
                  const needsFollowUp = isNeedsFollowUp(prof);
                  return (
                    <div key={prof.id} draggable onDragStart={(e) => { setDraggedProfId(prof.id); e.dataTransfer.effectAllowed = 'move'; }} onClick={() => setSelectedProf(prof)} className="bg-slate-800 p-4 rounded-lg border border-slate-700 cursor-pointer hover:border-indigo-500 hover:shadow-lg hover:shadow-indigo-500/10 transition-all">
                      <div className="flex justify-between items-start mb-2"><h4 className="font-bold text-slate-200 text-sm">{prof.name}</h4><span className="text-xs font-bold bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded tabular-nums">{prof.matchScore}%</span></div>
                      <div className="space-y-1 mb-3"><p className="text-xs text-slate-400 flex items-center"><Building2 size={12} className="mr-1 shrink-0" /> {prof.university}</p><p className="text-xs text-slate-400 flex items-center"><Globe size={12} className="mr-1 shrink-0" /> {prof.country}</p></div>
                      <div className="pt-2 border-t border-slate-700/70 flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                        <label className="text-[10px] font-bold uppercase text-slate-400 shrink-0">Stage:</label>
                        <select
                          aria-label={`Change stage for ${prof.name}`}
                          value={prof.statusPhase || 'Lead'}
                          onChange={(e) => handleProfUpdate(prof.id, 'statusPhase', e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-700 text-slate-200 text-xs font-medium rounded px-2 py-1 outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {KANBAN_COLUMNS.map(col => <option key={col} value={col}>{col}</option>)}
                        </select>
                      </div>
                      {needsFollowUp && <div className="mt-2 pt-2 border-t border-slate-700 flex items-center text-xs font-bold text-rose-400"><AlertTriangle size={12} className="mr-1" /> Needs Follow-up</div>}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderTargetUniversities = () => {
    const uniqueUniCountries = ['All', ...new Set(targetUniversities.map(u => u.country).filter(Boolean))];
    const filteredUniversities = targetUniversities.filter((uni) => {
      const matchesCountry = uniCountryFilter === 'All' || uni.country === uniCountryFilter;
      const q = uniSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        uni.name?.toLowerCase().includes(q) ||
        uni.department?.toLowerCase().includes(q) ||
        uni.country?.toLowerCase().includes(q);
      return matchesCountry && matchesQuery;
    });

    return (
      <div className="space-y-6 animate-in fade-in duration-500">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-100">Target Universities</h2>
            <p className="text-sm text-slate-400">Discover verified programs with live MOI, ranking & deadline checks, or drill down into tracked institutions.</p>
          </div>
          <button
            onClick={() => setCrmModal('findUniversity')}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg text-sm font-bold flex items-center transition-colors shadow-lg shadow-indigo-500/20 whitespace-nowrap shrink-0"
          >
            <Search size={16} className="mr-2" /> Search University (AI)
          </button>
        </div>

        {!selectedUni ? (
          <>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                <input
                  type="text"
                  placeholder="Filter universities or departments..."
                  value={uniSearch}
                  onChange={(e) => setUniSearch(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg pl-9 pr-3 py-2.5 outline-none focus:border-indigo-500"
                />
              </div>
              <select
                value={uniCountryFilter}
                onChange={(e) => setUniCountryFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg px-3 py-2.5 outline-none focus:border-indigo-500 cursor-pointer"
              >
                {uniqueUniCountries.map(c => <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-slate-900 border border-slate-800 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center space-y-4 hover:border-indigo-500 transition-colors">
                <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center text-indigo-400"><Building2 size={24} /></div>
                <h3 className="font-bold text-slate-200">Track New University</h3>
                <input type="text" placeholder="e.g. Stanford" value={newUniName || ''} onChange={(e) => setNewUniName(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:border-indigo-500 outline-none text-center" />
                <input type="text" placeholder="Country (e.g. US)" value={newUniCountry || ''} onChange={(e) => setNewUniCountry(e.target.value)} list="existing-countries" className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:border-indigo-500 outline-none text-center" />
                <datalist id="existing-countries">{targetCountries.map(c => <option key={c.id} value={c.name} />)}</datalist>
                <button onClick={() => { if (newUniName && newUniCountry) { setTargetUniversities([...targetUniversities, { id: `u${Date.now()}`, name: newUniName, country: newUniCountry }]); if (!targetCountries.find(c => c.name.toLowerCase() === newUniCountry.toLowerCase())) setTargetCountries([...targetCountries, { id: `c${Date.now()}`, name: newUniCountry }]); setNewUniName(''); setNewUniCountry(''); } }} className="bg-indigo-600 text-white w-full py-2 rounded-lg font-bold text-sm hover:bg-indigo-500">Add to Tracking</button>
              </div>
              {filteredUniversities.map(uni => {
                const profsAtUni = professors.filter(p => p.university === uni.name);
                return (
                  <div key={uni.id} onClick={() => { setSelectedUni(uni); setUniHubAiResults(null); setConfirmDelete(null); }} className="bg-slate-900 border border-slate-800 rounded-xl p-6 hover:shadow-lg hover:border-indigo-500 cursor-pointer transition-all flex flex-col">
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-lg"><Building2 size={24} /></div>
                      <span className="text-xs font-medium text-slate-400">{uni.country}</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-100 mb-1">{uni.name}</h3>
                    {(uni.ranking || uni.moiStatus) && (
                      <p className="text-xs text-slate-400 mb-2 tabular-nums">
                        {[uni.ranking, uni.moiStatus].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {uni.deadline && (
                      <p className="text-xs text-amber-400 mb-2 tabular-nums flex items-center">
                        <Calendar size={12} className="mr-1 shrink-0" /> {uni.deadline}
                      </p>
                    )}
                    <p className="text-sm text-slate-400 flex-1 tabular-nums">{profsAtUni.length} Professors Tracked</p>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="flex items-center text-indigo-400 text-sm font-bold">Open Hub <ChevronRight size={16} className="ml-1" /></span>
                      {uni.officialUrl && (
                        <a
                          href={normalizeExternalUrl(uni.officialUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs text-slate-400 hover:text-indigo-300 flex items-center"
                        >
                          Official <ExternalLink size={12} className="ml-1" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 animate-in slide-in-from-right">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <button onClick={() => { setSelectedUni(null); setConfirmDelete(null); }} className="text-slate-400 hover:text-white flex items-center text-sm font-bold"><ChevronRight size={16} className="mr-1 rotate-180" /> Back to Universities</button>
              {confirmDelete?.type === 'uni' && confirmDelete.id === selectedUni.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-rose-300 font-semibold">Remove university?</span>
                  <button onClick={() => handleDeleteUni(selectedUni.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white">Confirm</button>
                  <button onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete({ type: 'uni', id: selectedUni.id })} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center">
                  <Trash2 size={14} className="mr-1.5" /> Delete University
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <div>
                <h2 className="text-3xl font-bold text-slate-100 flex items-center"><Building2 className="mr-3 text-emerald-400 shrink-0" /> {selectedUni.name}</h2>
                <p className="text-slate-400 mt-2 text-sm flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="flex items-center"><Globe size={14} className="mr-1.5" /> {selectedUni.country}</span>
                  {selectedUni.department && <span>· {selectedUni.department}</span>}
                  {selectedUni.ranking && <span className="tabular-nums">· {selectedUni.ranking}</span>}
                  {selectedUni.deadline && <span className="text-amber-400 tabular-nums">· {selectedUni.deadline}</span>}
                </p>
                {selectedUni.moiStatus && (
                  <p className="text-xs text-slate-300 mt-2">
                    <span className={`font-semibold ${selectedUni.moiStatus === 'MOI Verified' ? 'text-emerald-400' : selectedUni.moiStatus === 'IELTS Required' ? 'text-rose-400' : 'text-amber-400'}`}>
                      {selectedUni.moiStatus}
                    </span>
                    {selectedUni.moiSummary ? ` — ${selectedUni.moiSummary}` : ''}
                    {selectedUni.officialUrl && (
                      <a href={normalizeExternalUrl(selectedUni.officialUrl)} target="_blank" rel="noopener noreferrer" className="ml-3 text-indigo-400 hover:text-indigo-300 inline-flex items-center underline">
                        Verify on Official Site <ExternalLink size={12} className="ml-1" />
                      </a>
                    )}
                  </p>
                )}
              </div>
              <button onClick={() => runProfDiscovery(selectedUni.name, selectedUni.department, 'hub')} disabled={isSearchingUniHubAI} className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg flex items-center font-bold text-sm shadow-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0">
                {isSearchingUniHubAI ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Sparkles size={16} className="mr-2" />} Find New Leads via AI
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950 border border-slate-800 rounded-xl p-4 mb-6">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 mb-1 block">University Name</label>
                <input type="text" value={selectedUni.name || ''} onChange={(e) => handleUniUpdate(selectedUni.id, 'name', e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 mb-1 block">Country</label>
                <input type="text" value={selectedUni.country || ''} onChange={(e) => handleUniUpdate(selectedUni.id, 'country', e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 mb-1 block">Department</label>
                <input type="text" value={selectedUni.department || ''} onChange={(e) => handleUniUpdate(selectedUni.id, 'department', e.target.value)} placeholder="e.g. Computer Science" className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 mb-1 block">Intake Deadline</label>
                <input type="text" value={selectedUni.deadline || ''} onChange={(e) => handleUniUpdate(selectedUni.id, 'deadline', e.target.value)} placeholder="e.g. Fall 2027: Jan 15" className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
            </div>

            {uniHubAiResults === 'VAULT_INCOMPLETE' ? (
              <div className="bg-amber-500/10 border border-amber-500/30 p-5 rounded-xl mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-amber-300 font-bold text-sm flex items-center mb-1">
                    <Lock size={16} className="mr-2 shrink-0" /> Complete Your Document Vault First
                  </h3>
                  <p className="text-xs text-slate-300">
                    Add your {missingVaultRequirements.map((r) => r.label).join(', ')} in Document Vault so Gemini can match professors accurately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('vault')}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 flex items-center"
                >
                  Go to Document Vault <ArrowRight size={14} className="ml-1.5" />
                </button>
              </div>
            ) : uniHubAiResults && (
              <div className="bg-slate-950 border border-indigo-500/30 p-5 rounded-lg mb-8">
                <h3 className="text-indigo-400 font-bold mb-4 flex items-center"><BrainCircuit size={18} className="mr-2" /> AI Lead Generation (Duplicates Excluded)</h3>
                {Array.isArray(uniHubAiResults) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {uniHubAiResults.map((res, i) => (
                      <div key={i} className="bg-slate-900 border border-slate-800 p-4 rounded-lg flex flex-col">
                        <h4 className="font-bold text-slate-200">{res.name}</h4>
                        <p className="text-xs text-slate-400 mb-1">{res.department}</p>
                        {res.email && <p className="text-[11px] text-emerald-300 mb-2 truncate">{res.email}</p>}
                        <p className="text-xs text-slate-300 italic mb-4 leading-relaxed">"{res.matchReason}"</p>
                        <button onClick={() => { executeAddProf({ ...res, statusPhase: 'Lead' }); setUniHubAiResults(prev => Array.isArray(prev) ? prev.filter((_, idx) => idx !== i) : prev); }} className="mt-auto w-full text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded transition-colors flex items-center justify-center">
                          <Plus size={14} className="mr-1" /> Quick Add to CRM
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-slate-300 text-sm whitespace-pre-wrap font-mono">
                    {typeof uniHubAiResults === 'object' ? JSON.stringify(uniHubAiResults, null, 2) : String(uniHubAiResults)}
                  </div>
                )}
              </div>
            )}

            <h3 className="text-lg font-bold text-slate-200 mb-4 border-b border-slate-800 pb-2">Currently Tracking at {selectedUni.name}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {professors.filter(p => p.university === selectedUni.name).map(prof => (
                <div key={prof.id} className="bg-slate-950 border border-slate-800 p-4 rounded-lg flex flex-col">
                  <h4 className="font-bold text-slate-200">{prof.name}</h4><p className="text-xs text-slate-400 mb-3">{prof.department}</p>
                  <div className="mt-auto flex justify-between items-center"><span className="text-[10px] font-bold px-2 py-1 rounded-full bg-slate-800 text-slate-300">{prof.statusPhase}</span><button onClick={() => { setSelectedProf(prof); setActiveTab('outreach'); }} className="text-indigo-400 hover:text-indigo-300 text-xs font-bold">Open CRM</button></div>
                </div>
              ))}
              {professors.filter(p => p.university === selectedUni.name).length === 0 && <p className="text-slate-500 text-sm col-span-full">No professors tracked here yet.</p>}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTargetCountries = () => (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center mb-6"><div><h2 className="text-2xl font-bold text-slate-100">Target Countries</h2><p className="text-sm text-slate-400">Macro-level regional pipeline tracking.</p></div></div>

      {!selectedCountry ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-slate-900 border border-slate-800 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center space-y-3 hover:border-indigo-500 transition-colors">
            <Globe size={24} className="text-purple-400" /><h3 className="font-bold text-slate-200">Track New Region</h3>
            <select
              aria-label="Select country from dropdown"
              value=""
              onChange={(e) => {
                const chosen = e.target.value;
                if (chosen && !targetCountries.some((c) => c.name.toLowerCase() === chosen.toLowerCase())) {
                  setTargetCountries((prev) => [...prev, { id: `c${Date.now()}`, name: chosen }]);
                }
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:border-indigo-500 outline-none"
            >
              <option value="">Choose country / region...</option>
              {DESTINATION_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((countryName) => (
                    <option key={countryName} value={countryName}>{countryName}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <input type="text" placeholder="Or type custom region..." value={newCountryName || ''} onChange={(e) => setNewCountryName(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:border-indigo-500 outline-none text-center" />
            <button onClick={() => { if (newCountryName.trim() && !targetCountries.some((c) => c.name.toLowerCase() === newCountryName.trim().toLowerCase())) { setTargetCountries([...targetCountries, { id: `c${Date.now()}`, name: newCountryName.trim() }]); setNewCountryName(''); } }} className="bg-indigo-600 text-white w-full py-2 rounded-lg font-bold text-sm hover:bg-indigo-500">Track Country</button>
          </div>

          {targetCountries.map(country => {
            const unisInCountry = targetUniversities.filter(u => u.country === country.name);
            const profsInCountry = professors.filter(p => p.country === country.name);
            return (
              <div key={country.id} onClick={() => { setSelectedCountry(country); setConfirmDelete(null); }} className="bg-slate-900 border border-slate-800 rounded-xl p-6 hover:shadow-lg hover:border-indigo-500 cursor-pointer flex flex-col">
                <Globe size={32} className="text-purple-400 mb-4" /><h3 className="text-xl font-bold text-slate-100 mb-2">{country.name}</h3>
                <p className="text-xs text-slate-400"><strong className="text-slate-300">{unisInCountry.length}</strong> Universities</p>
                <p className="text-xs text-slate-400"><strong className="text-slate-300">{profsInCountry.length}</strong> Professors</p>
                <div className="mt-4 flex items-center text-indigo-400 text-sm font-bold mt-auto">View Region <ChevronRight size={16} className="ml-1" /></div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 animate-in slide-in-from-right">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button onClick={() => { setSelectedCountry(null); setConfirmDelete(null); }} className="text-slate-400 hover:text-white flex items-center text-sm font-bold"><ChevronRight size={16} className="mr-1 rotate-180" /> Back to Regions</button>
            {confirmDelete?.type === 'country' && confirmDelete.id === selectedCountry.id ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-300 font-semibold">Remove country?</span>
                <button onClick={() => handleDeleteCountry(selectedCountry.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white">Confirm</button>
                <button onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete({ type: 'country', id: selectedCountry.id })} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center">
                <Trash2 size={14} className="mr-1.5" /> Delete Region
              </button>
            )}
          </div>
          <h2 className="text-3xl font-bold text-slate-100 mb-6 flex items-center"><Globe className="mr-3 text-purple-400" /> {selectedCountry.name} Hub</h2>

          <h3 className="text-lg font-bold text-slate-200 mb-4 border-b border-slate-800 pb-2 flex items-center"><Building2 size={18} className="mr-2" /> Tracked Universities</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {targetUniversities.filter(u => u.country === selectedCountry.name).map(uni => (
              <div key={uni.id} onClick={() => { setActiveTab('universities'); setSelectedUni(uni); }} className="bg-slate-950 border border-slate-800 p-4 rounded-lg cursor-pointer hover:border-indigo-500 flex justify-between items-center">
                <span className="font-bold text-sm text-slate-200">{uni.name}</span> <ChevronRight size={14} className="text-slate-500" />
              </div>
            ))}
            {targetUniversities.filter(u => u.country === selectedCountry.name).length === 0 && <p className="text-slate-500 text-sm col-span-2">No universities tracked here yet.</p>}
          </div>

          <h3 className="text-lg font-bold text-slate-200 mb-4 border-b border-slate-800 pb-2 flex items-center"><User size={18} className="mr-2" /> Overall Outreach Pipeline</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {professors.filter(p => p.country === selectedCountry.name).map(prof => (
              <div key={prof.id} className="bg-slate-950 border border-slate-800 p-4 rounded-lg">
                <h4 className="font-bold text-slate-200 text-sm">{prof.name}</h4><p className="text-xs text-slate-400">{prof.university}</p>
                <div className="mt-2 flex justify-between items-center"><span className="text-[10px] font-bold px-2 py-1 rounded bg-slate-800 text-slate-300">{prof.statusPhase}</span><button onClick={() => { setSelectedProf(prof); setActiveTab('outreach'); }} className="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold uppercase">Open CRM</button></div>
              </div>
            ))}
            {professors.filter(p => p.country === selectedCountry.name).length === 0 && <p className="text-slate-500 text-sm col-span-full">No professors tracked in this region.</p>}
          </div>
        </div>
      )}
    </div>
  );

  const renderVault = () => {
    const completedCount = vaultRequirements.filter((r) => r.met).length;
    const scholarshipCompletedCount = scholarshipProfileRequirements.filter((r) => r.met).length;
    const isScholarshipProfileReady = missingScholarshipRequirements.length === 0;
    const justSaved = vaultSaveNotice?.status === 'saved';
    const syncLabel =
      syncState === 'saving'
        ? 'Saving Vault...'
        : syncState === 'error'
          ? 'Retry Save'
          : justSaved
            ? 'Saved!'
            : 'Save Document Vault';
    const formattedLastSaved = lastSyncedAt
      ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

    return (
      <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl pb-12">
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4 mb-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-100">Document Vault</h2>
            <p className="text-slate-400 mt-1">
              Provide your context once. ScholarBridge syncs this profile across Professor Finder, University Scout, and Scholarship Eligibility Matching.
            </p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => persistWorkspaceNow({ showConfirm: true })}
              disabled={syncState === 'saving'}
              className={`px-6 py-2.5 rounded-lg text-sm font-bold shadow-lg transition-all flex items-center whitespace-nowrap cursor-pointer ${
                syncState === 'error'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : justSaved
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              } disabled:opacity-60`}
            >
              {syncState === 'saving' ? (
                <Loader2 size={18} className="mr-2 animate-spin" />
              ) : justSaved ? (
                <CheckCircle size={18} className="mr-2" />
              ) : (
                <Save size={18} className="mr-2" />
              )}
              {syncLabel}
            </button>
            {formattedLastSaved && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                Last saved at {formattedLastSaved}
              </span>
            )}
          </div>
        </div>

        {/* Save Confirmation Banner */}
        {vaultSaveNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border p-4 flex items-start justify-between gap-3 animate-in fade-in duration-300 ${
              vaultSaveNotice.status === 'saved'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-100'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-100'
            }`}
          >
            <div className="flex items-start gap-2.5 text-xs">
              {vaultSaveNotice.status === 'saved' ? (
                <CheckCircle size={17} className="text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle size={17} className="text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-sm">
                  {vaultSaveNotice.status === 'saved' ? 'Saved!' : 'Save Failed'}
                </p>
                <p className="text-slate-200 mt-0.5">
                  {vaultSaveNotice.message}{' '}
                  <span className="tabular-nums text-slate-300">
                    ({new Date(vaultSaveNotice.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVaultSaveNotice(null)}
              aria-label="Dismiss save message"
              className="text-slate-300 hover:text-white p-1 shrink-0"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
            isVaultComplete
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}>
            <div className="flex items-start gap-3">
              {isVaultComplete ? <CheckCircle size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />}
              <div className="text-xs space-y-1">
                <p className="font-bold text-sm">
                  {isVaultComplete
                    ? 'Professor & University Search Unlocked'
                    : `Core Vault (${completedCount}/${vaultRequirements.length}) Needed for AI Search`}
                </p>
                {!isVaultComplete && (
                  <p className="text-amber-200/80">
                    Missing: {missingVaultRequirements.map((r) => r.label).join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded bg-slate-950/60 border border-white/10 shrink-0">
              {completedCount} / {vaultRequirements.length}
            </span>
          </div>

          <div className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
            isScholarshipProfileReady
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}>
            <div className="flex items-start gap-3">
              {isScholarshipProfileReady ? <CheckCircle size={18} className="text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />}
              <div className="text-xs space-y-1">
                <p className="font-bold text-sm">
                  {isScholarshipProfileReady
                    ? 'Scholarship Eligibility Engine Unlocked'
                    : `Eligibility Profile (${scholarshipCompletedCount}/${scholarshipProfileRequirements.length}) Needed`}
                </p>
                {!isScholarshipProfileReady && (
                  <p className="text-amber-200/80">
                    Missing: {missingScholarshipRequirements.map((r) => r.label).join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded bg-slate-950/60 border border-white/10 shrink-0">
              {scholarshipCompletedCount} / {scholarshipProfileRequirements.length}
            </span>
          </div>
        </div>

        {/* Expanded Applicant Profile for Universities, Professors & Scholarship Eligibility */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-slate-100 flex items-center text-base">
                <Award size={18} className="mr-2 text-indigo-400" /> Applicant Profile (Synced Across Discovery & Matching)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Used to evaluate nationality rules, minimum CGPA, English scores, and funding fit without duplicate data entry.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                <span>Full Name</span>
                <span className="text-indigo-300">Required</span>
              </label>
              <input
                type="text"
                value={vaultData.fullName || ''}
                onChange={(e) => handleVaultChange('fullName', e.target.value)}
                placeholder="Your full name"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between gap-2">
                <span>Nationality</span>
                <span className="text-indigo-300 whitespace-nowrap shrink-0">Scholarship Req</span>
              </label>
              <input
                type="text"
                value={vaultData.nationality || ''}
                onChange={(e) => handleVaultChange('nationality', e.target.value)}
                placeholder="e.g. Bangladesh, India, Nigeria"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-400 mb-1 flex items-end justify-between gap-2">
                <span className="truncate">Highest Completed Qualification</span>
                <span className="text-indigo-300 text-[11px] whitespace-nowrap shrink-0">Req</span>
              </label>
              <input
                type="text"
                value={vaultData.highestQualification || ''}
                onChange={(e) => handleVaultChange('highestQualification', e.target.value)}
                placeholder="e.g. B.Sc in Computer Science & Engineering"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-400 mb-1 block truncate">Current Degree / Academic Level</label>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Current Degree / Academic Level">
                {CURRENT_DEGREE_LEVEL_OPTIONS.map((degOption) => {
                  const activeDegree = matchCurrentDegreeOption(vaultData.currentDegreeLevel);
                  const isSelected = activeDegree === degOption || String(vaultData.currentDegreeLevel || '').trim().toLowerCase() === degOption.toLowerCase();
                  return (
                    <button
                      key={degOption}
                      type="button"
                      onClick={() => handleVaultChange('currentDegreeLevel', degOption)}
                      className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {degOption}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                <span>Academic Discipline / Field</span>
                <span className="text-indigo-300">Scholarship Req</span>
              </label>
              <input
                type="text"
                value={vaultData.academicDiscipline || ''}
                onChange={(e) => handleVaultChange('academicDiscipline', e.target.value)}
                placeholder="e.g. Data Science, AI, Electrical Engineering"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 block">University / Institution</label>
              <input
                type="text"
                value={vaultData.currentInstitution || ''}
                onChange={(e) => handleVaultChange('currentInstitution', e.target.value)}
                placeholder="e.g. BUET, University of Dhaka"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                  <span>CGPA / GPA</span>
                  <span className="text-indigo-300">Required</span>
                </label>
                <input
                  type="text"
                  value={vaultData.cgpa || ''}
                  onChange={(e) => handleVaultChange('cgpa', e.target.value)}
                  placeholder="3.75 / 4.00"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 block">Graduation Year</label>
                <input
                  type="text"
                  value={vaultData.graduationYear || ''}
                  onChange={(e) => handleVaultChange('graduationYear', e.target.value)}
                  placeholder="e.g. 2025"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                <span>Preferred Degree Level</span>
                <span className="text-indigo-300">Multi-Select · Req</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {DEGREE_LEVEL_OPTIONS.map((deg) => {
                  const selectedDegrees = parseMultiValueList(vaultData.targetDegree);
                  const isSelected = selectedDegrees.some((d) => d.toLowerCase() === deg.toLowerCase());
                  return (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => handleVaultChange('targetDegree', toggleMultiValueItem(vaultData.targetDegree, deg))}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {deg}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Select one or more (e.g. MSc + PhD for direct US PhD after B.Sc.).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                  <span>English Test</span>
                  <span className="text-indigo-300">Req</span>
                </label>
                <select
                  value={vaultData.englishTestType || ''}
                  onChange={(e) => handleVaultChange('englishTestType', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Select status...</option>
                  {ENGLISH_TEST_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 block">English Score</label>
                <input
                  type="text"
                  value={vaultData.englishScore || ''}
                  onChange={(e) => handleVaultChange('englishScore', e.target.value)}
                  placeholder="e.g. 7.5 / 102 / MOI"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 block">GRE / GMAT / Test</label>
                <select
                  value={vaultData.standardizedTestType || ''}
                  onChange={(e) => handleVaultChange('standardizedTestType', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Optional...</option>
                  {STANDARDIZED_TEST_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 mb-1 block">Test Score</label>
                <input
                  type="text"
                  value={vaultData.standardizedScore || ''}
                  onChange={(e) => handleVaultChange('standardizedScore', e.target.value)}
                  placeholder="e.g. 320 / 680"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 tabular-nums"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                <span>Preferred Study Destinations (Multi-Country)</span>
                <span className="text-slate-500 font-normal">Select one or more</span>
              </label>

              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2.5">
                {/* Selected Country Chips */}
                {parseMultiValueList(vaultData.preferredDestinations, { canonicalize: true }).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {parseMultiValueList(vaultData.preferredDestinations, { canonicalize: true }).map((countryName) => (
                      <button
                        key={countryName}
                        type="button"
                        onClick={() =>
                          handleVaultChange(
                            'preferredDestinations',
                            toggleMultiValueItem(vaultData.preferredDestinations, countryName, { canonicalize: true })
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-600/20 border border-indigo-500/40 text-indigo-200 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-200 transition-colors"
                        title="Click to remove"
                      >
                        <span>{countryName}</span>
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No destinations selected yet. Pick from the quick buttons or dropdown below.</p>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Add preferred study destination"
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      handleVaultChange(
                        'preferredDestinations',
                        addMultiValueItem(vaultData.preferredDestinations, e.target.value, { canonicalize: true })
                      );
                    }}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">+ Add country from dropdown (US, Germany, Europe, UK...)</option>
                    {DESTINATION_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <div className="flex flex-wrap gap-1.5">
                    {['United States', 'Germany', 'Other European Countries', 'United Kingdom'].map((quickCountry) => {
                      const active = parseMultiValueList(vaultData.preferredDestinations, { canonicalize: true })
                        .some((c) => c.toLowerCase() === quickCountry.toLowerCase());
                      return (
                        <button
                          key={quickCountry}
                          type="button"
                          onClick={() =>
                            handleVaultChange(
                              'preferredDestinations',
                              toggleMultiValueItem(vaultData.preferredDestinations, quickCountry, { canonicalize: true })
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {quickCountry === 'United States'
                            ? 'US'
                            : quickCountry === 'United Kingdom'
                              ? 'UK'
                              : quickCountry === 'Other European Countries'
                                ? 'Other Europe'
                                : quickCountry}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 mb-1 flex justify-between">
                <span>Funding Preference</span>
                <span className="text-indigo-300">Scholarship Req</span>
              </label>
              <select
                value={vaultData.fundingPreference || ''}
                onChange={(e) => handleVaultChange('fundingPreference', e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="">Select funding goal...</option>
                {FUNDING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
            <h3 className="font-bold text-slate-200 mb-4 flex items-center justify-between">
              <span className="flex items-center"><FileText size={18} className="mr-2 text-indigo-400" /> Raw CV Text Dump</span>
              <span className="text-[11px] font-semibold text-indigo-300">Required for AI Search</span>
            </h3>
            <textarea value={vaultData.cvText || ''} onChange={(e) => handleVaultChange('cvText', e.target.value)} placeholder="Paste your CV text, degrees, publications, skills, and experience (minimum 20 characters)..." className="w-full h-40 bg-slate-950 border border-slate-800 rounded-lg p-4 text-sm text-slate-300 focus:outline-none focus:border-indigo-500 resize-none font-mono" />
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
            <h3 className="font-bold text-slate-200 mb-4 flex items-center"><PenTool size={18} className="mr-2 text-indigo-400" /> Statement of Purpose (SOP)</h3>
            <textarea value={vaultData.sopText || ''} onChange={(e) => handleVaultChange('sopText', e.target.value)} placeholder="Paste your SOP draft here..." className="w-full h-32 bg-slate-950 border border-slate-800 rounded-lg p-4 text-sm text-slate-300 focus:outline-none focus:border-indigo-500 resize-none font-mono" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
            <h3 className="font-bold text-slate-200 mb-3 text-sm flex items-center justify-between">
              <span className="flex items-center"><UploadCloud size={16} className="mr-2 text-indigo-400" /> Ongoing Research & Interests</span>
              <span className="text-[11px] font-semibold text-indigo-300">Required</span>
            </h3>
            <textarea value={vaultData.ongoingResearch || ''} onChange={(e) => handleVaultChange('ongoingResearch', e.target.value)} placeholder="e.g. Machine Learning for Medical Imaging, Power Electronics..." className="w-full h-24 bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-slate-300 focus:outline-none focus:border-indigo-500 resize-none font-mono" />
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
            <h3 className="font-bold text-slate-200 mb-3 text-sm flex items-center"><BrainCircuit size={16} className="mr-2 text-indigo-400" /> Research Proposal</h3>
            <textarea value={vaultData.proposalText || ''} onChange={(e) => handleVaultChange('proposalText', e.target.value)} placeholder="Core thesis abstract..." className="w-full h-24 bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-slate-300 focus:outline-none focus:border-indigo-500 resize-none font-mono" />
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
            <h3 className="font-bold text-slate-200 mb-4 flex items-center"><Globe size={18} className="mr-2 text-indigo-400" /> Academic Links</h3>
            <div className="space-y-4">
              <div><label className="text-xs font-bold text-slate-500 mb-1 flex items-center"><GraduationCap size={14} className="mr-1" /> Google Scholar</label><input type="text" value={vaultData.googleScholar || ''} onChange={(e) => handleVaultChange('googleScholar', e.target.value)} placeholder="https://scholar.google.com/..." className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500" /></div>
              <div><label className="text-xs font-bold text-slate-500 mb-1 flex items-center"><GitBranch size={14} className="mr-1" /> GitHub Profile</label><input type="text" value={vaultData.github || ''} onChange={(e) => handleVaultChange('github', e.target.value)} placeholder="https://github.com/..." className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500" /></div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Save Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-400">
          {justSaved ? (
            <span className="text-emerald-300 font-semibold inline-flex items-center gap-1.5">
              <CheckCircle size={15} className="text-emerald-400 shrink-0" />
              All Document Vault changes are saved and synced.
            </span>
          ) : (
            <span>Finished updating your profile or documents? Click save to confirm everything is stored.</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => persistWorkspaceNow({ showConfirm: true })}
          disabled={syncState === 'saving'}
          className={`px-6 py-2.5 rounded-lg text-sm font-bold shadow-lg transition-all inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer ${
            syncState === 'error'
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : justSaved
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
          } disabled:opacity-60`}
        >
          {syncState === 'saving' ? (
            <Loader2 size={17} className="mr-2 animate-spin" />
          ) : justSaved ? (
            <CheckCircle size={17} className="mr-2" />
          ) : (
            <Save size={17} className="mr-2" />
          )}
          {syncLabel}
        </button>
      </div>

      {/* Floating Saved Confirmation Toast */}
      {vaultSaveNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-2xl flex items-center gap-3 text-xs animate-in slide-in-from-bottom duration-300 ${
            vaultSaveNotice.status === 'saved'
              ? 'bg-slate-900 border-emerald-500/50 text-emerald-200'
              : 'bg-slate-900 border-rose-500/50 text-rose-200'
          }`}
        >
          {vaultSaveNotice.status === 'saved' ? (
            <CheckCircle size={18} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle size={18} className="text-rose-400 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="font-bold text-slate-100">
              {vaultSaveNotice.status === 'saved' ? 'Document Vault Saved' : 'Could Not Save Vault'}
            </p>
            <p className="text-slate-300 mt-0.5 tabular-nums">
              {vaultSaveNotice.status === 'saved'
                ? `Saved at ${new Date(vaultSaveNotice.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                : vaultSaveNotice.message}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVaultSaveNotice(null)}
            aria-label="Close toast"
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col md:flex-row overflow-x-hidden">

      {/* Mobile Header */}
      <div className="md:hidden h-16 bg-slate-950 border-b border-slate-800 flex items-center justify-between px-4 fixed top-0 w-full z-40">
        <button
          type="button"
          onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
          aria-label="Go to Dashboard"
          className="flex items-center space-x-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
        >
          <img src="/icon-192.png" alt="ScholarBridge logo" className="w-7 h-7 rounded-lg object-cover shrink-0" />
          <span className="text-lg font-bold text-white">ScholarBridge</span>
        </button>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} aria-label="Toggle navigation menu" className="text-slate-400 hover:text-white p-1">{isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}</button>
      </div>

      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-30 md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside className={`w-64 bg-slate-900 border-r border-slate-800 flex flex-col fixed h-full z-40 top-0 left-0 transform transition-transform duration-300 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 md:z-10`}>
        <button
          type="button"
          onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
          aria-label="Go to Dashboard"
          className="p-6 hidden md:flex items-center space-x-3 text-left hover:opacity-90 transition-opacity cursor-pointer w-full"
        >
          <img src="/icon-192.png" alt="ScholarBridge logo" className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-md" />
          <span className="text-xl font-bold text-white">ScholarBridge</span>
        </button>
        <div className="flex-1 overflow-y-auto px-4 mt-20 md:mt-4 space-y-1">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 px-2">Command Center</p>
          <button onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'dashboard' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><LayoutDashboard size={18} /><span className="font-medium text-sm">Dashboard</span></button>

          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-6 mb-2 px-2">Pipeline Architecture</p>
          <button onClick={() => { setActiveTab('countries'); setSelectedCountry(null); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'countries' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><Globe size={18} /><span className="font-medium text-sm">Target Countries</span></button>
          <button onClick={() => { setActiveTab('universities'); setSelectedUni(null); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'universities' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><Building2 size={18} /><span className="font-medium text-sm">Target Universities</span></button>
          <button onClick={() => { setActiveTab('outreach'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'outreach' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><Briefcase size={18} /><span className="font-medium text-sm">Professors CRM</span></button>
          <button onClick={() => { setActiveTab('scholarships'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'scholarships' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><Award size={18} /><span className="font-medium text-sm">Scholarships</span></button>

          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-6 mb-2 px-2">Intelligence</p>
          <button onClick={() => { setActiveTab('vault'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'vault' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><FileText size={18} /><span className="font-medium text-sm">Document Vault</span></button>
          <button onClick={() => { setActiveTab('assistant'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'assistant' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800'}`}><MessageSquare size={18} /><span className="font-medium text-sm">AI Co-Pilot</span></button>
        </div>
        <div className="p-4 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-bold">
              <User size={16} />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-slate-200 truncate w-32">{currentUser.email}</p>
              <p className={`text-[10px] font-bold ${syncState === 'error' ? 'text-rose-400' : syncState === 'saving' || syncState === 'loading' ? 'text-amber-400' : syncState === 'verify' ? 'text-amber-300' : 'text-emerald-500'}`}>
                {syncState === 'loading'
                  ? 'Loading Cloud...'
                  : syncState === 'saving'
                    ? 'Syncing...'
                    : syncState === 'error'
                      ? 'Sync Error'
                      : syncState === 'verify'
                        ? 'Verify Email to Sync'
                        : isFirebaseConfigured
                          ? 'Cloud Sync Active'
                          : 'Local Workspace Saved'}
              </p>
            </div>
          </div>
          <button onClick={handleLogout} aria-label="Sign out" className="text-slate-500 hover:text-rose-400 transition-colors p-2 bg-slate-800 rounded-lg">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 md:ml-64 p-4 md:p-8 mt-16 md:mt-0 overflow-y-auto min-w-0">
        <div className="mx-auto max-w-7xl">
          {isFirebaseConfigured && !isEmailVerified && (
            <div className="mb-4 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-200 leading-relaxed">
                <strong className="text-amber-100">Verify your email to enable cloud sync.</strong> Your changes are backed up locally right now, and will sync across devices once verified.
                {verificationNotice && <p className="mt-1 text-amber-300">{verificationNotice}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-100 text-xs font-semibold transition-colors"
                >
                  Send Email
                </button>
                <button
                  type="button"
                  onClick={handleRefreshVerification}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors"
                >
                  I&apos;ve Verified
                </button>
              </div>
            </div>
          )}

          {loadError && (
            <div className="mb-4 bg-rose-500/10 border border-rose-500/40 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed">
                <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span>{loadError}</span>
                  {syncDiagnostic && (
                    <p className="font-mono text-[11px] text-rose-300/90 break-all">
                      Diagnostic: {syncDiagnostic}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isWorkspaceLoaded && loadedUidRef.current === currentUser.uid) {
                    persistWorkspaceNow({ showConfirm: true, forceTokenRefresh: true });
                  } else {
                    loadWorkspaceData(currentUser.uid, currentUser.email || '', auth?.currentUser || currentUser, { forceTokenRefresh: true });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-xs font-semibold shrink-0 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw size={13} />
                Retry Sync
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && renderDashboard()}
          {activeTab === 'outreach' && renderKanban()}
          {activeTab === 'scholarships' && (
            <ScholarshipWorkspace
              key={scholarshipTabNonce}
              initialSubTab={scholarshipSubTab}
              savedScholarships={scholarships}
              discoveryState={scholarshipDiscoveryState}
              isDiscovering={isDiscoveringScholarships}
              vaultData={vaultData}
              vaultProfile={buildVaultProfilePayload()}
              missingProfileFields={missingScholarshipRequirements}
              onGoToVault={() => setActiveTab('vault')}
              onRunDiscovery={runScholarshipDiscovery}
              onAskCounselor={askScholarshipCounselor}
              onOpenManualModal={() => setCrmModal('addScholarship')}
              onSaveScholarship={handleSaveDiscoveredScholarship}
              targetUniversities={targetUniversities}
              onAddProgramToCrm={handleAddProgramToCrm}
              onToggleFavorite={handleToggleScholarshipFavorite}
              onUpdateScholarshipField={handleUpdateScholarshipField}
              onDeleteScholarship={handleDeleteScholarship}
              onGenerateReadiness={handleGenerateScholarshipReadiness}
              isGeneratingReadiness={isGeneratingScholarshipReadiness}
              readinessError={scholarshipReadinessError}
              programResearchState={programResearchState}
              isRunningProgramResearch={isRunningProgramResearch}
              onRunProgramDeepResearch={runProgramDeepResearch}
              onSendAppChatMessage={handleSendScholarshipAppChat}
            />
          )}
          {activeTab === 'universities' && renderTargetUniversities()}
          {activeTab === 'countries' && renderTargetCountries()}
          {activeTab === 'vault' && renderVault()}
          {activeTab === 'assistant' && (
            <div className="h-[calc(100vh-8rem)] flex flex-col bg-slate-900 border border-slate-800 rounded-xl overflow-hidden animate-in fade-in"><div className="p-4 border-b border-slate-800 bg-slate-950 flex"><BrainCircuit className="text-indigo-400 mr-2" size={20} /><h3 className="font-bold text-slate-200">AI Strategy Co-Pilot</h3></div><div className="flex-1 p-4 space-y-4 overflow-y-auto bg-slate-900/50">{chatMessages.map((msg, i) => <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-slate-800 border border-slate-700 text-slate-300 rounded-bl-none shadow-sm'}`}><p className="whitespace-pre-wrap">{msg.text}</p></div></div>)}{isTyping && <div className="flex justify-start"><div className="max-w-[85%] rounded-2xl p-3 bg-slate-800 border border-slate-700 text-slate-300 rounded-bl-none flex items-center space-x-2"><Loader2 size={16} className="animate-spin text-indigo-400" /><span className="text-xs text-slate-400">Analyzing architecture...</span></div></div>}</div><div className="p-4 border-t border-slate-800 bg-slate-950"><form onSubmit={handleSendMessage} className="flex space-x-2"><input value={chatInput || ''} onChange={e => setChatInput(e.target.value)} placeholder="Ask Gemini for academic strategy..." className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-sm focus:border-indigo-500 outline-none" /><button type="submit" disabled={isTyping || !chatInput} className="bg-indigo-600 text-white px-5 py-3 rounded-lg hover:bg-indigo-500 disabled:opacity-50"><Send size={18} /></button></form></div></div>
          )}
        </div>
      </main>

      {/* GLOBAL: Editable Professor Side Panel */}
      {selectedProf && (
        <div className="fixed inset-y-0 right-0 w-full md:w-[450px] bg-slate-900 shadow-2xl border-l border-slate-700 z-50 flex flex-col animate-in slide-in-from-right">
          <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950 gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-100 truncate">{selectedProf.name}</h2>
              <p className="text-xs text-indigo-400 truncate">{selectedProf.university}</p>
            </div>
            <button onClick={() => { setSelectedProf(null); setConfirmDelete(null); }} className="text-slate-400 hover:text-white p-2 bg-slate-800 rounded-lg shrink-0"><X size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-800 p-3 rounded-lg border border-slate-700"><p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Editable Status</p>
                <select value={selectedProf.statusPhase || 'Lead'} onChange={(e) => handleProfUpdate(selectedProf.id, 'statusPhase', e.target.value)} className="mt-1 w-full bg-slate-950 border border-slate-600 text-slate-200 text-xs font-bold rounded p-1.5 outline-none cursor-pointer focus:border-indigo-500 transition-colors">
                  {KANBAN_COLUMNS.map(col => <option key={col} value={col}>{col}</option>)}
                </select>
              </div>
              <div className="bg-slate-800 p-3 rounded-lg border border-slate-700"><p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Match Score</p><p className="text-lg font-bold text-emerald-400 tabular-nums">{selectedProf.matchScore}%</p></div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">University</label>
                <input type="text" value={selectedProf.university || ''} onChange={(e) => handleProfUpdate(selectedProf.id, 'university', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Department</label>
                <input type="text" value={selectedProf.department || ''} onChange={(e) => handleProfUpdate(selectedProf.id, 'department', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Country</label>
                <input type="text" value={selectedProf.country || ''} onChange={(e) => handleProfUpdate(selectedProf.id, 'country', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:border-indigo-500 outline-none" />
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-400 mb-2 uppercase flex items-center"><PenTool size={12} className="mr-1 text-indigo-400" /> Editable: Latest Publication</h3>
              <textarea value={selectedProf.latestPaper || ''} onChange={(e) => handleProfUpdate(selectedProf.id, 'latestPaper', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm text-indigo-300 font-medium focus:outline-none focus:border-indigo-500 resize-none h-20 transition-colors" />
            </div>
            <div className="space-y-3">
              <button onClick={() => handleGenerateDraft(selectedProf.id)} disabled={isDraftingEmail} className="w-full text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-3 rounded-lg flex items-center justify-center font-bold transition-all shadow-lg disabled:opacity-50">
                {isDraftingEmail ? <Loader2 size={14} className="animate-spin mr-2" /> : <Sparkles size={14} className="mr-2" />}
                {isDraftingEmail ? "Reading Paper & Vault Context..." : "Generate Custom AI Draft"}
              </button>

              {/* Email Goal Dropdown Suggestions Button */}
              <div className="relative">
                <button
                  type="button"
                  disabled={isDraftingEmail}
                  onClick={() => setShowDraftGoalMenu((prev) => !prev)}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-between gap-2 transition-colors disabled:opacity-50"
                >
                  <span className="truncate flex items-center gap-2">
                    <Mail size={13} className="text-indigo-400 shrink-0" />
                    <span className="text-slate-400 font-normal">Email Goal:</span>
                    <span className="text-slate-100 font-bold truncate">
                      {(EMAIL_PURPOSE_OPTIONS.find((o) => o.id === draftPurpose) || EMAIL_PURPOSE_OPTIONS[0]).shortLabel}
                    </span>
                  </span>
                  <ChevronRight size={14} className={`text-slate-400 shrink-0 transition-transform ${showDraftGoalMenu ? 'rotate-90' : ''}`} />
                </button>

                {showDraftGoalMenu && (
                  <div className="absolute left-0 right-0 mt-1.5 z-20 bg-slate-950 border border-slate-700 rounded-xl shadow-2xl overflow-hidden divide-y divide-slate-800/80">
                    {EMAIL_PURPOSE_OPTIONS.map((opt) => {
                      const active = draftPurpose === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setDraftPurpose(opt.id);
                            setShowDraftGoalMenu(false);
                            handleGenerateDraft(selectedProf.id, opt.id);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors hover:bg-slate-800 ${
                            active ? 'bg-indigo-600/15' : ''
                          }`}
                        >
                          <p className={`text-xs font-bold flex items-center justify-between gap-2 ${active ? 'text-indigo-200' : 'text-slate-100'}`}>
                            <span>{opt.label}</span>
                            {active && <CheckCircle size={12} className="text-emerald-400 shrink-0" />}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{opt.description}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Optional specific program / grant / scholarship input */}
              <input
                type="text"
                value={draftTargetDetail}
                onChange={(e) => setDraftTargetDetail(e.target.value)}
                placeholder="Optional: specific grant, program or scholarship (e.g. Fall 2027 PhD CS, DAAD, MEXT, NSF)"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 outline-none"
              />

              <p className="text-[11px] text-slate-500 leading-snug">
                Hooks with the professor’s research first, weaves your Document Vault naturally, and asks according to your selected goal.
              </p>

              <div className="relative group">
                <textarea className="w-full h-72 bg-slate-950 border border-slate-700 rounded-xl p-4 text-xs text-slate-300 focus:outline-none focus:border-indigo-500 resize-y font-mono leading-relaxed" value={drafts[selectedProf.id] || ""} placeholder="Ready to draft email. Starts with professor's research, connects your Document Vault, and saves automatically." onChange={(e) => setDrafts({ ...drafts, [selectedProf.id]: e.target.value })} />
                {drafts[selectedProf.id] && (
                  <button onClick={() => handleCopy(drafts[selectedProf.id])} className="absolute bottom-3 right-3 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded text-xs font-bold flex items-center transition-colors">
                    {copyNotice ? <CheckCircle size={14} className="mr-1" /> : <Copy size={14} className="mr-1" />} {copyNotice || "Copy"}
                  </button>
                )}
              </div>

              <GmailOutreachBar
                key={selectedProf.id}
                prof={selectedProf}
                draftText={drafts[selectedProf.id] || ''}
                onEmailChange={(email) => handleProfUpdate(selectedProf.id, 'email', email)}
                onDraftChange={(nextDraft) => setDrafts((prev) => ({ ...prev, [selectedProf.id]: nextDraft }))}
                onEmailSent={() => handleProfUpdate(selectedProf.id, 'statusPhase', 'Contacted')}
                onFindEmail={handleFindProfEmail}
              />
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              {confirmDelete?.type === 'prof' && confirmDelete.id === selectedProf.id ? (
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="text-xs text-rose-300 font-semibold">Delete professor & draft?</span>
                  <div className="flex gap-2">
                    <button onClick={() => handleDeleteProf(selectedProf.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white">Confirm</button>
                    <button onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete({ type: 'prof', id: selectedProf.id })} className="w-full py-2 rounded-lg text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center justify-center">
                  <Trash2 size={14} className="mr-1.5" /> Delete Professor from CRM
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CRM Modals (Add / Find - Professors, Universities & Scholarships) */}
      {crmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className={`bg-slate-900 border border-slate-800 rounded-2xl w-full ${crmModal === 'findUniversity' ? 'max-w-4xl' : 'max-w-2xl'} shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}>
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
              <h3 className="font-bold text-lg text-slate-100 flex items-center">
                {crmModal === 'addProf' && <><UserPlus className="mr-2 text-emerald-400" /> Add Professor Manually</>}
                {crmModal === 'findProf' && <><Search className="mr-2 text-indigo-400" /> AI Professor Discovery</>}
                {crmModal === 'findUniversity' && <><Globe className="mr-2 text-indigo-400" /> AI University Scout</>}
                {crmModal === 'addScholarship' && <><Plus className="mr-2 text-emerald-400" /> Add Scholarship Manually</>}
              </h3>
              <button onClick={() => setCrmModal(null)} className="text-slate-400 hover:text-white"><X size={20} /></button>
            </div>

            <div className="p-6 overflow-y-auto">

              {/* VAULT GATE: Require Document Vault before AI University Scout or AI Professor Discovery */}
              {(crmModal === 'findUniversity' || crmModal === 'findProf') && !isVaultComplete && (
                <div className="bg-slate-950 border border-amber-500/30 rounded-xl p-6 space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
                      <Lock size={20} />
                    </div>
                    <div>
                      <h4 className="font-bold text-base text-slate-100">Complete Your Document Vault First</h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {crmModal === 'findUniversity'
                          ? 'AI University Scout uses your degree target, CGPA, research focus, and CV to verify matching programs and eligibility.'
                          : 'AI Professor Discovery uses your degree target, research focus, and CV background to match faculty accurately.'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {vaultRequirements.map((req) => (
                      <div
                        key={req.key}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                          req.met
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        {req.met ? (
                          <CheckCircle size={14} className="text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle size={14} className="text-amber-400 shrink-0" />
                        )}
                        <span>{req.label}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCrmModal(null);
                      setActiveTab('vault');
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-4 rounded-lg text-sm flex items-center justify-center transition-colors"
                  >
                    Complete Document Vault <ArrowRight size={16} className="ml-2" />
                  </button>
                </div>
              )}

              {/* UNIVERSITY: AI University Scout (4-Stage Grounded Discovery) */}
              {crmModal === 'findUniversity' && isVaultComplete && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Filter 1: Country Selector */}
                    <div>
                      <label className="text-xs font-bold text-slate-300 mb-1.5 block">Target Country</label>
                      <select
                        value={uniScoutFilters.country}
                        onChange={(e) => setUniScoutFilters((prev) => ({ ...prev, country: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm text-slate-200 focus:border-indigo-500 outline-none"
                      >
                        {targetCountries.length > 0 && (
                          <optgroup label="Your Target Countries">
                            {targetCountries.map((c) => (
                              <option key={`target-${c.id}`} value={c.name}>{c.name}</option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Global Destinations">
                          {GLOBAL_COUNTRIES.filter(
                            (gc) => !targetCountries.some((tc) => tc.name.toLowerCase() === gc.toLowerCase())
                          ).map((countryName) => (
                            <option key={countryName} value={countryName}>{countryName}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    {/* Filter 2: University Ranking Tier */}
                    <div>
                      <label className="text-xs font-bold text-slate-300 mb-1.5 block">QS / THE Ranking Bracket</label>
                      <select
                        value={uniScoutFilters.rankingTier}
                        onChange={(e) => setUniScoutFilters((prev) => ({ ...prev, rankingTier: e.target.value }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm text-slate-200 focus:border-indigo-500 outline-none tabular-nums"
                      >
                        {RANKING_TIERS.map((tier) => (
                          <option key={tier.value} value={tier.value}>{tier.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Filter 3: Subject / Department */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 mb-2 block">Subject / Department</label>
                    <div className="flex flex-wrap gap-2 mb-2.5">
                      {SUBJECT_CHIPS.map((subj) => (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => setUniScoutFilters((prev) => ({ ...prev, subject: subj }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                            uniScoutFilters.subject === subj
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={uniScoutFilters.subject}
                      onChange={(e) => setUniScoutFilters((prev) => ({ ...prev, subject: e.target.value }))}
                      placeholder="Or enter any custom department (e.g. Robotics, Bioinformatics)..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-200 focus:border-indigo-500 outline-none"
                    />
                  </div>

                  {/* Filter 4: Language Proficiency Filter */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 mb-2 block">Language Proficiency Requirement</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {LANGUAGE_FILTERS.map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setUniScoutFilters((prev) => ({ ...prev, languageFilter: lang }))}
                          className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition-colors ${
                            uniScoutFilters.languageFilter === lang
                              ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Automatic Profile Injection Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-slate-200 font-semibold">Profile Synced:</span>
                      <span>Degree: <strong className="text-slate-200">{vaultData.targetDegree || 'PhD'}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">CGPA: <strong className="text-slate-200">{vaultData.cgpa || 'Not set'}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-xs">Focus: <strong className="text-slate-200">{vaultData.ongoingResearch || 'General'}</strong></span>
                    </div>
                    <button
                      type="button"
                      onClick={() => searchUniversityAI(false)}
                      disabled={isScoutingUnis || !uniScoutFilters.country || !uniScoutFilters.subject.trim()}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isScoutingUnis ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Search size={16} className="mr-2" />}
                      {isScoutingUnis ? 'Verifying Live Data...' : 'Search University (AI)'}
                    </button>
                  </div>

                  {/* Loading State */}
                  {isScoutingUnis && (
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 text-center space-y-2">
                      <Loader2 size={24} className="animate-spin text-indigo-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-200">Running Live Google Search Verification</p>
                      <p className="text-xs text-slate-400">Checking QS/THE ranking brackets, official graduate MOI policies, and upcoming program deadlines...</p>
                    </div>
                  )}

                  {/* Error State */}
                  {uniScoutResults?.error && (
                    <div className="bg-rose-500/10 border border-rose-500/40 text-rose-300 rounded-xl p-4 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle size={18} className="shrink-0 mt-0.5 text-rose-400" />
                        <span>{uniScoutResults.error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => searchUniversityAI(false)}
                        disabled={isScoutingUnis}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 whitespace-nowrap shrink-0 self-end sm:self-center"
                      >
                        Retry Search
                      </button>
                    </div>
                  )}

                  {/* Stage 4: Verified Result Cards */}
                  {Array.isArray(uniScoutResults?.universities) && (
                    <div className="space-y-4">
                      {uniScoutResults.grounded === false && (
                        <div className="bg-amber-500/10 border border-amber-500/40 text-amber-200 rounded-xl p-3.5 text-xs flex items-start gap-2.5">
                          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                          <span>Live Google Search grounding is unavailable on this API key tier — results were generated with {uniScoutResults.modelUsed || 'gemini-3.5-flash-lite'}. Please verify official admissions links and deadlines manually.</span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div className="text-xs text-slate-400 flex items-center gap-2">
                          <span className="font-bold text-slate-200 text-sm">
                            {uniScoutResults.universities.length} {uniScoutResults.grounded === false ? 'AI Matches' : 'Verified Matches'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {uniScoutResults.cached
                              ? 'Loaded from 14-day verified cache (0 quota used)'
                              : uniScoutResults.grounded === false
                                ? `Fallback model (${uniScoutResults.modelUsed || 'gemini-3.5-flash-lite'})`
                                : 'Freshly verified via Google Search'}
                          </span>
                        </div>
                        {uniScoutResults.cached && (
                          <button
                            type="button"
                            onClick={() => searchUniversityAI(true)}
                            disabled={isScoutingUnis}
                            className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center"
                          >
                            <RefreshCw size={12} className="mr-1" /> Re-verify Live
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {uniScoutResults.universities.map((uni, idx) => {
                          const isSaved = targetUniversities.some(
                            (saved) => saved.name.toLowerCase() === uni.name.toLowerCase()
                          );
                          const moiColorClass =
                            uni.moiStatus === 'MOI Verified'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : uni.moiStatus === 'IELTS Required'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

                          return (
                            <div
                              key={`${uni.name}-${idx}`}
                              className="bg-slate-950 border border-slate-800 rounded-xl p-5 flex flex-col gap-3 hover:border-indigo-500/60 transition-colors"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h4 className="font-bold text-base text-slate-100">{uni.name}</h4>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {uni.country} · {uni.department}
                                  </p>
                                </div>
                                {uni.officialUrl && (
                                  <a
                                    href={uni.officialUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center whitespace-nowrap shrink-0"
                                  >
                                    Verify on Official Site <ExternalLink size={12} className="ml-1" />
                                  </a>
                                )}
                              </div>

                              {/* Status Badges */}
                              <div className="flex flex-wrap gap-2">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200 tabular-nums">
                                  {uni.ranking}
                                </span>
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${moiColorClass}`}>
                                  {uni.moiStatus === 'MOI Verified' ? (
                                    <ShieldCheck size={13} className="mr-1 shrink-0" />
                                  ) : (
                                    <AlertTriangle size={13} className="mr-1 shrink-0" />
                                  )}
                                  {uni.moiStatus}
                                </span>
                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-900 border border-slate-700 text-amber-300 tabular-nums">
                                  <Calendar size={12} className="mr-1 shrink-0" /> {uni.deadline}
                                </span>
                              </div>

                              <p className="text-xs text-slate-300 leading-relaxed">
                                <span className="text-slate-400 font-semibold">Language Policy: </span>
                                {uni.moiSummary}
                              </p>

                              {uni.matchReason && (
                                <p className="text-xs text-slate-400 italic leading-relaxed">
                                  {uni.matchReason}
                                </p>
                              )}

                              {/* Two Pipeline Actions */}
                              <div className="mt-auto pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveScoutedUniversity(uni)}
                                  disabled={isSaved}
                                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center transition-colors ${
                                    isSaved
                                      ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 cursor-default'
                                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  }`}
                                >
                                  {isSaved ? (
                                    <><CheckCircle size={14} className="mr-1.5" /> Saved to Targets</>
                                  ) : (
                                    <><Plus size={14} className="mr-1.5" /> Save to Target Universities</>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => launchProfessorFinderFromUni(uni)}
                                  className="px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-200 hover:text-white flex items-center justify-center transition-colors"
                                >
                                  Find Professors Here <ArrowRight size={14} className="ml-1.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Grounded Official Sources */}
                      {Array.isArray(uniScoutResults.sources) && uniScoutResults.sources.length > 0 && (
                        <div className="pt-3 border-t border-slate-800">
                          <p className="text-xs font-semibold text-slate-400 mb-2">Grounded Search Sources</p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {uniScoutResults.sources.slice(0, 6).map((src, sIdx) => (
                              <a
                                key={`${src.uri}-${sIdx}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center truncate max-w-xs"
                              >
                                <ExternalLink size={11} className="mr-1 shrink-0" />
                                <span className="truncate">{src.title || src.uri}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* PROFESSOR: Manual Add */}
              {crmModal === 'addProf' && (
                <form onSubmit={handleManualAddProf} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="text-xs font-bold text-slate-400">Name</label><input required value={newProfForm.name || ''} onChange={e => setNewProfForm({ ...newProfForm, name: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Email (Optional)</label><input type="email" placeholder="professor@university.edu" value={newProfForm.email || ''} onChange={e => setNewProfForm({ ...newProfForm, email: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">University</label><input required value={newProfForm.university || ''} onChange={e => setNewProfForm({ ...newProfForm, university: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Country</label><input required value={newProfForm.country || ''} onChange={e => setNewProfForm({ ...newProfForm, country: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div className="col-span-2"><label className="text-xs font-bold text-slate-400">Status</label><select value={newProfForm.statusPhase || 'Lead'} onChange={e => setNewProfForm({ ...newProfForm, statusPhase: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none">{KANBAN_COLUMNS.map(col => <option key={col} value={col}>{col}</option>)}</select></div>
                  </div>
                  <div><label className="text-xs font-bold text-slate-400">Latest Paper</label><input value={newProfForm.latestPaper || ''} onChange={e => setNewProfForm({ ...newProfForm, latestPaper: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                  <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-lg mt-4 shadow-lg transition-colors">Save to CRM Pipeline</button>
                </form>
              )}

              {/* PROFESSOR: AI Find */}
              {crmModal === 'findProf' && isVaultComplete && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-400">Enter a topic, university, or region. Gemini will hunt down top professors and format them as interactive cards.</p>
                  <div className="flex space-x-2">
                    <input type="text" placeholder="e.g. Stanford Generative AI" value={profAiQuery || ''} onChange={e => setProfAiQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && runProfDiscovery()} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm focus:border-indigo-500 outline-none" />
                    <button onClick={() => runProfDiscovery()} disabled={isSearchingProfAI || !profAiQuery} className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 rounded-lg flex items-center justify-center disabled:opacity-50 transition-colors">
                      {isSearchingProfAI ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                    </button>
                  </div>
                  {profAiResults && (
                    <div className="mt-6">
                      <h3 className="text-indigo-400 font-bold mb-4 flex items-center"><BrainCircuit size={18} className="mr-2" /> AI Lead Generation Engine</h3>
                      {Array.isArray(profAiResults) ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {profAiResults.map((res, i) => (
                            <div key={i} className="bg-slate-950 border border-slate-800 p-4 rounded-lg flex flex-col hover:border-indigo-500 transition-colors">
                              <h4 className="font-bold text-slate-200">{res.name}</h4>
                              <p className="text-xs text-slate-400 mb-1">{res.university} • {res.department}</p>
                              {res.email && <p className="text-[11px] text-emerald-300 mb-2 truncate">{res.email}</p>}
                              <p className="text-xs text-slate-300 italic mb-4 leading-relaxed">"{res.matchReason}"</p>
                              <button onClick={() => { executeAddProf({ ...res, statusPhase: 'Lead' }); setProfAiResults(prev => Array.isArray(prev) ? prev.filter((_, idx) => idx !== i) : prev); }} className="mt-auto w-full text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded transition-colors flex items-center justify-center">
                                <Plus size={14} className="mr-1" /> Quick Add to CRM
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-slate-950 border border-slate-800 p-4 rounded-lg text-sm text-slate-300 whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">
                          {typeof profAiResults === 'object' ? JSON.stringify(profAiResults, null, 2) : String(profAiResults)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SCHOLARSHIP: Manual Add */}
              {crmModal === 'addScholarship' && (
                <form onSubmit={handleManualAddScholarship} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div><label className="text-xs font-bold text-slate-400">Scholarship Name</label><input required value={newScholarshipForm.name || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, name: e.target.value })} placeholder="e.g. DAAD EPOS" className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Provider / University</label><input value={newScholarshipForm.provider || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, provider: e.target.value })} placeholder="e.g. DAAD Germany" className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Target Country</label><input required value={newScholarshipForm.country || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, country: e.target.value })} placeholder="e.g. Germany" className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Funding Coverage / Value</label><input value={newScholarshipForm.amount || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, amount: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" placeholder="e.g. Fully Funded / €934/mo" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Closing Deadline Date</label><input type="date" value={newScholarshipForm.resultDate || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, resultDate: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none tabular-nums" /></div>
                    <div><label className="text-xs font-bold text-slate-400">Application Stage</label><select value={newScholarshipForm.status || 'Saved'} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, status: e.target.value })} className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none">{SCHOLARSHIP_STATUSES.map(col => <option key={col} value={col}>{col}</option>)}</select></div>
                  </div>
                  <div><label className="text-xs font-bold text-slate-400">Official Application / Portal URL</label><input type="text" value={newScholarshipForm.officialUrl || ''} onChange={e => setNewScholarshipForm({ ...newScholarshipForm, officialUrl: e.target.value, portalUrl: e.target.value })} placeholder="https://..." className="w-full mt-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded p-2 text-sm outline-none" /></div>
                  <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-lg mt-4 shadow-lg transition-colors">Save to Tracker</button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}