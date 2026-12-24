import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const app=path.join(root,'apps/mobile');
function run(file,args=[],cwd=root){
 const result=spawnSync(process.execPath,[file,...args],{cwd,stdio:'inherit',windowsHide:true});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status??1);
}
run(path.join(app,'node_modules/typescript/lib/tsc.js'),['--noEmit'],app);
// Every localization test and catalogue check, found by its name.
run(path.join(root,'tools/validate-localization-coverage.mjs'));
run(path.join(root,'tools/run-mobile-core-tests.mjs'),['--match','localiz','--match','turkish-coverage']);
console.log('PASS: mobile localization checks');
