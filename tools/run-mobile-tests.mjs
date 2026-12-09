import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const app=path.join(root,'apps/mobile');
const env={...process.env,NODE_PATH:[path.join(root,'backend/node_modules'),process.env.NODE_PATH].filter(Boolean).join(path.delimiter)};
function run(args){const result=spawnSync(process.execPath,args,{cwd:app,env,stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);}
// Resolve all names before executing anything. Standalone CommonJS tests
// must run from source; TypeScript tests still use the compiled core tree.
const tests=process.argv.slice(2).map(test=>{
  if(!/^[a-z0-9-]+$/.test(test))throw new Error('Invalid test name');
  const ts=path.join(app,'tests',`${test}.ts`);
  const cjs=path.join(app,'tests',`${test}.cjs`);
  const hasTs=existsSync(ts),hasCjs=existsSync(cjs);
  if(hasTs===hasCjs)throw new Error(hasTs?'Ambiguous test name: '+test:'Unknown test name: '+test);
  return {compiled:hasTs,file:hasTs?path.join(app,'.core-build/apps/mobile/tests',`${test}.js`):cjs};
});
// Use TypeScript's JS entrypoint so this runner works without relying on a
// shell to execute the extensionless bin/tsc launcher on Windows.
if(tests.length===0||tests.some(test=>test.compiled))
  run([path.join(app,'node_modules/typescript/lib/tsc.js'),'-p','tsconfig.core.json','--outDir','.core-build']);
for(const test of tests)run([test.file]);
