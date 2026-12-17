import assert from 'node:assert/strict';
import {ChoiceLoadoutRepositoryV2,statTreeActivityMessageV2} from '../apps/mobile/src/core/choice-loadout-repository-v2.ts';
assert.match(statTreeActivityMessageV2('dungeon'),/dungeon run is still open/);
assert.match(statTreeActivityMessageV2('guild_pve'),/guild encounter/);
assert.match(statTreeActivityMessageV2(undefined),/pending activity/);
assert.doesNotMatch(statTreeActivityMessageV2('dungeon'),/in combat/i);
let saved=null,revision=0,activeSlot=0,selected=[[],[]],calls=[],id=0,fail=true,corrupt=false,disabled=false;
const receipts=new Map();
const view=()=>({characterId:'C',classId:'DAWNKEEPER',version:'V',revision,level:75,busy:false,activeSlot,slots:[0,1].map(slot=>({slot,allowed:true,name:'Build '+slot,skillCount:3,activationAllowed:true,tree:{characterId:'C',classId:'DAWNKEEPER',version:'V',revision,loadoutSlot:corrupt?1-slot:slot,pointsAvailable:74-selected[slot].length,busy:false,nodes:[],edges:[]}}))});
const pending={read:async()=>structuredClone(saved),write:async v=>{saved=structuredClone(v);}};
const disabledReply=()=>({ok:false,error:'feature_disabled',definitive:false});
const transport={read:async()=>disabled?disabledReply():({ok:true,view:view(),receiptRevision:null}),send:async cmd=>{
 if(disabled)return disabledReply();
 calls.push(structuredClone(cmd));let receipt=receipts.get(cmd.requestId);
 if(receipt===undefined){assert.equal(cmd.request.expectedRevision,revision);const r=cmd.request;if(r.action==='activate')activeSlot=r.slot;else selected[r.slot].push(r.operation.nodeId);receipt=++revision;receipts.set(cmd.requestId,receipt);}
 if(fail){fail=false;throw Error('response lost after commit');}
 return {ok:true,view:view(),receiptRevision:receipt};
}};
let gameplayRefreshes=0,refreshFailure=false;const scopes=[];
const make=()=>new ChoiceLoadoutRepositoryV2('A','C','DAWNKEEPER','V',transport,pending,()=>String(++id),async scope=>{assert.equal(saved,null,'receipt clears durable pending before gameplay refresh');scopes.push(scope);gameplayRefreshes++;if(refreshFailure)throw Error('gameplay refresh failed');});
let repo=make();await repo.probeAvailability();await repo.refresh();assert.equal(gameplayRefreshes,0,'reads never trigger gameplay refresh');
await assert.rejects(repo.execute({action:'tree',slot:0,expectedRevision:0,operation:{kind:'allocate',nodeId:'root'}}),/response lost/);
assert.equal(gameplayRefreshes,0,'lost reply is not a confirmed receipt');assert.equal(saved.command.request.slot,0);assert.deepEqual(selected,[['root'],[]]);
repo=make();
await assert.rejects(repo.execute({action:'tree',slot:1,expectedRevision:0,operation:{kind:'allocate',nodeId:'other'}}),/recovered_refresh/);
assert.equal(saved,null);assert.equal(gameplayRefreshes,1,'confirmed recovered receipt refreshes gameplay');assert.equal(calls.length,2);assert.equal(calls[0].requestId,calls[1].requestId);assert.deepEqual(selected,[['root'],[]]);
await repo.refresh();await repo.execute({action:'activate',slot:1,expectedRevision:1});
assert.equal(gameplayRefreshes,2);assert.equal(activeSlot,1);assert.deepEqual(selected,[['root'],[]]);
refreshFailure=true;const confirmed=await repo.execute({action:'tree',slot:1,expectedRevision:2,operation:{kind:'allocate',nodeId:'other'}});refreshFailure=false;
assert.equal(confirmed.revision,3);assert.equal(saved,null);assert.equal(gameplayRefreshes,3,'refresh failure does not invalidate confirmed write');
assert.deepEqual(selected,[['root'],['other']]);
await assert.rejects(repo.execute({action:'activate',slot:0,expectedRevision:2}),/stale_revision/);
corrupt=true;await assert.rejects(repo.refresh(),/tree_scope/);corrupt=false;
saved={accountId:'B',command:calls[0]};await assert.rejects(repo.refresh(),/pending_scope/);assert.equal(saved.accountId,'B');assert.equal(gameplayRefreshes,3,'rejected commands and reads do not refresh gameplay');
// A production freeze must not erase a possibly committed receipt or mutate a new build.
saved=null;repo=make();fail=true;
await assert.rejects(repo.execute({action:'tree',slot:0,expectedRevision:3,operation:{kind:'allocate',nodeId:'freeze-root'}}),/response lost/);
const beforeFreeze=structuredClone(saved),beforeCalls=calls.length;
disabled=true;
await assert.rejects(repo.probeAvailability(),/feature_disabled/);
assert.deepEqual(saved,beforeFreeze);assert.equal(calls.length,beforeCalls,'availability never replays');
await assert.rejects(repo.refresh(),/feature_disabled/);
assert.deepEqual(saved,beforeFreeze,'disabled response does not settle a pending receipt');
assert.equal(gameplayRefreshes,3);
disabled=false;await repo.refresh();
assert.equal(saved,null);assert.equal(gameplayRefreshes,4);
assert.equal(calls.at(-1).requestId,beforeFreeze.command.requestId);
assert.deepEqual(selected,[['root','freeze-root'],['other']]);
assert.deepEqual(scopes,[{accountId:'A',characterId:'C',receiptRevision:1,activeTreeChanged:true},{accountId:'A',characterId:'C',receiptRevision:2,activeTreeChanged:false},{accountId:'A',characterId:'C',receiptRevision:3,activeTreeChanged:true},{accountId:'A',characterId:'C',receiptRevision:4,activeTreeChanged:false}],'only active tree mutations trigger a live claim; replay retains exact scope');
console.log('PASS: shared queue, exact slot replay, no automatic new action, independent trees, stale and wrong-scope rejection.');

 // Deferred skill edits are strictly opt-in in the authenticated readback,
 // and must never weaken gear/activation locks or accept another busy reason.
