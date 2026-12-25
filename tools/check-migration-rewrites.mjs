/**
 * Stop a migration from silently undoing an earlier database change.
 *
 * Some functions were last changed by a migration that reads the live definition
 * (pg_get_functiondef), edits a few words and executes the result, or by SQL that
 * only production ran. The full text of those functions stands in no file. A later
 * 'create or replace function' written from an older file loses the change: that is
 * how the EffectGem chest and the co-op Grade III gem rate were lost.
 *
 * Rule: such a rewrite must start from the current body and say so with
 *   -- rebased-on: <14-digit version of the last change>
 * It also refuses duplicate versions and, with --base <git ref>, new files whose
 * version is not later than everything on that ref.
 *
 *   node tools/check-migration-rewrites.mjs [--base origin/main]
 *   node tools/check-migration-rewrites.mjs --self-test
 */
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const migrations='backend/supabase/migrations';
const recordedOnly=['docs/operations/recovered-migrations','backend/supabase/ops/hosted-production'];

// Accepted before this check existed: '<file> <function>'. Never add a new migration here.
const lists=JSON.parse(readFileSync(path.join(root,'tools/migration-rewrite-grandfathered.json'),'utf8'));
const grandfathered=new Set(lists.accepted),applied=new Set(lists.appliedInProduction);

const version=name=>name.slice(0,14);
const withoutComments=sql=>sql.replace(/\/\*[\s\S]*?\*\//g,'').replace(/--[^\n]*/g,'');
const qualify=name=>{const plain=name.replaceAll('"','').toLowerCase();return plain.includes('.')?plain:'public.'+plain};
export const staticFunctions=sql=>new Set([...withoutComments(sql).matchAll(/create\s+(?:or\s+replace\s+)?function\s+((?:"?\w+"?\.)?"?\w+"?)\s*\(/gi)].map(match=>qualify(match[1])));

/** Functions a file edits through their live definition, limited to names that exist already. */
export function patchedFunctions(sql,known){
 const text=withoutComments(sql),names=new Set();
 if(!/pg_get_functiondef/i.test(text))return names;
 // Quoted names cover '...'::regprocedure, proname='x', proname in (...) and arrays of names.
 for(const match of text.matchAll(/'((?:public|private)\.)?(\w+)(?:\([^')]*\))?'/gi)){
  const candidates=match[1]?[match[1]+match[2]]:['public.'+match[2],'private.'+match[2]];
  for(const name of candidates)if(known.has(name.toLowerCase()))names.add(name.toLowerCase());
 }
 return names;
}

/** files: [{name, sql, recordedOnly}] in any order. Returns every rewrite that does not declare its base. */
export function findUndeclaredRewrites(files){
 const lastPatch=new Map(),known=new Set(),hits=[];
 for(const file of [...files].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
  const created=staticFunctions(file.sql);
  for(const name of created){
   const patch=lastPatch.get(name);
   if(patch&&!file.recordedOnly&&!new RegExp('--\\s*rebased-on:[^\\n]*'+version(patch)).test(file.sql))hits.push({file:file.name,name,patch});
   lastPatch.delete(name);known.add(name);
   if(file.recordedOnly)lastPatch.set(name,file.name);
  }
  for(const name of patchedFunctions(file.sql,known))if(!created.has(name))lastPatch.set(name,file.name);
 }
 return hits;
}

export function duplicateVersions(names){
 const seen=new Map();
 for(const name of names)seen.set(version(name),[...(seen.get(version(name))??[]),name]);
 return [...seen.values()].filter(group=>group.length>1);
}

/** New files must come after everything the base already has, or 'db push' would skip or reorder them. */
export function tooOld(baseNames,files){
 const base=new Set(baseNames),highest=[...base].map(version).sort().at(-1)??'';
 return files.filter(file=>!base.has(file.name)&&!applied.has(file.name)&&version(file.name)<=highest&&!/^--\s*Already applied in production as version/im.test(file.sql)).map(file=>({file:file.name,highest}));
}

