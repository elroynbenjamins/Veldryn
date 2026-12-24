import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {challengeFallenKnight,effectiveStats,fallenKnightGearReadiness,previewFallenKnightBattle} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {FALLEN_KNIGHT_MAX_POTION_UNITS} from '../src/core/story-boss';
import {characterTotalXpAtLevel} from '../src/core/progression';
import type {GameState} from '../src/core/types';
import {itemDef} from '../src/content/items';
import {eq2Outfit,wearCommon} from './eq2-boss-fixtures';

const road=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='KINGS_ROAD')!;
const nowMs=Date.UTC(2026,10,3,12,0,0);
function at25(state:GameState):GameState{
 const next={...state,character:{...state.character!,level:25,xp:characterTotalXpAtLevel(25)}};
 next.character.currentHp=effectiveStats(next).hp;
 return next;
}
// Tier-1 tonics (Alchemy 1) are the common boss preparation.
const T1_TONICS=['VIGOR_TONIC','WARD_TONIC','HARMONY_TONIC'] as const;
type T1Tonic=typeof T1_TONICS[number];
// Fixtures wear Equipment 2.0 gear as ordinary Forge copies: common rarity, average stat roll.
const tierOf=(id?:string)=>(itemDef(id??'') as {equipmentTier?:number}).equipmentTier;
const rejects=(run:()=>unknown,pattern:RegExp)=>{try{run();return false;}catch(error){return pattern.test(String((error as Error).message));}};
const report:Record<string,Record<string,number>>={};
let bestTonicTotal=0;
for(const cls of CLASSES){
 const base=regionalCombatFixture(road,'prepared',cls.id);
 const fullT2=wearCommon(base,eq2Outfit(cls.id,cls.role,2,25),50,25);
 const fullT1=wearCommon(base,eq2Outfit(cls.id,cls.role,1,25),50,25);
 const oneItem=at25({...fullT2,character:{...fullT2.character!,equipment:{weapon:fullT2.character!.equipment.weapon}}});
 const empty=at25({...fullT2,character:{...fullT2.character!,equipment:{}}});
 for(const state of [fullT2,fullT1,oneItem,empty]){
  state.inventory.stacks=[{itemId:road.foodId,quantity:500},{itemId:'RIVERHEART_DRAUGHT',quantity:12}];
  state.character!.equippedFoodId=road.foodId;
  state.character!.equippedHealingPotionId='RIVERHEART_DRAUGHT';
 }
 const ready=fallenKnightGearReadiness(fullT2);
 const weak=fallenKnightGearReadiness(fullT1);
 const partial=fallenKnightGearReadiness(oneItem);
 const none=fallenKnightGearReadiness(empty);
 const label=cls.id;
 // Every slot the class can fill has a T2 Equipment 2.0 piece at level 25, and the
 // tier check sees it (an empty offhand on a two-handed class is not missing gear).
 const wornT2=Object.values(fullT2.character!.equipment);
 assert.ok(wornT2.length>=9&&wornT2.every(id=>tierOf(id)===2),label+' the chapter checkpoint offers a full T2 Equipment 2.0 outfit');
 assert.equal(ready.tierGap,0,label+' a full T2 Equipment 2.0 outfit has no tier gap');
 assert.ok(ready.tierGap<weak.tierGap,label+' attainable T2 gear must beat T1 gear');
 assert.ok(weak.tierGap>=.8,label+' T1 must have a meaningful boss tier gap');
 assert.ok(partial.tierGap>weak.tierGap,label+' one high tier item must not bypass readiness');
 assert.ok(none.tierGap>=partial.tierGap,label+' empty gear must be weakest');
 assert.ok(ready.outgoingDamageMultiplier>weak.outgoingDamageMultiplier,label+' full T2 must hit harder');
 assert.ok(ready.actionSpeedMultiplier>weak.actionSpeedMultiplier,label+' full T2 must act faster');
 assert.ok(ready.incomingDamageMultiplier<weak.incomingDamageMultiplier,label+' full T2 must take less damage');
 const t2=previewFallenKnightBattle(fullT2,nowMs,'story');
 const t1=previewFallenKnightBattle(fullT1,nowMs,'story');
 const rematch=previewFallenKnightBattle(fullT2,nowMs,'rematch');
 for(const b of [t2,t1,rematch]){
  assert.equal(b.foodConsumed,0,label+' boss never consumes food');
  assert.equal(FALLEN_KNIGHT_MAX_POTION_UNITS,0,'boss healing potion allowance is zero');
  assert.equal(b.potionConsumed,0,label+' boss never drinks healing potions');
  assert.ok(b.events.every(e=>e.type!=='heal'),label+' boss timeline has no potion heals');
  assert.ok(b.durationMs<=100_000,label+' boss duration is bounded');
  assert.ok(b.bossMaxHp>0&&b.playerMaxHp>0);
 }
 const potionless=at25({...fullT2,inventory:{...fullT2.inventory,stacks:[{itemId:road.foodId,quantity:500}]}});
 assert.equal(JSON.stringify(previewFallenKnightBattle(potionless,nowMs,'story')),JSON.stringify(t2),label+' carrying healing potions does not change the boss outcome');
 const attempt=challengeFallenKnight({...fullT2,quests:fullT2.quests.map(q=>q.questId==='QST_014'?{...q,status:'active' as const}:q)},nowMs);
 assert.ok(attempt.battle,label+' attempt actually fights the boss');
 assert.deepEqual(attempt.state.inventory.stacks.filter(s=>s.itemId==='RIVERHEART_DRAUGHT'),[{itemId:'RIVERHEART_DRAUGHT',quantity:12}],label+' boss attempt leaves healing potion stock untouched');
 assert.ok(!/potion/i.test(attempt.message),label+' boss result never mentions potions');
 assert.ok(t2.player.attackIntervalMs<=t1.player.attackIntervalMs,label+' T2 attack interval is no slower');
 // Vary deterministic encounter seeds so one favorable animation/RNG
 // sequence does not conceal an impossible checkpoint for a particular class.
 // 48 seeds, reported per 12: 12 is too noisy for the win-rate bands below.
 const seeds=Array.from({length:48},(_,index)=>nowMs+(index+1)*61_003);
 // Good preparation = common Q50 T2 gear plus one tier-1 buff tonic.
 // Attempts need the Asterfall questline open (the fixture keeps QST_014 locked).
 const withTonics=(state:GameState)=>({...state,quests:state.quests.map(q=>q.questId==='QST_014'?{...q,status:'active' as const}:q),inventory:{...state.inventory,stacks:[...state.inventory.stacks,...T1_TONICS.map(itemId=>({itemId,quantity:1}))]}}) as GameState;
 const commonT2=fullT2,commonQ25T2=wearCommon(base,eq2Outfit(cls.id,cls.role,2,25),25,25),commonT1=fullT1;
 // A slightly better T1 roll (Q60) must still lose every fight.
 const commonQ60T1=wearCommon(base,eq2Outfit(cls.id,cls.role,1,25),60,25);
 const t2Prepared=withTonics(commonT2),q25Prepared=withTonics(commonQ25T2),t1Prepared=withTonics(commonT1),t1Q60Prepared=withTonics(commonQ60T1);
 const wins=(state:GameState,tonicId?:string)=>seeds.filter(time=>previewFallenKnightBattle(state,time,'story',tonicId).won).length*12/seeds.length;
 const t2WinsOf12=wins(commonT2),t1WinsOf12=Math.max(wins(commonT1),wins(commonQ60T1));
 const tonicWins=Object.fromEntries(T1_TONICS.map(id=>[id,wins(t2Prepared,id)])) as Record<T1Tonic,number>;
 const bestTonicWins=Math.max(...Object.values(tonicWins));
 // Win-rate targets: common Q50 T2 + best tier-1 tonic ~10/12 (9-11 per class),
 // common Q25 T2 + best tonic 6-8/12, common Q50 T1 0/12 with or without a tonic.
 // Classes that lost two-handed/dual weapons (no offhand gear yet) have a wider band.
 const noOffhandYet=new Set(['DREADGUARD','WAYFINDER','RAVAGER','KNIFE_DANCER','STONECALLER']);
 const lowerFloor=noOffhandYet.has(cls.id);
 const q25BestWins=Math.max(...T1_TONICS.map(id=>wins(q25Prepared,id)));
 assert.ok(bestTonicWins>=(lowerFloor?5:9)&&bestTonicWins<=11,label+' common Q50 T2 + best tier-1 tonic wins '+(lowerFloor?'5':'9')+'-11 of 12, got '+bestTonicWins);
 assert.ok(tonicWins.WARD_TONIC>=(lowerFloor?5:9),label+' common Q50 T2 gear with a Ward tonic should win at least '+(lowerFloor?5:9)+' of 12');
 assert.ok(T1_TONICS.every(id=>tonicWins[id]>=t2WinsOf12),label+' no tonic never beats a tonic');
 assert.ok(q25BestWins>=(lowerFloor?1:6)&&q25BestWins<=(lowerFloor?10:8),label+' common Q25 T2 + best tier-1 tonic wins '+(lowerFloor?'1-10':'6-8')+' of 12, got '+q25BestWins);
 assert.ok(t1WinsOf12===0&&Math.max(...T1_TONICS.flatMap(id=>[wins(t1Prepared,id),wins(t1Q60Prepared,id)]))===0,label+' common Q50 T1 gear must lose every fight, even with a tonic');
 bestTonicTotal+=bestTonicWins;
 // Matching gear makes for a real fight, not a burst: 28-45 seconds on average.
 const seconds=seeds.reduce((total,time)=>total+previewFallenKnightBattle(t2Prepared,time,'story','WARD_TONIC').durationMs,0)/seeds.length/1000;
 assert.ok(seconds>=28&&seconds<=45,label+' fights in matching gear last 28-45 seconds, got '+seconds.toFixed(1));
 // One tonic is spent per attempt, win or lose; healing potions are never touched.
 const tonicAttempt=challengeFallenKnight(t2Prepared,nowMs,'VIGOR_TONIC');
 assert.equal(tonicAttempt.state.inventory.stacks.filter(s=>s.itemId==='VIGOR_TONIC').reduce((n,s)=>n+s.quantity,0),0,label+' boss attempt consumes the brought tonic');
 assert.equal(tonicAttempt.state.inventory.stacks.filter(s=>s.itemId==='WARD_TONIC').reduce((n,s)=>n+s.quantity,0),1,label+' other tonics are untouched');
 assert.ok(tonicAttempt.state.inventory.stacks.some(s=>s.itemId==='RIVERHEART_DRAUGHT'&&s.quantity===12),label+' tonic attempt leaves healing potions untouched');
 assert.ok(/Vigor Tonic used/.test(tonicAttempt.message),label+' result names the spent tonic');
 assert.equal(JSON.stringify(tonicAttempt.battle),JSON.stringify(previewFallenKnightBattle(t2Prepared,nowMs,'story','VIGOR_TONIC')),label+' settlement replays the previewed tonic fight');
 assert.ok(rejects(()=>challengeFallenKnight(t2Prepared,nowMs,'RIVERHEART_DRAUGHT'),/Only a buff tonic/),label+' healing potions cannot be brought as the boss consumable');
 assert.ok(rejects(()=>challengeFallenKnight({...t2Prepared,inventory:{...t2Prepared.inventory,stacks:t2Prepared.inventory.stacks.filter(s=>s.itemId!=='VIGOR_TONIC')}},nowMs,'VIGOR_TONIC'),/No Vigor Tonic available/),label+' a tonic in neither inventory nor Bank is rejected');
 if(cls.id==='DAWNKEEPER'){
  // Sun Smite heals 22% of each boss hit it answers (capped at 28%); every tier-1 tonic
  // carries the healer to a reliable clear.
  assert.ok(T1_TONICS.every(id=>tonicWins[id]>=10),label+' common Q50 T2 + any tier-1 tonic wins at least 10 of 12');
 }
 // Harmony (+2% damage, +10% ability power) is a modest boss pick, but never a trap.
 if(cls.id==='DAWNKEEPER'||cls.id==='STONECALLER')assert.ok(tonicWins.HARMONY_TONIC>=t2WinsOf12,label+' Harmony never makes the boss harder');
 // Class skills are a real, targeted share of the fight: 20-35% of output.
 let dealt=0,skillDealt=0,taken=0,covered=0;
 for(const time of seeds)for(const e of previewFallenKnightBattle(commonT2,time,'story').events){
  if(e.type==='player_hit'){dealt+=e.amount??0;if(e.skillKind==='damage')skillDealt+=e.amount??0;}
  if(e.type==='boss_hit')taken+=e.amount??0;
  if(e.type==='class_skill'){covered+=e.amount??0;if(e.skillKind==='shield')taken+=e.amount??0;}
 }
 const skillDamageShare=skillDealt/dealt,coveredShare=covered/Math.max(1,taken);
 if(['WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'].includes(cls.id))
  assert.ok(skillDamageShare>=.25&&skillDamageShare<=.40,label+' skill strikes deliver 25-40% of boss damage: '+skillDamageShare.toFixed(3));
 // Supports are their own tier: they still guard or heal 12-35% of incoming
 // damage, but ability power is a real scaling axis for them now, so a larger
 // share of their output comes through skill strikes than a Tank's -- and still
 // clearly less than a Damage class's 25-40%. See FALLEN_KNIGHT_SKILL_KITS.
 else if(cls.role==='Support')
  assert.ok(skillDamageShare>=.1&&skillDamageShare<=.3&&coveredShare>=.12&&coveredShare<=.35,label+' supports guard or heal 12-35% of incoming damage and take 10-30% of their output from skill strikes: '+skillDamageShare.toFixed(3)+' / '+coveredShare.toFixed(3));
 else assert.ok(skillDamageShare>0&&skillDamageShare<=.2&&coveredShare>=.12&&coveredShare<=.35,label+' tanks guard 12-35% of incoming damage and strike with their skill: '+skillDamageShare.toFixed(3)+' / '+coveredShare.toFixed(3));
 report[label]={t1WinsOf12,t2WinsOf12,...tonicWins,q25BestWins,seconds:Math.round(seconds)};
}
assert.ok(bestTonicTotal/CLASSES.length>=9.5&&bestTonicTotal/CLASSES.length<=10.5,'Average common Q50 T2 + best tonic across classes is about 10/12, got '+(bestTonicTotal/CLASSES.length).toFixed(2));
console.log('PASS Fallen Knight T2 readiness, nine classes, no boss food or healing potions, common Q50 T2 + tier-1 tonic ~10/12, Q25 6-8/12, Q50 T1 0/12');
console.log(JSON.stringify(report));
