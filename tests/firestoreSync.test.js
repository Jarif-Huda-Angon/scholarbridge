import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_WORKSPACE_UPDATE_KEYS,
  REQUIRED_WORKSPACE_CREATE_KEYS,
  buildFirestoreQuotaUpgradeUrl,
  buildWorkspaceWritePayload,
  formatWorkspaceSyncError,
  inspectWorkspaceWritePayload,
  isTokenEmailVerifiedMismatch,
  parseFirestoreError,
  shouldRetryWithTokenRefresh,
} from '../src/utils/firestoreSync.js';

test('parseFirestoreError parses raw FirebaseError objects', () => {
  const err = Object.assign(new Error('Missing or insufficient permissions.'), {
    code: 'permission-denied',
  });
  const parsed = parseFirestoreError(err);
  assert.equal(parsed.code, 'permission-denied');
  assert.equal(parsed.rawMessage, 'Missing or insufficient permissions.');
});

test('parseFirestoreError unwraps JSON-stringified handleFirestoreError payloads', () => {
  const wrapped = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'users/abc123',
      authInfo: { userId: 'abc123', emailVerified: true },
    })
  );
  const parsed = parseFirestoreError(wrapped);
  assert.equal(parsed.code, 'permission-denied');
  assert.equal(parsed.rawMessage, 'Missing or insufficient permissions.');
  assert.equal(parsed.operationType, 'write');
  assert.equal(parsed.path, 'users/abc123');
});

test('parseFirestoreError infers resource-exhausted and unavailable from message text', () => {
  assert.equal(
    parseFirestoreError(new Error("Quota exceeded for quota metric 'Free daily write units per project (free tier database)'")).code,
    'resource-exhausted'
  );
  assert.equal(
    parseFirestoreError(new Error('Failed to get document because the client is offline.')).code,
    'unavailable'
  );
});

test('shouldRetryWithTokenRefresh returns true only for auth/permission failures', () => {
  assert.equal(shouldRetryWithTokenRefresh({ code: 'permission-denied', message: 'denied' }), true);
  assert.equal(shouldRetryWithTokenRefresh({ code: 'unauthenticated', message: 'expired' }), true);
  assert.equal(shouldRetryWithTokenRefresh({ code: 'unavailable', message: 'offline' }), false);
  assert.equal(shouldRetryWithTokenRefresh({ code: 'resource-exhausted', message: 'quota' }), false);
});

test('isTokenEmailVerifiedMismatch catches stale ID tokens after email verification', () => {
  assert.equal(isTokenEmailVerifiedMismatch(true, { email_verified: false }), true);
  assert.equal(isTokenEmailVerifiedMismatch(true, {}), true);
  assert.equal(isTokenEmailVerifiedMismatch(true, { email_verified: true }), false);
  assert.equal(isTokenEmailVerifiedMismatch(false, { email_verified: false }), false);
});

test('formatWorkspaceSyncError separates load vs initial-save vs save and includes exact error code', () => {
  const permErr = Object.assign(new Error('Missing or insufficient permissions.'), {
    code: 'permission-denied',
  });
  const loadMsg = formatWorkspaceSyncError(permErr, 'load');
  const initialSaveMsg = formatWorkspaceSyncError(permErr, 'initial-save');
  const saveMsg = formatWorkspaceSyncError(permErr, 'save');

  assert.match(loadMsg, /permission-denied/);
  assert.match(loadMsg, /Auto-save is paused/);
  assert.match(initialSaveMsg, /permission-denied/);
  assert.match(initialSaveMsg, /initial cloud sync was rejected/);
  assert.doesNotMatch(initialSaveMsg, /Auto-save is paused/);
  assert.match(saveMsg, /permission-denied/);
  assert.match(saveMsg, /backed up|backup is saved locally/);
});

test('formatWorkspaceSyncError includes Enterprise quota reset & upgrade link for free daily metric errors', () => {
  const quotaErr = Object.assign(
    new Error("Quota exceeded for quota metric 'Free daily write units per project (free tier database)'."),
    { code: 'resource-exhausted' }
  );
  const msg = formatWorkspaceSyncError(quotaErr, 'initial-save', {
    projectId: 'gen-lang-client-0365927923',
    databaseId: 'ai-studio-scholarbridge-23deb52d-d529-42df-b64f-e89e723c250f',
  });
  assert.match(msg, /resource-exhausted/);
  assert.match(msg, /midnight Pacific/);
  assert.ok(
    msg.includes(
      buildFirestoreQuotaUpgradeUrl(
        'gen-lang-client-0365927923',
        'ai-studio-scholarbridge-23deb52d-d529-42df-b64f-e89e723c250f'
      )
    )
  );
});

