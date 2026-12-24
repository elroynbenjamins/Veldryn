// The discovering runner must not lose a test, hide a failure or keep a stale exception.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {parseArguments, plan, readConfig, root, verdict} from './lib/discovered-tests.mjs';

const config = (patch) => ({excluded: {}, ownerDecision: {}, slowSeconds: {}, ...patch}), reason = 'A reason that is long enough to help.';
assert.ok(readConfig());
assert.throws(() => readConfig(config({excluded: {'gone.ts': reason}}), () => false), /no longer exists/);
assert.throws(() => readConfig(config({excluded: {'here.ts': 'slow'}}), () => true), /real reason/);
assert.throws(() => readConfig(config({ownerDecision: {'here.ts': {expect: 'fails', reason}}}), () => true), /exact failure text/);

const waiting = {expect: 'Tier II is cleared too often', reason};
assert.equal(verdict({ok: false, output: 'x Tier II is cleared too often x'}, waiting).ok, true);
assert.equal(verdict({ok: false, output: 'another failure'}, waiting).ok, false, 'any other failure still fails the run');
assert.equal(verdict({ok: true, output: ''}, waiting).ok, false, 'a solved decision must be removed from the list');
assert.equal(verdict({ok: false, output: ''}, undefined).ok, false);

assert.throws(() => parseArguments(['--reuse-build'], {ci: true}), /local iteration/);
assert.throws(() => parseArguments(['--shard', '4/3']), /--shard/);
assert.throws(() => parseArguments(['--only', 'x']), /Unknown/);

const tests = Array.from({length: 50}, (_, index) => ({source: 't' + index})), slow = {t3: 90, t7: 60, t9: 30};
const shards = [1, 2, 3].map((index) => plan(tests, slow, {index, count: 3}).map((test) => test.source));
assert.deepEqual(shards.flat().sort(), tests.map((test) => test.source).sort(), 'the shards together run every test exactly once');

for (const [runner, filter] of [['run-mobile-core-tests.mjs', 'guild-role-visibility'], ['run-backend-online-tests.mjs', 'save-corpus']]) {
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'tools', runner), '--list', ...args], {encoding: 'utf8'});
  const found = run('--match', filter);
  assert.equal(found.status, 0, found.stderr);
  assert.match(found.stdout, new RegExp(filter));
  assert.equal(run('--match', 'no-such-test').status, 2, 'a filter without a match fails');
}
console.log('PASS: discovery, exceptions, owner decisions and shards');
