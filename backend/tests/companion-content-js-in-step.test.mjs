// backend/src/server/companions/content.js is the checked-in compile of content.ts (plain TypeScript output).
// Rewrite it after a change with: node backend/tests/companion-content-js-in-step.test.mjs --write
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
const backend=fileURLToPath(new URL('..',import.meta.url));
const config=ts.parseJsonConfigFileContent(ts.readConfigFile(backend+'tsconfig.json',ts.sys.readFile).config,ts.sys,backend).options;
for(const file of ['src/server/companions/content','src/shared/companion-affinity-catalog']){
 const source=backend+file+'.ts',target=backend+file+'.js';
 const output=ts.transpileModule(readFileSync(source,'utf8'),{fileName:source,compilerOptions:{...config,sourceMap:false,declaration:false,declarationMap:false}}).outputText;
 if(process.argv.includes('--write'))writeFileSync(target,output);
 assert.ok(readFileSync(target,'utf8')===output,file+'.js is older than its .ts file; run this test with --write');
}
console.log('PASS companion content.js matches content.ts');
