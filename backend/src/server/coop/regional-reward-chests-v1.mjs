/**
 * Regional reward chests 2.0 — staged rules only.
 * Do not enable until PostgreSQL transaction adapters, migration and mobile
 * inventory integration are verified. No client-supplied RNG or grant amounts.
 */
export const REGIONAL_CHESTS_ENABLED = true;
export const CHEST_RULE_VERSION = 'regional-chests-v1';
export const WEEKLY_EARNED_LIMIT = 3;
export const WEEKLY_SHOP_LIMIT = 3;
export const ROLLS_PER_CHEST = 2;
const bank=(id,min,max,weight)=>({kind:'bank',id,min,max,weight});
const bound=(id,min,max,weight)=>({kind:'bound_material',id,min,max,weight});
const account=(id,min,max,weight)=>({kind:'account_resource',id,min,max,weight});
const equipPool=(poolId,weight)=>({kind:'dungeon_equipment',id:poolId,min:1,max:1,weight});
const weaponPool=(poolId,weight)=>({kind:'dungeon_weapon',id:poolId,min:1,max:1,weight});
const pool=(id,marks,rows)=>Object.freeze({id,marks,rows:Object.freeze(rows.map(Object.freeze))});

const WEAPON_CLASSES=Object.freeze(['BASTION','DAWNKEEPER','DREADGUARD','HEXWEAVER','IRONWARDEN','KNIFE_DANCER','RAVAGER','STONECALLER','WAYFINDER']);
function weaponClassFromId(id){for(const cls of WEAPON_CLASSES){if(id.endsWith('_'+cls))return cls;}return null;}

/** Dungeon equipment pools by region. Each entry is an item id; the roll picks one at random. */
export const DUNGEON_EQUIPMENT_POOLS=Object.freeze({
 Asterfall:Object.freeze({
  equipment:Object.freeze([
   'EQ2_DUNGEON_T2_HEARTWARD_AMULET','EQ2_DUNGEON_T2_HEARTWARD_CHEST',
   'EQ2_DUNGEON_T2_HEARTWARD_HELMET','EQ2_DUNGEON_T2_HEARTWARD_LEGS',
   'EQ2_DUNGEON_T2_LIFEBLOOM_AMULET','EQ2_DUNGEON_T2_LIFEBLOOM_CAPE',
   'EQ2_DUNGEON_T2_LIFEBLOOM_CHEST','EQ2_DUNGEON_T2_LIFEBLOOM_GLOVES',
   'EQ2_DUNGEON_T2_THORNSTRIDER_BOOTS','EQ2_DUNGEON_T2_THORNSTRIDER_CAPE',
   'EQ2_DUNGEON_T2_THORNSTRIDER_GLOVES','EQ2_DUNGEON_T2_THORNSTRIDER_RING',
  ]),
  weapon:Object.freeze([
   'EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_BASTION','EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_DAWNKEEPER',
   'EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_DREADGUARD','EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_HEXWEAVER',
   'EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_IRONWARDEN','EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_KNIFE_DANCER',
   'EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_RAVAGER','EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_STONECALLER',
   'EQ2_DUNGEON_ROOTBOUND_T2_WEAPON_WAYFINDER',
   'EQ2_DUNGEON_ROOTBOUND_T2_OFFHAND_BASTION','EQ2_DUNGEON_ROOTBOUND_T2_OFFHAND_DAWNKEEPER',
   'EQ2_DUNGEON_ROOTBOUND_T2_OFFHAND_HEXWEAVER','EQ2_DUNGEON_ROOTBOUND_T2_OFFHAND_IRONWARDEN',
  ]),
 }),
 Sunscar:Object.freeze({
  equipment:Object.freeze([
   'EQ2_DUNGEON_T4_HELIARCH_GUARD_CAPE','EQ2_DUNGEON_T4_HELIARCH_GUARD_CHEST',
   'EQ2_DUNGEON_T4_HELIARCH_GUARD_HELMET','EQ2_DUNGEON_T4_HELIARCH_GUARD_LEGS',
   'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CAPE','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CHEST',
   'EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_GLOVES','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_RING',
   'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_AMULET','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_BOOTS',
   'EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_GLOVES','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_HELMET',
  ]),
  weapon:Object.freeze([
   'EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_BASTION','EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_DAWNKEEPER',
   'EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_DREADGUARD','EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_HEXWEAVER',
   'EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_IRONWARDEN','EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_KNIFE_DANCER',
   'EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_RAVAGER','EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_STONECALLER',
   'EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_WAYFINDER',
   'EQ2_DUNGEON_OBSERVATORY_T4_OFFHAND_BASTION','EQ2_DUNGEON_OBSERVATORY_T4_OFFHAND_DAWNKEEPER',
   'EQ2_DUNGEON_OBSERVATORY_T4_OFFHAND_HEXWEAVER','EQ2_DUNGEON_OBSERVATORY_T4_OFFHAND_IRONWARDEN',
  ]),
 }),
 Frostmarch:Object.freeze({
  equipment:Object.freeze([
   'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_AMULET','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_BOOTS',
   'EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_GLOVES',
   'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CAPE','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CHEST',
   'EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_HELMET','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_RING',
   'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_CHEST','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_HELMET',
   'EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_LEGS','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_RING',
   'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CAPE','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CHEST',
   'EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_HELMET','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_RING',
  ]),
  weapon:Object.freeze([
   'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER',
   'EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN',
  ]),
 }),
});

