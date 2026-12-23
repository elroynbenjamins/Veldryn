import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {eq2Outfit,wearCommon,wearRarity,withFrostmarchKit} from './eq2-boss-fixtures';
import {effectiveStats,frostWyrmGearReadiness,frostWyrmPlayerSnapshot,fallenKnightTonic} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE,simulateStoryBossBattle} from '../src/core/story-boss';
import type {GameState} from '../src/core/types';

// Launch profile is deliberately separate from the historical level-70 runtime regression.
const LEVEL=60,SEEDS=48,TONICS=['OATH_VIGOR_TONIC','OATH_WARD_TONIC','OATH_HARMONY_TONIC'];
const frostmarch=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='WYRMSPINE')!;
const wear=(base:GameState,equipment:Record<string,string>,quality:number)=>wearCommon(base,equipment,quality,LEVEL);
const previewFrostWyrmBattle=(state:GameState,seed:string,tonicId?:string)=>simulateStoryBossBattle(FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE,frostWyrmPlayerSnapshot(state,fallenKnightTonic(state,tonicId)),seed,'story');
assert.equal(FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE.level,LEVEL);
const report:Record<string,Record<string,number>>={};
let q50Total=0;
for(const cls of CLASSES){
 const label=cls.id,base=regionalCombatFixture(frostmarch,'prepared',cls.id);
 const t5=eq2Outfit(cls.id,cls.role,5,LEVEL),t4=eq2Outfit(cls.id,cls.role,4,LEVEL);
 assert.ok(Object.keys(t5).length>=9&&Object.keys(t4).length>=9,label+' has a full Equipment 2.0 outfit at T5 and T4');
 // By Frostmarch the expected preparation is more than gear: +3 enchants, five Grade III
 // stat gems and a levelled Frostmarch companion on top of common T5 (see FROSTMARCH_KIT).
 const bare=wear(base,t5,100),q100=withFrostmarchKit(bare),q50=withFrostmarchKit(wear(base,t5,50));
 // One rarity step is worth one quality doubling, so uncommon Q100 is the next rung
 // above common Q100 and rare Q50 would be the same square. See wearRarity.
 const u100=withFrostmarchKit(wearRarity(base,t5,'uncommon',100,LEVEL));
 const t4q50=withFrostmarchKit(wear(base,t4,50)),t4q100=withFrostmarchKit(wear(base,t4,100));
 // The tier check reads Equipment 2.0 tiers and accessories, and never counts the
 // empty offhand of a two-handed class as missing gear.
 assert.equal(frostWyrmGearReadiness(q100).tierGap,0,label+' full T5 Equipment 2.0 gear has no tier gap');
 // One tier short on every piece: 1.0 with an offhand, 0.9 for two-handed classes.
 const t4Gap=frostWyrmGearReadiness(t4q50).tierGap;
 assert.ok(t4Gap>=.9-1e-9&&t4Gap<=1+1e-9,label+' full T4 gear is one tier short, got '+t4Gap);
 assert.ok(frostWyrmGearReadiness({...q100,character:{...q100.character!,equipment:{weapon:t5.weapon}}} as GameState).tierGap>3,label+' one T5 item does not bypass readiness');
 const kitStats=effectiveStats(q100),bareStats=effectiveStats(bare);
 assert.ok(kitStats.hp>bareStats.hp&&kitStats.attack>bareStats.attack&&kitStats.defense>bareStats.defense,label+' enchants and gems raise every core stat');
 assert.ok(frostWyrmPlayerSnapshot(q100).actionSpeedMultiplier>frostWyrmPlayerSnapshot(bare).actionSpeedMultiplier,label+' the companion adds output');
 // One tier-3 buff tonic is part of the preparation; the server spends it per attempt.
 const carry=(state:GameState)=>({...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,...TONICS.map(itemId=>({itemId,quantity:1}))]}}) as GameState;
 const fights=(state:GameState,tonicId?:string)=>Array.from({length:SEEDS},(_,i)=>previewFrostWyrmBattle(carry(state),`frost-wyrm:${cls.id}:${i+1}`,tonicId));
 const wins=(state:GameState,tonicId?:string)=>fights(state,tonicId).filter(b=>b.won).length*12/SEEDS;
 const best=(state:GameState)=>Math.max(...TONICS.map(tonicId=>wins(state,tonicId)));
 assert.equal(JSON.stringify(previewFrostWyrmBattle(carry(q100),'frost-wyrm:carry')),JSON.stringify(previewFrostWyrmBattle(q100,'frost-wyrm:carry')),label+' carrying a tonic without bringing it changes nothing');
 const q100Wins=best(q100),q50Wins=best(q50),u100Wins=best(u100),noTonicWins=wins(q100),bareWins=wins(bare),t4Wins=Math.max(best(t4q50),best(t4q100));
 // Win-rate targets with the best of the three tier-3 tonics: the Frostmarch preparation
 // at common Q50 T5 ~10/12 (9-11 per class), the same at Q25 6-8/12, T4 0/12 even
 // with every extra. Skipping the tonic costs wins, and bare T5 gear is far behind:
 // the extras are part of the requirement.
 assert.ok(q50Wins>=6&&q50Wins<=8,label+' Frostmarch preparation at common Q50 T5 wins 6-8 of 12, got '+q50Wins);
 assert.ok(q100Wins>=9&&q100Wins<=12,label+' Frostmarch preparation at common Q100 T5 wins 9-12 of 12, got '+q100Wins);
 // At most one loss in the 48 seeds. Ironwarden cannot reach a clean 12 inside the
 // duration band -- its losses there are timeouts, not deaths -- so this is the tightest
 // top rung every class can hold without widening that band for one of them.
 assert.ok(u100Wins>=11.75,label+' uncommon Q100 T5 all but clears the fight, got '+u100Wins);
 assert.ok(u100Wins>=q100Wins&&q100Wins>=q50Wins,label+' the gear ladder never inverts');
 assert.ok(noTonicWins<=q100Wins,label+' fighting without a tonic never beats the best tonic, got '+noTonicWins);
 // Pinned to the measured ceiling across the nine classes, not a round number: bare
 // gear must stay this far behind, so a change that quietly makes the extras optional
 // fails here instead of passing on slack.
 assert.ok(bareWins<=5.25&&bareWins<=q100Wins-5,label+' bare T5 gear without enchants, gems, companion or tonic wins far less, got '+bareWins);
 assert.equal(t4Wins,0,label+' common T4 gear must lose every fight at any quality, even with every extra');
 // Matching gear makes for a real fight, not a burst: 28-45 seconds on average.
 const seconds=Math.max(...TONICS.map(tonicId=>fights(q100,tonicId).reduce((total,b)=>total+b.durationMs,0)/SEEDS/1000));
 assert.ok(seconds>=28&&seconds<=45,label+' fights in matching gear last 28-45 seconds, got '+seconds.toFixed(1));
 q50Total+=q50Wins;
 const battle=previewFrostWyrmBattle(q100,`frost-wyrm:${cls.id}:1`);
 assert.equal(battle.bossId,'BOSS_003');assert.equal(battle.bossName,'Frost Wyrm');
 assert.equal(battle.bossMaxHp,FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE.hp);
 assert.ok(battle.durationMs<=100_000,label+' fight is bounded');
 assert.equal(battle.foodConsumed,0);assert.equal(battle.potionConsumed,0);
 assert.ok(battle.events.every(e=>e.type!=='heal'),label+' no potion heals in the timeline');
 assert.equal(JSON.stringify(previewFrostWyrmBattle(q100,`frost-wyrm:${cls.id}:1`)),JSON.stringify(battle),label+' same seed replays the same fight');
 // The fight starts at full health whatever the character's current HP.
 const hurt={...q100,character:{...q100.character!,currentHp:1}} as GameState;
 assert.equal(frostWyrmPlayerSnapshot(hurt).currentHp,frostWyrmPlayerSnapshot(hurt).maxHp,label+' starts at full health');
 report[label]={q50Wins,q100Wins,u100Wins,noTonicWins,bareWins,t4Wins,seconds:Math.round(seconds)};
}
// The gating rung is common Q50: hold its average near the middle of the 6-8 band so a
// retune cannot satisfy every class at one edge and call the fight balanced.
assert.ok(q50Total/CLASSES.length>=6.4&&q50Total/CLASSES.length<=7.6,'Average common Q50 T5 across classes sits mid-band, got '+(q50Total/CLASSES.length).toFixed(2));
console.log('PASS Frost Wyrm level-60 launch profile: Frostmarch preparation (T5, +3 enchants, Grade III gems, companion, tier-3 tonic) at common Q50 6-8/12, common Q100 9-12/12, uncommon Q100 11.75-12/12, bare T5 lower, T4 0/12, 28-45s fights');
console.log(JSON.stringify(report));
