import assert from 'node:assert/strict';
import {parseProductionChoiceSaveGateV2,sameProductionChoiceSaveGateV2,CHOICE_PRODUCTION_SAVE_GATE_SQL} from './choice-loadout-production-gate';
import {createStagingChoiceHttpV2,STAGING_CHOICE_PROJECT_URL,createProductionChoiceHttpV2,PRODUCTION_CHOICE_PROJECT_URL} from './choice-loadout-staging-http';
import {choiceDatabaseMatchesProjectV2} from './choice-loadout-project-scope';
import {readStagingChoiceActivityV2,CHOICE_ACTIVITY_SQL_V2,readProductionChoiceActivityV2,CHOICE_MARKET_SCHEMA_PROOF_SQL_V2,CHOICE_LEGACY_MARKET_ACTIVITY_SQL_V2} from './choice-loadout-activity-sql';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',B='00000000-0000-4000-8000-000000000003';
const scope={accountId:A,characterId:C,classId:'WAYFINDER' as const,level:25},game={character_id:C,revision:'9',state:{}};
const flags={dungeon:false,world_boss:false,party_event:false,guild_pve:false,equipment_transfer:false};
async function main(){
 assert.match(CHOICE_PRODUCTION_SAVE_GATE_SQL,/exposure='server_only'/);
 assert.match(CHOICE_PRODUCTION_SAVE_GATE_SQL,/rollout_percent=100/);
 assert.match(CHOICE_PRODUCTION_SAVE_GATE_SQL,/active_until>statement_timestamp/);
 const enabled=parseProductionChoiceSaveGateV2([{current_value:{mode:'save_only',accounts:[B,A]}}]);
 assert.deepEqual(enabled,[A,B]);
 assert.equal(sameProductionChoiceSaveGateV2(enabled!,[A,B]),true);
 assert.equal(sameProductionChoiceSaveGateV2(enabled!,[A]),false);
 assert.equal(sameProductionChoiceSaveGateV2(enabled!,null),false);
 for(const current_value of [null,{},[],{mode:'combat',accounts:[A]},{mode:'save_only',accounts:[]},{mode:'save_only',accounts:[A,A]},{mode:'save_only',accounts:['*']},{mode:'save_only',accounts:[A],other:true}])assert.equal(parseProductionChoiceSaveGateV2([{current_value}]),null);
 assert.equal(parseProductionChoiceSaveGateV2([]),null);
 assert.equal(parseProductionChoiceSaveGateV2([{current_value:{mode:'save_only',accounts:[A]}},{current_value:{mode:'save_only',accounts:[B]}}]),null);

 let checked=0;
 const read=(row:unknown)=>readStagingChoiceActivityV2({query:async <Row>(sql:string,args?:readonly unknown[])=>{
  assert.equal(sql,CHOICE_ACTIVITY_SQL_V2);assert.deepEqual(args,[A]);checked++;return {rows:[row] as Row[]};
 }} as CombatV2RewardSqlTransaction,scope,game);
 assert.equal((await read(flags)).busyReason,null);
 for(const key of Object.keys(flags))assert.equal((await read({...flags,[key]:true})).busyReason,key);
 assert.equal(checked,6);await assert.rejects(read({...flags,dungeon:null}),/choice_activity_unavailable/);
 const legacyMarket={escrow_present:false,equipment_guard_present:false,disabled_row:true,hard_disabled_constraints:true,no_equipment_writers:true};
 const fullMarket={...legacyMarket,escrow_present:true,equipment_guard_present:true,no_equipment_writers:false};
 const productionRead=(proof:unknown,expectedSql:string|null,row:unknown=flags)=>{
  let calls=0;
  return readProductionChoiceActivityV2({query:async <Row>(sql:string,args?:readonly unknown[])=>{
   if(calls++===0){assert.equal(sql,CHOICE_MARKET_SCHEMA_PROOF_SQL_V2);assert.equal(args,undefined);return {rows:[proof] as Row[]};}
   assert.equal(sql,expectedSql);assert.deepEqual(args,[A]);return {rows:[row] as Row[]};
  }} as CombatV2RewardSqlTransaction,scope,game);
 };
 assert.equal((await productionRead(legacyMarket,CHOICE_LEGACY_MARKET_ACTIVITY_SQL_V2)).busyReason,null);
 assert.equal((await productionRead(legacyMarket,CHOICE_LEGACY_MARKET_ACTIVITY_SQL_V2,{...flags,equipment_transfer:true})).busyReason,'equipment_transfer');
 assert.equal((await productionRead(fullMarket,CHOICE_ACTIVITY_SQL_V2,{...flags,equipment_transfer:true})).busyReason,'equipment_transfer');
 for(const patch of [{escrow_present:true},{equipment_guard_present:true},{disabled_row:false},{hard_disabled_constraints:false},{no_equipment_writers:false},{disabled_row:null}])await assert.rejects(productionRead({...legacyMarket,...patch},null),/choice_market_schema_unverified/);
 let authCalls=0,dbCalls=0,allowed=true,identity=A;
 const config={projectUrl:STAGING_CHOICE_PROJECT_URL,anonKey:'test-key',enabled:()=>allowed,allowlistedAccounts:[A],
  pool:{connect:async()=>{dbCalls++;throw Error('test_db_unavailable');}},
  fetchUser:async(input:RequestInfo|URL,init?:RequestInit)=>{authCalls++;assert.equal(input,STAGING_CHOICE_PROJECT_URL+'/auth/v1/user');assert.deepEqual(init?.headers,{Authorization:'Bearer test-token',apikey:'test-key'});return Response.json({id:identity,user_metadata:{id:A}});}};
 const request=(body:unknown,token=true,method='POST',query='')=>new Request(STAGING_CHOICE_PROJECT_URL+'/functions/v1/choice-loadouts-staging'+query,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer test-token'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 const body={characterId:C,policyVersion:CONSTELLATION_POLICY_VERSION_V2};
 const handler=createStagingChoiceHttpV2(config);
 const prod=createStagingChoiceHttpV2({...config,projectUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'});
 assert.equal((await prod(request(body))).status,404);assert.equal(authCalls,0);
 const noAccounts=createStagingChoiceHttpV2({...config,allowlistedAccounts:[]});
 assert.equal((await noAccounts(request(body))).status,404);assert.equal(authCalls,0);
 allowed=false;assert.equal((await handler(request(body))).status,404);allowed=true;
 assert.equal((await handler(request(body,false))).status,401);assert.equal((await handler(request(body,true,'GET'))).status,405);assert.equal((await handler(request(body,true,'POST','?accountId='+A))).status,400);
 assert.equal(authCalls,0);
 identity=B;assert.equal((await handler(request(body))).status,404);assert.equal(dbCalls,0);
 identity=A;
 assert.equal((await handler(request({...body,accountId:B}))).status,400);
 assert.equal((await handler(request({...body,requestId:'activate',request:{action:'activate',slot:0,expectedRevision:1}}))).status,409);
 assert.equal((await handler(request({...body,large:'x'.repeat(17000)}))).status,413);
 assert.equal((await handler(request({...body,policyVersion:'old'}))).status,409);
 assert.equal(dbCalls,0);
 const unavailable=await handler(request(body));assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).definitive,false);assert.equal(dbCalls,1);
 assert.equal(unavailable.headers.get('Cache-Control'),'no-store');
 const stageRef='iqfmmpvwanvvmxcftfxw',prodRef='nyjwigipamnvpdvpauuv';
 for(const ref of [stageRef,prodRef]){
  assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres:pw@db.'+ref+'.supabase.co:5432/postgres',ref),true);
  assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres.'+ref+':pw@aws-0-eu.pooler.supabase.com:6543/postgres',ref),true);
  assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres:pw@db.'+ref+'.supabase.co.evil.example/postgres',ref),false);
  assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres:pw@db.'+ref+'.supabase.co/another',ref),false);
 }
 assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres.'+stageRef+':pw@aws-0-eu.pooler.supabase.com/postgres',prodRef),false);
 assert.equal(choiceDatabaseMatchesProjectV2('postgresql://postgres:pw@db.'+stageRef+'.supabase.co/postgres',prodRef),false);
 let prodAuth=0,prodDb=0,prodEnabled=false,prodIdentity=A;
 const prodConfig={...config,projectUrl:PRODUCTION_CHOICE_PROJECT_URL,enabled:()=>prodEnabled,
  pool:{connect:async()=>{prodDb++;throw Error('test_db_unavailable');}},
  fetchUser:async(input:RequestInfo|URL)=>{prodAuth++;assert.equal(input,PRODUCTION_CHOICE_PROJECT_URL+'/auth/v1/user');return Response.json({id:prodIdentity,user_metadata:{id:A}});}};
 const prodHandler=createProductionChoiceHttpV2(prodConfig);
 const prodRequest=(payload:unknown,token=true)=>new Request(PRODUCTION_CHOICE_PROJECT_URL+'/functions/v1/choice-loadouts',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer test-token'}:{})},body:JSON.stringify(payload)});
 assert.equal((await prodHandler(prodRequest(body))).status,404);assert.equal(prodAuth,0);
 prodEnabled=true;
 assert.equal((await createProductionChoiceHttpV2({...prodConfig,projectUrl:STAGING_CHOICE_PROJECT_URL})(prodRequest(body))).status,404);
 assert.equal((await createProductionChoiceHttpV2({...prodConfig,allowlistedAccounts:[]})(prodRequest(body))).status,404);
 assert.equal((await prodHandler(prodRequest(body,false))).status,401);assert.equal(prodAuth,0);
 prodIdentity=B;assert.equal((await prodHandler(prodRequest(body))).status,404);assert.equal(prodDb,0);
 prodIdentity=A;
 for(const action of ['activate','gear','extras'])assert.equal((await prodHandler(prodRequest({...body,requestId:action,request:{action,slot:0,expectedRevision:1}}))).status,409);
 assert.equal((await prodHandler(prodRequest({...body,accountId:B}))).status,400);
 assert.equal((await prodHandler(prodRequest({...body,policyVersion:'old'}))).status,409);assert.equal(prodDb,0);
 const prodUnavailable=await prodHandler(prodRequest(body));assert.equal(prodUnavailable.status,503);assert.equal((await prodUnavailable.json()).definitive,false);assert.equal(prodDb,1);
 console.log('PASS: exact environment and database isolation, independent production pilot gate, explicit allowlist, verified identity, bounded request, blocked equipment/activation and conservative failures');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
