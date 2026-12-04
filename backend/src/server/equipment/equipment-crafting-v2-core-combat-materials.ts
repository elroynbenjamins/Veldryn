/** Disabled transaction-local sink for an ALREADY AUTHORIZED combat grant.
 * No enemy selection, new loot roll, rate override or production inventory.
 * Caller must be the trusted combat settlement writer on its pinned SQL connection.
 */
import type {StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
import {lockOwner} from './equipment-crafting-v2-training-sql';
export const CORE_COMBAT_MATERIALS_RELEASED=false as const;
// Exact outstanding combat-derived launch inputs. Starter pelt and Sunscar
// hide stay with their existing pilot; never grant those through both paths.
export const CORE_COMBAT_MATERIAL_IDS=Object.freeze([
 'WISP_DUST','WOLF_PELT','IRONWOOD_FANG','ASTRAL_SCRIPT','SCORPION_VENOM',
 'EQ2_SUNSCAR_SCALE','EQ2_ASH_FEATHER','EQ2_MIRAGE_ESSENCE','EQ2_GLASSBOUND_PLATE',
 'EQ2_SNOWHORN_FUR','EQ2_FROSTCLOTH','EQ2_RIMEWOLF_HIDE','EQ2_NEEDLEFANG_PELT','EQ2_RIME_ESSENCE',
 'EQ2_RIME_FANG','EQ2_FROSTBOUND_INSIGNIA','EQ2_SNOWHORN_HORN','EQ2_RIMECAP_HEART',
] as const);
export type CoreCombatMaterialId=typeof CORE_COMBAT_MATERIAL_IDS[number];
export function isCoreCombatMaterial(id:string):id is CoreCombatMaterialId{return CORE_COMBAT_MATERIAL_IDS.some(x=>x===id);}
type Scope={accountId:string;characterId:string;encounterId:string};
type Grant={kind:'material';resourceId:string;amount:number;grantSourceId:string};
type Row={account_id:string;character_id:string;encounter_id:string;material_id:string;quantity:string};
const fail=(s:string):never=>{throw Error('eq2_core_combat_material_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
export async function applyCoreCombatMaterialGrantQA(sql:StarterSqlTransaction,scope:Scope,grant:Grant,now:number){
 if(!id(scope.encounterId)||grant.kind!=='material'||!isCoreCombatMaterial(grant.resourceId)||!Number.isSafeInteger(grant.amount)||grant.amount<1)fail('invalid_grant');
 const prefix='combat-v2:solo:'+scope.encounterId+':';
 const index=grant.grantSourceId.slice(prefix.length);
 if(!grant.grantSourceId.startsWith(prefix)||!/^(?:[0-9]|[12][0-9]|3[01])$/.test(index))fail('invalid_source');
 await lockOwner(sql,scope,now);
 const registered=await sql.query('select 1 from eq2_starter_qa.materials where id=$1',[grant.resourceId]);
 if(registered.rows.length!==1)fail('unregistered_material');
 const proof={grantSourceId:grant.grantSourceId,kind:grant.kind,resourceId:grant.resourceId,amount:grant.amount};
 const check=(r:Row|undefined)=>{
  if(!r||r.account_id!==scope.accountId||r.character_id!==scope.characterId||r.encounter_id!==scope.encounterId||r.material_id!==grant.resourceId||r.quantity!==String(grant.amount))fail('source_collision');
 };
 const added=(await sql.query<Row>('insert into eq2_starter_qa.core_combat_material_sources(grant_source_id,account_id,character_id,encounter_id,material_id,quantity) values($1,$2,$3,$4,$5,$6::bigint) on conflict(grant_source_id) do nothing returning account_id,character_id,encounter_id,material_id,quantity::text',[grant.grantSourceId,scope.accountId,scope.characterId,scope.encounterId,grant.resourceId,grant.amount])).rows;
 if(added.length===0){
  const old=await sql.query<Row>('select account_id,character_id,encounter_id,material_id,quantity::text from eq2_starter_qa.core_combat_material_sources where grant_source_id=$1',[grant.grantSourceId]);
  if(old.rows.length!==1)fail('missing_source');
  check(old.rows[0]);return proof;
 }
 if(added.length!==1)fail('duplicate_source');
 check(added[0]);
 const credit=await sql.query('insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id',[scope.characterId,grant.resourceId,grant.amount]);
 if(credit.rows.length!==1)fail('balance_overflow');
 return proof;
}
