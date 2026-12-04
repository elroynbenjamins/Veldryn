import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./staging-guest-cleanup.mjs',import.meta.url));
const marker='ios-123-1-'+'a'.repeat(32);
const cutoff='2026-11-29T20:00:00.000Z';
const id='11111111-2222-4333-8444-555555555555';
const eligible={id,eligible:true};
const empty={users:0,characters:0,saves:0,sessions:0,identities:0};
const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const preload=`
import assert from 'node:assert/strict';
const replies=JSON.parse(process.env.FAKE_SQL_REPLIES);
let index=0;
globalThis.fetch=async (url,options)=>{
 assert.equal(url,'https://api.supabase.com/v1/projects/iqfmmpvwanvvmxcftfxw/database/query');
 assert.equal(options.headers.Authorization,'Bearer fake-token');
 const body=JSON.parse(options.body);
 console.log('QUERY '+JSON.stringify(body));
 assert.ok(index<replies.length,'Unexpected extra database query');
 const reply=replies[index++];
 return {ok:!reply.httpError,status:reply.httpError??200,json:async()=>reply.rows??reply};
};
`;
function run(command,replies,override={}){
 const dir=mkdtempSync(join(tmpdir(),'veldryn-cleanup-test-'));
 const githubEnv=join(dir,'env');
 try{
  // Deliberately do not inherit real access tokens, test account identifiers,
  // or proxy credentials. All network calls are replaced in the subprocess.
  const env={PATH:process.env.PATH??'',EXPO_PUBLIC_SUPABASE_URL:stage,
   EXPO_PUBLIC_RELEASE_CHANNEL:'staging',EXPO_PUBLIC_IOS_SMOKE_RUN_ID:marker,
   IOS_STAGING_CLEANUP_TOKEN:'fake-token',IOS_SMOKE_CUTOFF:cutoff,
   GITHUB_ENV:githubEnv,FAKE_SQL_REPLIES:JSON.stringify(replies),...override};
  const result=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),script,command],{env,encoding:'utf8',timeout:15000});
  if(result.error)throw result.error;
  const queries=result.stdout.split('\n').filter(line=>line.startsWith('QUERY ')).map(line=>JSON.parse(line.slice(6)));
  let exported='';try{exported=readFileSync(githubEnv,'utf8')}catch(error){if(error.code!=='ENOENT')throw error;}
  return {...result,queries,exported};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
function noDelete(result){assert.ok(result.queries.every(q=>!/^delete\s/i.test(q.query)));}
function failed(result){assert.notEqual(result.status,0,result.stdout);}

test('preflight checks delete permission and records database cutoff',()=>{
 const r=run('prepare',[[{cutoff,existing:0,can_delete:true}]]);
 assert.equal(r.status,0,r.stderr);assert.equal(r.queries.length,1);
 assert.equal(r.queries[0].read_only,false);assert.match(r.queries[0].query,/has_table_privilege/);
 assert.equal(r.exported,'IOS_SMOKE_CUTOFF='+cutoff+'\n');noDelete(r);
});
test('preflight refuses an existing marker or missing deletion permission',()=>{
 for(const data of [{cutoff,existing:1,can_delete:true},{cutoff,existing:0,can_delete:false}]){
  const r=run('prepare',[[data]]);failed(r);noDelete(r);assert.equal(r.exported,'');
 }
});
test('invalid configuration fails before any database request',()=>{
 for(const override of [
  {EXPO_PUBLIC_SUPABASE_URL:'https://nyjwigipamnvpdvpauuv.supabase.co'},
  {EXPO_PUBLIC_RELEASE_CHANNEL:'production'},
  {EXPO_PUBLIC_IOS_SMOKE_RUN_ID:'invalid'},
  {IOS_STAGING_CLEANUP_TOKEN:''},{IOS_SMOKE_CUTOFF:'invalid'}
 ]){
  const r=run('cleanup',[],override);failed(r);assert.equal(r.queries.length,0);
 }
});
test('no account is a successful no-op',()=>{
 const r=run('cleanup',[[]]);assert.equal(r.status,0,r.stderr);
 assert.equal(r.queries.length,1);noDelete(r);
});
test('only one exact freshly created eligible anonymous account is deleted',()=>{
 const r=run('cleanup',[[eligible],[{id}],[empty]]);
 assert.equal(r.status,0,r.stderr);assert.equal(r.queries.length,3);
 const [lookup,remove,verify]=r.queries;
 assert.equal(lookup.read_only,true);assert.equal(remove.read_only,false);assert.equal(verify.read_only,true);
 for(const sql of [lookup.query,remove.query]){
  assert.ok(sql.includes(marker));assert.ok(sql.includes(cutoff));
  for(const fence of ["is_anonymous is true","coalesce(email,'')=''","coalesce(phone,'')=''","coalesce(email_change,'')=''","coalesce(phone_change,'')=''","i.provider <> 'anonymous'"])assert.ok(sql.includes(fence),fence);
 }
 assert.match(remove.query,/^delete from auth.users where id=/);
 assert.ok(remove.query.includes(id));assert.match(remove.query,/count\(\*\).*\)=1 returning id/);
 for(const table of ['auth.users','public.characters','public.online_game_states','auth.sessions','auth.identities'])assert.ok(verify.query.includes(table),table);
});
test('ambiguous, ineligible or malformed account never reaches deletion',()=>{
 for(const rows of [[eligible,{id:'22222222-2222-4333-8444-555555555555',eligible:true}],[{id,eligible:false}],[{id:'bad',eligible:true}]]){
  const r=run('cleanup',[rows]);failed(r);noDelete(r);assert.equal(r.queries.length,1);
 }
});
test('deletion races or unexpected remaining data fail rather than report success',()=>{
 for(const replies of [[[eligible],[]],[[eligible],[{id}],[{...empty,identities:1}]],[[eligible],[{id}],[{...empty,saves:1}]]]){
  const r=run('cleanup',replies);failed(r);assert.ok(r.queries.length>=2);
  assert.doesNotMatch(r.stdout,/Cleanup verified: disposable guest/);
 }
});
test('database API failure never counts as successful cleanup',()=>{
 const r=run('cleanup',[{httpError:503}]);failed(r);noDelete(r);
 assert.doesNotMatch(r.stdout,/Cleanup verified/);
});