const read=dir=>existsSync(path.join(root,dir))?readdirSync(path.join(root,dir)).filter(name=>/^\d{14}_.+\.sql$/.test(name)).map(name=>({name,sql:readFileSync(path.join(root,dir,name),'utf8')})):[];
const chain=()=>[...read(migrations),...recordedOnly.flatMap(read).map(file=>({...file,recordedOnly:true}))];

function selfTest(){
 const files=[
  {name:'20990101000001_base.sql',sql:"create function public.guard_rate() returns text language sql as $$select 'old rate 0.18'$$;"},
  {name:'20990101000002_patch.sql',sql:"do $$ declare d text; begin select pg_get_functiondef('public.guard_rate()'::regprocedure) into d; execute replace(d,'0.18','0.045'); end $$;"},
  {name:'20990101000003_rewrite.sql',sql:"-- carried over from 20990101000001\ncreate or replace function public.guard_rate() returns text language sql as $$select 'old rate 0.18 plus a branch'$$;"},
 ];
 const expect=(condition,message)=>{if(!condition)throw Error('SELF-TEST: '+message)};
 expect(findUndeclaredRewrites(files).length===1,'a rewrite from a stale body was not reported');
 expect(findUndeclaredRewrites([files[0],files[1],{...files[2],sql:'-- rebased-on: 20990101000002\n'+files[2].sql}]).length===0,'a declared rebase was refused');
 expect(findUndeclaredRewrites([files[0],files[1],{...files[2],sql:'-- rebased-on: 20990101000001\n'+files[2].sql}]).length===1,'a rebase on an older version was accepted');
 expect(findUndeclaredRewrites([{...files[0],recordedOnly:true},files[2]]).length===1,'a rewrite of a production-only body was not reported');
 expect(duplicateVersions(['20990101000001_a.sql','20990101000001_b.sql']).length===1,'a duplicate version was not reported');
 expect(tooOld(['20990101000002_a.sql'],files.slice(0,1)).length===1,'a back-dated migration was not reported');
 // The three real losses since December must be found when the grandfather list is ignored.
 const real=findUndeclaredRewrites(chain()).map(hit=>`${version(hit.file)} ${hit.name}`);
 for(const loss of ['20261220130000 public.settle_coop_gem_reward_v1','20261221100000 public.regional_chest_reward_table_v2'])
  expect(real.includes(loss),`the known loss ${loss} is no longer detected`);
 console.log('PASS: migration rewrite self-test.');
}

function main(){
 if(process.argv.includes('--self-test'))return selfTest();
 const own=read(migrations),problems=[];
 for(const group of duplicateVersions(own.map(file=>file.name)))problems.push(`Two migrations share one version: ${group.join(', ')}`);
 const hits=findUndeclaredRewrites(chain()),used=new Set();
 for(const hit of hits){
  const key=`${hit.file} ${hit.name}`;
  if(grandfathered.has(key)){used.add(key);continue}
  problems.push(`${hit.file} rewrites ${hit.name}, whose last change is ${hit.patch}. That change is not in any static text. Start from the current body (pg_get_functiondef after replaying the migrations, or production) and add the line '-- rebased-on: ${version(hit.patch)}'.`);
 }
 for(const key of grandfathered)if(!used.has(key))problems.push(`tools/migration-rewrite-grandfathered.json lists '${key}', which is no longer a hit; remove it.`);
 const at=process.argv.indexOf('--base');
 if(at>=0){
  const ref=process.argv[at+1],tree=spawnSync('git',['ls-tree','--name-only',ref,migrations+'/'],{cwd:root,encoding:'utf8'});
  if(tree.status!==0)problems.push(`Cannot read ${ref}: ${tree.stderr.trim()}`);
  else for(const late of tooOld(tree.stdout.split('\n').filter(Boolean).map(name=>path.posix.basename(name)).filter(name=>/^\d{14}_/.test(name)),own))
   problems.push(`${late.file} is new but not later than ${late.highest}, the newest migration on ${ref}. Give it a later version.`);
 }
 for(const problem of problems)console.error('FAIL: '+problem);
 if(problems.length)process.exitCode=1;
 else console.log(`PASS: ${own.length} migrations have unique versions; no undeclared rewrite of a patched function (${used.size} older ones accepted).`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
