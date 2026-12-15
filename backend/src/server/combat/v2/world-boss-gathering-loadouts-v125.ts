/** Hidden V125: dedicated gathering loadouts reference immutable earned copies.
 * Combat equipment stays untouched. This is an opt-in review runtime, not an
 * ordinary inventory/Forge item or a production gathering reward writer. */
import type {WorldBossPgV110} from './world-boss-store-pg-v110';
import type {WorldBossSqlV110} from './world-boss-roster-live-v110';
import type {WorldBossAccountRowV109} from './world-boss-service-v109';
import {gatheringEntitlementV124,type WorldBossGatheringEntitlementV124} from './world-boss-gathering-entitlement-v124';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {WORLD_BOSS_GATHERING_SLOTS,type GatheringGearSlotV64,type WorldBossGatheringSkillV64} from '../world-boss-gathering-loot-v64';
const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const skills:readonly WorldBossGatheringSkillV64[]=['woodcutting','mining','fishing'];
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
type Scope={accountId:string;characterId:string;skill:WorldBossGatheringSkillV64};
export type GatheringEquipCommandV125=Scope&{requestId:string;slot:GatheringGearSlotV64;instanceId:string|null};
export type GatheringMoveReceiptV125={requestId:string;characterId:string;skill:WorldBossGatheringSkillV64;slot:GatheringGearSlotV64;instanceId:string|null;previousInstanceId:string|null};
export type GatheringActivityFenceV125=(input:{sql:WorldBossSqlV110;accountId:string;characterId:string})=>Promise<boolean>;
type EquippedRow={instance_id:string;slot:GatheringGearSlotV64;doc:unknown;event_id:string;source_key:string;account_doc:unknown};
const check=(s:Scope)=>{if(!UUID.test(s.accountId)||!UUID.test(s.characterId)||!skills.includes(s.skill))return fail('invalid_gathering_scope');};
async function accountLock(sql:WorldBossSqlV110,accountId:string){
 await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
}
async function assertOwned(sql:WorldBossSqlV110,s:Scope){
 const r=await sql.query<{id:string}>('select id::text from public.characters where id=$1::uuid and account_id=$2::uuid',[s.characterId,s.accountId]);
 if(r.rows.length!==1)return fail('character_not_owned');
}
export function verifyGatheringEntitlementReadbackV125(row:{doc:unknown;event_id:string;source_key:string;account_doc:unknown},accountId:string){
 const item=decode<WorldBossGatheringEntitlementV124>(row.doc),account=decode<WorldBossAccountRowV109>(row.account_doc);
 const receipt=account?.chestReceipts?.find(c=>c.sourceKey===row.source_key);
 if(!receipt||!account.account.chests.some(c=>c.sourceKey===row.source_key&&c.opened)||
  account.account.accountId!==accountId||account.account.eventId!==row.event_id)return fail('invalid_gathering_origin');
 const expected=gatheringEntitlementV124({eventId:row.event_id,accountId,receipt});
 if(enemyV2SnapshotDigest(item)!==enemyV2SnapshotDigest(expected))return fail('invalid_gathering_entitlement');
 return expected;
}
/** Validate at least one actual, receipt-backed copy of every owned slot.
 * Bounded to ten distinct slots. The caller must keep the account lock
 * through the next chest entitlement write, not cache this ownership list.
 * An invalid representative fails closed; it must not suppress a new slot
 * or be treated as evidence that the player owns an item. */
export async function readOwnedGatheringSlotsV149(sql:WorldBossSqlV110,accountId:string,bossId:WorldBossGatheringEntitlementV124['bossId']){
 if(!UUID.test(accountId)||!['hollowroot','sunscar','frostmarch'].includes(bossId))return fail('invalid_gathering_scope');
 await accountLock(sql,accountId);
 const r=await sql.query<{slot:GatheringGearSlotV64;instance_id:string;doc:unknown;event_id:string;source_key:string;account_doc:unknown}>(
  'select distinct on(e.slot) e.slot,e.instance_id,e.doc,e.event_id,e.source_key,a.doc as account_doc from '+S+'gathering_entitlements e left join '+S+'accounts a on a.event_id=e.event_id and a.account_id=e.account_id where e.account_id=$1::uuid and e.boss_id=$2 order by e.slot,e.instance_id limit 11',[accountId,bossId]);
 if(r.rows.length>WORLD_BOSS_GATHERING_SLOTS.length||new Set(r.rows.map(x=>x.slot)).size!==r.rows.length)return fail('invalid_gathering_collection');
 return r.rows.map(row=>{
  if(!WORLD_BOSS_GATHERING_SLOTS.includes(row.slot))return fail('invalid_gathering_collection');
  const item=verifyGatheringEntitlementReadbackV125(row,accountId);
  if(item.instanceId!==row.instance_id||item.bossId!==bossId||item.roll.slot!==row.slot)return fail('invalid_gathering_entitlement');
  return row.slot;
 });
}
/** Called on the same connection and under the account lock as activity
 * start/settlement. No client-supplied roll, slot or effective rate is trusted. */
