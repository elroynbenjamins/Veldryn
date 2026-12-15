/** SQL dry-run contract fixture: synthetic pinned client, never a database. */
import assert from 'node:assert/strict';
import type {ChoiceLoadoutSqlDepsV2} from '../choice-loadout-sql-review';
import type {ChoiceLoadoutStateV2,ChoiceLoadoutContextV2} from '../choice-loadout-review';
import {serverBuildCatalogV2} from '../skill-catalog';
import {reviewMasteryMigrationForCharacterDraft} from '../stat-tree-mastery-migration-sql-review';
import {LEGACY_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002';
const cls='IRONWARDEN' as const;
const state:ChoiceLoadoutStateV2={schema:'choice-loadout-review-v1',accountId:A,classId:cls,policyVersion:LEGACY_MASTERY_POLICY,
 builds:{characterId:C,schemaVersion:1,revision:7,selectedSlot:0,presets:[{name:'Combat',savedAtRevision:7,
  selected:{specializationId:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}},null]},
 trees:[[...Array.from({length:6},(_,i)=>cls+':0:t'+(i+1)),cls+':0:k'],null]};
type Mode='ready'|'busy'|'missing'|'wrong_owner'|'bad_revision'|'unverified';
function fixture(mode:Mode){
 const log:string[]=[];let released=0,contextReads=0;
 const deps:Pick<ChoiceLoadoutSqlDepsV2,'pool'|'resolveContext'>={
  pool:{async connect(){return {
   async query<Row>(sql:string,params?:readonly unknown[]){
    log.push(sql);
    let rows:unknown[]=[];
    if(sql.includes('pg_advisory_xact_lock'))assert.deepEqual(params,[A]);
    else if(sql.includes('from public.characters')){
     assert.deepEqual(params,[C,A]);if(mode!=='wrong_owner')rows=[{class_id:cls,level:31}];
    }else if(sql.includes('from public.online_game_states')){
     assert.deepEqual(params,[A]);rows=[{character_id:C,revision:'15',state:{character:{id:C,classId:cls,level:31}}}];
    }else if(sql.includes('from private.combat_v2_choice_loadouts_review_v1')){
     assert.deepEqual(params,[C]);if(mode!=='missing')rows=[{account_id:A,revision:mode==='bad_revision'?'6':'7',state:structuredClone(state)}];
    }else assert.ok(sql==='BEGIN'||sql==='ROLLBACK','unexpected SQL '+sql);
    return {rows:rows as Row[]};
   },release(){released++;}
  };}},
  async resolveContext(_tx,scope,game){
   contextReads++;assert.deepEqual(scope,{accountId:A,characterId:C,classId:cls,level:31});assert.equal(game.revision,'15');
   if(mode==='unverified')throw Error('activity_unverified');
   const context:ChoiceLoadoutContextV2={authenticatedAccountId:A,authenticatedCharacterId:C,policyVersion:LEGACY_MASTERY_POLICY,treeLevel:12,
    allowedSlots:[0],verified:{classId:cls,level:31,ownedInstanceIds:new Set()},catalog:serverBuildCatalogV2({},{}),
    ...(mode==='busy'?{busyReason:'combat' as const}:{})};
   return {context,activityVerified:true};
  }
 };
 return {deps,log,check(){
  assert.equal(released,1);assert.equal(log[0],'BEGIN');assert.equal(log.at(-1),'ROLLBACK');
  assert.equal(log.filter(s=>s==='ROLLBACK').length,1);
  assert.ok(log[1].includes('party-account:'));
  assert.ok(log.every(s=>!/^(insert|update|delete|commit)\b/i.test(s)));
  assert.equal(contextReads,mode==='wrong_owner'?0:1);
 }};
}
async function run(){
 const before=JSON.stringify(state);
 for(const mode of ['ready','busy','missing'] as const){
  const f=fixture(mode),result=await reviewMasteryMigrationForCharacterDraft(f.deps,A,C);
  assert.equal(result.write,false);
  assert.equal(result.status,mode==='ready'?'ready':mode==='busy'?'deferred_busy':'not_persisted');
  if(result.status==='ready'){
   assert.equal(result.refundedPoints,1);assert.equal(result.proposedRevision,8);
   assert.equal(result.slots[0].availableBefore,4);assert.equal(result.slots[0].availableAfter,5);
   assert.equal(result.gameRevision,'15');assert.ok(!('next' in result));
  }
  f.check();
 }
 for(const [mode,pattern] of [['wrong_owner',/ownership/],['bad_revision',/revision/],['unverified',/activity_unverified/]] as const){
  const f=fixture(mode);await assert.rejects(reviewMasteryMigrationForCharacterDraft(f.deps,A,C),pattern);f.check();
 }
 assert.equal(JSON.stringify(state),before);
 console.log('PASS: rollback-only SQL preview, canonical tree level, lock ordering and fail-closed paths');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
