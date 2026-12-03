import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateErasureEvidence } from './ios-v2-erasure-evidence.mjs';

const expected = {
  sourceSha: 'a'.repeat(40),
  easBuildId: '01234567-89ab-cdef-0123-456789abcdef',
  buildNumber: '63',
};
function fixture() {
  const keys = ['signedIphoneInAppDeletion', 'appleProviderAuthorizationRevoked',
    'sessionsRevoked', 'authIdentityAbsent', 'gameplayAndStorageErased', 'protectedWritesRejected'];
  return {
    ...expected, schemaVersion: 1, marketingVersion: '2.0.0',
    bundleIdentifier: 'com.elroybenjamins.veldryn', lane: 'authenticated-staging',
    disposableAppleLinkedFixture: true, rehearsalRef: 'review:run-a',
    deviceBuildEvidenceRef: 'review:ios-device-provenance',
    checks: Object.fromEntries(keys.map((key, index) => [key, {
      status: 'passed', rehearsalRef: 'review:run-a', sourceSha: expected.sourceSha,
      evidenceRef: 'review:item-' + index,
    }])),
  };
}

test('complete pinned 2.0.0 references pass the offline contract', () => {
  assert.deepEqual(validateErasureEvidence(fixture(), expected), []);
});
test('rejects mismatched iOS version, SHA, build ID, build number or bundle', () => {
  for (const [key, value] of Object.entries({
    marketingVersion: '1.2.0', sourceSha: 'b'.repeat(40), easBuildId: 'wrong', buildNumber: '61',
    bundleIdentifier: 'com.example.other',
  })) assert.match(validateErasureEvidence({ ...fixture(), [key]: value }, expected)[0], /pinned/);
});
test('rejects simulator/rollback context and a non-Apple-linked fixture', () => {
  for (const patch of [{ lane: 'unsigned-simulator' }, { lane: 'rollback-sql-only' },
    { disposableAppleLinkedFixture: false }, { deviceBuildEvidenceRef: '' }]) {
    assert.match(validateErasureEvidence({ ...fixture(), ...patch }, expected)[0], /staging rehearsal/);
  }
});
test('requires Apple revocation and every independent passing check', () => {
  for (const key of Object.keys(fixture().checks)) {
    const packet = fixture();
    delete packet.checks[key];
    assert.match(validateErasureEvidence(packet, expected)[0], new RegExp(key));
  }
  const packet = fixture();
  packet.checks.appleProviderAuthorizationRevoked.status = 'skipped';
  assert.match(validateErasureEvidence(packet, expected)[0], /appleProviderAuthorizationRevoked/);
});
test('rejects cross-rehearsal, cross-source and duplicate receipt references', () => {
  for (const patch of [{ rehearsalRef: 'review:run-b' }, { sourceSha: 'b'.repeat(40) },
    { evidenceRef: 'review:item-0' }, { evidenceRef: 'review:ios-device-provenance' }]) {
    const packet = fixture();
    Object.assign(packet.checks.appleProviderAuthorizationRevoked, patch);
    assert.match(validateErasureEvidence(packet, expected)[0], /appleProviderAuthorizationRevoked/);
  }
});
test('refuses missing packets or unpinned expected metadata', () => {
  assert.match(validateErasureEvidence(null, expected)[0], /Missing/);
  assert.match(validateErasureEvidence(fixture(), { ...expected, sourceSha: 'a' })[0], /independently verified/);
});
