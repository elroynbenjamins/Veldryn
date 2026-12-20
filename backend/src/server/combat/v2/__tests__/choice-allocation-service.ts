import {strict as assert} from 'node:assert';
import {STAT_TREE_CAPS_V2} from '../stat-tree-constellation.generated';
import {projectConstellationViewV2} from '../stat-tree-constellation-view';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {CHOICE_POLICY_VERSION} from '../choice-progression-engine-authority';
import {compileConstellationV2} from '../stat-tree-constellation-authority';
import {statTreeV2} from '../stat-tree-constellation.generated';
import type {ChoiceAllocationViewV2} from '../choice-allocation-service';
// The allocation API projects a view through the constellation projection.
const projectChoiceTreeV2=(view:ChoiceAllocationViewV2)=>projectConstellationViewV2(view.row,view.combatLevel,view.busy);
const rootsOf=(classId:ClassIdV2)=>statTreeV2(classId).nodes.filter(n=>n.root).map(n=>n.id);
import {readChoiceAllocationV2,mutateChoiceAllocationV2,choiceCombatSourceFromLockedStateV2,
 type ChoiceIdentityV2,type ChoiceAllocationRowV2,type ChoiceReceiptV2,type ChoiceOperationV2,type TrustedChoiceTransactionPortV2} from '../choice-allocation-service';

