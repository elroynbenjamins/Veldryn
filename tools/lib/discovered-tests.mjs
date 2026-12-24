// Shared engine for the discovering test runners. A test file is found because it
// exists; nobody has to register it. Only tools/test-discovery.json can keep a file
// out, with a reason, and an entry whose file is gone fails the run.
import {spawn, spawnSync} from 'node:child_process';
import {cpSync, existsSync, readFileSync, rmSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const configPath = path.join(root, 'tools/test-discovery.json');

export function readConfig(source = JSON.parse(readFileSync(configPath, 'utf8')), exists = (file) => existsSync(path.join(root, file))) {
  const problems = [];
  for (const [file, reason] of Object.entries(source.excluded)) {
    if (typeof reason !== 'string' || reason.trim().length < 20) problems.push(`Exclusion needs a real reason: ${file}`);
    if (!exists(file)) problems.push(`Excluded file no longer exists, remove the entry: ${file}`);
  }
  for (const [file, seconds] of Object.entries(source.slowSeconds)) {
    if (!(Number(seconds) > 0)) problems.push(`Slow test needs its seconds: ${file}`);
    if (!exists(file)) problems.push(`Slow test no longer exists, remove the entry: ${file}`);
    if (source.excluded[file]) problems.push(`Slow test is also excluded: ${file}`);
  }
  for (const [file, entry] of Object.entries(source.ownerDecision)) {
    if (!exists(file)) problems.push(`Owner-decision test no longer exists, remove the entry: ${file}`);
    if (source.excluded[file]) problems.push(`Owner-decision test is also excluded: ${file}`);
    if (String(entry?.expect ?? '').length < 20 || String(entry?.reason ?? '').length < 20) problems.push(`Owner-decision test needs its exact failure text and a reason: ${file}`);
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return source;
}

// A test that waits for an owner decision still runs. Only its recorded failure is
// tolerated: any other failure fails the run, and so does passing with the entry left in.
export function verdict(result, entry) {
  if (!entry) return result;
  if (result.ok) return {...result, ok: false, why: 'passes now, remove its ownerDecision entry'};
  return result.output.includes(entry.expect) ? {...result, ok: true, waiting: entry.reason} : result;
}

export function parseArguments(argv, {ci = Boolean(process.env.CI)} = {}) {
  const options = {filters: [], list: false, shard: null, jobs: availableParallelism(), timeoutMinutes: 20, reuseBuild: false, help: false};
  const next = (i, name) => {
    const value = argv[i + 1]?.trim();
    if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--list') options.list = true;
    else if (arg === '--help') options.help = true;
    else if (arg === '--reuse-build') options.reuseBuild = true;
    else if (arg === '--match') options.filters.push(next(i++, arg).toLowerCase());
    else if (arg === '--jobs') options.jobs = Number(next(i++, arg));
    else if (arg === '--timeout-minutes') options.timeoutMinutes = Number(next(i++, arg));
    else if (arg === '--shard') {
      const match = next(i++, arg).match(/^(\d+)\/(\d+)$/);
      if (!match || +match[1] < 1 || +match[1] > +match[2]) throw new Error('--shard expects i/n with 1 <= i <= n');
      options.shard = {index: +match[1], count: +match[2]};
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.jobs) || options.jobs < 1) throw new Error('--jobs expects a positive whole number');
  if (!(options.timeoutMinutes > 0)) throw new Error('--timeout-minutes expects a positive number');
  if (options.reuseBuild && ci) throw new Error('--reuse-build is for local iteration only; CI always compiles');
  return options;
}

// Longest first keeps the last worker short; the same order spread over the least
// loaded shard keeps shards even. Unknown tests count one second.
export function plan(tests, slowSeconds, shard) {
  const weight = (test) => slowSeconds[test.source] ?? 1;
  const ordered = tests.slice().sort((a, b) => weight(b) - weight(a) || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
  if (!shard) return ordered;
  const loads = Array(shard.count).fill(0), buckets = loads.map(() => []);
  for (const test of ordered) {
    const lightest = loads.indexOf(Math.min(...loads));
    loads[lightest] += weight(test);
    buckets[lightest].push(test);
  }
  return buckets[shard.index - 1];
}

function runOne(test, env, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now(), chunks = [];
    let timedOut = false;
    const child = spawn(process.execPath, [...(test.nodeArgs ?? []), path.join(root, test.run)], {cwd: test.cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    child.on('error', (error) => { clearTimeout(timer); resolve({test, ok: false, why: String(error), ms: Date.now() - started, output: ''}); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({test, ok: code === 0, why: timedOut ? `stopped after ${timeoutMs / 60000} min` : `exit ${code ?? signal}`, ms: Date.now() - started, output: Buffer.concat(chunks).toString('utf8')});
    });
  });
}

export function runNode(args, cwd) {
  const result = spawnSync(process.execPath, args, {cwd, stdio: 'inherit', windowsHide: true});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// The mobile tree compiled for Node. Metro resolves images natively, so the image
// registries need their files next to the compiled code.
export function buildMobileCore() {
  const app = path.join(root, 'apps/mobile'), out = path.join(app, '.core-build');
  rmSync(out, {recursive: true, force: true});
  runNode([path.join(app, 'node_modules/typescript/lib/tsc.js'), '-p', 'tsconfig.core.json', '--outDir', out], app);
  cpSync(path.join(app, 'assets'), path.join(out, 'apps/mobile/assets'), {recursive: true});
}

// tests: [{source, run, cwd, nodeArgs?, builds?: [name]}]; builds: {name: () => void}
export async function main({label, tests, builds}) {
  let config, options;
  try {
    config = readConfig();
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  if (options.help) {
    console.log('Options: [--list] [--match fragment ...] [--shard i/n] [--jobs n] [--timeout-minutes n] [--reuse-build]');
    return;
  }
  const included = tests.filter((test) => !config.excluded[test.source]);
  // Scripts that load the hosted project keys must never start just because they exist.
  const hosted = included.filter((test) => /\.[cm]js$/.test(test.source) && /from '\.{1,2}\/(?:tools\/)?online-context\.mjs'/.test(readFileSync(path.join(root, test.source), 'utf8')));
  if (hosted.length) {
    console.error(`These scripts reach a hosted project; exclude them with a reason in tools/test-discovery.json: ${hosted.map((test) => test.source).join(', ')}`);
    process.exit(2);
  }
  const matching = options.filters.length ? included.filter((test) => options.filters.some((fragment) => test.source.toLowerCase().includes(fragment))) : included;
  if (!matching.length) {
    console.error(`No ${label} tests match: ${options.filters.join(', ')}`);
    process.exit(2);
  }
  const selected = plan(matching, config.slowSeconds, options.shard);
  const count = `${selected.length}/${included.length} ${label} tests${options.shard ? ` (shard ${options.shard.index}/${options.shard.count})` : ''}`;
  if (options.list) {
    console.log(selected.map((test) => test.source).join('\n'));
    console.log(`Selected ${count}; ${tests.length - included.length} excluded files`);
    return;
  }
  const started = Date.now();
  if (!options.reuseBuild) for (const name of Object.keys(builds)) if (selected.some((test) => test.builds?.includes(name))) builds[name]();
  console.log(`Compiled in ${((Date.now() - started) / 1000).toFixed(1)}s; running ${count} with ${options.jobs} workers`);
  const env = {...process.env, NODE_PATH: [path.join(root, 'backend/node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter)};
  const results = [], queue = selected.slice();
  await Promise.all(Array.from({length: Math.min(options.jobs, queue.length)}, async () => {
    for (let test = queue.shift(); test; test = queue.shift()) {
      const result = verdict(await runOne(test, env, options.timeoutMinutes * 60000), config.ownerDecision[test.source]);
      results.push(result);
      if (result.waiting) console.log(`WAIT ${(result.ms / 1000).toFixed(1).padStart(6)}s ${test.source} (owner decision: ${result.waiting})`);
      else if (result.ok) console.log(`ok   ${(result.ms / 1000).toFixed(1).padStart(6)}s ${test.source}`);
      else console.error(`${result.output}\nFAIL ${(result.ms / 1000).toFixed(1).padStart(6)}s ${test.source} (${result.why})`);
    }
  }));
  const slowest = results.slice().sort((a, b) => b.ms - a.ms).slice(0, 8);
  console.log(`Total ${((Date.now() - started) / 1000).toFixed(1)}s. Slowest: ${slowest.map((x) => `${x.test.source} ${(x.ms / 1000).toFixed(1)}s`).join(' | ')}`);
  const unlisted = results.filter((x) => x.ok && x.ms > 30000 && !config.slowSeconds[x.test.source]);
  if (unlisted.length) console.log(`Hint: add to slowSeconds in tools/test-discovery.json for even shards: ${unlisted.map((x) => x.test.source).join(', ')}`);
  const failed = results.filter((x) => !x.ok).map((x) => x.test.source).sort();
  if (failed.length) {
    console.error(`FAILED: ${failed.length}/${count}:\n${failed.join('\n')}`);
    process.exitCode = 1;
  } else {
    const waiting = results.filter((x) => x.waiting).length;
    console.log(`PASS: all ${count}${waiting ? `, ${waiting} of them waiting for an owner decision` : ''}`);
  }
}

const backend = path.join(root, 'backend');
const compile = (config, out) => () => {
  rmSync(path.join(backend, out), {recursive: true, force: true});
  runNode([path.join(backend, 'node_modules/typescript/lib/tsc.js'), '-p', config], backend);
};
// Plain scripts load compiled files themselves; the folders they name say what to compile.
export const outputs = {online: 'dist/online', server: 'dist/server', equipment: '.equipment-v2-foundation-build', chests: '.event-chest-tests', progression: 'dist-progression-v2', core: '.core-build'};
export const buildsFor = (source) => {
  const text = readFileSync(path.join(root, source), 'utf8');
  return Object.keys(outputs).filter((name) => text.includes(outputs[name]));
};
/** Every build a discovered test can ask for by name. */
export const builds = {
  server: compile('tsconfig.json', outputs.server),
  online: compile('tsconfig.online.json', outputs.online),
  equipment: compile('tsconfig.equipment-v2-foundation.json', outputs.equipment),
  chests: compile('tsconfig.event-chests.json', outputs.chests),
  progression: compile('tsconfig.progression-v2.json', outputs.progression),
  core: buildMobileCore,
};
