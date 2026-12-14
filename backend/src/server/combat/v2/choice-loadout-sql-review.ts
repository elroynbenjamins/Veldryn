/** Private combined build/tree store. Not mounted. The context resolver
 * must read canonical inventory, slot entitlements and activity under the
 * pinned transaction, and fence all competing writers before launch. */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {assertChoiceLoadoutStateV2,completePersistedChoiceSkillsV2,completePersistedChoiceSlotsV2,planChoiceLoadoutMutationV2,selectedChoiceLoadoutV2,type ChoiceLoadoutContextV2,type ChoiceLoadoutStateV2,type ChoiceLoadoutMutationV2} from './choice-loadout-review';
import type {CombatV2SqlPool,CombatV2RewardSqlTransaction} from './solo-reward-transactional-store';
import {projectChoiceLoadoutsV2} from './choice-loadout-view-review';
export type ChoiceLoadoutScopeV2={accountId:string;characterId:string;classId:ClassIdV2;level:number};
export type LockedChoiceGameV2={character_id:string|null;revision:string;state:unknown};
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
/** Resolve only the requested, owned character from the locked canonical save.
 * A legacy save without a parked roster may still resolve its verified active character. */
export function lockedChoiceCharacterV2(game:{character_id:string|null;state:unknown},characterId:string,classId:ClassIdV2){
 const state=game.state;
 if(!object(state)||!object(state.character)||state.character.id!==game.character_id)return fail('save_scope');
 const parked=state.otherCharacters===undefined?[]:state.otherCharacters;
 if(!Array.isArray(parked)||parked.length>4)return fail('save_scope');
 const roster=[state.character,...parked.map(entry=>{if(!object(entry)||!object(entry.character))return fail('save_scope');return entry.character;})];
 const ids=new Set<string>();
 for(const row of roster){if(!object(row)||typeof row.id!=='string'||!uuid.test(row.id)||ids.has(row.id))return fail('save_scope');ids.add(row.id);}
 const matches=roster.filter(row=>object(row)&&row.id===characterId);
 const selected=matches[0];
 if(matches.length!==1||!object(selected)||selected.classId!==classId)return fail('save_scope');
 return selected;
}
export function lockedChoiceCombatLevelV2(game:{character_id:string|null;state:unknown},characterId:string,classId:ClassIdV2){
 const selected=lockedChoiceCharacterV2(game,characterId,classId);
 const level=object(selected)?selected.level:undefined;
 if(typeof level!=='number'||!Number.isSafeInteger(level)||level<1||level>100)fail('level');
 return level as number;
}
export interface ChoiceLoadoutSqlDepsV2{
 pool:CombatV2SqlPool;
 resolveContext:(tx:CombatV2RewardSqlTransaction,scope:ChoiceLoadoutScopeV2,game:LockedChoiceGameV2)=>Promise<{context:ChoiceLoadoutContextV2;activityVerified:true}>;
 /** Explicit server-owned initialization only; must check previous build/tree
  * records and require approved migration disposition. No implicit empty seed. */
 resolveInitial:(tx:CombatV2RewardSqlTransaction,ctx:ChoiceLoadoutContextV2,game:LockedChoiceGameV2,requestedAction?:ChoiceLoadoutMutationV2['action'])=>Promise<ChoiceLoadoutStateV2>;
}
/** Candidate encounter issuer binding. The actual issuer must write and
 * read back its immutable snapshot on the SAME SQL transaction. */
