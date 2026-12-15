/** Pinned transactional mock; no remote or local player database. */
import assert from 'node:assert/strict';
import type {ChoiceLoadoutStateV2,ChoiceLoadoutContextV2} from '../choice-loadout-review';
import {serverBuildCatalogV2} from '../skill-catalog';
import {LEGACY_MASTERY_POLICY,CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
import {writeMasteryMigrationRehearsalDraft,type MasteryMigrationWriterDepsDraft,type MasteryMigrationWriteRequestDraft} from '../stat-tree-mastery-migration-writer-draft';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',cls='IRONWARDEN' as const;
const initial:ChoiceLoadoutStateV2={schema:'choice-loadout-review-v1',accountId:A,classId:cls,policyVersion:LEGACY_MASTERY_POLICY,
 builds:{characterId:C,schemaVersion:1,revision:7,selectedSlot:0,presets:[{name:'Combat',savedAtRevision:7,
 selected:{specializationId:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}},null]},
 trees:[[...Array.from({length:6},(_,i)=>cls+':0:t'+(i+1)),cls+':0:k'],null],extras:[{faith:{},petId:'pet-a',companionId:null},null]};
type Receipt={operation:string;source_request_id:string|null;before_revision:string;after_revision:string;before_state:ChoiceLoadoutStateV2;after_state:ChoiceLoadoutStateV2};
type Failure='cas'|'receipt'|'readback'|'commit';
function fixture(){
 let state:ChoiceLoadoutStateV2|null=structuredClone(initial),receipts=new Map<string,Receipt>(),failure:Failure|undefined;
 let busy=false,fenced=true,connections=0,released=0;
 const log:string[]=[];
 const deps:MasteryMigrationWriterDepsDraft={
  disposableRehearsal:true,
  async verifyRehearsalFence(_tx,_op,a,c){assert.equal(a,A);assert.equal(c,C);return fenced;},
  async resolveContext(_tx,scope,g){
   assert.equal(scope.level,31);assert.equal(g.revision,'15');
   const context:ChoiceLoadoutContextV2={authenticatedAccountId:A,authenticatedCharacterId:C,policyVersion:LEGACY_MASTERY_POLICY,
    treeLevel:12,allowedSlots:[0],verified:{classId:cls,level:31,ownedInstanceIds:new Set()},catalog:serverBuildCatalogV2({},{}),
    ...(busy?{busyReason:'combat' as const}:{})};
   return {context,activityVerified:true};
  },
  pool:{async connect(){
   connections++;let pendingState=structuredClone(state),pendingReceipts=new Map(receipts),open=false;
   return {
    async query<Row>(sql:string,params:readonly unknown[]=[]){
     log.push(sql);
     let rows:unknown[]=[];
     if(sql==='BEGIN')open=true;
     else if(sql==='ROLLBACK'){assert.ok(open);open=false;}
     else if(sql==='COMMIT'){assert.ok(open);if(failure==='commit')throw Error('commit_failed');state=pendingState;receipts=pendingReceipts;open=false;}
     else{
      assert.ok(open);
      if(sql.includes('pg_advisory_xact_lock'))assert.deepEqual(params,[A]);
      else if(sql.includes('from public.characters'))rows=[{class_id:cls,level:31}];
      else if(sql.includes('from public.online_game_states'))rows=[{character_id:C,revision:'15',state:{character:{id:C,classId:cls,level:31}}}];
      else if(sql.startsWith('select account_id::text,revision::text,state from private.combat_v2_choice_loadouts_review_v1')){
       assert.deepEqual(params,[C]);if(pendingState)rows=[{account_id:A,revision:String(pendingState.builds.revision),state:structuredClone(pendingState)}];
      }else if(sql.startsWith('select operation,source_request_id')){
       assert.deepEqual(params.slice(0,2),[C,A]);const found=pendingReceipts.get(String(params[2]));if(found)rows=[structuredClone(found)];
      }else if(sql.startsWith('select state=$3::text::jsonb')){
       assert.deepEqual(params.slice(0,2),[C,A]);
       rows=[{matches:JSON.stringify(pendingState)===params[2]&&pendingState?.builds.revision===params[3]}];
      }else if(sql.startsWith('update private.combat_v2_choice_loadouts_review_v1')){
       assert.deepEqual(params.slice(0,2),[C,A]);
       if(failure!=='cas'&&pendingState?.builds.revision===params[4]&&JSON.stringify(pendingState)===params[5]){
        pendingState=JSON.parse(String(params[3])) as ChoiceLoadoutStateV2;rows=[{revision:String(params[2])}];
       }
      }else if(sql.startsWith('insert into private.stat_tree_mastery_migration_receipts_draft')){
       assert.deepEqual(params.slice(0,2),[C,A]);
       const requestId=String(params[2]);assert.ok(!pendingReceipts.has(requestId));
       if(failure!=='receipt'){
        pendingReceipts.set(requestId,{operation:String(params[3]),source_request_id:params[4] as string|null,
         before_revision:String(params[5]),after_revision:String(params[6]),before_state:JSON.parse(String(params[7])),after_state:JSON.parse(String(params[8]))});
        rows=[{request_id:requestId}];
       }
      }else if(sql.startsWith('select (b.revision=r.after_revision')){
       const rec=pendingReceipts.get(String(params[2]));
       rows=[{matches:failure!=='readback'&&!!rec&&JSON.stringify(pendingState)===JSON.stringify(rec.after_state)&&JSON.stringify(rec.before_state)===params[3]&&JSON.stringify(rec.after_state)===params[4]}];
      }else throw Error('unexpected_sql:'+sql);
     }
     return {rows:rows as Row[]};
    },release(){assert.equal(open,false);released++;}
   };
  }}
 };
 return {deps,log,get state(){return structuredClone(state);},get receipts(){return new Map(receipts);},get connections(){return connections;},
  assertReleased(){assert.equal(released,connections);},setBusy(v:boolean){busy=v;},setFence(v:boolean){fenced=v;},
  setFailure(v:Failure){failure=v;},replace(next:ChoiceLoadoutStateV2|null){state=structuredClone(next);}};
}
const migrate:MasteryMigrationWriteRequestDraft={operation:'migrate',requestId:'migration-1',expectedRevision:7};
const rollback:MasteryMigrationWriteRequestDraft={operation:'rollback',requestId:'rollback-1',sourceRequestId:'migration-1',expectedRevision:8};
const run=(f:ReturnType<typeof fixture>,req:MasteryMigrationWriteRequestDraft)=>writeMasteryMigrationRehearsalDraft(f.deps,A,C,req);
async function main(){
 const f=fixture();
 assert.deepEqual(await run(f,migrate),{status:'applied',operation:'migrate',revision:8,receiptRevision:8,write:true});
 assert.equal(f.state?.policyVersion,CANDIDATE_MASTERY_POLICY);assert.equal(f.state?.trees[0]?.length,6);
 assert.deepEqual(f.state?.builds.presets,initial.builds.presets);assert.deepEqual(f.state?.extras,initial.extras);
 assert.equal(f.receipts.size,1);
 assert.equal((await run(f,migrate)).status,'replayed');assert.equal(f.receipts.size,1);
 await assert.rejects(run(f,{...migrate,expectedRevision:8}),/request_id_conflict/);
 assert.equal((await run(f,{operation:'migrate',requestId:'different',expectedRevision:8})).status,'already_current');
 assert.deepEqual(await run(f,rollback),{status:'applied',operation:'rollback',revision:9,receiptRevision:9,write:true});
 assert.deepEqual(f.state,{...initial,builds:{...initial.builds,revision:9}});
 assert.equal(f.receipts.size,2);
 assert.deepEqual(await run(f,migrate),{status:'replayed',operation:'migrate',revision:9,receiptRevision:8,write:false});
 assert.equal((await run(f,rollback)).status,'replayed');
 f.assertReleased();
 const edited=fixture();await run(edited,migrate);const s=edited.state!;
 edited.replace({...s,builds:{...s.builds,revision:9}});
 await assert.rejects(run(edited,{...rollback,expectedRevision:9}),/rollback_changed_since_migration/);
 edited.replace({...s,trees:[[],null]});
 await assert.rejects(run(edited,rollback),/rollback_changed_since_migration/);
 assert.equal(edited.receipts.size,1);edited.assertReleased();
 const blocked=fixture();blocked.setBusy(true);assert.equal((await run(blocked,migrate)).status,'deferred_busy');
 blocked.setBusy(false);blocked.setFence(false);await assert.rejects(run(blocked,migrate),/fence_unverified/);
 assert.deepEqual(blocked.state,initial);assert.equal(blocked.receipts.size,0);blocked.assertReleased();
 for(const failure of ['cas','receipt','readback','commit'] as const){
  const g=fixture();g.setFailure(failure);
  await assert.rejects(run(g,migrate));assert.deepEqual(g.state,initial);assert.equal(g.receipts.size,0);
  assert.equal(g.log.at(-1),'ROLLBACK');g.assertReleased();
 }
 const missing=fixture();missing.replace(null);assert.equal((await run(missing,migrate)).status,'not_persisted');missing.assertReleased();
 const wrong=fixture();await assert.rejects(run(wrong,{...migrate,expectedRevision:6}),/stale_revision/);
 const gated=fixture();await assert.rejects(writeMasteryMigrationRehearsalDraft({...gated.deps,disposableRehearsal:false as true},A,C,migrate),/rehearsal_only/);
 assert.equal(gated.connections,0);
 console.log('PASS: atomic mastery migration and rollback, idempotency, exact-state CAS and failure rollback');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
