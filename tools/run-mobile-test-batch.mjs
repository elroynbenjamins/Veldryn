// CI-only batching of existing mobile package scripts. Standalone pnpm scripts
// are unchanged. Parse every command before compiling; fail closed on script drift.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'apps/mobile');
const build = path.join(app, '.core-build');
const scripts = JSON.parse(readFileSync(path.join(app, 'package.json'), 'utf8')).scripts;
const allowed = new Set(['test:frostfall-preview', 'test:companions', 'test:gathering-drops']);
const nestedEnv = {...process.env, NODE_PATH: [path.join(root, 'backend/node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter)};

function plan(names, source = scripts) {
  if (!names.length || new Set(names).size !== names.length) throw Error('Specify distinct mobile test scripts');
  return names.map(name => {
    if (!allowed.has(name) || typeof source[name] !== 'string') throw Error('Unsupported mobile test script: ' + name);
    let nested = 0;
    const steps = source[name].split(/\s*&&\s*/).flatMap(command => {
      const match = command.match(/^node \.\.\/\.\.\/tools\/run-mobile-tests\.mjs ((?:[a-z0-9-]+ ?)+)$/);
      if (match) {
        nested += 1;
        return match[1].trim().split(' ').map(test => ({kind: 'compiled', file: '.core-build/apps/mobile/tests/' + test + '.js'}));
      }
      const plain = command.match(/^node (tests\/[a-zA-Z0-9_-]+\.(?:cjs|mjs|js)|\.\.\/\.\.\/tools\/validate-event-release-graph\.mjs)$/);
      if (!plain) throw Error('Unsupported command in ' + name + ': ' + command);
      return [{kind: 'plain', file: plain[1]}];
    });
    if (nested !== 1) throw Error('Expected exactly one mobile test runner in ' + name);
    return {name, steps};
  });
}

function run(args, env = process.env) {
  const result = spawnSync(process.execPath, args, {cwd: app, env, stdio: 'inherit', windowsHide: true});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--self-test') {
  const fixture = {'test:frostfall-preview': 'node tests/a.cjs && node ../../tools/run-mobile-tests.mjs one two && node ../../tools/validate-event-release-graph.mjs'};
  assert.deepEqual(plan(['test:frostfall-preview'], fixture)[0].steps.map(x => x.kind), ['plain', 'compiled', 'compiled', 'plain']);
  assert.throws(() => plan(['test:frostfall-preview'], {'test:frostfall-preview': fixture['test:frostfall-preview'] + ' && echo unsafe'}));
  assert.throws(() => plan(['test:frostfall-preview'], {'test:frostfall-preview': 'node tests/a.cjs'}));
  assert.throws(() => plan(['test:frostfall-preview', 'test:frostfall-preview'], fixture));
  assert.throws(() => plan(['test:unknown'], fixture));
  assert.throws(() => plan(['test:frostfall-preview'], {'test:frostfall-preview': 'node ../../tools/run-mobile-tests.mjs ../escape'}));
  const live = plan([...allowed]);
  assert.equal(live.length, 3);
  console.log('PASS: mobile batch parser and current package scripts');
  process.exit(0);
}

const list = args.includes('--list');
const plans = plan(args.filter(x => x !== '--list'));
console.log('Planned: ' + plans.length + ' scripts, one fresh core build, ' + plans.reduce((sum, p) => sum + p.steps.length, 0) + ' Node executions.');
for (const p of plans) console.log(p.name + ': ' + p.steps.map(x => x.file).join(', '));
if (list) process.exit(0);

let compiled = false;
for (const p of plans) {
  console.log('::group::' + p.name);
  for (const step of p.steps) {
    if (step.kind === 'compiled' && !compiled) {
      rmSync(build, {recursive: true, force: true});
      run([path.join(app, 'node_modules/typescript/lib/tsc.js'), '-p', 'tsconfig.core.json', '--outDir', '.core-build'], nestedEnv);
      compiled = true;
    }
    run([path.resolve(app, step.file)], step.kind === 'compiled' ? nestedEnv : process.env);
  }
  console.log('::endgroup::');
}
console.log('PASS: ' + plans.length + ' mobile scripts with one fresh compilation');