const skillSelection={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
let huntRevision=5,huntWrites=0,huntPending=null,huntReason='combat',deferCapability=true;
const huntView=()=>({characterId:'C',classId:'DAWNKEEPER',version:'V',revision:huntRevision,level:20,busy:true,busyReason:huntReason,...(deferCapability?{deferredSkillEdit:true}:{}),activeSlot:0,skillOptions:{},slots:[0,1].map(slot=>({slot,allowed:true,name:'Build '+slot,skillCount:3,activationAllowed:false,skills:skillSelection,gear:{},tree:{characterId:'C',classId:'DAWNKEEPER',version:'V',revision:huntRevision,loadoutSlot:slot,pointsAvailable:2,busy:false,nodes:[],edges:[]}}))});
const huntRepo=new ChoiceLoadoutRepositoryV2('A','C','DAWNKEEPER','V',{read:async()=>({ok:true,view:huntView(),receiptRevision:null}),send:async cmd=>{assert.equal(cmd.request.action,'skills');huntWrites++;huntRevision++;return {ok:true,view:huntView(),receiptRevision:huntRevision};}},{read:async()=>huntPending,write:async v=>{huntPending=v;}},()=>String(huntWrites+1));
await huntRepo.refresh();
await huntRepo.execute({action:'skills',slot:0,expectedRevision:5,selected:skillSelection});
assert.equal(huntWrites,1);
await assert.rejects(huntRepo.execute({action:'activate',slot:0,expectedRevision:6}),/loadout_client_blocked/);
await assert.rejects(huntRepo.execute({action:'gear',slot:0,expectedRevision:6,selected:{}}),/loadout_client_blocked/);
deferCapability=false;await huntRepo.refresh();
await assert.rejects(huntRepo.execute({action:'skills',slot:0,expectedRevision:6,selected:skillSelection}),/loadout_client_blocked/);
huntReason='dungeon';deferCapability=true;
await assert.rejects(huntRepo.refresh(),/loadout_client_deferred_scope/);
assert.equal(huntWrites,1);
console.log('PASS explicit deferred skill capability, no gear/activation bypass and invalid capability rejection.');
