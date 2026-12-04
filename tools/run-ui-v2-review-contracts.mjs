import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const app=path.join(root,'apps/mobile');
const files=readdirSync(path.join(app,'tests')).filter(name=>/^ui-v2-.*\.cjs$/.test(name)).sort();
if(!files.length)throw Error('Missing private UI 2.0 source contracts');
const failed=[];
for(const name of files){
 const result=spawnSync(process.execPath,[path.join(app,'tests',name)],{cwd:app,stdio:'inherit'});
 if(result.error||result.status!==0)failed.push(name);
}
console.log(JSON.stringify({total:files.length,passed:files.length-failed.length,failed},null,2));
if(failed.length)process.exitCode=1;
