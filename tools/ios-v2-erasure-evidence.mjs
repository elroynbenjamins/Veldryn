import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const requiredChecks = [
  'signedIphoneInAppDeletion',
  'appleProviderAuthorizationRevoked',
  'sessionsRevoked',
  'authIdentityAbsent',
  'gameplayAndStorageErased',
  'protectedWritesRejected',
];
const refPattern = /^[a-z0-9][a-z0-9._:-]{7,127}$/i;
const shaPattern = /^[0-9a-f]{40}$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const buildPattern = /^[1-9][0-9]*(?:\.[0-9]+){0,2}$/;
const plainRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value);
const absent = (record, key) => !Object.hasOwn(record, key);

// Offline binding/completeness check only. No submitted receipt is authenticated by this tool.
export function validateErasureEvidence(packet, expected) {
  if (!expected || !matches(shaPattern, expected.sourceSha) ||
      !matches(uuidPattern, expected.easBuildId) || !matches(buildPattern, expected.buildNumber)) {
    return ['Provide an independently verified full release SHA, EAS build ID and build number.'];
  }
  if (!plainRecord(packet)) return ['Missing evidence packet.'];
  const stages = packet.checks;
  const errors = [];
  if (packet.schemaVersion !== 1 || packet.marketingVersion !== '2.0.0' ||
      packet.sourceSha !== expected.sourceSha || packet.easBuildId !== expected.easBuildId ||
      packet.buildNumber !== expected.buildNumber ||
      packet.bundleIdentifier !== 'com.elroybenjamins.veldryn') {
    errors.push('Evidence does not match the pinned Veldryn iOS 2.0.0 release candidate.');
  }
  if (packet.lane !== 'authenticated-staging' || packet.disposableAppleLinkedFixture !== true ||
      !matches(refPattern, packet.rehearsalRef) || !matches(refPattern, packet.deviceBuildEvidenceRef)) {
    errors.push('Require the authenticated staging rehearsal and signed physical-device provenance references.');
  }
  if (!plainRecord(stages)) return [...errors, 'Individual check records are required.'];
  const refs = new Set([packet.rehearsalRef, packet.deviceBuildEvidenceRef]);
  if (refs.size !== 2) errors.push('Rehearsal and device provenance references must be distinct.');
  for (const key of requiredChecks) {
    const check = stages[key];
    if (absent(stages, key) || !plainRecord(check) || check.status !== 'passed' ||
        check.rehearsalRef !== packet.rehearsalRef || check.sourceSha !== packet.sourceSha ||
        !matches(refPattern, check.evidenceRef) || refs.has(check.evidenceRef)) {
      errors.push('Missing distinct same-candidate passing evidence: ' + key);
    } else {
      refs.add(check.evidenceRef);
    }
  }
  if (Object.keys(stages).some((key) => !requiredChecks.includes(key))) {
    errors.push('Unknown evidence check.');
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , evidenceFile, sourceSha, easBuildId, buildNumber, ...other] = process.argv;
    if (!evidenceFile || other.length) throw Error('arguments');
    const errors = validateErasureEvidence(JSON.parse(readFileSync(evidenceFile, 'utf8')), {
      sourceSha, easBuildId, buildNumber,
    });
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('Evidence references are complete and match the candidate. Verify receipts independently; not release approval.');
    }
  } catch {
    console.error('Cannot read/parse evidence. Usage: node tools/ios-v2-erasure-evidence.mjs EVIDENCE_FILE SHA EAS_BUILD_ID BUILD_NUMBER');
    process.exitCode = 1;
  }
}