export type LockedChoiceEncounterV2={
 readonly reservationId:string;readonly accountId:string;readonly characterId:string;
 readonly gameRevision:string;readonly buildRevision:number;
 readonly selected:ReturnType<typeof selectedChoiceLoadoutV2>;
 readonly digest:string;
};
export type ChoiceEncounterWriteProofV2=Pick<LockedChoiceEncounterV2,'reservationId'|'accountId'|'characterId'|'gameRevision'|'buildRevision'|'digest'>;
type EncounterRequest={reservationId:string;actorId:string;persist:(tx:CombatV2RewardSqlTransaction,source:LockedChoiceEncounterV2,game:LockedChoiceGameV2)=>Promise<ChoiceEncounterWriteProofV2>};
type Row={account_id:string;revision:string;state:ChoiceLoadoutStateV2};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail=(code:string):never=>{throw Error('choice_loadout_sql_'+code);};
function revision(raw:string){const n=Number(raw);if(!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(n)||n<1||n>=Number.MAX_SAFE_INTEGER)fail('revision');return n;}
export function transactionalChoiceLoadoutsV2(deps:ChoiceLoadoutSqlDepsV2){
 if(!deps?.pool||typeof deps.resolveContext!=='function'||typeof deps.resolveInitial!=='function')fail('dependencies');
 async function execute(accountId:string,characterId:string,command?:{requestId:string;request:ChoiceLoadoutMutationV2;policyVersion?:string},encounter?:EncounterRequest){
  if(!uuid.test(accountId)||!uuid.test(characterId))fail('scope');
  if(command&&!/^[A-Za-z0-9_:-]{1,128}$/.test(command.requestId))fail('request_id');
  if(encounter&&(command||!/^[A-Za-z0-9_:-]{1,128}$/.test(encounter.reservationId)||!/^[A-Za-z0-9_:-]{1,128}$/.test(encounter.actorId)||typeof encounter.persist!=='function'))fail('encounter_scope');
  encounter=encounter?{...encounter}:undefined;
  // Snapshot before any asynchronous work. Exact canonical fingerprint includes slot and revision.
  const mutation=command?structuredClone(command):undefined;
  const fingerprint=mutation?enemyV2SnapshotDigest(mutation.request):null;
  const tx=await deps.pool.connect();let open=false;
  try{
   await tx.query('BEGIN');open=true;
   // Match the existing authoritative account-save serialization fence before
   // acquiring row locks. This is required for inventory and activity races.
   await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))",[accountId]);
   const owner=await tx.query<{class_id:string;level:number}>('select class_id,level from public.characters where id=$1::uuid and account_id=$2::uuid for update',[characterId,accountId]);
   const c=owner.rows[0];if(owner.rows.length!==1||!c||!Object.hasOwn(CLASS_ROLES_V2,c.class_id)||!Number.isSafeInteger(c.level)||c.level<1||c.level>100)fail('ownership');
   const game=await tx.query<LockedChoiceGameV2>('select character_id::text,revision::text,state from public.online_game_states where account_id=$1::uuid for update',[accountId]);
   if(game.rows.length!==1||!/^\d+$/.test(game.rows[0].revision)||!Number.isSafeInteger(Number(game.rows[0].revision)))fail('online_state');
   const level=lockedChoiceCombatLevelV2(game.rows[0],characterId,c.class_id as ClassIdV2);
   const trusted=await deps.resolveContext(tx,{accountId,characterId,classId:c.class_id as ClassIdV2,level},structuredClone(game.rows[0]));
   const ctx=trusted?.context;
   if(trusted?.activityVerified!==true||!ctx||ctx.authenticatedAccountId!==accountId||ctx.authenticatedCharacterId!==characterId||ctx.verified.classId!==c.class_id||ctx.verified.level!==level)fail('context');
   const saved=await tx.query<Row>('select account_id::text,revision::text,state from private.combat_v2_choice_loadouts_review_v1 where character_id=$1::uuid for update',[characterId]);
   if(saved.rows.length>1)fail('duplicate');
   const stored=saved.rows[0];
   const rawState=stored?stored.state:await deps.resolveInitial(tx,ctx,structuredClone(game.rows[0]),mutation?.request.action);
   assertChoiceLoadoutStateV2(rawState,ctx);
   const state=stored?completePersistedChoiceSlotsV2(completePersistedChoiceSkillsV2(rawState,ctx),ctx):rawState;
   assertChoiceLoadoutStateV2(state,ctx);
   if(mutation?.policyVersion!==undefined&&mutation.policyVersion!==state.policyVersion)fail('policy_version');
   if(stored&&(stored.account_id!==accountId||revision(stored.revision)!==state.builds.revision))fail('corrupt_state');
   let current=state,receiptRevision:number|null=null;
   if(mutation){
    const previous=await tx.query<{revision:string;fingerprint:string}>('select revision::text,fingerprint from private.combat_v2_choice_loadout_receipts_review_v1 where character_id=$1::uuid and account_id=$2::uuid and request_id=$3',[characterId,accountId,mutation.requestId]);
    if(previous.rows.length>1)fail('duplicate_receipt');
    if(previous.rows.length){
     const prior=previous.rows[0];receiptRevision=revision(prior.revision);
     if(!stored||prior.fingerprint!==fingerprint||receiptRevision>state.builds.revision)fail('request_id_conflict');
    }else{
     current=planChoiceLoadoutMutationV2(state,ctx,mutation.request);
     receiptRevision=current.builds.revision;
     if(receiptRevision!==state.builds.revision+1||receiptRevision>=Number.MAX_SAFE_INTEGER)fail('write_revision');
     const args=[characterId,accountId,receiptRevision,JSON.stringify(current)];
     // Keep the database constraint as the final guard. This check reports
     // which part of the serialized state disagrees with the locked row.
     const invariant=await tx.query<{account_ok:boolean;character_ok:boolean;revision_ok:boolean;schema_ok:boolean;trees_ok:boolean}>(
      "select ($4::text::jsonb->>'accountId'=$2::uuid::text) as account_ok,($4::text::jsonb#>>'{builds,characterId}'=$1::uuid::text) as character_ok,($4::text::jsonb#>>'{builds,revision}'=$3::bigint::text) as revision_ok,($4::text::jsonb->>'schema'='choice-loadout-review-v1') as schema_ok,(jsonb_typeof($4::text::jsonb->'trees')='array' and jsonb_array_length(case when jsonb_typeof($4::text::jsonb->'trees')='array' then $4::text::jsonb->'trees' else '[]'::jsonb end)=2) as trees_ok",args);
     const checks=invariant.rows[0];
     if(!checks||Object.entries(checks).some(([,ok])=>ok!==true)){
      console.error('choice_loadout_storage_invariant',checks);
      fail('storage_invariant');
     }
     // postgres.js infers a JSONB parameter from ::jsonb and JSON-encodes the
     // already serialized string a second time. Bind text, then parse once.
     const write=stored?await tx.query('update private.combat_v2_choice_loadouts_review_v1 set revision=$3,state=$4::text::jsonb where character_id=$1::uuid and account_id=$2::uuid and revision=$5 returning revision',[...args,state.builds.revision]):await tx.query('insert into private.combat_v2_choice_loadouts_review_v1(character_id,account_id,revision,state) values($1::uuid,$2::uuid,$3,$4::text::jsonb) on conflict(character_id) do nothing returning revision',args);
     if(write.rows.length!==1)fail('cas');
     const receipt=await tx.query('insert into private.combat_v2_choice_loadout_receipts_review_v1(character_id,account_id,request_id,fingerprint,revision) values($1::uuid,$2::uuid,$3,$4,$5) returning request_id',[characterId,accountId,mutation.requestId,fingerprint,receiptRevision]);
     if(receipt.rows.length!==1)fail('receipt');
    }
   }
   let encounterSource:LockedChoiceEncounterV2|null=null;
   if(encounter){
    if(ctx.busyReason)fail('encounter_busy');
    if(!stored)fail('encounter_build_not_persisted');
    // No client-selected slot. Freeze exactly the currently active preset,
    // tree and effects with the same locked account/game/build revisions.
    const selected=selectedChoiceLoadoutV2(current,ctx,encounter.actorId);
    const payload={reservationId:encounter.reservationId,accountId,characterId,gameRevision:game.rows[0].revision,buildRevision:current.builds.revision,selected};
    const digest=enemyV2SnapshotDigest(payload);
    encounterSource={...payload,digest};
    const proof=await encounter.persist(tx,structuredClone(encounterSource),structuredClone(game.rows[0]));
    if(!proof||proof.reservationId!==payload.reservationId||proof.accountId!==accountId||proof.characterId!==characterId||
     proof.gameRevision!==payload.gameRevision||proof.buildRevision!==payload.buildRevision||proof.digest!==digest)fail('encounter_write_proof');
   }
   const view=projectChoiceLoadoutsV2(current,ctx);
   await tx.query('COMMIT');open=false;
   return {state:structuredClone(current),view,receiptRevision,encounterSource:structuredClone(encounterSource)};
  }catch(e){if(open)try{await tx.query('ROLLBACK');}catch{/* preserve original */}throw e;}finally{tx.release();}
 }
 return {read:(accountId:string,characterId:string)=>execute(accountId,characterId),mutate:(accountId:string,characterId:string,requestId:string,request:ChoiceLoadoutMutationV2,policyVersion?:string)=>execute(accountId,characterId,{requestId,request,policyVersion}),
  freezeSelectedForEncounter:(accountId:string,characterId:string,encounter:EncounterRequest)=>execute(accountId,characterId,undefined,encounter)};
}
