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
  includeServerTimestamps = true,
  sanitizeVault,
  stripUndefined,
}) {
  const safeStrip = typeof stripUndefined === 'function' ? stripUndefined : (v) => v;
  const safeVault = typeof sanitizeVault === 'function' ? sanitizeVault(workspace.vaultData) : (workspace.vaultData || {});

  const base = {
    email: String(userEmail || '').slice(0, 254),
    professors: Array.isArray(workspace.professors) ? workspace.professors.slice(0, 500) : [],
    targetUniversities: Array.isArray(workspace.targetUniversities) ? workspace.targetUniversities.slice(0, 500) : [],
    targetCountries: Array.isArray(workspace.targetCountries) ? workspace.targetCountries.slice(0, 200) : [],
    scholarships: Array.isArray(workspace.scholarships) ? workspace.scholarships.slice(0, 500) : [],
    vaultData: safeVault,
    drafts: workspace.drafts && typeof workspace.drafts === 'object' ? workspace.drafts : {},
    lastSync: syncTimestamp,
  };

  if (includeServerTimestamps && serverTimestampValue !== undefined) {
    base.updatedAt = serverTimestampValue;
  }

  const payload = safeStrip(base);

  if (isCreate) {
    payload.tier = 'free';
    payload.drafts_used_this_week = 0;
    if (includeServerTimestamps && serverTimestampValue !== undefined) {
      payload.createdAt = serverTimestampValue;
    }
  }

  return payload;
}

export const ALLOWED_WORKSPACE_KEYS = [
  'email',
  'tier',
  'drafts_used_this_week',
  'professors',
  'targetUniversities',
  'targetCountries',
  'scholarships',
  'vaultData',
  'drafts',
  'lastSync',
  'createdAt',
  'updatedAt',
];

const VAULT_STRING_MAX_LENGTHS = {
  fullName: 200,
  nationality: 120,
  residenceCountry: 120,
  currentStudyCountry: 120,
  highestQualification: 200,
  currentDegreeLevel: 80,
  academicDiscipline: 200,
  currentInstitution: 300,
  graduationYear: 40,
  cgpa: 60,
  targetDegree: 120,
  englishTestType: 80,
  englishScore: 80,
  standardizedTestType: 80,
  standardizedScore: 80,
  preferredDestinations: 1000,
  fundingPreference: 200,
  ongoingResearch: 4000,
  cvText: 100000,
  sopText: 50000,
  proposalText: 50000,
  googleScholar: 500,
  github: 500,
};

