// Runs every backend test that needs no external server: backend/online/tests,
// backend/tests, and the *.test.ts and __tests__ files under backend/src.
// See tools/lib/discovered-tests.mjs for the options and the exclusion rules.
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {builds, buildsFor, main, outputs, root} from './lib/discovered-tests.mjs';

const backend = path.join(root, 'backend');
const toJs = (file) => file.replace(/\.ts$/, '.js');

const online = readdirSync(path.join(backend, 'online/tests')).filter((file) => /\.(?:ts|mjs|cjs)$/.test(file)).map((file) => {
  const source = `backend/online/tests/${file}`;
  return file.endsWith('.ts') ? {source, run: `backend/dist/online/${toJs(source)}`, cwd: backend, builds: ['online']} : {source, run: source, cwd: backend, builds: buildsFor(source)};
});
const standalone = readdirSync(path.join(backend, 'tests')).filter((file) => /\.(?:mjs|cjs)$/.test(file)).map((file) => `backend/tests/${file}`).map((source) => ({source, run: source, cwd: backend, builds: buildsFor(source)}));

// tsconfig.json leaves out the Equipment 2.0 files that need the wider NodeNext project.
const leftOut = new Set(JSON.parse(readFileSync(path.join(backend, 'tsconfig.json'), 'utf8')).exclude.map((file) => `backend/${file}`));
const server = readdirSync(path.join(backend, 'src/server'), {recursive: true}).map((file) => file.split(path.sep).join('/'))
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts') && (file.includes('__tests__/') || file.endsWith('.test.ts'))).map((file) => {
    const source = `backend/src/server/${file}`;
    return leftOut.has(source)
      ? {source, run: `backend/.equipment-v2-foundation-build/${toJs(source)}`, cwd: backend, builds: ['equipment']}
      : {source, run: `backend/dist/server/${toJs(file)}`, cwd: backend, builds: ['server']};
  });

await main({
  label: 'backend',
  tests: [...online, ...standalone, ...server],
  builds,
});