export const CHESTS=Object.freeze({
 Asterfall:pool('DUNGEON_ASTERFALL_CHEST',300,[
 bank('MOSS_FIBER',50,100,18),bank('GREENWOOD_LOG',50,100,18),bank('WOLF_PELT',30,60,16),bank('IRONWOOD_LOG',30,60,16),
 account('companionEssence',25,50,12),bound('GEM_DUST',3,6,5),account('bondstones',1,1,3),bound('TEMPERING_CORE',1,1,2),
 equipPool('Asterfall',5),weaponPool('Asterfall',5)]),
 Sunscar:pool('DUNGEON_SUNSCAR_CHEST',600,[
 bank('DUNEWOOD',50,100,20),bank('SUNSCALE',50,100,20),bank('SUNSTONE_INGOT',20,40,20),
 account('companionEssence',40,80,16),bound('GEM_DUST',5,10,6),account('bondstones',1,2,5),bound('TEMPERING_CORE',1,2,3),
 equipPool('Sunscar',5),weaponPool('Sunscar',5)]),
 Frostmarch:pool('DUNGEON_FROSTMARCH_CHEST',900,[
 bank('WHITEPINE_LOG',40,80,22),bank('FROSTIRON',30,60,22),bank('RIME_RESIN',30,60,16),
 account('companionEssence',60,100,15),bound('GEM_DUST',8,12,5),account('bondstones',1,2,7),bound('TEMPERING_CORE',1,2,3),
 equipPool('Frostmarch',5),weaponPool('Frostmarch',5)])
});
/** One usable Grade I gem per chest, one ticket per current displayed family.
 * Native Gems 2.0 identities only. Keep the SKU disabled until the native effect cutover.
 */
