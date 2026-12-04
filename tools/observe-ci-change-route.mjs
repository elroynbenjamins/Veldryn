// Conservative PR change classification in observation mode.
// Never use this output to skip required checks until the routes have been
// audited against the full suite and the repository's merge policy.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync, appendFileSync} from 'node:fs';

const routes = Object.freeze({
  full: 'Full existing regression coverage',
  localization: 'Candidate: localization suite, placeholders, UI contracts and app typecheck',
  artwork: 'Candidate: asset integrity, visual contracts, ownership and app typecheck',
  ui: 'Candidate: affected UI contracts, shared navigation/state checks and app typecheck',
});
const full = (reason, count = 0) => ({route: 'full', reason, count});
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

function parseDiff(raw) {
  if (typeof raw !== 'string' || (raw && !raw.endsWith('\0'))) throw Error('Incomplete name-status data');
  if (!raw) return [];
  const tokens = raw.slice(0, -1).split('\0');
  if (tokens.length % 2 !== 0) throw Error('Unexpected diff record');
  const records = [];
  for (let i = 0; i < tokens.length; i += 2) {
    const status = tokens[i], file = tokens[i + 1];
    if (!/^[A-Z][0-9]*$/.test(status) || !file) throw Error('Malformed diff record');
    records.push({status, file});
  }
  return records;
}

function classify(records) {
  if (!Array.isArray(records) || !records.length) return full('No complete nonempty diff');
  if (records.length > 200) return full('Large change set', records.length);
  const seen = new Set(), kinds = new Set();
  for (const {status, file} of records) {
    if (status !== 'M' || typeof file !== 'string' || !/^[a-zA-Z0-9_./-]+$/.test(file)
        || file.split('/').some(part => !part || part === '.' || part === '..') || seen.has(file)) {
      return full('Structural, unusual or ambiguous file change', records.length);
    }
    seen.add(file);
    if (/^apps\/mobile\/src\/i18n\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.ts$/.test(file)) kinds.add('localization');
    else if (/^apps\/mobile\/assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|webp)$/.test(file)) kinds.add('artwork');
    else if (/^apps\/mobile\/src\/(?:components|screens)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.tsx$/.test(file)) kinds.add('ui');
    else return full('Shared, backend, configuration, CI, test or unclassified change', records.length);
  }
  if (kinds.size !== 1) return full('Mixed change categories', records.length);
  return {route: [...kinds][0], reason: 'One recognized modification category', count: records.length};
}

function git(args) {
  const result = spawnSync('git', args, {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30000, windowsHide: true});
  if (result.error || result.status !== 0 || typeof result.stdout !== 'string') throw Error('Git comparison unavailable');
  return result.stdout;
}

function observe(env = process.env) {
  if (env.GITHUB_EVENT_NAME !== 'pull_request') return full('Non-PR event');
  try {
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const base = event.pull_request?.base?.sha, head = event.pull_request?.head?.sha;
    if (!sha(base) || !sha(head) || !sha(env.GITHUB_SHA)) return full('Missing immutable PR references');
    const actual = git(['rev-parse', 'HEAD']).trim();
    if (actual !== env.GITHUB_SHA) return full('Checkout SHA mismatch');
    const parents = git(['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(/\s+/);
    if (parents.length !== 3 || parents[0] !== actual || parents[1] !== base || parents[2] !== head) {
      return full('PR merge parents not verified');
    }
    return classify(parseDiff(git(['diff', '--name-status', '-z', '--no-renames', '--no-ext-diff', base, actual, '--'])));
  } catch {
    return full('Unable to verify complete PR diff');
  }
}

function selfTest() {
  const mod = file => ({status: 'M', file});
  const route = (...files) => classify(files.map(mod)).route;
  assert.equal(route('apps/mobile/src/i18n/de.ts'), 'localization');
  assert.equal(route('apps/mobile/assets/equipment-2-0/a.webp'), 'artwork');
  assert.equal(route('apps/mobile/src/components/coop/Panel.tsx'), 'ui');
  for (const file of ['backend/online/coop.ts', 'backend/supabase/migrations/test.sql',
    'apps/mobile/src/core/game.ts', 'apps/mobile/App.tsx', 'apps/mobile/package.json',
    'apps/mobile/pnpm-lock.yaml', 'apps/mobile/assets/icons/index.ts', 'tools/run-mobile-tests.mjs',
    '.github/workflows/mobile-core-validation.yml', 'apps/mobile/src/i18n/../core/game.ts',
    'apps/mobile/src/i18n/de.ts\n', 'docs/notes.md']) assert.equal(route(file), 'full', file);
  assert.equal(route('apps/mobile/src/i18n/de.ts', 'apps/mobile/src/components/Panel.tsx'), 'full');
  assert.equal(route('apps/mobile/src/i18n/de.ts', 'backend/src/server/combat/engine.ts'), 'full');
  assert.equal(route('apps/mobile/src/i18n/de.ts', 'apps/mobile/src/i18n/de.ts'), 'full');
  assert.equal(classify([]).route, 'full');
  assert.equal(classify(Array.from({length: 201}, (_, i) => mod('apps/mobile/src/i18n/t' + i + '.ts'))).route, 'full');
  for (const status of ['A', 'D', 'T', 'R100', 'C100', 'U']) assert.equal(classify([{status, file:'apps/mobile/src/i18n/de.ts'}]).route, 'full');
  assert.deepEqual(parseDiff('M\0apps/mobile/src/i18n/de.ts\0'), [mod('apps/mobile/src/i18n/de.ts')]);
  assert.throws(() => parseDiff('M\0truncated'));
  assert.throws(() => parseDiff('R100\0old\0new\0'));
  assert.equal(observe({GITHUB_EVENT_NAME:'push'}).route, 'full');
  assert.equal(observe({GITHUB_EVENT_NAME:'pull_request'}).route, 'full');
  console.log('PASS: conservative CI route classification and fallback contracts');
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const result = observe();
  const report = [
    '### CI routing observation (no tests skipped)',
    '- Candidate route: **' + result.route + '**',
    '- Changed files: ' + result.count,
    '- Classification: ' + result.reason,
    '- Proposed coverage: ' + routes[result.route],
    '- Actual coverage: full existing checks; routing is not enforced.',
  ].join('\n') + '\n';
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
