import {ASTERFALL_COOP_CORRECTED} from './config';
/** New online dungeon runs only: retune older level-25/45 encounter
 * templates to the lower level-10/25 regional entry bands. Legacy saved
 * runs omit regionalBalanceVersion and keep their original tuning. */
export const REGIONAL_DUNGEON_BALANCE_VERSION='regional-tier-power-v1';
/** Simulation-calibrated enemy stats at 105% of the required Combat Power.
 * Base multipliers increase at each tier. Historical runs do not pass enabled.
 * The two bosses remain mechanically different but their win rates are
 * normalized so a 50/50 boss roll is not an accidental difficulty lottery. */
export const REGIONAL_DUNGEON_BALANCE=Object.freeze({
 EXP_001:{
  enemyLevel:10,
  attack:[1.258,1.722,1.795],hp:[1.665,2.394,2.63],defense:[2.294,3.15,3.215],
 },
 EXP_003:{
  enemyLevel:25,
  attack:[1.045,1.066,1.0695],hp:[2.47,2.665,2.7945],defense:[2.85,3.034,3.036],
 },
 // Tier I is set so every party, Dawnkeeper ones included, clears the published 85% floor
 // (coop-published-balance.ts). Tiers II and III track Asterfall and Sunscar clear rates
 // across all 24 parties. HP and defense matter far more here than attack: long fights lose.
 EXP_005:{
  enemyLevel:45,
  attack:[1.34,1.39,1.45],hp:[2.72,2.9,3.1],defense:[2.9,3.05,3.25],
 },
} as const);
const LEGACY_ROOTBOUND_ATTACK_MULTIPLIER=2.9;
const ROOTBOUND_TIER_ATTACK=[1.2,.95,.94] as const;
export function regionalPowerMultipliers(expeditionId:string,tier:number,enabled:boolean,encounterId?:string,rootboundT3CalibrationVersion?:1){
 if(!enabled||![1,2,3].includes(tier))return undefined;
 const row=REGIONAL_DUNGEON_BALANCE[expeditionId as keyof typeof REGIONAL_DUNGEON_BALANCE];
 if(!row)return undefined;
 const rootbound=expeditionId==='EXP_001'&&encounterId!==undefined&&ASTERFALL_COOP_CORRECTED(encounterId);
 const lantern=rootbound&&!(encounterId!.startsWith('ROOT')||encounterId==='BOSS_EXP_ROOT');
 // resolveCoopNode already multiplies Rootbound content by 2.9. Reconcile
 // that legacy-specific modifier only for new Asterfall regional runs.
 const rootAttack=encounterId==='BOSS_EXP_ROOT'&&tier===2 ? .92:
  encounterId==='BOSS_EXP_ROOT'&&tier===3 ? .88:ROOTBOUND_TIER_ATTACK[tier-1];
 // The Lantern line now takes the same 2.9x correction in resolveCoopNode, so
 // a scaled run divides exactly that back out and keeps its calibrated numbers.
 const rootCorrection=lantern?1/LEGACY_ROOTBOUND_ATTACK_MULTIPLIER:
  rootbound?rootAttack/LEGACY_ROOTBOUND_ATTACK_MULTIPLIER:1;
 // Correct only the final bosses. Normal rooms retain monotonic regional
 // scaling and saved runs retain their original boss definitions.
 // First-checkpoint Endurance probes show 20/40 clears with the original
 // Bell-Warden T2 coefficient. Moderate Bell-Warden only while retaining the
 // established Rootbound T2 correction to preserve a meaningful boss lottery.
 // New Q-Mode runs pin the smallest passing Rootbound T3 calibration (0.975).
 // Saved runs without the explicit version and Live runs retain 0.95.
 // Solar Tier III .759 -> .78: with class skills delivering 20-35% of damage the Solar boss
 // was cleared 21/21 at minimum entry power; .78 returns it to 14/21 beside Sphinx's 11/19.
 const bossCorrection=expeditionId==='EXP_001'&&encounterId==='BOSS_EXP_ROOT'?(tier===3 ? (rootboundT3CalibrationVersion===1?.975:.95) : tier===2 ? .98 : 1):
  expeditionId==='EXP_003'&&encounterId==='BOSS_EXP_SOLAR'?(tier===3 ? .78:tier===2 ? .768:.77):
  expeditionId==='EXP_003'&&encounterId==='BOSS_EXP_SPHINX'?(tier===3?1.017:tier===2?1.015:1):
  expeditionId==='EXP_001'&&encounterId==='BOSS_EXP_BELL'?(tier===3?1.025:tier===2?1.03:1):
  // Frostmarch: the Bellbeast's bruiser kit lands far more softly on a calibrated party
  // than the Cantor's healing-reduction kit, so at the shared regional scale it cleared
  // every Tier II batch while the Cantor sat around 65% at Tier III. Firm the Bellbeast
  // and ease the Cantor so the 50/50 roll is a change of fight, not of difficulty.
  // The correction multiplies attack, HP and defense together, so the fights are very
  // sensitive to it: a 9% gap between the two bosses swung the Tier III split by 85
  // points and simply inverted the lottery. Keep the gap near 2%.
  expeditionId==='EXP_005'&&encounterId==='BOSS_EXP_BELLBEAST'?(tier===3?1.024:tier===2?1.02:1.009):
  expeditionId==='EXP_005'&&encounterId==='BOSS_EXP_CANTOR'?(tier===3?.99:tier===2?.994:.996):1;
 // When utility rooms stop stacking bonus boons, final-boss durability needs
 // a small Tier III-only correction at minimum entry CP. Keep all regular
 // encounters, earlier tiers and saved legacy runs on their established scale.
 const bossTierThree=tier===3&&encounterId?.startsWith('BOSS_');
 const bossHpAdjustment=bossTierThree?(expeditionId==='EXP_001'?0.965:expeditionId==='EXP_003'?0.98:1):1;
 const bossDefenseAdjustment=bossTierThree?(expeditionId==='EXP_001'?0.985:expeditionId==='EXP_003'?0.99:1):1;
 return {attack:row.attack[tier-1]*rootCorrection*bossCorrection,
  hp:row.hp[tier-1]*bossCorrection*bossHpAdjustment,
  defense:row.defense[tier-1]*bossCorrection*bossDefenseAdjustment,enemyLevel:row.enemyLevel};
}

/** Power beyond each region's entry baseline retains a bounded, meaningful
 * contribution in co-op, despite the anti-overgearing normalization. Only
 * newly versioned regional runs receive it; saved characters/runs and event
 * expeditions keep their original stat rules. */
export function regionalCombatPowerBoost(expeditionId:string,combatPower:number|undefined,enabled:boolean):number{
 if(!enabled||!Number.isFinite(combatPower))return 1;
 const baseline=expeditionId==='EXP_001'?2500:expeditionId==='EXP_003'?6000:expeditionId==='EXP_005'?8000:undefined;
 if(!baseline)return 1;
 return Math.min(1.4,Math.max(1,1+Math.log2(Math.max(1,combatPower!/baseline))*.18));
}
