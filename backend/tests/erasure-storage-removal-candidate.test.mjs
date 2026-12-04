import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runStorageRemovalCandidate,createStorageRemovalPostgresStore} from '../supabase/functions/_shared/erasure-storage-removal-candidate.mjs';
async function regression(run,createStore){
 const a='00000000-0000-4000-8000-000000000301',r='00000000-0000-4000-8000-000000000302',t='00000000-0000-4000-8000-000000000303',h='00000000-0000-4000-8000-000000000304',id='00000000-0000-4000-8000-000000000305';
 const lease={accountId:a,requestId:r,token:t,revision:7,step:'resolve_private_dependencies',operationKey:a+':'+r+':resolve_private_dependencies'};
 const object={objectId:id,bucket:'fixture',path:'own/a.png',version:'v1'};
 const assert=(b,m)=>{if(!b)throw Error(m)};
 let checks=0;
 const scenario=async(options={})=>{
  let reserved=false,exists=true,calls=0,reserveCalls=0,drainChecks=0;
  const store={async reserveCommitted(){reserveCalls++;if(options.empty)return {status:'empty'};if(options.reserveThrows)throw Error('lost commit');if(reserved)return {status:'review',reservationId:h};reserved=true;return {status:'reserved',reservationId:h,object};},async verifyDispatch(){return !options.replaced;},async observeMetadataAbsence(){return !exists&&!options.foreignReplacement;}};
  const storage={from(bucket){assert(bucket===object.bucket,'bucket');return {async remove(paths){calls++;assert(paths.length===1&&paths[0]===object.path,'exact path');if(!options.noEffect)exists=false;if(options.providerThrows)throw Error('lost response');return {error:options.noEffect?{}:null};}};}};
  const writerDrain={async assertHeld(){drainChecks++;return !options.noDrain&&!(options.drainLost&&drainChecks>1);}};
  const first=await run({lease,store,storage,writerDrain});const again=await run({lease,store,storage,writerDrain});return {first,again,calls,reserveCalls,store,storage,writerDrain};
 };
 for(const o of [{},{providerThrows:true}]){
  const x=await scenario(o);assert(x.first.status==='metadata_absence_recorded'&&x.again.status==='metadata_absence_recorded'&&x.calls===1,'dispatch or lost acknowledgement');checks++;
 }
 for(const o of [{noDrain:true},{drainLost:true},{reserveThrows:true},{replaced:true},{noEffect:true},{foreignReplacement:true}]){
  const x=await scenario(o);assert(x.first.status==='review_required'&&x.again.status==='review_required'&&x.calls<=1,'fail closed');
  if(o.noDrain||o.drainLost||o.reserveThrows||o.replaced)assert(x.calls===0,'unsafe remove');
  if(o.noDrain)assert(x.reserveCalls===0,'reserve without drain');checks++;
 }
 const x=await scenario({providerThrows:true});
 const recovery=await run({lease:{...lease,token:null,revision:8},store:x.store,storage:x.storage,writerDrain:x.writerDrain,reconcile:true,reservationId:h});
 assert(recovery.status==='metadata_absence_recorded'&&x.calls===1,'reconcile without dispatch');checks++;
 const y=await scenario({empty:true});assert(y.first.status==='manifest_empty'&&y.calls===0,'empty is not proof');checks++;
 const bad=await run({lease:{...lease,operationKey:'wrong'},store:{},storage:{},writerDrain:{assertHeld:async()=>true}});assert(bad.status==='review_required','invalid lease');checks++;
 const queries=[];const store=createStore({autocommitPool:{async query(sql,args){queries.push({sql,args});return {rows:[{reservation:{status:'empty'}}]};}}});
 assert((await store.reserveCommitted(lease)).status==='empty'&&queries[0].args[0]===a&&queries[0].args[3]===t,'parameterized store');checks++;
 return checks;
}
test('Storage removal and interrupted operation regressions',async()=>assert.equal(await regression(runStorageRemovalCandidate,createStorageRemovalPostgresStore),12));
