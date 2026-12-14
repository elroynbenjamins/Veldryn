import {CombatRng} from '../combat/deterministic-rng';
import type {ClassIdV2,GearSlotV2} from '../combat/v2/build-contract';

/**
 * Canonical Shiverlake Tier 5 dungeon equipment drop lane.
 *
 * This module is the single source of truth for *which* pieces the Frostmarch
 * dungeon can award and *how often*, in the same shape as the gem lane
 * (`gems/gem-acquisition-v1.ts`): a pure, deterministic settlement that a
 * PostgreSQL function mirrors. Production persistence, inventory placement and
 * the release gate live in the database; nothing here mints an item, and no
 * client-authored roll, pity counter or reward bundle is ever accepted.
 *
 * Until `equipmentRewardsFinalized` is true for the Frostmarch dungeons and the
 * matching SQL settlement is enabled, this lane is preview and review only.
 */

export const DUNGEON_EQUIPMENT_DROPS_VERSION_V1='shiverlake-t5-equipment-drops-v1-2026-12-14' as const;

/** A piece the lane may award. Mirrors its row in the pinned launch catalogue. */
export interface DungeonEquipmentDropItemV1{
 readonly itemId:string;
 readonly slot:GearSlotV2;
 readonly role:'tank'|'damage'|'support'|'all';
 /** Catalogue set id, or null for a class armament. */
 readonly setId:string|null;
 /** Class armaments only drop for that class; set pieces are unrestricted. */
 readonly classId:ClassIdV2|null;
}

/**
 * The 29 `dungeon_drop_candidate` rows of the pinned launch catalogue, verbatim.
 * Four 4-piece sets (one per role plus a universal set) and the class armaments.
 * Never add an id here that the catalogue does not define.
 */
export const SHIVERLAKE_T5_DROP_ITEMS_V1:readonly DungeonEquipmentDropItemV1[]=Object.freeze([
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_AMULET',slot:'amulet',role:'damage',setId:'eq2_dungeon_shiverlake_t5_cantorshard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_BOOTS',slot:'boots',role:'damage',setId:'eq2_dungeon_shiverlake_t5_cantorshard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE',slot:'cape',role:'damage',setId:'eq2_dungeon_shiverlake_t5_cantorshard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_GLOVES',slot:'gloves',role:'damage',setId:'eq2_dungeon_shiverlake_t5_cantorshard',classId:null},

 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CAPE',slot:'cape',role:'support',setId:'eq2_dungeon_shiverlake_t5_frosthym',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CHEST',slot:'chest',role:'support',setId:'eq2_dungeon_shiverlake_t5_frosthym',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_HELMET',slot:'helmet',role:'support',setId:'eq2_dungeon_shiverlake_t5_frosthym',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_RING',slot:'ring',role:'support',setId:'eq2_dungeon_shiverlake_t5_frosthym',classId:null},

 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_CHEST',slot:'chest',role:'tank',setId:'eq2_dungeon_shiverlake_t5_rimevanguard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_HELMET',slot:'helmet',role:'tank',setId:'eq2_dungeon_shiverlake_t5_rimevanguard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_LEGS',slot:'legs',role:'tank',setId:'eq2_dungeon_shiverlake_t5_rimevanguard',classId:null},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_RING',slot:'ring',role:'tank',setId:'eq2_dungeon_shiverlake_t5_rimevanguard',classId:null},

 {itemId:'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CAPE',slot:'cape',role:'all',setId:'eq2_dungeon_t5_shiverlake_bellwake',classId:null},
 {itemId:'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CHEST',slot:'chest',role:'all',setId:'eq2_dungeon_t5_shiverlake_bellwake',classId:null},
 {itemId:'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_HELMET',slot:'helmet',role:'all',setId:'eq2_dungeon_t5_shiverlake_bellwake',classId:null},
 {itemId:'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_RING',slot:'ring',role:'all',setId:'eq2_dungeon_t5_shiverlake_bellwake',classId:null},

 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION',slot:'weapon',role:'tank',setId:null,classId:'BASTION'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER',slot:'weapon',role:'support',setId:null,classId:'DAWNKEEPER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD',slot:'weapon',role:'tank',setId:null,classId:'DREADGUARD'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER',slot:'weapon',role:'damage',setId:null,classId:'HEXWEAVER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN',slot:'weapon',role:'tank',setId:null,classId:'IRONWARDEN'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER',slot:'weapon',role:'damage',setId:null,classId:'KNIFE_DANCER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER',slot:'weapon',role:'damage',setId:null,classId:'RAVAGER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER',slot:'weapon',role:'support',setId:null,classId:'STONECALLER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER',slot:'weapon',role:'damage',setId:null,classId:'WAYFINDER'},

 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION',slot:'offhand',role:'tank',setId:null,classId:'BASTION'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER',slot:'offhand',role:'support',setId:null,classId:'DAWNKEEPER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER',slot:'offhand',role:'damage',setId:null,classId:'HEXWEAVER'},
 {itemId:'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN',slot:'offhand',role:'tank',setId:null,classId:'IRONWARDEN'},
] satisfies DungeonEquipmentDropItemV1[]);

