import {CombatRng} from '../combat/deterministic-rng';
import type {ClassIdV2,GearSlotV2} from '../combat/v2/build-contract';

/**
 * Dungeon equipment chests, 2.1.
 *
 * Equipment is not a per-clear drop. Each region has one dungeon, and clearing it
 * for the first time earns that region's one chest; one more chest a week can be
 * bought from the Dungeon Marks shop. Opening a chest rolls one piece of that region's
 * dungeon sets, with its own rarity, quality and stat roll, exactly as the Forge
 * rolls a crafted copy.
 *
 * This module is the single source of truth for which pieces a region can award
 * and how a chest resolves, in the same shape as the gem lane
 * (`gems/gem-acquisition-v1.ts`): a pure deterministic settlement that a
 * PostgreSQL function mirrors. Production persistence, inventory placement and
 * the release gate live in the database; nothing here mints an item, and no
 * client-authored roll or reward bundle is ever accepted.
 */

export const DUNGEON_EQUIPMENT_CHESTS_VERSION_V1='dungeon-equipment-chests-v1-2026-12-14' as const;

export type DungeonChestRegionV1='Asterfall'|'Sunscar'|'Frostmarch';

/**
 * Which region each expedition belongs to, using the same ids and the same
 * mapping the existing regional chest settlement uses (`regional_chests_v2`), so
 * a player's idea of which dungeon belongs to which region never differs between
 * the two chests. Ashlands (EXP_007, EXP_008) has no dungeon equipment.
 *
 * A region's two expeditions were merged into one dungeon for 2.1. Both ids stay
 * mapped rather than guessing which one survives the content merge: the earn rule
 * below is region-level, so clearing whichever dungeon a region has earns that
 * region's one chest, and the second id can never pay out a second time.
 */
export const DUNGEON_CHEST_EXPEDITIONS_V1:Readonly<Record<string,DungeonChestRegionV1>>=Object.freeze({
 EXP_001:'Asterfall',EXP_002:'Asterfall',
 EXP_003:'Sunscar',EXP_004:'Sunscar',
 EXP_005:'Frostmarch',EXP_006:'Frostmarch',
});

export interface DungeonEquipmentPieceV1{
 readonly itemId:string;
 readonly slot:GearSlotV2;
 readonly role:'tank'|'damage'|'support'|'all';
 /** Catalogue set id, or null for a class armament. */
 readonly setId:string|null;
 /** Class armaments only roll for that class; set pieces roll for anyone. */
 readonly classId:ClassIdV2|null;
}

/** Asterfall, Tier 2. Art and catalogue rows both exist for these ids. */
const ASTERFALL_T2_PIECES:readonly DungeonEquipmentPieceV1[]=[
 {itemId:'EQ2_DUNGEON_T2_HEARTWARD_AMULET',slot:'amulet',role:'tank',setId:'eq2_dungeon_asterfall_t2_heartward',classId:null},
 {itemId:'EQ2_DUNGEON_T2_HEARTWARD_CHEST',slot:'chest',role:'tank',setId:'eq2_dungeon_asterfall_t2_heartward',classId:null},
 {itemId:'EQ2_DUNGEON_T2_HEARTWARD_HELMET',slot:'helmet',role:'tank',setId:'eq2_dungeon_asterfall_t2_heartward',classId:null},
 {itemId:'EQ2_DUNGEON_T2_HEARTWARD_LEGS',slot:'legs',role:'tank',setId:'eq2_dungeon_asterfall_t2_heartward',classId:null},
 {itemId:'EQ2_DUNGEON_T2_LIFEBLOOM_AMULET',slot:'amulet',role:'support',setId:'eq2_dungeon_asterfall_t2_lifebloom',classId:null},
 {itemId:'EQ2_DUNGEON_T2_LIFEBLOOM_CAPE',slot:'cape',role:'support',setId:'eq2_dungeon_asterfall_t2_lifebloom',classId:null},
 {itemId:'EQ2_DUNGEON_T2_LIFEBLOOM_CHEST',slot:'chest',role:'support',setId:'eq2_dungeon_asterfall_t2_lifebloom',classId:null},
 {itemId:'EQ2_DUNGEON_T2_LIFEBLOOM_GLOVES',slot:'gloves',role:'support',setId:'eq2_dungeon_asterfall_t2_lifebloom',classId:null},
 {itemId:'EQ2_DUNGEON_T2_THORNSTRIDER_BOOTS',slot:'boots',role:'damage',setId:'eq2_dungeon_asterfall_t2_thornstrider',classId:null},
 {itemId:'EQ2_DUNGEON_T2_THORNSTRIDER_CAPE',slot:'cape',role:'damage',setId:'eq2_dungeon_asterfall_t2_thornstrider',classId:null},
 {itemId:'EQ2_DUNGEON_T2_THORNSTRIDER_GLOVES',slot:'gloves',role:'damage',setId:'eq2_dungeon_asterfall_t2_thornstrider',classId:null},
 {itemId:'EQ2_DUNGEON_T2_THORNSTRIDER_RING',slot:'ring',role:'damage',setId:'eq2_dungeon_asterfall_t2_thornstrider',classId:null},
];