test('buildWorkspaceWritePayload matches firestore.rules create vs update key contracts', () => {
  const tsSentinel = { _methodName: 'serverTimestamp' };
  const sampleWorkspace = {
    professors: [{ id: 'p1', name: 'Dr. Test' }],
    targetUniversities: [{ id: 'u1', name: 'MIT' }],
    targetCountries: [{ id: 'c1', name: 'US' }],
    scholarships: [{ id: 's1', name: 'MEXT' }],
    vaultData: { fullName: 'Ada Lovelace', customLinks: [] },
    drafts: { p1: 'Hello' },
  };

  const createPayload = buildWorkspaceWritePayload({
    workspace: sampleWorkspace,
    userEmail: 'ada@example.com',
    isCreate: true,
    syncTimestamp: 1700000000000,
    serverTimestampValue: tsSentinel,
  });
  for (const key of REQUIRED_WORKSPACE_CREATE_KEYS) {
    assert.ok(key in createPayload, `Missing required create key: ${key}`);
  }
  assert.equal(createPayload.tier, 'free');
  assert.equal(createPayload.drafts_used_this_week, 0);
  assert.equal(createPayload.createdAt, tsSentinel);
  assert.equal(createPayload.updatedAt, tsSentinel);

  const updatePayload = buildWorkspaceWritePayload({
    workspace: sampleWorkspace,
    userEmail: 'ada@example.com',
    isCreate: false,
    syncTimestamp: 1700000005000,
    serverTimestampValue: tsSentinel,
  });
  const updateKeys = Object.keys(updatePayload);
  for (const key of updateKeys) {
    assert.ok(
      ALLOWED_WORKSPACE_UPDATE_KEYS.includes(key),
      `Unexpected immutable/disallowed key in update payload: ${key}`
    );
  }
  assert.equal('tier' in updatePayload, false);
  assert.equal('drafts_used_this_week' in updatePayload, false);
  assert.equal('createdAt' in updatePayload, false);
});

test('inspectWorkspaceWritePayload flags exact rule mismatches without exposing PII', () => {
  const cleanTag = inspectWorkspaceWritePayload({
    payload: {
      email: 'user@example.com',
      tier: 'free',
      drafts_used_this_week: 0,
      professors: [{ id: 'p1' }],
      vaultData: { fullName: 'Test', customLinks: [] },
      drafts: {},
      lastSync: 123,
    },
    isCreate: true,
    targetUid: 'user_123',
    authUid: 'user_123',
    profileVerified: true,
    claimVerified: true,
    providers: ['password'],
  });
  assert.match(cleanTag, /op=create/);
  assert.match(cleanTag, /issues=none/);
  assert.doesNotMatch(cleanTag, /user@example\.com/);

  const badTag = inspectWorkspaceWritePayload({
    payload: { email: 'user@example.com', vaultData: { fullName: 'Test', bogus: 'x' } },
    existingData: { legacyField: 123, tier: 'free' },
    isCreate: false,
    targetUid: 'user_123',
    authUid: 'user_123',
    profileVerified: true,
    claimVerified: false,
    providers: ['password'],
  });
  assert.match(badTag, /claimVerified=false/);
  assert.match(badTag, /extraVaultKeys=bogus/);
  assert.match(badTag, /extraExistingKeys=legacyField/);
});

test('buildWorkspaceWritePayload omits optional serverTimestamp fields when requested', () => {
  const payload = buildWorkspaceWritePayload({
    workspace: { professors: [{ id: 'p1' }], vaultData: { fullName: 'Ada' }, drafts: {} },
    userEmail: 'ada@example.com',
    isCreate: true,
    syncTimestamp: 1700000000000,
    serverTimestampValue: undefined,
    includeServerTimestamps: false,
  });
  assert.equal('createdAt' in payload, false);
  assert.equal('updatedAt' in payload, false);
  assert.equal(payload.tier, 'free');
  assert.equal(payload.drafts_used_this_week, 0);
  const tag = inspectWorkspaceWritePayload({
    payload,
    isCreate: true,
    targetUid: 'u123',
    authUid: 'u123',
    profileVerified: true,
    claimVerified: true,
    providers: ['password'],
    databaseId: 'test-db',
    extraTags: ['noTs=denied'],
  });
  assert.match(tag, /ts=none/);
  assert.match(tag, /db=test-db/);
  assert.match(tag, /noTs=denied/);
});
