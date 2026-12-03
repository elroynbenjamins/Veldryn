/** QA-only sink for an already authorized combat material grant. The
 * global combat source marker and save revision commit on the same connection.
 * No live rewards, rates, new loot rolls or standalone issuer.
 */
import type {StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import {isCoreCombatMaterial} from './equipment-crafting-v2-core-combat-materials';
import {lockSaveTrainingOwner,readSaveTrainingSnapshot,queueAccess,assertNoSaveAssembly,credit,write} from './equipment-crafting-v2-training-save-sql';
export const SAVE_COMBAT_MATERIALS_RELEASED=false as const;
type Scope={accountId:string;characterId:string;encounterId:string};
type Grant={kind:'material';resourceId:string;amount:number;grantSourceId:string};
type Global={grant_source_id:string;account_id:string;character_id:string;kind:string;resource_id:string;amount:string};
type Saved={account_id:string;character_id:string;encounter_id:string;material_id:string;quantity:string};
const fail=(s:string):never=>{throw Error('eq2_save_combat_material_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
export async function applySaveCombatMaterialGrantQA(sql:StarterSqlTransaction,scope:Scope,grant:Grant){
 if(!id(scope.accountId)||!id(scope.characterId)||!id(scope.encounterId)||grant.kind!=='material'||!isCoreCombatMaterial(grant.resourceId)||!Number.isSafeInteger(grant.amount)||grant.amount<1||typeof grant.grantSourceId!=='string')return fail('invalid_grant');
 const prefix='combat-v2:solo:'+scope.encounterId+':';
 if(!grant.grantSourceId.startsWith(prefix)||!/^(?:[0-9]|[12][0-9]|3[01])$/.test(grant.grantSourceId.slice(prefix.length)))return fail('invalid_source');
 await lockSaveTrainingOwner(sql,scope);
 const params=[grant.grantSourceId,scope.accountId,scope.characterId,grant.kind,grant.resourceId,String(grant.amount)];
 const columns='grant_source_id,account_id::text,character_id::text,kind,resource_id,amount::text';
 const added=await sql.query<Global>('insert into private.combat_v2_reward_qa_sources_v1(grant_source_id,account_id,character_id,kind,resource_id,amount) values($1,$2::uuid,$3::uuid,$4,$5,$6::bigint) on conflict(grant_source_id) do nothing returning '+columns,params);
 const existing=added.rows.length?added:await sql.query<Global>('select '+columns+' from private.combat_v2_reward_qa_sources_v1 where grant_source_id=$1',[grant.grantSourceId]);
 const g=existing.rows[0];
 if(existing.rows.length!==1||!g||g.grant_source_id!==grant.grantSourceId||g.account_id!==scope.accountId||g.character_id!==scope.characterId||g.kind!==grant.kind||g.resource_id!==grant.resourceId||g.amount!==String(grant.amount))return fail('grant_provenance_mismatch');
 const old=(await sql.query<Saved>('select account_id,character_id,encounter_id,material_id,quantity::text from eq2_save_qa.combat_material_sources where grant_source_id=$1',[grant.grantSourceId])).rows;
 const starter=(await sql.query('select 1 from eq2_starter_qa.core_combat_material_sources where grant_source_id=$1',[grant.grantSourceId])).rows;
 if(starter.length||old.length!==(added.rows.length===0?1:0))return fail('material_route_conflict');
 if(old.length){
  const r=old[0];
  if(r.account_id!==scope.accountId||r.character_id!==scope.characterId||r.encounter_id!==scope.encounterId||r.material_id!==grant.resourceId||r.quantity!==String(grant.amount))return fail('grant_provenance_mismatch');
  return {...grant};
 }
 const v=await readSaveTrainingSnapshot(sql,scope);
 // Fixture can only settle after legacy work is drained; no production
 // combat completion is mounted. Preserve all active/queued reservations.
 await queueAccess(sql,scope,false);await assertNoSaveAssembly(sql,scope);
 if((await sql.query("select 1 from eq2_save_qa.jobs where character_id=$1 and terminal is null union all select 1 from eq2_save_qa.gather_runs where character_id=$1 and status='active'",[scope.characterId])).rows.length)return fail('active_activity');
 if((await sql.query('select 1 from eq2_save_qa.assembly_materials where id=$1',[grant.resourceId])).rows.length!==1)return fail('unregistered_material');
 const state=JSON.parse(JSON.stringify(v.state)) as Record<string,unknown>;
 credit(state,'inventory',grant.resourceId,grant.amount);
 const revision=await write(sql,scope,v,state,v.gold,v.smithingXp,v.tailoringXp,v.overallXp);
 const recorded=await sql.query('insert into eq2_save_qa.combat_material_sources(grant_source_id,account_id,character_id,encounter_id,material_id,quantity,save_revision) values($1,$2,$3,$4,$5,$6,$7) returning grant_source_id',[grant.grantSourceId,scope.accountId,scope.characterId,scope.encounterId,grant.resourceId,grant.amount,revision]);
 if(recorded.rows.length!==1)return fail('receipt_write');
 return {...grant};
}