/** Sunscar, Tier 4. */
const SUNSCAR_T4_PIECES:readonly DungeonEquipmentPieceV1[]=[
 {itemId:'EQ2_DUNGEON_T4_HELIARCH_GUARD_CAPE',slot:'cape',role:'tank',setId:'eq2_dungeon_sunscar_t4_heliarch_guard',classId:null},
 {itemId:'EQ2_DUNGEON_T4_HELIARCH_GUARD_CHEST',slot:'chest',role:'tank',setId:'eq2_dungeon_sunscar_t4_heliarch_guard',classId:null},
 {itemId:'EQ2_DUNGEON_T4_HELIARCH_GUARD_HELMET',slot:'helmet',role:'tank',setId:'eq2_dungeon_sunscar_t4_heliarch_guard',classId:null},
 {itemId:'EQ2_DUNGEON_T4_HELIARCH_GUARD_LEGS',slot:'legs',role:'tank',setId:'eq2_dungeon_sunscar_t4_heliarch_guard',classId:null},
 {itemId:'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CAPE',slot:'cape',role:'support',setId:'eq2_dungeon_sunscar_t4_mirageveil_oracle',classId:null},
 {itemId:'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CHEST',slot:'chest',role:'support',setId:'eq2_dungeon_sunscar_t4_mirageveil_oracle',classId:null},
 {itemId:'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_GLOVES',slot:'gloves',role:'support',setId:'eq2_dungeon_sunscar_t4_mirageveil_oracle',classId:null},
 {itemId:'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_RING',slot:'ring',role:'support',setId:'eq2_dungeon_sunscar_t4_mirageveil_oracle',classId:null},
 {itemId:'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_AMULET',slot:'amulet',role:'damage',setId:'eq2_dungeon_sunscar_t4_sphinxclaw_pursuit',classId:null},
 {itemId:'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_BOOTS',slot:'boots',role:'damage',setId:'eq2_dungeon_sunscar_t4_sphinxclaw_pursuit',classId:null},
 {itemId:'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_GLOVES',slot:'gloves',role:'damage',setId:'eq2_dungeon_sunscar_t4_sphinxclaw_pursuit',classId:null},
 {itemId:'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_HELMET',slot:'helmet',role:'damage',setId:'eq2_dungeon_sunscar_t4_sphinxclaw_pursuit',classId:null},
];

/** Frostmarch, Tier 5: four sets plus the class armaments. */
const FROSTMARCH_T5_PIECES:readonly DungeonEquipmentPieceV1[]=[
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
];

export interface DungeonChestPoolV1{
 readonly region:DungeonChestRegionV1;
 readonly tier:2|4|5;
 readonly minLevel:number;
 readonly pieces:readonly DungeonEquipmentPieceV1[];
}

export const DUNGEON_CHEST_POOLS_V1:readonly DungeonChestPoolV1[]=Object.freeze([
 {region:'Asterfall',tier:2,minLevel:10,pieces:ASTERFALL_T2_PIECES},
 {region:'Sunscar',tier:4,minLevel:32,pieces:SUNSCAR_T4_PIECES},
 {region:'Frostmarch',tier:5,minLevel:52,pieces:FROSTMARCH_T5_PIECES},
] satisfies DungeonChestPoolV1[]);

export function dungeonChestPoolV1(region:string):DungeonChestPoolV1|undefined{
 return DUNGEON_CHEST_POOLS_V1.find(pool=>pool.region===region);
}
export function dungeonChestRegionForExpeditionV1(expeditionId:string):DungeonChestRegionV1|undefined{
 return DUNGEON_CHEST_EXPEDITIONS_V1[expeditionId];
}

/** One chest per region, ever: a first clear of the region, not of a dungeon. */
export const DUNGEON_CHESTS_PER_REGION_V1=1 as const;

/**
 * Whether clearing this expedition earns a chest, given the regions the account
 * has already been paid for.
 *
 * The ledger is regional, so a region pays once however many dungeons it is
 * authored as. This is the whole first-clear rule: the database holds the earned
 * set and settles the award, and a clear it has already paid for earns nothing.
 */
export function dungeonChestEarnedByClearV1(
 expeditionId:string,
 regionsAlreadyEarned:readonly string[],
):{earned:boolean; region:DungeonChestRegionV1|null; reason:'first_clear'|'region_has_no_equipment'|'region_already_earned'}{
 const region=dungeonChestRegionForExpeditionV1(expeditionId);
 if(!region)return {earned:false,region:null,reason:'region_has_no_equipment'};
 if(regionsAlreadyEarned.includes(region))return {earned:false,region,reason:'region_already_earned'};
 return {earned:true,region,reason:'first_clear'};
}

