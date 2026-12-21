import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import firebaseAppletConfig from '../firebase-applet-config.json';

// Least-privilege scope: allows creating Gmail drafts and sending outreach emails
// without granting inbox read or permanent delete access.
export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.compose'];

const GMAIL_APP_NAME = 'scholarbridge-gmail';

let gmailAuthInstance = null;
let isSigningIn = false;
// Strictly in-memory OAuth access token (never stored in localStorage or sessionStorage).
let cachedAccessToken = null;
let cachedUserEmail = null;
let rememberedUserEmail = null;
let authListenerBound = false;
const stateListeners = new Set();

function emitGmailState() {
  const snapshot = getGmailConnectionSnapshot();
  for (const cb of stateListeners) {
    try {
      cb(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

export function getGmailConnectionSnapshot() {
  return {
    connected: Boolean(cachedAccessToken),
    email: cachedAccessToken ? cachedUserEmail : null,
    rememberedEmail: rememberedUserEmail,
  };
}

function getGmailAuth() {
  if (gmailAuthInstance) return gmailAuthInstance;

  // Always use an isolated named Firebase app so connecting or disconnecting
  // a Gmail sender account never swaps or logs out the main ScholarBridge session.
  const existing = getApps().find((a) => a.name === GMAIL_APP_NAME);
  const targetApp = existing || initializeApp(firebaseAppletConfig, GMAIL_APP_NAME);

  gmailAuthInstance = getAuth(targetApp);
  return gmailAuthInstance;
}

function createGoogleProvider({ forceConsent = false, loginHint = '' } = {}) {
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }
  const params = {};
  if (forceConsent) {
    params.prompt = 'consent select_account';
  } else if (loginHint) {
    params.login_hint = loginHint;
  } else {
    params.prompt = 'select_account';
  }
  provider.setCustomParameters(params);
  return provider;
}

async function verifyGrantedGmailScope(accessToken) {
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
    if (!res.ok) return true; // Do not block on transient tokeninfo failures
    const info = await res.json().catch(() => ({}));
    const granted = String(info?.scope || '').split(/\s+/).filter(Boolean);
    if (granted.length === 0) return true;
    return granted.some((s) =>
      s === 'https://www.googleapis.com/auth/gmail.compose' ||
      s === 'https://www.googleapis.com/auth/gmail.modify' ||
      s === 'https://mail.google.com/'
    );
  } catch {
    return true;
  }
}

export function initGmailAuth(onStateChange) {
  if (typeof onStateChange === 'function') {
    stateListeners.add(onStateChange);
    onStateChange(getGmailConnectionSnapshot());
  }

  if (!authListenerBound) {
    authListenerBound = true;
    try {
      const auth = getGmailAuth();
      onAuthStateChanged(auth, (user) => {
        if (user) {
          rememberedUserEmail = user.email || rememberedUserEmail;
          if (cachedAccessToken) {
            cachedUserEmail = user.email || cachedUserEmail;
          }
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          cachedUserEmail = null;
          rememberedUserEmail = null;
        }
        emitGmailState();
      });
    } catch (err) {
      console.error('Gmail auth initialization failed:', err);
      emitGmailState();
    }
  }

  return () => {
    if (typeof onStateChange === 'function') {
      stateListeners.delete(onStateChange);
    }
  };
}

export async function connectGmail({ forceConsent = false } = {}) {
  const auth = getGmailAuth();
  const provider = createGoogleProvider({
    forceConsent,
    loginHint: !forceConsent ? (rememberedUserEmail || auth.currentUser?.email || '') : '',
  });
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not retrieve a Gmail access token. Please try connecting again.');
    }
    const hasComposeScope = await verifyGrantedGmailScope(credential.accessToken);
    if (!hasComposeScope) {
      cachedAccessToken = null;
      cachedUserEmail = null;
      emitGmailState();
      await signOut(auth).catch(() => {});
      const err = new Error(
        'Gmail permission was not granted. Click Reconnect Gmail and check the box to allow drafts and sending emails.'
      );
      err.code = 'INSUFFICIENT_SCOPE';
      throw err;
    }
    cachedAccessToken = credential.accessToken;
    cachedUserEmail = result.user?.email || '';
    rememberedUserEmail = cachedUserEmail || rememberedUserEmail;
    emitGmailState();
    return { email: cachedUserEmail, accessToken: cachedAccessToken };
  } catch (err) {
    const code = err?.code || '';
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      const wrapped = new Error(
        `This domain (${host || 'current site'}) isn't authorized for Google sign-in yet. Ask the app owner to add it under Firebase Authentication → Settings → Authorized domains. Meanwhile, "Open in Gmail" works immediately without signing in.`
      );
      wrapped.code = code;
      throw wrapped;
    }
    if (code === 'auth/popup-blocked') {
      const wrapped = new Error('Google sign-in popup was blocked by your browser. Allow pop-ups for this site and try again, or use "Open in Gmail".');
      wrapped.code = code;
      throw wrapped;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      const wrapped = new Error('Google sign-in window was closed before finishing. Click again to connect, or use "Open in Gmail".');
      wrapped.code = code;
      throw wrapped;
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGmail() {
  cachedAccessToken = null;
  cachedUserEmail = null;
  rememberedUserEmail = null;
  emitGmailState();
  try {
    const auth = getGmailAuth();
    await signOut(auth);
  } catch (err) {
    console.error('Gmail disconnect error:', err);
  }
}

export function getGmailToken() {
  return cachedAccessToken;
}

export function getGmailUserEmail() {
  return cachedUserEmail;
}

/**
 * Extracts a "Subject: ..." line from a generated draft if present.
 */
export function parseDraftEmail(rawDraft = '', fallbackSubject = '') {
  const text = String(rawDraft || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return { subject: fallbackSubject, body: '' };
  }

  const lines = text.split('\n');
  let subjectIdx = -1;
  let subject = fallbackSubject;

  for (let i = 0; i < Math.min(lines.length, 4); i++) {
    const match = lines[i].match(/^\s*(?:\*\*|__)?subject\s*:(?:\*\*|__)?\s*(.+?)\s*$/i);
    if (match) {
      subjectIdx = i;
      subject = match[1].replace(/^\*+|\*+$/g, '').trim();
      break;
    }
  }

  if (subjectIdx >= 0) {
    const remaining = lines.slice(subjectIdx + 1).join('\n').trim();
    return { subject, body: remaining };
  }

  return { subject: fallbackSubject, body: text };
}

/**
 * Builds a pre-filled Gmail compose URL (works even without signing in to Gmail).
 */
export function buildGmailComposeUrl({ to = '', subject = '', body = '' }) {
  const params = new URLSearchParams();
  params.set('view', 'cm');
  params.set('fs', '1');
  if (to.trim()) params.set('to', to.trim());
  if (subject.trim()) params.set('su', subject.trim());
  if (body.trim()) params.set('body', body);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  return uint8ToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeHeaderUtf8(value = '') {
  const clean = String(value || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  // Use pure ASCII as-is; encode UTF-8 headers per RFC 2047.
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const bytes = new TextEncoder().encode(clean);
  return `=?UTF-8?B?${uint8ToBase64(bytes)}?=`;
}

function wrapBase64(b64, lineLength = 76) {
  const lines = [];
  for (let i = 0; i < b64.length; i += lineLength) {
    lines.push(b64.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

function sanitizeFilename(name = 'attachment') {
  return String(name || 'attachment').replace(/["\r\n\\]/g, '_');
}

async function readFileAsBase64(file) {
  const buffer = await file.arrayBuffer();
  return uint8ToBase64(new Uint8Array(buffer));
}

async function buildRawMimeMessage({ to = '', subject = '', body = '', attachments = [] }) {
  const cleanTo = String(to || '').replace(/[\r\n]+/g, '').trim();
  const cleanSubject = encodeHeaderUtf8(subject || '');
  const normalizedBody = String(body || '').replace(/\r?\n/g, '\r\n');
  const bodyB64 = wrapBase64(uint8ToBase64(new TextEncoder().encode(normalizedBody)));

  const headers = [
    ...(cleanTo ? [`To: ${cleanTo}`] : []),
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
  ];

  if (!attachments || attachments.length === 0) {
    return [
      ...headers,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      bodyB64,
    ].join('\r\n');
  }

  const boundary = `sb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const parts = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bodyB64,
  ];

  for (const file of attachments) {
    const safeName = sanitizeFilename(file.name);
    const mimeType = file.type || 'application/octet-stream';
    const fileB64 = wrapBase64(await readFileAsBase64(file));
    parts.push(
      `--${boundary}`,
      `Content-Type: ${mimeType}; name="${safeName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeName}"`,
      '',
      fileB64
    );
  }

  parts.push(`--${boundary}--`, '');
  return parts.join('\r\n');
}

async function callGmailApi(endpoint, payload) {
  const token = getGmailToken();
  if (!token) {
    const err = new Error('Please connect your Gmail account first.');
    err.code = 'NOT_CONNECTED';
    throw err;
  }

  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    cachedUserEmail = null;
    emitGmailState();
    const err = new Error('Your Gmail session expired. Please reconnect Gmail and try again.');
    err.code = 'TOKEN_EXPIRED';
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawMessage = String(data?.error?.message || '');
    const reason = String(data?.error?.errors?.[0]?.reason || data?.error?.status || '');
    if (
      response.status === 403 &&
      (rawMessage.toLowerCase().includes('insufficient authentication scope') ||
        reason === 'insufficientPermissions' ||
        reason === 'PERMISSION_DENIED')
    ) {
      cachedAccessToken = null;
      cachedUserEmail = null;
      emitGmailState();
      const err = new Error(
        'Gmail permission was missing on this session. Click Reconnect Gmail and check the box to allow drafts and sending emails.'
      );
      err.code = 'INSUFFICIENT_SCOPE';
      throw err;
    }
    if (response.status === 413) {
      throw new Error('Your email + attachment is too large for Gmail API. Try a smaller PDF (under 5 MB) or use Open in Gmail.');
    }
    throw new Error(rawMessage || `Gmail request failed (${response.status}).`);
  }

  return data;
}

export async function createGmailDraft({ to = '', subject = '', body = '', attachments = [] }) {
  const mime = await buildRawMimeMessage({ to, subject, body, attachments });
  const raw = encodeBase64Url(mime);
  return callGmailApi('drafts', { message: { raw } });
}

export async function sendGmailMessage({ to, subject, body, attachments = [] }) {
  const cleanTo = String(to || '').trim();
  if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('Please enter a valid recipient email address for this professor.');
  }
  const mime = await buildRawMimeMessage({ to: cleanTo, subject, body, attachments });
  const raw = encodeBase64Url(mime);
  return callGmailApi('messages/send', { raw });
}
