// Runs every mobile test in apps/mobile/tests and every static check in tools/.
// See tools/lib/discovered-tests.mjs for the options and the exclusion rules.
import {readdirSync} from 'node:fs';
import path from 'node:path';
import {builds, buildsFor, main, root} from './lib/discovered-tests.mjs';

const app = path.join(root, 'apps/mobile');
// Metro resolves images natively; under Node the loader returns the file path.
const nodeArgs = ['--require', path.join(root, 'tools/register-node-asset-loader.cjs')];

const mobile = readdirSync(path.join(app, 'tests')).filter((file) => /\.(?:cjs|mjs|ts)$/.test(file) && !file.endsWith('.d.ts')).map((file) => {
  const source = `apps/mobile/tests/${file}`;
  return file.endsWith('.ts')
    ? {source, run: `apps/mobile/.core-build/apps/mobile/tests/${file.slice(0, -3)}.js`, cwd: app, nodeArgs, builds: ['core']}
    : {source, run: source, cwd: app, nodeArgs, builds: buildsFor(source)};
});
const tools = [...readdirSync(path.join(root, 'tools')).filter((file) => /^(?:validate|test)-.+\.[cm]js$|\.test\.mjs$/.test(file)), ...readdirSync(path.join(root, 'tools/tests')).filter((file) => file.endsWith('.mjs')).map((file) => `tests/${file}`)]
  .map((file) => ({source: `tools/${file}`, run: `tools/${file}`, cwd: root, builds: buildsFor(`tools/${file}`)}));

await main({
  label: 'mobile core',
  tests: [...mobile, ...tools],
  builds,
});