/**
 * What a chest can award this character.
 *
 * A chest is not tailored: every set piece of the region rolls for any class and
 * any role, so a tank can open the damage set exactly as the catalogue allows.
 * Class armaments are the one exception, because the catalogue puts a hard
 * classRestriction on them and the equip path enforces it: awarding another
 * class's weapon would hand out an item that can never be used.
 */
export function dungeonChestEligibleV1(region:string,classId:ClassIdV2):readonly DungeonEquipmentPieceV1[]{
 const pool=dungeonChestPoolV1(region);
 if(!pool)return [];
 return pool.pieces.filter(piece=>piece.classId===null||piece.classId===classId);
}

/**
 * Rarity odds, copied verbatim from the shared GEAR_RARITIES table the Forge
 * rolls on, including its deliberate 1.0015 sum: `rollGearRarity` walks the
 * table rarest first, so common is whatever is left over (an effective 88.85%)
 * and the overflow never escapes the table.
 */
export const DUNGEON_CHEST_RARITY_ODDS_V1:readonly {rarity:string;chance:number}[]=Object.freeze([
 {rarity:'common',chance:.89},
 {rarity:'uncommon',chance:.07},
 {rarity:'rare',chance:.03},
 {rarity:'epic',chance:.01},
 {rarity:'legendary',chance:.001},
 {rarity:'mythic',chance:.0005},
]);

export interface DungeonChestAwardV1{
 readonly itemId:string;
 readonly slot:GearSlotV2;
 readonly setId:string|null;
 readonly tier:2|4|5;
 readonly rarity:string;
 /** Forge quality 0-100, scaling stats from 75% to 125%. */
 readonly quality:number;
 /** Per-copy stat variance in [0,1), roughly +/-5%. */
 readonly statRoll:number;
}

/**
 * Open one chest.
 *
 * Deterministic in (region, classId, seed) so a retried settlement repeats its
 * result exactly. Rarity, quality and the stat roll come from the same ranges a
 * crafted copy uses; the piece's +12% dungeon base is applied by the catalogue,
 * not here, so these rolls never double-count it.
 *
 * Full-range normalization is required, not optional. CombatRng's default mode
 * divides a 52-bit draw by 2^53-1, so it only ever returns [0, 0.5): rarity
 * would be skewed, quality could never exceed 50, and `pick` could not reach the
 * back half of the pool, stranding most of each region's pieces.
 */
export function openDungeonChestV1(region:string,classId:ClassIdV2,seed:string):DungeonChestAwardV1{
 const pool=dungeonChestPoolV1(region);
 if(!pool)throw new Error('unknown_dungeon_chest_region');
 const eligible=dungeonChestEligibleV1(region,classId);
 if(!eligible.length)throw new Error('no_eligible_dungeon_equipment');
 const rng=new CombatRng(seed,true);
 const piece=rng.pick([...eligible],'chest:'+region+':piece');
 const rarityRoll=rng.next('chest:'+region+':rarity');
 let cursor=0,rarity='common';
 // Walk rarest first so the long tail is reachable rather than absorbed by common.
 for(const entry of [...DUNGEON_CHEST_RARITY_ODDS_V1].reverse()){
  cursor+=entry.chance;
  if(rarityRoll<cursor){rarity=entry.rarity;break;}
 }
 const quality=Math.min(100,Math.floor(rng.next('chest:'+region+':quality')*101));
 const statRoll=rng.next('chest:'+region+':stat');
 return {itemId:piece.itemId,slot:piece.slot,setId:piece.setId,tier:pool.tier,rarity,quality,statRoll};
}

export function validateDungeonChestPoolsV1():string[]{
 const errors:string[]=[];
 const seen=new Set<string>();
 const regions=new Set(Object.values(DUNGEON_CHEST_EXPEDITIONS_V1));
 for(const pool of DUNGEON_CHEST_POOLS_V1){
  if(!pool.pieces.length)errors.push(`${pool.region}:empty`);
  if(!regions.has(pool.region))errors.push(`${pool.region}:no_expedition_earns_this_chest`);
  for(const piece of pool.pieces){
   if(seen.has(piece.itemId))errors.push(`${piece.itemId}:duplicate`);
   seen.add(piece.itemId);
   if(!piece.itemId.startsWith('EQ2_DUNGEON_'))errors.push(`${piece.itemId}:not_a_dungeon_id`);
   if(piece.setId===null&&piece.classId===null)errors.push(`${piece.itemId}:standalone_without_class`);
   if(piece.setId!==null&&piece.classId!==null)errors.push(`${piece.itemId}:set_piece_with_class`);
   if(piece.classId!==null&&piece.slot!=='weapon'&&piece.slot!=='offhand')errors.push(`${piece.itemId}:class_lock_outside_armament`);
  }
 }
 for(const region of regions)if(!dungeonChestPoolV1(region))errors.push(`${region}:expedition_without_pool`);
 // The walk is rarest first, so the odds must cover 1 for common to be a
 // guaranteed fallback rather than leaving a dead band with no rarity at all.
 const odds=DUNGEON_CHEST_RARITY_ODDS_V1.reduce((sum,row)=>sum+row.chance,0);
 if(odds<1)errors.push(`rarity_odds_leave_a_gap:${odds}`);
 if(DUNGEON_CHEST_RARITY_ODDS_V1.some(row=>row.chance<=0))errors.push('rarity_odds_non_positive');
 if(DUNGEON_CHEST_RARITY_ODDS_V1[0]?.rarity!=='common')errors.push('rarity_odds_must_start_at_common');
 return errors;
}

