/** Actual temporary staging artifact: mock-only credentials and HTTP, no live
 * service. Verify the only two game-data reads and exact scope. */
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {pathToFileURL} from 'node:url';import {rm} from 'node:fs/promises';import {dirname} from 'node:path';import {buildTrainingPreview,TRAINING_PREVIEW_ACK} from '../build-training-grounds-preview.mjs';
const require=createRequire(import.meta.url),built='../../backend/dist/online/';
const {createCharacter,newGame}=require(built+'apps/mobile/src/core/game.js'),{characterTotalXpAtLevel}=require(built+'apps/mobile/src/core/progression.js'),{noviceItemId,noviceSetFor}=require(built+'apps/mobile/src/content/novice-sets.js'),{DEFAULT_TRAINING_CONFIG}=require(built+'apps/mobile/src/core/training-grounds.js'),{CONSTELLATION_POLICY_VERSION_V2}=require(built+'backend/src/server/combat/v2/stat-tree-constellation-authority.js');
const account='00000001-1111-4111-8111-111111111111',characterId='00000002-1111-4111-8111-111111111111',origin='https://isolated.supabase.co',production='https://nyjwigipamnvpdvpauuv.supabase.co';
const state=createCharacter(newGame(0),'HEXWEAVER','Synthetic');state.character.id=characterId;state.character.level=25;state.character.xp=characterTotalXpAtLevel(25);
state.character.equipment=Object.fromEntries(noviceSetFor('HEXWEAVER').slots.map(slot=>[slot,noviceItemId('HEXWEAVER',slot)]));state.account.longTermAccountScopeId=account;
const snapshot=JSON.stringify(state);let handler,trace=[];const oldDeno=globalThis.Deno,oldFetch=globalThis.fetch;
const json=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
function env(url,on){handler=undefined;const values={SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:'fake-service',SUPABASE_ANON_KEY:'fake-anon',TRAINING_GROUNDS_PREVIEW_ORIGIN:url,TRAINING_GROUNDS_PREVIEW_ENABLED:on?'true':'false',TRAINING_GROUNDS_PREVIEW_ACCOUNTS:account,TRAINING_GROUNDS_TREE_FROM_MS:'1'};globalThis.Deno={env:{get:k=>values[k]},serve:h=>handler=h};}
await assert.rejects(buildTrainingPreview('no'),/opt_in_required/);
const artifact=await buildTrainingPreview(TRAINING_PREVIEW_ACK),load=key=>import(pathToFileURL(artifact.file).href+'?fixture='+key);
try{
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input)),h=new Headers(init?.headers);trace.push([u.pathname,init?.method??'GET']);assert.equal(u.origin,origin);
  if(u.pathname==='/auth/v1/user'){assert.equal(h.get('authorization'),'Bearer fixture');return json({id:account});}
  assert.equal(h.get('authorization'),'Bearer fake-service');
  if(u.pathname==='/rest/v1/online_game_states'){assert.equal(init?.method??'GET','GET');assert.equal(u.searchParams.get('account_id'),'eq.'+account);return json([{account_id:account,character_id:characterId,revision:7,state}]);}
  if(u.pathname==='/rest/v1/rpc/read_gameplay_tree_server_v2'){assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),{p_account_id:account,p_character_id:characterId,p_expected_version:7});return json({accountId:account,characterId,gameRevision:7,buildRevision:1,classId:'HEXWEAVER',characterLevel:25,policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes:[],slotEmpty:false,skills:{specializationId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}});}
  throw Error('Forbidden network '+u.pathname);
 };
 const req=(url=origin,route='run',config={...DEFAULT_TRAINING_CONFIG,duration:30})=>new Request(url+'/functions/v1/training-grounds/v1/'+route,{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify(route==='options'?{characterId}:{characterId,config})});
 env(production,true);await load('prod');assert.equal((await handler(req(production))).status,404);assert.deepEqual(trace,[]);
 env(origin,false);await load('off');assert.equal((await handler(req())).status,404);assert.deepEqual(trace,[]);
 env(origin,true);await load('on');assert.equal((await handler(req(origin,'claim'))).status,404);assert.deepEqual(trace,[]);
 const optionsResponse=await handler(req(origin,'options'));assert.equal(optionsResponse.status,200);const options=await optionsResponse.json();assert.equal(options.canEditSkills,true);assert.equal(options.selectedSkills.length,3);
 assert.deepEqual(trace,[['/auth/v1/user','GET'],['/rest/v1/online_game_states','GET'],['/rest/v1/rpc/read_gameplay_tree_server_v2','POST']]);trace=[];
 const res=await handler(req(origin,'run',{...DEFAULT_TRAINING_CONFIG,duration:30,build:{kind:'hypothetical',skills:options.skills.slice(1,4).map(s=>({skillId:s.skillId,variantId:s.variants[0].variantId})),stats:{...DEFAULT_TRAINING_CONFIG.build.stats,attack:20}}}));assert.equal(res.status,200,JSON.stringify(await res.clone().json()));const result=await res.json();assert.ok(result.damage>0);assert.equal(result.damageTaken,0);assert.equal(result.version,'training-grounds-v1');assert.equal(result.skillMode,'selected');assert.equal(result.config.build.kind,'hypothetical');assert.ok(result.effectiveStats.attack>result.baselineStats.attack);
 assert.deepEqual(trace,[['/auth/v1/user','GET'],['/rest/v1/online_game_states','GET'],['/rest/v1/rpc/read_gameplay_tree_server_v2','POST']]);
 assert.equal(JSON.stringify(state),snapshot);console.log('PASS actual temporary staging artifact: production denied, default off, only authenticated read-only saved state/tree, canonical editable options and hypothetical three-skill actual result, no reward routes');
}finally{globalThis.Deno=oldDeno;globalThis.fetch=oldFetch;await rm(dirname(artifact.file),{recursive:true,force:true});}
