import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runAuthErasureStage,createAuthErasurePostgresStore} from '../supabase/functions/_shared/auth-erasure-dispatch-candidate.mjs';
async function regression(run,createStore){
 const a='00000000-0000-4000-8000-000000000001',r='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003',h='00000000-0000-4000-8000-000000000004';
 const lease={accountId:a,requestId:r,token:t,revision:7,step:'delete_auth',operationKey:a+':'+r+':delete_auth'};
 const assert=(x,m)=>{if(!x)throw Error(m)};
 let checks=0;
 const scenario=async(options={})=>{
  let calls=0,records=0,reserved=false,present=true;
  const marker={accountId:a,requestId:r,handoffId:h};
  const store={
   async reserveCommitted(){if(options.reserveThrows)throw Error('lost commit');const first=!reserved;reserved=true;return {...marker,reserved:first};},
   async readCommittedHandoff(){return reserved?{...marker,reserved:false}:null;},
   async verifyDispatchAuthority(){return !options.denyAuthority;},
   async observe(){return {...marker,authAbsent:!present,sessionsAbsent:!options.sessionRemains,serialGateAbsent:true,...(options.wrongMarker?{handoffId:t}:{})};},
   async recordVerified(l,id,d){records++;if(options.recordThrows)throw Error('lost db ack');assert(d===(l.token===null?'verified_effect':'verified'),'decision');return true;}
  };
  const admin={async deleteUser(id,soft){calls++;assert(id===a&&soft===false,'hard delete scope');if(!options.noEffect)present=false;if(options.providerThrows)throw Error('lost http ack');return options.noEffect?{error:{message:'failure'}}:{data:{user:{id}}};}};
  const first=await run({lease,store,admin});const second=await run({lease,store,admin});
  return {first,second,calls,records,store,admin};
 };
 for(const opts of [{},{providerThrows:true}]){
  const x=await scenario(opts);assert(x.first.status==='auth_absence_recorded'&&x.calls===1,'success/lost ack');checks++;
 }
 for(const opts of [{noEffect:true},{reserveThrows:true},{denyAuthority:true},{sessionRemains:true},{wrongMarker:true},{recordThrows:true}]){
  const x=await scenario(opts);assert(x.first.status==='review_required'&&x.second.status==='review_required'&&x.calls<=1,'fail closed');checks++;
 }
 const x=await scenario({providerThrows:true,recordThrows:true});
 x.store.recordVerified=async(l,id,d)=>d==='verified_effect';
 const recon=await run({lease:{...lease,token:null,revision:8},store:x.store,admin:x.admin,reconcile:true});
 assert(recon.status==='auth_absence_recorded'&&x.calls===1,'reconcile without dispatch');checks++;
 const bad=await run({lease:{...lease,operationKey:'wrong'},store:{},admin:{}});assert(bad.status==='review_required','invalid lease');checks++;
 const queries=[];
 const store=createStore({autocommitPool:{async query(sql,args){queries.push({sql,args});return {rows:[{reservation:{reserved:true,handoffId:h}}]};}},newEvidenceId:()=>t});
 const res=await store.reserveCommitted(lease);assert(res.accountId===a&&res.requestId===r&&res.handoffId===h&&queries[0].args[0]===a&&queries[0].args[3]===t,'parameterized store');checks++;
 return checks;
}
test('Auth erasure dispatch and reconciliation regressions',async()=>assert.equal(await regression(runAuthErasureStage,createAuthErasurePostgresStore),11));

async function hardeningRegression(run,createStore){
 const a='00000000-0000-4000-8000-000000000001',r='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003',h='00000000-0000-4000-8000-000000000004';
 const lease={accountId:a,requestId:r,token:t,revision:7,step:'delete_auth',operationKey:a+':'+r+':delete_auth'};
 const check=(x,m)=>{if(!x)throw Error(m)};
 let checks=0;
 for(const invalid of ['-'.repeat(36),'0'.repeat(36),h+'0',null]){
  let dispatched=0,observed=0;
  const result=await run({lease,store:{reserveCommitted:async()=>({accountId:a,requestId:r,handoffId:invalid,reserved:true}),verifyDispatchAuthority:async()=>true,observe:async()=>{observed++;}},admin:{deleteUser:async()=>{dispatched++;}}});
  check(result.status==='review_required'&&dispatched===0&&observed===0,'malformed handoff blocks dispatch');checks++;
 }
 for(const reservation of [{reserved:true,handoffId:h,accountId:r},{reserved:true,handoffId:'-'.repeat(36)},{reserved:'true',handoffId:h},[h,true],null]){
  const store=createStore({autocommitPool:{query:async()=>({rows:[{reservation}]})},newEvidenceId:()=>t});
  check(await store.reserveCommitted(lease)===null,'reject unexpected reservation');checks++;
 }
 for(const [row,expected] of [[{recorded:null},true],[{recorded:''},true],[{},false],[{recorded:false},false],[{recorded:1},false],[null,false]]){
  const store=createStore({autocommitPool:{query:async()=>({rows:row===null?[]:[row]})},newEvidenceId:()=>t});
  check(await store.recordVerified(lease,h,'verified')===expected,'exact void acknowledgement');checks++;
 }
 let queries=0;
 const store=createStore({autocommitPool:{query:async()=>{queries++;return {rows:[{recorded:null}]};}},newEvidenceId:()=>'-'.repeat(36)});
 let rejected=false;try{await store.recordVerified(lease,h,'verified');}catch{rejected=true;}
 check(rejected&&queries===0,'invalid evidence ID before SQL');checks++;
 return checks;
}
test('Auth erasure strict reservation, UUID and committed acknowledgement checks',async()=>assert.equal(await hardeningRegression(runAuthErasureStage,createAuthErasurePostgresStore),16));