/* ------------------------------------------------------------------------- *
 * Issuance boundary
 *
 * Mirrors world-boss-gathering-instance-v62.ts: this is NOT a function that
 * writes inventory. It builds the frozen request a PostgreSQL issuer validates
 * and settles, so the award a player keeps is always minted server-side from a
 * verified clear or a verified purchase, never from a payload a client sent.
 * The gate stays closed until the 2.1 release switch is thrown in the database.
 * ------------------------------------------------------------------------- */

export const DUNGEON_EQUIPMENT_ISSUANCE_LIVE_V1=false as const;
export const DUNGEON_EQUIPMENT_ISSUER_VERSION_V1='dungeon-equipment-chests-v1' as const;

/** How a chest was obtained. Both are server-verified; neither is client-asserted. */
export type DungeonEquipmentAcquireSourceV1='dungeon_chest_first_clear'|'dungeon_marks_chest';

export interface DungeonEquipmentMintRequestV1{
 readonly issuer:typeof DUNGEON_EQUIPMENT_ISSUER_VERSION_V1;
 readonly acquireSource:DungeonEquipmentAcquireSourceV1;
 readonly region:DungeonChestRegionV1;
 /** The expedition whose first clear earned it, or null for a shop purchase. */
 readonly expeditionId:string|null;
 readonly classId:ClassIdV2;
 readonly award:DungeonChestAwardV1;
 /** The seed the award is reproducible from, for audit and for replayed settlement. */
 readonly seed:string;
}

export function makeDungeonEquipmentMintRequestV1(input:{
 acquireSource:DungeonEquipmentAcquireSourceV1;
 expeditionId:string|null;
 classId:ClassIdV2;
 seed:string;
 region?:DungeonChestRegionV1;
}):DungeonEquipmentMintRequestV1{
 const {acquireSource,expeditionId,classId,seed}=input;
 if(!seed)throw new Error('dungeon_equipment_mint_requires_seed');
 let region:DungeonChestRegionV1|undefined;
 if(acquireSource==='dungeon_chest_first_clear'){
  if(!expeditionId)throw new Error('first_clear_mint_requires_expedition');
  region=dungeonChestRegionForExpeditionV1(expeditionId);
  if(!region)throw new Error('expedition_earns_no_equipment_chest');
  if(input.region&&input.region!==region)throw new Error('expedition_region_mismatch');
 }else{
  // A purchase names its region directly; the shop SKU is already gated on a
  // verified clear of that region, so no expedition is involved.
  if(expeditionId)throw new Error('shop_mint_takes_no_expedition');
  region=input.region;
  if(!region||!dungeonChestPoolV1(region))throw new Error('shop_mint_requires_known_region');
 }
 return Object.freeze({
  issuer:DUNGEON_EQUIPMENT_ISSUER_VERSION_V1,
  acquireSource,region,expeditionId,classId,seed,
  award:openDungeonChestV1(region,classId,seed),
 });
}

/**
 * Re-check a request at the issuance boundary.
 *
 * The database calls the equivalent of this before it writes anything: a request
 * that does not reproduce from its own seed, or that names a piece the region
 * and class cannot award, is rejected rather than trusted.
 */
export function assertDungeonEquipmentMintRequestV1(request:DungeonEquipmentMintRequestV1):void{
 if(request.issuer!==DUNGEON_EQUIPMENT_ISSUER_VERSION_V1)throw new Error('unknown_dungeon_equipment_issuer');
 const eligible=dungeonChestEligibleV1(request.region,request.classId);
 if(!eligible.some(piece=>piece.itemId===request.award.itemId))throw new Error('award_outside_region_pool');
 const replay=openDungeonChestV1(request.region,request.classId,request.seed);
 if(JSON.stringify(replay)!==JSON.stringify(request.award))throw new Error('award_does_not_reproduce_from_seed');
}
