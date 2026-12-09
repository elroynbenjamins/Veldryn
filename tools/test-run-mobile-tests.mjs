import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=mkdtempSync(path.join(tmpdir(),'mobile-runner-'));
try{
 const app=path.join(root,'apps/mobile'),tools=path.join(root,'tools');
 for(const dir of [tools,path.join(app,'tests'),path.join(app,'node_modules/typescript/lib'),path.join(app,'.core-build/apps/mobile/tests')])mkdirSync(dir,{recursive:true});
 const runner=path.join(tools,'run-mobile-tests.mjs');
 copyFileSync(fileURLToPath(new URL('./run-mobile-tests.mjs',import.meta.url)),runner);
 const write=(file,source)=>writeFileSync(path.join(app,file),source);
 write('node_modules/typescript/lib/tsc.js',"console.log('COMPILE')");
 write('tests/typed.ts','// source marker');
 write('.core-build/apps/mobile/tests/typed.js',"console.log('TYPED')");
 write('tests/native.cjs',"console.log('NATIVE')");
 write('tests/failing.cjs',"process.exit(7)");
 const run=(...args)=>spawnSync(process.execPath,[runner,...args],{encoding:'utf8'});
 const output=result=>result.stdout.trim().split(/\r?\n/);
 let result=run('typed','native');
 assert.equal(result.status,0,result.stderr);assert.deepEqual(output(result),['COMPILE','TYPED','NATIVE']);
 result=run('native');assert.equal(result.status,0,result.stderr);assert.deepEqual(output(result),['NATIVE']);
 result=run();assert.equal(result.status,0,result.stderr);assert.deepEqual(output(result),['COMPILE']);
 for(const [name,error] of [['../native',/Invalid test name/],['missing',/Unknown test name/]]){
  result=run('typed',name);assert.notEqual(result.status,0);assert.match(result.stderr,error);assert.equal(result.stdout,'');
 }
 write('tests/native.ts','// ambiguous');
 result=run('native');assert.notEqual(result.status,0);assert.match(result.stderr,/Ambiguous test name/);assert.equal(result.stdout,'');
 result=run('failing','typed');assert.equal(result.status,7);
 console.log('PASS: mixed TS/CJS runner, standalone CJS, compile-only, invalid/missing/ambiguous names, exit status');
}finally{rmSync(root,{recursive:true,force:true});}