export const EFFECT_GEM_CHEST=pool('DUNGEON_EFFECT_GEM_CHEST',500,[
 bank('gem:effect2_momentum:g1',1,1,1),
 bank('gem:effect2_execution:g1',1,1,1),
 bank('gem:effect2_predator:g1',1,1,1),
 bank('gem:effect2_ruin:g1',1,1,1),
 bank('gem:effect2_bulwark:g1',1,1,1),
 bank('gem:effect2_aegis:g1',1,1,1),
 bank('gem:effect2_last_stand:g1',1,1,1),
 bank('gem:effect2_retaliation:g1',1,1,1),
 bank('gem:effect2_mercy:g1',1,1,1),
 bank('gem:effect2_benediction:g1',1,1,1),
 bank('gem:effect2_guardians_gift:g1',1,1,1),
 bank('gem:effect2_sustenance:g1',1,1,1),
 bank('gem:effect2_cadence:g1',1,1,1),
 bank('gem:effect2_opportunist:g1',1,1,1)
]);
export const REPLACED_SHOP_OFFERS=Object.freeze(['dshop_tempering_satchel','dshop_gem_dust_cache','dshop_tempering_core_cache','dshop_moss_fiber_100','dshop_greenwood_log_100','dshop_wolf_pelt_100','dshop_ironwood_log_100','dshop_dunewood_100','dshop_sunscale_100','dshop_sunstone_ingot_100','dshop_companion_essence','dshop_bondstone']);
for(const {rows} of Object.values(CHESTS)){
 if(rows.reduce((n,r)=>n+r.weight,0)!==100||rows.some(r=>!Number.isSafeInteger(r.weight)||r.weight<=0||!Number.isSafeInteger(r.min)||!Number.isSafeInteger(r.max)||r.min<1||r.max<r.min))throw Error('invalid chest table');
}
function get(region){if(region==='EffectGem')return EFFECT_GEM_CHEST;if(!Object.hasOwn(CHESTS,region))throw Error('unknown chest region');return CHESTS[region];}
function sample(rng,max){const x=rng(max);if(!Number.isSafeInteger(x)||x<0||x>=max)throw Error('invalid trusted RNG output');return x;}
/** rng(maxExclusive) must be server-owned cryptographic randomness. Return
 * both independent rolls; settlement may aggregate duplicate grants. Persist
 * the resulting receipt atomically with consumption, and replay on retries.
 */
export function rollRegionalChest(region,rng,accountClasses){
 const {rows}=get(region);
 const pools=DUNGEON_EQUIPMENT_POOLS[region];
 const filteredWeapons=pools&&Array.isArray(accountClasses)&&accountClasses.length>0
  ?pools.weapon.filter(id=>{const cls=weaponClassFromId(id);return !cls||accountClasses.includes(cls);})
  :pools?.weapon;
 return Array.from({length:region==='EffectGem'?1:ROLLS_PER_CHEST},()=>{
  let ticket=sample(rng,rows.reduce((sum,row)=>sum+row.weight,0));let row;
  for(const candidate of rows){if(ticket<candidate.weight){row=candidate;break;}ticket-=candidate.weight;}
  if(!row)throw Error('invalid chest roll');
  const quantity=row.min+(row.max===row.min?0:sample(rng,row.max-row.min+1));
  if(row.kind==='dungeon_equipment'&&pools){
   return {kind:'dungeon_equipment',id:pools.equipment[sample(rng,pools.equipment.length)],quantity:1};
  }
  if(row.kind==='dungeon_weapon'&&pools&&filteredWeapons&&filteredWeapons.length>0){
   return {kind:'dungeon_weapon',id:filteredWeapons[sample(rng,filteredWeapons.length)],quantity:1};
  }
  if(row.kind==='dungeon_weapon'&&pools){
   return {kind:'dungeon_weapon',id:pools.weapon[sample(rng,pools.weapon.length)],quantity:1};
  }
  return {kind:row.kind,id:row.id,quantity};
 });
}
/** Monday 00:00 UTC, matching existing shop calendar. Use trusted server time. */
export function regionalChestWeek(now){
 const d=new Date(now);
 if(!Number.isFinite(d.getTime()))throw Error('invalid server timestamp');
 d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
}
/** Pure preview only: actual account+region+week counts must be locked in DB. */
export function chestAllowance(region,earned,purchased){
 get(region);if(![earned,purchased].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('invalid chest count');
 return {earnedRemaining:region==='EffectGem'?0:Math.max(0,WEEKLY_EARNED_LIMIT-earned),shopRemaining:Math.max(0,WEEKLY_SHOP_LIMIT-purchased),marks:get(region).marks};
}
