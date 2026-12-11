import assert from 'node:assert/strict';
import {ChoiceLoadoutRepositoryV2} from '../apps/mobile/src/core/choice-loadout-repository-v2.ts';
let saved=null,revision=0,activeSlot=0,selected=[[],[]],calls=[],id=0,fail=true,corrupt=false;
const receipts=new Map();
const view=()=>({characterId:'C',classId:'DAWNKEEPER',version:'V',revision,level:75,busy:false,activeSlot,slots:[0,1].map(slot=>({slot,allowed:true,name:'Build '+slot,skillCount:3,activationAllowed:true,tree:{characterId:'C',classId:'DAWNKEEPER',version:'V',revision,loadoutSlot:corrupt?1-slot:slot,pointsAvailable:74-selected[slot].length,busy:false,nodes:[],edges:[]}}))});
const pending={read:async()=>structuredClone(saved),write:async v=>{saved=structuredClone(v);}};
const transport={read:async()=>({ok:true,view:view(),receiptRevision:null}),send:async cmd=>{
 calls.push(structuredClone(cmd));let receipt=receipts.get(cmd.requestId);
 if(receipt===undefined){assert.equal(cmd.request.expectedRevision,revision);const r=cmd.request;if(r.action==='activate')activeSlot=r.slot;else selected[r.slot].push(r.operation.nodeId);receipt=++revision;receipts.set(cmd.requestId,receipt);}
 if(fail){fail=false;throw Error('response lost after commit');}
 return {ok:true,view:view(),receiptRevision:receipt};
}};
let gameplayRefreshes=0,refreshFailure=false;
const make=()=>new ChoiceLoadoutRepositoryV2('A','C','DAWNKEEPER','V',transport,pending,()=>String(++id),async()=>{assert.equal(saved,null,'receipt clears durable pending before gameplay refresh');gameplayRefreshes++;if(refreshFailure)throw Error('gameplay refresh failed');});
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
console.log('PASS: shared queue, exact slot replay, no automatic new action, independent trees, stale and wrong-scope rejection.');

let creationPending=null,creationRevision=0,createdName=null,creationCalls=0;
const skillDraft={specializationId:null,capstoneId:null,activeSkills:[{skillId:'skill',variantId:'variant'}],talentRanks:{},signaturePassiveIds:[]};
const creationView=()=>({...view(),revision:creationRevision,activeSlot:null,skillOptions:{},gearOptions:[],slots:[0,1].map(slot=>({slot,allowed:true,name:slot===0?createdName:null,skillCount:0,activationAllowed:false,tree:slot===0&&createdName?{...view().slots[0].tree,revision:creationRevision,loadoutSlot:0}:null}))});
const creator=new ChoiceLoadoutRepositoryV2('A','C','DAWNKEEPER','V',{read:async()=>({ok:true,view:creationView(),receiptRevision:null}),send:async cmd=>{creationCalls++;assert.equal(cmd.request.skills.activeSkills[0].variantId,'variant');createdName=cmd.request.name;creationRevision++;return {ok:true,view:creationView(),receiptRevision:creationRevision};}},{read:async()=>creationPending,write:async v=>{creationPending=structuredClone(v);}},()=>String(++id));
await creator.refresh();
const creation=creator.execute({action:'create',slot:0,expectedRevision:0,name:'Solo',skills:skillDraft,gear:{}});
skillDraft.activeSkills[0].variantId='edited-after-queue';
await creation;
assert.equal(creationPending,null);assert.equal(createdName,'Solo');
await assert.rejects(creator.execute({action:'create',slot:0,expectedRevision:1,name:'Overwrite',skills:skillDraft,gear:{}}),/blocked/);
assert.equal(creationCalls,1);
console.log('PASS: explicit empty slot creation snapshots draft and cannot overwrite occupied slot.');
