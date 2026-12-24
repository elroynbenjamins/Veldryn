/**
 * Every database function that the app or a server function calls by a literal name
 * must exist after replaying the migrations (or in the recorded production state), and the app's calls must be executable
 * by a signed-in player. Otherwise the call works in review and fails for players.
 *
 * Calls that belong to a closed mode are listed in tools/rpc-not-released.json with
 * the gate that keeps them unreachable.
 *
 *   node tools/check-rpc-exists.mjs [--schema file]   file from replay-migrations-pglite --schema-out
 *   node tools/check-rpc-exists.mjs --self-test
 */
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const scopes=[
 {dir:'apps/mobile/src',client:true},
 {dir:'backend/online'},{dir:'backend/src'},{dir:'backend/supabase/functions'},
];

function* sources(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  if(['node_modules','tests','__tests__'].includes(entry.name))continue;
  const full=path.join(dir,entry.name);
  if(entry.isDirectory())yield* sources(full);
  else if(/\.(ts|tsx|mjs|js)$/.test(entry.name)&&!/\.test\.\w+$/.test(entry.name)){
   const text=readFileSync(full,'utf8');
   // Generated bundles repeat backend/online; their sources are read above.
   if(!text.startsWith('// GENERATED'))yield {file:path.relative(root,full),text};
  }
 }
}

/** rpc('name'), .rpc<Type>('name') and rpcFunction('name') style calls with a literal name. */
export const rpcNames=text=>[...text.matchAll(/\brpc\s*(?:<[^()'"`]*(?:<[^()'"`]*>[^()'"`]*)?>)?\s*\(\s*(['"`])(\w+)\1/g)].map(match=>match[2]);

export function judge(calls,functions,exceptions){
 const byName=new Map();
 for(const row of functions)if(row.name.startsWith('public.')){const name=row.name.slice(7),old=byName.get(name);byName.set(name,{authenticated:row.authenticated||old?.authenticated})}
 const problems=[],used=new Set();
 for(const [name,call] of calls){
  const found=byName.get(name),reason=!found?'does not exist after replaying the migrations':call.client&&!found.authenticated?'is called by the app but signed-in players may not execute it':null;
  if(!reason)continue;
  if(exceptions[name]){used.add(name);continue}
  problems.push(`${name} ${reason} (${call.files.slice(0,3).join(', ')})`);
 }
 for(const name of Object.keys(exceptions)){
  if(!exceptions[name].gate||!exceptions[name].reason)problems.push(`${name} needs a gate and a reason in tools/rpc-not-released.json`);
 }
 return {problems,stale:Object.keys(exceptions).filter(name=>!used.has(name))};
}

function collect(){
 const calls=new Map();
 for(const {dir,client} of scopes)for(const {file,text} of sources(path.join(root,dir)))for(const name of rpcNames(text)){
  const call=calls.get(name)??{files:[],client:false};
  if(!call.files.includes(file))call.files.push(file);
  call.client||=Boolean(client);calls.set(name,call);
 }
 return calls;
}

function selfTest(){
 const calls=new Map(rpcNames("db.rpc('a');db.rpc<Map<string,number>>(\n'b',{x:1});services.rpc<Row>('c')").map(name=>[name,{files:['x.ts'],client:true}]));
 if([...calls.keys()].join()!=='a,b,c')throw Error('SELF-TEST: rpc names are not found');
 const functions=[{name:'public.a',authenticated:true},{name:'public.b',authenticated:false}];
 if(judge(calls,functions,{}).problems.length!==2)throw Error('SELF-TEST: a missing or forbidden function was not reported');
 if(judge(calls,functions,{b:{gate:'g',reason:'r'},c:{gate:'g',reason:'r'}}).problems.length)throw Error('SELF-TEST: a listed exception was refused');
 if(judge(calls,functions,{a:{gate:'g',reason:'r'},b:{gate:'g',reason:'r'},c:{gate:'g',reason:'r'}}).stale.join()!=='a')throw Error('SELF-TEST: a stale exception was not named');
 if(judge(calls,functions,{b:{gate:'g'},c:{gate:'g',reason:'r'}}).problems.length!==1)throw Error('SELF-TEST: an exception without a reason was accepted');
 console.log('PASS: rpc self-test.');
}

async function main(){
 if(process.argv.includes('--self-test'))return selfTest();
 const at=process.argv.indexOf('--schema');let functions;
 if(at>=0)functions=JSON.parse(readFileSync(process.argv[at+1],'utf8'));
 else{
  const {describeFunctions,migrationFiles,openDatabase,orderFiles,replay}=await import('./replay-migrations-pglite.mjs');
  const db=await openDatabase();
  await replay(db,orderFiles(migrationFiles(),JSON.parse(readFileSync(path.join(root,'tools/replay-known-unreplayable.json'),'utf8')).replayAfter));
  functions=await describeFunctions(db);
 }
 const calls=collect(),exceptions=JSON.parse(readFileSync(path.join(root,'tools/rpc-not-released.json'),'utf8')).functions;
 // A few old migrations cannot be replayed; what production has from them counts as well.
 const live=JSON.parse(readFileSync(path.join(root,'tools/production-functions.json'),'utf8')).functions;
 for(const [key,value] of Object.entries(live))functions.push({name:key.slice(0,key.indexOf('(')),authenticated:/exec=\S*(authenticated|PUBLIC)/.test(value)});
 const {problems,stale}=judge(calls,functions,exceptions);
 for(const name of stale)console.log(`NOTE: ${name} is available now or no longer called; remove it from tools/rpc-not-released.json.`);
 for(const problem of problems)console.error('FAIL: '+problem);
 if(problems.length)process.exitCode=1;
 else console.log(`PASS: ${calls.size} literal rpc names checked, ${Object.keys(exceptions).length} listed as not released.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