export interface DungeonEquipmentPoolV1{
 readonly id:string;
 readonly regionId:string;
 readonly minLevel:number;
 /** Chance that a settled boss clear awards one piece. */
 readonly chance:number;
 /** Clears without a piece after which the next settlement is guaranteed. */
 readonly pityAt:number;
 readonly items:readonly DungeonEquipmentDropItemV1[];
}

/**
 * Tuning, for review alongside the Dungeon Marks shop:
 * Shiverlake Descent pays ~143 marks per enhanced clear and the enhanced cap is
 * 12 runs a week, so a capped week is ~1,700 marks. At 15% with pity at 10 the
 * lane settles one piece per ~4.8 clears, i.e. ~2.5 a capped week, spread over
 * 17-18 class-eligible pieces. The Shiverlake Reliquary costs 2,500 marks and is
 * limited to one a week, so the shop stays strictly slower than running the
 * dungeon and only ever supplements it.
 */
export const DUNGEON_EQUIPMENT_POOLS_V1:readonly DungeonEquipmentPoolV1[]=Object.freeze([
 {id:'COP_008',regionId:'REG_003',minLevel:58,chance:.15,pityAt:10,items:SHIVERLAKE_T5_DROP_ITEMS_V1},
] satisfies DungeonEquipmentPoolV1[]);

export function dungeonEquipmentPoolV1(sourceId:string):DungeonEquipmentPoolV1|undefined{
 return DUNGEON_EQUIPMENT_POOLS_V1.find(pool=>pool.id===sourceId);
}

/**
 * Pieces a character of this class can receive: every set piece, plus only that
 * class's own weapon and off-hand. Role is the piece's stat profile and never a
 * restriction, so a tank may still earn the damage set exactly as the catalogue
 * allows. Order is the pool's declared order, so a roll is reproducible.
 */
export function eligibleDungeonEquipmentV1(sourceId:string,classId:ClassIdV2):readonly DungeonEquipmentDropItemV1[]{
 const pool=dungeonEquipmentPoolV1(sourceId);
 if(!pool)return [];
 return pool.items.filter(item=>item.classId===null||item.classId===classId);
}

export interface DungeonEquipmentProgressV1{
 /** Settled clears since this source last awarded a piece, by source id. */
 readonly pityBySource:Readonly<Record<string,number>>;
}
export interface DungeonEquipmentSettlementV1{
 sourceId:string;
 /** The awarded catalogue id, or undefined when the clear awards nothing. */
 itemId?:string;
 pityTriggered:boolean;
 pityBySource:Record<string,number>;
}

/**
 * Canonical production roll for one already-verified boss clear.
 *
 * Deterministic in (sourceId, classId, seed, pity) so a retried settlement
 * repeats its result. A duplicate is a real outcome and is not re-rolled: the
 * Forge rolls quality and rarity per instance, so a second copy of a piece is a
 * fresh roll rather than a wasted drop.
 */
export function settleDungeonEquipmentSourceV1(
 sourceId:string,
 classId:ClassIdV2,
 seed:string,
 progress:DungeonEquipmentProgressV1,
):DungeonEquipmentSettlementV1{
 const pool=dungeonEquipmentPoolV1(sourceId);
 if(!pool)throw new Error('unknown_dungeon_equipment_source');
 const eligible=eligibleDungeonEquipmentV1(sourceId,classId);
 if(!eligible.length)throw new Error('no_eligible_dungeon_equipment');
 // Full-range normalization is required, not optional. CombatRng's default mode
 // divides a 52-bit draw by 2^53-1, so it only ever returns [0, 0.5): every
 // declared chance would fire at twice its stated rate and `pick` could never
 // reach the back half of the pool, leaving 14 of the 29 pieces unobtainable.
 const rng=new CombatRng(seed,true);
 const before=Math.max(0,Math.floor(progress.pityBySource[sourceId]??0));
 const pityTriggered=before+1>=pool.pityAt;
 const hit=pityTriggered||rng.next('eq:'+sourceId+':drop')<pool.chance;
 const pityBySource={...progress.pityBySource};
 pityBySource[sourceId]=hit?0:before+1;
 const itemId=hit?rng.pick([...eligible],'eq:'+sourceId+':item').itemId:undefined;
 return {sourceId,itemId,pityTriggered:pityTriggered&&hit,pityBySource};
}

/** Preview rows for discoverability surfaces; not a settlement. */
export function buildDungeonEquipmentDropsForSourceV1(sourceId:string,classId:ClassIdV2):readonly {itemId:string;chance:number;min:1;max:1}[]{
 const pool=dungeonEquipmentPoolV1(sourceId);
 if(!pool)return [];
 const eligible=eligibleDungeonEquipmentV1(sourceId,classId);
 const perItem=pool.chance/eligible.length;
 return eligible.map(item=>({itemId:item.itemId,chance:perItem,min:1,max:1}));
}