const LIST_MAX_SIZES = {
  professors: 500,
  targetUniversities: 500,
  targetCountries: 200,
  scholarships: 500,
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function inspectWorkspaceWritePayload({
  payload = {},
  existingData = null,
  isCreate = false,
  targetUid = '',
  authUid = '',
  profileVerified = false,
  claimVerified = 'unknown',
  providers = [],
  databaseId = '',
  extraTags = [],
} = {}) {
  const issues = [];
  const docExists = Boolean(existingData && typeof existingData === 'object');

  if (!authUid || authUid !== targetUid) {
    issues.push('uid-mismatch');
  }
  if (!VALID_ID_REGEX.test(String(targetUid || ''))) {
    issues.push('invalid-uid');
  }
  if (claimVerified !== true) {
    issues.push(`claimVerified=${String(claimVerified)}`);
  }

  const payloadKeys = Object.keys(payload || {});
  const extraPayloadKeys = payloadKeys.filter((k) => !ALLOWED_WORKSPACE_KEYS.includes(k));
  if (extraPayloadKeys.length > 0) {
    issues.push(`extraPayloadKeys=${extraPayloadKeys.join(',')}`);
  }

  if (isCreate) {
    const missingCreateKeys = REQUIRED_WORKSPACE_CREATE_KEYS.filter((k) => !(k in payload));
    if (missingCreateKeys.length > 0) {
      issues.push(`missingCreateKeys=${missingCreateKeys.join(',')}`);
    }
    if (payload.tier !== 'free') issues.push(`createTier=${String(payload.tier)}`);
    if (payload.drafts_used_this_week !== 0) {
      issues.push(`createDraftsUsed=${String(payload.drafts_used_this_week)}`);
    }
  }

  if (typeof payload.email === 'string' && payload.email.length > 254) {
    issues.push(`emailLen=${payload.email.length}`);
  } else if ('email' in payload && typeof payload.email !== 'string') {
    issues.push(`emailType=${typeof payload.email}`);
  }

  if ('lastSync' in payload && (typeof payload.lastSync !== 'number' || payload.lastSync < 0 || Number.isNaN(payload.lastSync))) {
    issues.push(`lastSyncBad=${typeof payload.lastSync}`);
  }

  for (const [listKey, maxSize] of Object.entries(LIST_MAX_SIZES)) {
    if (!(listKey in payload)) continue;
    const arr = payload[listKey];
    if (!Array.isArray(arr)) {
      issues.push(`${listKey}=not-array`);
    } else if (arr.length > maxSize) {
      issues.push(`${listKey}=len>${maxSize}`);
    } else if (arr.length > 0 && (arr[0] === null || typeof arr[0] !== 'object' || Array.isArray(arr[0]))) {
      issues.push(`${listKey}[0]=not-map`);
    }
  }

  if ('vaultData' in payload) {
    const v = payload.vaultData;
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      issues.push('vaultData=not-map');
    } else {
      const allowedVaultKeys = [...Object.keys(VAULT_STRING_MAX_LENGTHS), 'customLinks'];
      const extraVaultKeys = Object.keys(v).filter((k) => !allowedVaultKeys.includes(k));
      if (extraVaultKeys.length > 0) {
        issues.push(`extraVaultKeys=${extraVaultKeys.join(',')}`);
      }
      for (const [k, maxLen] of Object.entries(VAULT_STRING_MAX_LENGTHS)) {
        if (!(k in v)) continue;
        if (typeof v[k] !== 'string') issues.push(`vault.${k}=${typeof v[k]}`);
        else if (v[k].length > maxLen) issues.push(`vault.${k}.len=${v[k].length}>${maxLen}`);
      }
      if ('customLinks' in v) {
        if (!Array.isArray(v.customLinks)) issues.push('vault.customLinks=not-array');
        else if (v.customLinks.length > 30) issues.push(`vault.customLinks.len=${v.customLinks.length}>30`);
      }
    }
  }

  if ('drafts' in payload) {
    if (!payload.drafts || typeof payload.drafts !== 'object' || Array.isArray(payload.drafts)) {
      issues.push('drafts=not-map');
    } else if (Object.keys(payload.drafts).length > 500) {
      issues.push(`drafts.len=${Object.keys(payload.drafts).length}>500`);
    }
  }

  if (docExists) {
    const extraExistingKeys = Object.keys(existingData).filter((k) => !ALLOWED_WORKSPACE_KEYS.includes(k));
    if (extraExistingKeys.length > 0) {
      issues.push(`extraExistingKeys=${extraExistingKeys.join(',')}`);
    }
    if ('tier' in existingData && existingData.tier !== 'free' && existingData.tier !== 'pro') {
      issues.push(`existingTier=${String(existingData.tier)}`);
    }
    if ('drafts_used_this_week' in existingData && (typeof existingData.drafts_used_this_week !== 'number' || existingData.drafts_used_this_week < 0)) {
      issues.push(`existingDraftsUsed=${typeof existingData.drafts_used_this_week}`);
    }
    if ('lastSync' in existingData && (typeof existingData.lastSync !== 'number' || existingData.lastSync < 0)) {
      issues.push(`existingLastSync=${typeof existingData.lastSync}`);
    }
    if ('createdAt' in existingData) {
      const ca = existingData.createdAt;
      const isTs = Boolean(ca && typeof ca === 'object' && ('seconds' in ca || typeof ca.toMillis === 'function'));
      if (!isTs) issues.push(`existingCreatedAt=${typeof ca}`);
    }
  }

  const providerTag = Array.isArray(providers) && providers.length > 0 ? providers.join(',') : 'none';
  const tsFields = ['createdAt', 'updatedAt'].filter((k) => k in payload);
  const parts = [
    `op=${isCreate ? 'create' : 'update'}`,
    `docExists=${docExists}`,
    `profileVerified=${Boolean(profileVerified)}`,
    `claimVerified=${String(claimVerified)}`,
    `provider=${providerTag}`,
    `keys=${payloadKeys.length}`,
    `ts=${tsFields.length > 0 ? tsFields.join('+') : 'none'}`,
    `issues=${issues.length > 0 ? issues.join(';') : 'none'}`,
  ];
  if (databaseId) parts.push(`db=${databaseId}`);
  if (Array.isArray(extraTags) && extraTags.length > 0) parts.push(...extraTags);
  return parts.join(' | ');
}