export async function readGatheringLoadoutV125(sql:WorldBossSqlV110,scope:Scope){
 check(scope);
 await accountLock(sql,scope.accountId);await assertOwned(sql,scope);
 const rows=(await sql.query<EquippedRow>('select l.instance_id,l.slot,e.doc,e.event_id,e.source_key,a.doc as account_doc from '+S+'gathering_loadouts l join '+S+'gathering_entitlements e on e.instance_id=l.instance_id and e.account_id=l.account_id join '+S+'accounts a on a.account_id=e.account_id and a.event_id=e.event_id where l.account_id=$1::uuid and l.character_id=$2::uuid and l.skill=$3 order by l.slot',[scope.accountId,scope.characterId,scope.skill])).rows;
 if(rows.length>10||new Set(rows.map(r=>r.slot)).size!==rows.length||new Set(rows.map(r=>r.instance_id)).size!==rows.length)return fail('invalid_gathering_loadout');
 const copies=rows.map(row=>{
  const item=verifyGatheringEntitlementReadbackV125(row,scope.accountId);
  if(item.instanceId!==row.instance_id||item.roll.skill!==scope.skill||item.roll.slot!==row.slot)return fail('invalid_gathering_loadout');
  return item;
 });
 return {copies,digest:enemyV2SnapshotDigest({scope,copies})};
}
export function createGatheringLoadoutsV125(pg:WorldBossPgV110,verifyIdle:GatheringActivityFenceV125){
 return {
  async overview(scope:Scope){return pg.transaction(tx=>readGatheringLoadoutV125(tx,scope));},
  /** Server-owned collection view, scoped to one owned character and skill.
   * Always include equipped slots and owned-slot progress, paginate only the
   * selected slot's copies. No client-supplied roll or custody metadata. */
  async collection(scope:Scope,slot:GatheringGearSlotV64,after:string|null=null,limit=20){
   check(scope);
   if(!WORLD_BOSS_GATHERING_SLOTS.includes(slot)||!Number.isSafeInteger(limit)||limit<1||limit>50||
    (after!==null&&(typeof after!=='string'||!/^wbgear:[a-z0-9:_-]{1,180}$/.test(after))))return fail('invalid_gathering_collection');
   return pg.transaction(async tx=>{
    await accountLock(tx,scope.accountId);await assertOwned(tx,scope);
    const equipped=await readGatheringLoadoutV125(tx,scope);
    const bossId=scope.skill==='woodcutting'?'hollowroot':scope.skill==='mining'?'sunscar':'frostmarch';
    const slots=(await tx.query<{slot:GatheringGearSlotV64;count:string}>('select slot,count(*)::text from '+S+'gathering_entitlements where account_id=$1::uuid and boss_id=$2 group by slot',[scope.accountId,bossId])).rows;
    const ownedSlots=Object.fromEntries(slots.map(r=>{
     const count=Number(r.count);
     if(!WORLD_BOSS_GATHERING_SLOTS.includes(r.slot)||!Number.isSafeInteger(count)||count<1)return fail('invalid_gathering_collection_count');
     return [r.slot,count];
    }));
    const rows=(await tx.query<{doc:unknown;event_id:string;source_key:string;account_doc:unknown;instance_id:string;holder_id:string|null}>(
     'select e.doc,e.event_id,e.source_key,e.instance_id,a.doc as account_doc,l.character_id::text as holder_id from '+S+'gathering_entitlements e join '+S+'accounts a on a.event_id=e.event_id and a.account_id=e.account_id left join '+S+'gathering_loadouts l on l.instance_id=e.instance_id and l.account_id=e.account_id where e.account_id=$1::uuid and e.boss_id=$2 and e.slot=$3 and ($4::text is null or e.instance_id>$4) order by e.instance_id limit $5',
     [scope.accountId,bossId,slot,after,limit+1])).rows;
    const copies=rows.slice(0,limit).map(r=>{
     const item=verifyGatheringEntitlementReadbackV125(r,scope.accountId);
     if(item.instanceId!==r.instance_id||item.roll.skill!==scope.skill||item.roll.slot!==slot)return fail('invalid_gathering_collection_copy');
     return {instanceId:item.instanceId,name:item.name,roll:item.roll,holder:r.holder_id===null?'inventory':r.holder_id===scope.characterId?'selected_character':'other_character'};
    });
    const canEquip=await verifyIdle({sql:tx,accountId:scope.accountId,characterId:scope.characterId})===true;
    return {characterId:scope.characterId,skill:scope.skill,slot,ownedSlots,canEquip,
     equipped:equipped.copies.map(c=>({instanceId:c.instanceId,name:c.name,roll:c.roll,holder:'selected_character' as const})),
     copies,nextCursor:rows.length>limit?rows[limit-1].instance_id:null};
   });
  },
  async equip(cmd:GatheringEquipCommandV125){
   check(cmd);
   if(!REQUEST.test(cmd.requestId)||!WORLD_BOSS_GATHERING_SLOTS.includes(cmd.slot)||
    (cmd.instanceId!==null&&(typeof cmd.instanceId!=='string'||!/^wbgear:[a-z0-9:_-]{1,180}$/.test(cmd.instanceId))))return fail('invalid_gathering_equip');
   return pg.transaction(async tx=>{
    await accountLock(tx,cmd.accountId);await assertOwned(tx,cmd);
    const prior=(await tx.query<{receipt:unknown}>('select receipt from '+S+'gathering_moves where account_id=$1::uuid and request_id=$2',[cmd.accountId,cmd.requestId])).rows[0];
    if(prior){
     const r=decode<GatheringMoveReceiptV125>(prior.receipt);
     if(r.characterId!==cmd.characterId||r.skill!==cmd.skill||r.slot!==cmd.slot||r.instanceId!==cmd.instanceId)return fail('request_reused');
     return {receipt:r,repeated:true};
    }
    // Must include current and parked gathering/combat, queued actions and
    // external reservations. A missing/incomplete server fence must refuse.
    if(await verifyIdle({sql:tx,accountId:cmd.accountId,characterId:cmd.characterId})!==true)return fail('gathering_character_busy');
    const old=(await tx.query<{instance_id:string}>('select instance_id from '+S+'gathering_loadouts where account_id=$1::uuid and character_id=$2::uuid and skill=$3 and slot=$4 for update',[cmd.accountId,cmd.characterId,cmd.skill,cmd.slot])).rows[0];
    if(cmd.instanceId!==null){
     const row=(await tx.query<{doc:unknown;event_id:string;source_key:string;account_doc:unknown}>('select e.doc,e.event_id,e.source_key,a.doc as account_doc from '+S+'gathering_entitlements e join '+S+'accounts a on a.account_id=e.account_id and a.event_id=e.event_id where e.account_id=$1::uuid and e.instance_id=$2',[cmd.accountId,cmd.instanceId])).rows[0];
     if(!row)return fail('gathering_copy_not_owned');
     const item=verifyGatheringEntitlementReadbackV125(row,cmd.accountId);
     if(item.instanceId!==cmd.instanceId||item.roll.skill!==cmd.skill||item.roll.slot!==cmd.slot)return fail('gathering_wrong_slot_or_skill');
     const used=(await tx.query<{character_id:string;skill:string;slot:string}>('select character_id::text,skill,slot from '+S+'gathering_loadouts where instance_id=$1',[cmd.instanceId])).rows[0];
     if(used&&(used.character_id!==cmd.characterId||used.skill!==cmd.skill||used.slot!==cmd.slot))return fail('gathering_copy_already_equipped');
     await tx.query('insert into '+S+'gathering_loadouts(account_id,character_id,skill,slot,instance_id) values($1::uuid,$2::uuid,$3,$4,$5) on conflict(account_id,character_id,skill,slot) do update set instance_id=excluded.instance_id',[cmd.accountId,cmd.characterId,cmd.skill,cmd.slot,cmd.instanceId]);
    }else{
     await tx.query('delete from '+S+'gathering_loadouts where account_id=$1::uuid and character_id=$2::uuid and skill=$3 and slot=$4',[cmd.accountId,cmd.characterId,cmd.skill,cmd.slot]);
    }
    const receipt:GatheringMoveReceiptV125={requestId:cmd.requestId,characterId:cmd.characterId,skill:cmd.skill,slot:cmd.slot,instanceId:cmd.instanceId,previousInstanceId:old?.instance_id??null};
    await tx.query('insert into '+S+'gathering_moves(account_id,request_id,receipt) values($1::uuid,$2,$3::jsonb)',[cmd.accountId,cmd.requestId,JSON.stringify(receipt)]);
    return {receipt,repeated:false};
   });
  },
 };
}
