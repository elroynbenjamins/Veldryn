import assert from 'node:assert/strict';
import {createStagingChoiceHttpV2,STAGING_CHOICE_PROJECT_URL} from './choice-loadout-staging-http';
import {readStagingChoiceActivityV2,CHOICE_ACTIVITY_SQL_V2} from './choice-loadout-activity-sql';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',B='00000000-0000-4000-8000-000000000003';
const scope={accountId:A,characterId:C,classId:'WAYFINDER' as const,level:25},game={character_id:C,revision:'9',state:{}};
const flags={dungeon:false,world_boss:false,party_event:false,guild_pve:false,equipment_transfer:false};
async function main(){
 let checked=0;
 const read=(row:unknown)=>readStagingChoiceActivityV2({query:async <Row>(sql:string,args?:readonly unknown[])=>{
  assert.equal(sql,CHOICE_ACTIVITY_SQL_V2);assert.deepEqual(args,[A]);checked++;return {rows:[row] as Row[]};
 }} as CombatV2RewardSqlTransaction,scope,game);
 assert.equal((await read(flags)).busyReason,null);
 for(const key of Object.keys(flags))assert.equal((await read({...flags,[key]:true})).busyReason,key);
 assert.equal(checked,6);await assert.rejects(read({...flags,dungeon:null}),/choice_activity_unavailable/);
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
 console.log('PASS: staging-only URL, explicit allowlist, verified identity, bounded request, disabled equipment/activation, conservative failures and real reservation query contract');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