export function validateDungeonEquipmentDropsV1():string[]{
 const errors:string[]=[];
 const seen=new Set<string>();
 for(const pool of DUNGEON_EQUIPMENT_POOLS_V1){
  if(!pool.items.length)errors.push(`${pool.id}:empty`);
  if(!(pool.chance>0&&pool.chance<=1))errors.push(`${pool.id}:chance`);
  if(!Number.isSafeInteger(pool.pityAt)||pool.pityAt<1)errors.push(`${pool.id}:pity`);
  for(const item of pool.items){
   const key=pool.id+':'+item.itemId;
   if(seen.has(key))errors.push(`${key}:duplicate`);
   seen.add(key);
   if(!item.itemId.startsWith('EQ2_DUNGEON_'))errors.push(`${key}:not_a_dungeon_id`);
   if(item.setId===null&&item.classId===null)errors.push(`${key}:standalone_without_class`);
   if(item.setId!==null&&item.classId!==null)errors.push(`${key}:set_piece_with_class`);
   if(item.classId!==null&&item.slot!=='weapon'&&item.slot!=='offhand')errors.push(`${key}:class_lock_outside_armament`);
  }
 }
 return errors;
}

/**
 * Issuance boundary, mirroring world-boss-gathering-instance-v62.
 *
 * Like that lane, this is a strict data contract for a transaction-local
 * equipment issuer, NOT a function that inserts inventory. No shared issuer
 * exists yet for any non-crafted lane, so this stays off until one does and the
 * Frostmarch dungeons flip `equipmentRewardsFinalized`.
 */
export const SHIVERLAKE_EQUIPMENT_ISSUANCE_LIVE_V1=false as const;
export const SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1='shiverlake-dungeon-equipment-v1' as const;
const UUID_V1=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DungeonEquipmentAcquireSourceV1='dungeon_drop'|'dungeon_marks_chest';

export interface DungeonEquipmentMintRequestV1{
 readonly sourceKey:string;
 readonly accountId:string;
 readonly characterId:string;
 readonly dungeonId:string;
 readonly classId:ClassIdV2;
 readonly itemId:string;
 readonly slot:GearSlotV2;
 readonly setId:string|null;
 readonly tier:5;
 readonly acquireSource:DungeonEquipmentAcquireSourceV1;
 readonly issuerVersion:typeof SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1;
}
export interface DungeonEquipmentFrozenReceiptV1 extends DungeonEquipmentMintRequestV1{
 readonly instanceId:string;
 readonly custody:'character_bound_unclaimed_inventory';
 readonly mutable:false;
}

/**
 * Build the mint request for a settled clear, or null when it awarded nothing.
 * `sourceKey` is the caller's already-verified receipt and is what the database
 * makes unique, so a retried settlement can never issue a second copy.
 */
export function makeDungeonEquipmentMintRequestV1(args:{
 settlement:DungeonEquipmentSettlementV1;
 accountId:string;
 characterId:string;
 classId:ClassIdV2;
 sourceKey:string;
 acquireSource:DungeonEquipmentAcquireSourceV1;
}):DungeonEquipmentMintRequestV1|null{
 const {settlement,accountId,characterId,classId,sourceKey,acquireSource}=args;
 if(!UUID_V1.test(accountId)||!UUID_V1.test(characterId))throw new Error('dungeon_equipment_invalid_identity');
 if(!/^[a-zA-Z0-9:_-]{8,160}$/.test(sourceKey))throw new Error('dungeon_equipment_invalid_source_key');
 if(acquireSource!=='dungeon_drop'&&acquireSource!=='dungeon_marks_chest')throw new Error('dungeon_equipment_invalid_acquire_source');
 if(!sourceKey.includes(settlement.sourceId))throw new Error('dungeon_equipment_source_key_mismatch');
 if(!settlement.itemId)return null;
 const item=eligibleDungeonEquipmentV1(settlement.sourceId,classId).find(row=>row.itemId===settlement.itemId);
 if(!item)throw new Error('dungeon_equipment_ineligible_award');
 return {
  sourceKey,accountId,characterId,dungeonId:settlement.sourceId,classId,
  itemId:item.itemId,slot:item.slot,setId:item.setId,tier:5,
  acquireSource,issuerVersion:SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1,
 };
}

/** Exact equality with the request; the database enforces the unique keys. */
export function assertDungeonEquipmentFrozenItemV1(
 expected:DungeonEquipmentMintRequestV1,
 actual:DungeonEquipmentFrozenReceiptV1,
):void{
 if(!actual||typeof actual.instanceId!=='string'||!UUID_V1.test(actual.instanceId)||
  actual.custody!=='character_bound_unclaimed_inventory'||actual.mutable!==false||
  actual.sourceKey!==expected.sourceKey||actual.accountId!==expected.accountId||
  actual.characterId!==expected.characterId||actual.dungeonId!==expected.dungeonId||
  actual.classId!==expected.classId||actual.itemId!==expected.itemId||
  actual.slot!==expected.slot||actual.setId!==expected.setId||actual.tier!==5||
  actual.acquireSource!==expected.acquireSource||
  actual.issuerVersion!==SHIVERLAKE_EQUIPMENT_ISSUER_VERSION_V1)
  throw new Error('dungeon_equipment_untrusted_issued_item');
}
