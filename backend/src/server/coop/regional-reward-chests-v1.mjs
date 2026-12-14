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
const pool=(id,marks,rows)=>Object.freeze({id,marks,rows:Object.freeze(rows.map(Object.freeze))});
export const CHESTS=Object.freeze({
 Asterfall:pool('DUNGEON_ASTERFALL_CHEST',300,[
 bank('MOSS_FIBER',50,100,18),bank('GREENWOOD_LOG',50,100,18),bank('WOLF_PELT',30,60,17),bank('IRONWOOD_LOG',30,60,17),
 account('companionEssence',25,50,12),bound('TEMPERING_DUST',5,10,8),bound('GEM_DUST',3,6,5),account('bondstones',1,1,3),bound('TEMPERING_CORE',1,1,2)]),
 Sunscar:pool('DUNGEON_SUNSCAR_CHEST',600,[
 bank('DUNEWOOD',50,100,22),bank('SUNSCALE',50,100,22),bank('SUNSTONE_INGOT',20,40,21),
 account('companionEssence',40,80,14),bound('TEMPERING_DUST',8,15,8),bound('GEM_DUST',5,10,5),account('bondstones',1,2,5),bound('TEMPERING_CORE',1,2,3)]),
 Frostmarch:pool('DUNGEON_FROSTMARCH_CHEST',900,[
 bank('WHITEPINE_LOG',40,80,22),bank('FROSTIRON',30,60,22),bank('RIME_RESIN',30,60,16),
 account('companionEssence',60,100,15),bound('TEMPERING_DUST',10,20,8),bound('GEM_DUST',8,12,5),account('bondstones',1,2,7),bound('TEMPERING_CORE',1,2,5)])
});
/** One usable Grade I gem per chest, one ticket per current displayed family.
 * Native Gems 2.0 identities only. Keep the SKU disabled until the native effect cutover.
 */
export const EFFECT_GEM_CHEST=pool('DUNGEON_EFFECT_GEM_CHEST',1000,[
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
export function rollRegionalChest(region,rng){
 const {rows}=get(region);
 return Array.from({length:region==='EffectGem'?1:ROLLS_PER_CHEST},()=>{
  let ticket=sample(rng,rows.reduce((sum,row)=>sum+row.weight,0));let row;
  for(const candidate of rows){if(ticket<candidate.weight){row=candidate;break;}ticket-=candidate.weight;}
  if(!row)throw Error('invalid chest roll');
  const quantity=row.min+(row.max===row.min?0:sample(rng,row.max-row.min+1));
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
