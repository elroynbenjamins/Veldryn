/** Private, unmounted durable store. Candidate schema lives outside migrations.
 * Never use sequential PostgREST calls: all reads/writes share one pinned tx.
 * Real busy resolver MUST verify all modes under the same existing lock order. */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import type {CombatV2SqlPool,CombatV2RewardSqlTransaction} from './solo-reward-transactional-store';
import type {ChoiceIdentityV2,ChoiceAllocationRowV2,ChoiceReceiptV2,TrustedChoiceTransactionPortV2} from './choice-allocation-service';
interface CharacterRow{class_id:string;level:number}
interface SavedRow{account_id:string;character_id:string;class_id:string;policy_version:string;revision:string;selected_node_ids:unknown}
interface ReceiptRow{revision:string;fingerprint:string;receipt:ChoiceReceiptV2}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('choice_sql_'+reason);}
function rev(value:string):number{
 if(!/^[0-9]+$/.test(value))fail('revision');
 const n=Number(value);if(!Number.isSafeInteger(n)||n<1)fail('revision');return n;
}
export interface ChoiceSqlDependenciesV2{
 readonly pool:CombatV2SqlPool;
 /** Required canonical busy resolver. Called only after locking character and
  * online state. Must acquire any further authoritative mode locks in the same
  * order as encounter creation; undefined or thrown result denies mutation. */
 readonly resolveBusy:(tx:CombatV2RewardSqlTransaction,scope:Omit<ChoiceIdentityV2,'busy'>)=>Promise<boolean>;
}
export function transactionalChoiceStoreV2(deps:ChoiceSqlDependenciesV2):TrustedChoiceTransactionPortV2{
 if(!deps?.pool||typeof deps.pool.connect!=='function'||typeof deps.resolveBusy!=='function')fail('missing_dependencies');
 return {async transact(accountId,characterId,requestId,decide){
  if(!uuid.test(accountId)||!uuid.test(characterId)||requestId!==null&&(!/^[A-Za-z0-9_:-]{1,128}$/.test(requestId)))fail('scope');
  const tx=await deps.pool.connect();let open=false;
  try{
   await tx.query('BEGIN');open=true;
   // Same order as current combat build CAS: character -> online state -> private row.
   const owner=await tx.query<CharacterRow>('select class_id,level from public.characters where id=$1::uuid and account_id=$2::uuid for update',[characterId,accountId]);
   const c=owner.rows[0];
   if(owner.rows.length!==1||!c||!Object.hasOwn(CLASS_ROLES_V2,c.class_id)||!Number.isSafeInteger(c.level)||c.level<1||c.level>100)fail('ownership_or_character');
   const game=await tx.query('select revision from public.online_game_states where account_id=$1::uuid for update',[accountId]);
   if(game.rows.length!==1)fail('online_state_missing');
   const scope={accountId,characterId,classId:c.class_id as ClassIdV2,combatLevel:c.level};
   const busy=await deps.resolveBusy(tx,scope);if(typeof busy!=='boolean')fail('busy_unverified');
   const identity:ChoiceIdentityV2={...scope,busy};
   const saved=await tx.query<SavedRow>('select account_id::text,character_id::text,class_id,policy_version,revision::text,selected_node_ids from private.combat_v2_choice_allocations_v1 where character_id=$1::uuid for update',[characterId]);
   if(saved.rows.length>1)fail('duplicate_allocation');
   const s=saved.rows[0];let allocation:ChoiceAllocationRowV2|undefined;
   if(s){
    if(s.account_id!==accountId||s.character_id!==characterId||s.class_id!==scope.classId||!Array.isArray(s.selected_node_ids)||!s.selected_node_ids.every(x=>typeof x==='string'))fail('corrupt_allocation');
    allocation={accountId,characterId,classId:scope.classId,policyVersion:s.policy_version,revision:rev(s.revision),selectedNodeIds:s.selected_node_ids};
   }
   let receipt:ChoiceReceiptV2|undefined;
   if(requestId!==null){
    const found=await tx.query<ReceiptRow>('select revision::text,fingerprint,receipt from private.combat_v2_choice_receipts_v1 where character_id=$1::uuid and account_id=$2::uuid and request_id=$3',[characterId,accountId,requestId]);
    if(found.rows.length>1)fail('duplicate_receipt');
    if(found.rows.length){
     const r=found.rows[0],v=r.receipt?.view?.row;
     if(!allocation||!v||r.receipt.requestId!==requestId||r.receipt.fingerprint!==r.fingerprint||v.characterId!==characterId||v.accountId!==accountId||v.revision!==rev(r.revision)||v.revision>allocation.revision)fail('corrupt_receipt');
     receipt=r.receipt;
    }
   }
   const decision=decide({identity,allocation,receipt});
   if(decision.write){
    const w=decision.write,r=decision.receipt,expected=allocation?.revision??0;
    if(!r||requestId===null||receipt||busy||w.accountId!==accountId||w.characterId!==characterId||w.classId!==scope.classId||
     w.revision!==expected+1||r.requestId!==requestId||r.view.row.revision!==w.revision)fail('invalid_write_decision');
    const args=[characterId,accountId,w.classId,w.policyVersion,w.revision,JSON.stringify(w.selectedNodeIds)];
    const write=allocation
     ?await tx.query('update private.combat_v2_choice_allocations_v1 set class_id=$3,policy_version=$4,revision=$5,selected_node_ids=$6::jsonb,updated_at=now() where character_id=$1::uuid and account_id=$2::uuid and revision=$7 returning revision',[...args,expected])
     :await tx.query('insert into private.combat_v2_choice_allocations_v1(character_id,account_id,class_id,policy_version,revision,selected_node_ids) values($1::uuid,$2::uuid,$3,$4,$5,$6::jsonb) on conflict(character_id) do nothing returning revision',args);
    if(write.rows.length!==1)fail('stale_revision');
    const inserted=await tx.query('insert into private.combat_v2_choice_receipts_v1(character_id,account_id,request_id,revision,fingerprint,receipt) values($1::uuid,$2::uuid,$3,$4,$5,$6::jsonb) returning request_id',[characterId,accountId,requestId,w.revision,r.fingerprint,JSON.stringify(r)]);
    if(inserted.rows.length!==1)fail('receipt_write');
   }
   await tx.query('COMMIT');open=false;return decision.result;
  }catch(e){if(open)await tx.query('ROLLBACK');throw e;}finally{tx.release();}
 }};
}
