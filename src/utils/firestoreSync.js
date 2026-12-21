export const ALLOWED_WORKSPACE_UPDATE_KEYS = [
  'email',
  'professors',
  'targetUniversities',
  'targetCountries',
  'scholarships',
  'vaultData',
  'drafts',
  'lastSync',
  'updatedAt',
];

export const REQUIRED_WORKSPACE_CREATE_KEYS = [
  'email',
  'tier',
  'drafts_used_this_week',
];

const QUOTA_FREE_DAILY_PATTERN = /free daily .+ \(free tier database\)/i;

export function parseFirestoreError(error) {
  let code = typeof error?.code === 'string' ? error.code : '';
  let rawMessage = error instanceof Error ? error.message : String(error || 'Unknown error');
  let operationType = typeof error?.operationType === 'string' ? error.operationType : '';
  let path = typeof error?.path === 'string' ? error.path : '';

  // Unwrap JSON-stringified errors produced by handleFirestoreError()
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.error === 'string' && parsed.error.trim()) {
          rawMessage = parsed.error.trim();
        }
        if (!operationType && typeof parsed.operationType === 'string') {
          operationType = parsed.operationType;
        }
        if (!path && typeof parsed.path === 'string') {
          path = parsed.path;
        }
      }
    } catch {
      // Leave rawMessage unchanged if not valid JSON
    }
  }

  if (!code) {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('missing or insufficient permissions') || lower.includes('permission_denied') || lower.includes('permission-denied')) {
      code = 'permission-denied';
    } else if (lower.includes('quota exceeded') || lower.includes('resource_exhausted') || lower.includes('resource-exhausted')) {
      code = 'resource-exhausted';
    } else if (lower.includes('client is offline') || lower.includes('unavailable') || lower.includes('network')) {
      code = 'unavailable';
    } else if (lower.includes('unauthenticated')) {
      code = 'unauthenticated';
    } else if (lower.includes('invalid-argument') || lower.includes('invalid argument')) {
      code = 'invalid-argument';
    } else if (lower.includes('900 kb')) {
      code = 'payload-too-large';
    }
  }

  return {
    code: code || 'unknown',
    rawMessage,
    operationType,
    path,
  };
}

export function shouldRetryWithTokenRefresh(error) {
  const { code } = parseFirestoreError(error);
  return code === 'permission-denied' || code === 'unauthenticated';
}

export function isTokenEmailVerifiedMismatch(userEmailVerified, idTokenClaims) {
  if (!userEmailVerified) return false;
  return idTokenClaims?.email_verified !== true;
}

export function buildFirestoreQuotaUpgradeUrl(projectId, databaseId) {
  if (!projectId || !databaseId) return '';
  return `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/firestore/databases/${encodeURIComponent(databaseId)}/data?openUpgradeDialog=true`;
}

export function formatWorkspaceSyncError(error, phase = 'load', context = {}) {
  const { code, rawMessage } = parseFirestoreError(error);
  const { projectId = '', databaseId = '' } = context;

  const isLoad = phase === 'load';
  const isInitialSave = phase === 'initial-save';

  if (code === 'payload-too-large' || rawMessage.includes('900 KB')) {
    return 'Your workspace data exceeds the 900 KB cloud limit. Please shorten very long pasted CV/SOP text, then click Retry Sync.';
  }

  if (code === 'resource-exhausted') {
    const isFreeDaily = QUOTA_FREE_DAILY_PATTERN.test(rawMessage);
    const upgradeUrl = isFreeDaily ? buildFirestoreQuotaUpgradeUrl(projectId, databaseId) : '';
    const base = isLoad
      ? 'Could not load your cloud workspace because the daily Firestore free-tier quota was reached (resource-exhausted). Auto-save is paused to protect your saved data.'
      : 'Could not save to cloud sync because the daily Firestore free-tier quota was reached (resource-exhausted). Your latest changes are backed up locally.';
    const resetNote = ' Quota resets daily at midnight Pacific.';
    return upgradeUrl ? `${base}${resetNote} Upgrade console: ${upgradeUrl}` : `${base}${resetNote}`;
  }

  if (code === 'permission-denied') {
    if (isLoad) {
      return 'Could not load your cloud workspace (permission-denied). Auto-save is paused to protect your saved data — click Retry Sync to refresh your session.';
    }
    if (isInitialSave) {
      return 'Your workspace is ready, but initial cloud sync was rejected (permission-denied). Your changes are backed up locally — if you just verified your email, click Retry Sync to refresh your sign-in token.';
    }
    return 'Could not save your latest changes to the cloud (permission-denied). Your backup is saved locally — click Retry Sync to refresh your sign-in token.';
  }

  if (code === 'unauthenticated') {
    if (isLoad) {
      return 'Your sign-in session expired while loading your cloud workspace (unauthenticated). Please click Retry Sync or sign in again.';
    }
    return 'Your sign-in session expired while saving to the cloud (unauthenticated). Your changes are backed up locally — click Retry Sync or sign in again.';
  }

  if (code === 'unavailable') {
    if (isLoad) {
      return 'Could not reach the cloud database (unavailable). Auto-save is paused to protect your saved data — check your connection or ad-blocker and click Retry Sync.';
    }
    return 'Could not reach the cloud database to save your latest changes (unavailable). Your changes are backed up locally — check your connection or ad-blocker and click Retry Sync.';
  }

  if (code === 'invalid-argument') {
    if (isLoad) {
      return 'Could not load your cloud workspace (invalid-argument). Auto-save is paused to protect your saved data — click Retry Sync.';
    }
    return 'Could not save your workspace because a field format was rejected (invalid-argument). Your changes are backed up locally — click Retry Sync.';
  }

  const label = code !== 'unknown' ? ` (${code})` : '';
  if (isLoad) {
    return `Could not load your cloud workspace right now${label}. Auto-save is paused to protect your saved data — click Retry Sync.`;
  }
  if (isInitialSave) {
    return `Your workspace loaded, but initial cloud sync failed${label}. Your changes are backed up locally — click Retry Sync.`;
  }
  return `Could not save your latest changes to the cloud${label}. Your backup is saved locally — click Retry Sync.`;
}

export function buildWorkspaceWritePayload({
  workspace = {},
  userEmail = '',
  isCreate = false,
  syncTimestamp = Date.now(),
  serverTimestampValue,
  sanitizeVault,
  stripUndefined,
}) {
  const safeStrip = typeof stripUndefined === 'function' ? stripUndefined : (v) => v;
  const safeVault = typeof sanitizeVault === 'function' ? sanitizeVault(workspace.vaultData) : (workspace.vaultData || {});

  const payload = safeStrip({
    email: String(userEmail || '').slice(0, 254),
    professors: Array.isArray(workspace.professors) ? workspace.professors.slice(0, 500) : [],
    targetUniversities: Array.isArray(workspace.targetUniversities) ? workspace.targetUniversities.slice(0, 500) : [],
    targetCountries: Array.isArray(workspace.targetCountries) ? workspace.targetCountries.slice(0, 200) : [],
    scholarships: Array.isArray(workspace.scholarships) ? workspace.scholarships.slice(0, 500) : [],
    vaultData: safeVault,
    drafts: workspace.drafts && typeof workspace.drafts === 'object' ? workspace.drafts : {},
    lastSync: syncTimestamp,
    updatedAt: serverTimestampValue,
  });

  if (isCreate) {
    payload.tier = 'free';
    payload.drafts_used_this_week = 0;
    payload.createdAt = serverTimestampValue;
  }

  return payload;
}