// In-memory transactional contract test ONLY: no database, live auth or routes.
class Fixture implements TrustedChoiceTransactionPortV2{
 identities=new Map<string,ChoiceIdentityV2>();
 rows=new Map<string,ChoiceAllocationRowV2>();
 receipts=new Map<string,ChoiceReceiptV2>();
 private tails=new Map<string,Promise<void>>();
 async transact<T>(accountId:string,characterId:string,requestId:string|null,decide:Parameters<TrustedChoiceTransactionPortV2['transact']>[3]):Promise<T>{
  const prior=this.tails.get(characterId)??Promise.resolve();
  let release!:()=>void;
  const next=new Promise<void>(resolve=>{release=resolve;});
  this.tails.set(characterId,next);
  await prior;
  try{
   const identity=this.identities.get(characterId);
   if(!identity||identity.accountId!==accountId)throw Error('fixture_ownership');
   const key=JSON.stringify([accountId,characterId,requestId]);
   const decision=decide({identity,allocation:this.rows.get(characterId),receipt:requestId===null?undefined:this.receipts.get(key)});
   if(decision.write){
    if(!decision.receipt||requestId===null||this.receipts.has(key))throw Error('fixture_atomic_contract');
    this.rows.set(characterId,decision.write);this.receipts.set(key,decision.receipt);
   }
   return decision.result as T;
  }finally{release();if(this.tails.get(characterId)===next)this.tails.delete(characterId);}
 }
}
async function main(){
 const store=new Fixture();
 let serial=0;
 const op=(characterId:string,expectedRevision:number,operation:ChoiceOperationV2,requestId='REQ_'+(++serial))=>({characterId,expectedRevision,operation,requestId,policyVersion:CHOICE_POLICY_VERSION});
 for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  const characterId='C_'+classId,identity={accountId:'A',characterId,classId,combatLevel:3,busy:false};
  store.identities.set(characterId,identity);
  const tree=statTreeV2(classId),roots=rootsOf(classId),root=roots[0],other=roots[1];
  const edgeCount=tree.nodes.reduce((n,x)=>n+x.neighbors.length,0)/2;
  const child=tree.byId.get(root)!.neighbors.find(n=>!roots.includes(n))!;
  assert.ok(child);
  const initial=await readChoiceAllocationV2(store,'A',characterId);
  assert.equal(initial.row.revision,0);assert.equal(initial.pointsAvailable,2);assert.equal(store.rows.has(characterId),false);
  assert.equal(roots.length,3);assert.deepEqual(initial.availableNodeIds,[...roots].sort());
  const preview=projectChoiceTreeV2(initial);
  assert.equal(preview.nodes.length,108);assert.equal(preview.version,CHOICE_POLICY_VERSION);
  const caps=STAT_TREE_CAPS_V2;
  assert.ok(preview.nodes.every(n=>n.capAmount===caps[n.stat]&&n.capAmount>=n.amount));assert.equal(preview.edges.length,edgeCount);
  assert.equal(preview.nodes.filter(n=>n.canAllocate).length,3);
  assert.equal(new Set(preview.nodes.map(n=>n.x+':'+n.y)).size,108);
  assert.ok(preview.nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&n.display.label.length>0));
  assert.ok(!JSON.stringify(preview).includes('"accountId"'));
  const rootPreview=preview.nodes.find(n=>n.id===root)!;
  assert.equal(rootPreview.effectiveDelta?.value,rootPreview.display.value);
  assert.equal(choiceCombatSourceFromLockedStateV2('P',{identity}).revision,1);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',op(characterId,0,{kind:'allocate',nodeId:child})),/node_unavailable/);
  const request=op(characterId,0,{kind:'allocate',nodeId:root});
  const first=await mutateChoiceAllocationV2(store,'A',request);
  assert.equal(first.row.revision,1);assert.equal(first.pointsAvailable,1);
  assert.deepEqual(await mutateChoiceAllocationV2(store,'A',request),first);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',{...request,operation:{kind:'allocate',nodeId:other}}),/request_id_conflict/);
  const second=await mutateChoiceAllocationV2(store,'A',op(characterId,1,{kind:'allocate',nodeId:child}));
  assert.equal(second.pointsSpent,2);assert.equal(second.availableNodeIds.length,0);
  assert.deepEqual(second.refundableNodeIds,[child]);
  const full=projectChoiceTreeV2(second);
  assert.equal(full.nodes.filter(n=>n.state==='allocated').length,2);
  assert.equal(full.nodes.find(n=>n.id===root)?.blockReason,'dependent_nodes');
  assert.equal(full.nodes.find(n=>n.id===child)?.canRefund,true);
  assert.equal(full.nodes.find(n=>n.id===child)?.effectiveDelta?.value,-full.nodes.find(n=>n.id===child)!.display.value);
  assert.equal(full.edges.filter(e=>e.active).length,1);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',op(characterId,2,{kind:'refund',nodeId:root})),/refund_disconnect/);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',op(characterId,2,{kind:'allocate',nodeId:other})),/node_unavailable/);
  assert.deepEqual(second.effects,compileConstellationV2(classId,3,[root,child]));
  store.identities.set(characterId,{...identity,busy:true});
  const busy=await readChoiceAllocationV2(store,'A',characterId);
  assert.equal(busy.resetAllowed,false);assert.equal(busy.refundableNodeIds.length,0);
  assert.ok(projectChoiceTreeV2(busy).nodes.every(n=>!n.canAllocate&&!n.canRefund&&n.blockReason==='encounter_active'));
  await assert.rejects(mutateChoiceAllocationV2(store,'A',op(characterId,2,{kind:'reset'})),/encounter_active/);
  store.identities.set(characterId,identity);
  const refund=await mutateChoiceAllocationV2(store,'A',op(characterId,2,{kind:'refund',nodeId:child}));
  assert.equal(refund.pointsAvailable,1);assert.equal(refund.row.revision,3);
  const reset=await mutateChoiceAllocationV2(store,'A',op(characterId,3,{kind:'reset'}));
  assert.equal(reset.pointsAvailable,2);assert.equal(reset.row.revision,4);assert.deepEqual(reset.row.selectedNodeIds,[]);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',op(characterId,4,{kind:'reset'})),/empty_reset/);
  const race=await Promise.allSettled([mutateChoiceAllocationV2(store,'A',op(characterId,4,{kind:'allocate',nodeId:root})),mutateChoiceAllocationV2(store,'A',op(characterId,4,{kind:'allocate',nodeId:other}))]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal(race.filter(r=>r.status==='rejected').length,1);
  const current=await readChoiceAllocationV2(store,'A',characterId);
  assert.equal(current.row.revision,5);assert.equal(current.pointsSpent,1);
  const saved=current.row;
  assert.ok(Object.isFrozen(saved)&&Object.isFrozen(saved.selectedNodeIds));
  const encounter=choiceCombatSourceFromLockedStateV2('P',{identity,allocation:saved});
  assert.equal(encounter.revision,6);assert.deepEqual(encounter.selectedNodeIds,saved.selectedNodeIds);
  store.identities.set(characterId,{...identity,combatLevel:10});
  const leveled=await readChoiceAllocationV2(store,'A',characterId);
  assert.equal(leveled.pointsAvailable,8);assert.equal(leveled.row.revision,5);
  await assert.rejects(readChoiceAllocationV2(store,'B',characterId),/ownership/);
  await assert.rejects(mutateChoiceAllocationV2(store,'A',{...op(characterId,5,{kind:'reset'}),policyVersion:'outdated'}),/request/);
  store.rows.set(characterId,{...saved,policyVersion:'old'});
  await assert.rejects(readChoiceAllocationV2(store,'A',characterId),/migration_required/);
  // The retired lattice is not a second accepted tree: neither its policy
  // version nor one of its node ids can be read back.
  store.rows.set(characterId,{...saved,policyVersion:'choice-progression-review-v7-build-paths'});
  await assert.rejects(readChoiceAllocationV2(store,'A',characterId),/migration_required/);
  store.rows.set(characterId,{...saved,selectedNodeIds:[classId+':physical:1']});
  await assert.rejects(readChoiceAllocationV2(store,'A',characterId),/node_identity/);
  store.identities.set(characterId,{...identity,combatLevel:61});
  await assert.rejects(readChoiceAllocationV2(store,'A',characterId),/identity/);
  store.identities.set(characterId,identity);
  store.rows.set(characterId,saved);
  assert.equal((await readChoiceAllocationV2(store,'A',characterId)).pointsSpent,1);
 }
 const char='C_IRONWARDEN',root=rootsOf('IRONWARDEN')[0];
 store.identities.set('SECOND',{accountId:'A',characterId:'SECOND',classId:'IRONWARDEN',combatLevel:1,busy:false});
 assert.equal((await readChoiceAllocationV2(store,'A','SECOND')).pointsTotal,0);
 await assert.rejects(mutateChoiceAllocationV2(store,'A',op('SECOND',0,{kind:'allocate',nodeId:root})),/node_unavailable/);
 assert.equal((await readChoiceAllocationV2(store,'A',char)).pointsSpent,1);
 console.log('PASS: all nine class allocation transactions, leaf refunds, reset, ownership, combat lock, replay, revision races and level-derived points.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
