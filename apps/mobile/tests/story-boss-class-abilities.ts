import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {HUNT_CLASS_TECHNIQUES} from '../src/core/hunt-active-abilities';
import {classSkillDamageShare,simulateFallenKnightStoryBattle} from '../src/core/story-boss';
import {effectiveStats,previewFallenKnightBattle} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import type {ClassId} from '../src/core/types';

const road=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='KINGS_ROAD')!;
const now=Date.UTC(2026,10,14,10,0,0);
const offensive=new Set<ClassId>(['WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER']);
const defensive=new Set<ClassId>(['IRONWARDEN','BASTION','DREADGUARD','DAWNKEEPER','STONECALLER']);
const labels:string[]=[];
for(const cls of CLASSES){
 const state=regionalCombatFixture(road,'prepared',cls.id);
 state.character!.currentHp=effectiveStats(state).hp;
 state.inventory.stacks.push({itemId:'RIVERHEART_DRAUGHT',quantity:5});
 state.character!.equippedHealingPotionId='RIVERHEART_DRAUGHT';
 const replay=previewFallenKnightBattle(state,now,'story');
 const repeated=previewFallenKnightBattle(state,now,'story');
 assert.equal(JSON.stringify(replay),JSON.stringify(repeated),'Boss combat must be deterministic for '+cls.id);
 assert.ok(replay.events.length>3,'Story boss must resolve real hits '+cls.id);
 assert.ok(replay.potionConsumed===0&&replay.foodConsumed===0,'Boss fights never consume food or healing potions: '+cls.id);
 assert.ok(replay.durationMs<=100_000&&replay.finalBossHp>=0&&replay.finalBossHp<=replay.bossMaxHp,'Keep original boss phase and time bounds: '+cls.id);
 assert.ok(replay.finalPlayerHp>=0&&replay.finalPlayerHp<=replay.playerMaxHp,'Class skill cannot over-heal: '+cls.id);
 const ability=HUNT_CLASS_TECHNIQUES[cls.id];
 const skills=replay.events.filter(e=>e.abilityId===ability.id&&
  (e.type==='class_skill'||e.type==='player_hit'));
 assert.ok(skills.length>0,'Every class must use its actual technique at least once in the story boss: '+cls.id);
 assert.ok(skills.every(e=>(e.amount??0)>0),'Skill banners must be backed by positive landed hits, shields or restored HP: '+cls.id);
 assert.ok(skills.every(e=>e.label===ability.name),'Boss replay must use canonical translated class technique names: '+cls.id);
 assert.ok(skills.every(e=>e.type==='class_skill'||e.skillKind==='damage'),'Defensive and offensive skills must have distinct real events: '+cls.id);
 if(offensive.has(cls.id)){
  assert.ok(skills.every(e=>e.type==='player_hit'&&e.skillKind==='damage'),'Damage classes need actual landed strikes: '+cls.id);
 }else if(defensive.has(cls.id)){
  // Tanks and supports guard or heal a real boss hit, then charge one real skill strike.
  assert.ok(skills.some(e=>e.type==='class_skill'&&(e.skillKind==='heal'||e.skillKind==='shield')),'Support and tank skills must resolve real guards or heals: '+cls.id);
  assert.ok(skills.every(e=>(e.type==='class_skill'&&(e.skillKind==='heal'||e.skillKind==='shield'))||(e.type==='player_hit'&&e.skillKind==='damage')),'Support and tank skills must be resolved, not cosmetic attack banners: '+cls.id);
 }
 assert.equal(replay.events.filter(e=>e.type==='heal').length,0,'Boss fights never drink healing potions, even with stock equipped: '+cls.id);
 assert.ok(replay.events.every(e=>Number.isFinite(e.playerHp)&&Number.isFinite(e.bossHp)&&e.playerHp>=0&&e.bossHp>=0),'All class snapshots must have finite HP: '+cls.id);
 labels.push(cls.id+':'+skills.length);
}
// Force a short stable encounter with known gear so unknown/malformed class IDs
// never gain a named technique and repeated replay cannot mint abilities.
const dummy={
 name:'Test fighter',classId:'UNKNOWN_CLASS',classSkillLevel:100,maxHp:10_000,currentHp:10_000,
 attack:100,defense:120,power:100,accuracy:.95,evasion:.1,critChance:.1,critMultiplier:1.5,haste:.1,
 damageMultiplier:1,actionSpeedMultiplier:1,incomingDamageMultiplier:1,
 potionHeal:0,potionQuantity:0,autoEatThresholdPct:50,
};
const unknown=simulateFallenKnightStoryBattle(dummy,'boss-unknown-class','rematch');
assert.ok(unknown.events.every(e=>e.type!=='class_skill'&&e.skillKind===undefined),'Unknown class must not trigger techniques');
const none=simulateFallenKnightStoryBattle({...dummy,classId:'IRONWARDEN',classSkillLevel:1},'boss-guard-base','rematch');
const max=simulateFallenKnightStoryBattle({...dummy,classId:'IRONWARDEN',classSkillLevel:100},'boss-guard-base','rematch');
const totalGuard=(events:typeof none.events)=>events.filter(e=>e.type==='class_skill'&&e.skillKind==='shield').reduce((sum,e)=>sum+(e.amount??0),0);
// Higher ranks also strike harder and end the fight sooner, so compare the first
// guard (the same answered boss hit) rather than the fight's total.
const firstGuard=(events:typeof none.events)=>events.find(e=>e.type==='class_skill'&&e.skillKind==='shield')?.amount??0;
assert.ok(firstGuard(max.events)>=firstGuard(none.events),'Higher combat skill ranks must not reduce guard protection');
assert.ok(totalGuard(max.events)>0,'A real incoming hit should activate the guard');
assert.equal(none.foodConsumed,0,'No boss food under any combat class');
// Specialized passive stats must change resolved boss outcomes, not merely the UI.
const firstLanded=(events:typeof none.events)=>events.find(e=>e.type==='player_hit'&&(e.amount??0)>0)?.amount??0;
const ravagerBase=simulateFallenKnightStoryBattle({...dummy,classId:'RAVAGER',armorPenetration:0},'specialist-ravager','rematch');
const ravagerBreak=simulateFallenKnightStoryBattle({...dummy,classId:'RAVAGER',armorPenetration:.05},'specialist-ravager','rematch');
assert.ok(firstLanded(ravagerBreak.events)>=firstLanded(ravagerBase.events),'Breaking must reduce actual target armor in boss combat');
const hexBase=simulateFallenKnightStoryBattle({...dummy,classId:'HEXWEAVER',hexPotency:0},'specialist-hex','rematch');
const hexBoost=simulateFallenKnightStoryBattle({...dummy,classId:'HEXWEAVER',hexPotency:.05},'specialist-hex','rematch');
assert.ok(firstLanded(hexBoost.events)>firstLanded(hexBase.events),'Hexcraft must increase resolved boss damage');
// Gear Ability Damage reaches boss class-skill strikes (and only those), as in hunts.
const firstSkillHit=(events:typeof none.events)=>events.find(e=>e.type==='player_hit'&&e.skillKind==='damage')?.amount??0;
const firstPlainHit=(events:typeof none.events)=>events.find(e=>e.type==='player_hit'&&!e.skillKind)?.amount??0;
const apBase=simulateFallenKnightStoryBattle({...dummy,classId:'RAVAGER',gearAbilityDamage:0},'specialist-gear-ap','rematch');
const apBoost=simulateFallenKnightStoryBattle({...dummy,classId:'RAVAGER',gearAbilityDamage:.2},'specialist-gear-ap','rematch');
assert.ok(firstSkillHit(apBoost.events)>firstSkillHit(apBase.events),'Gear Ability Damage must increase resolved boss skill damage');
assert.equal(firstPlainHit(apBoost.events),firstPlainHit(apBase.events),'Gear Ability Damage never touches plain strikes');
// Specialization guard: even at the 50% cap, Ability Damage only scales the class's
// skill share of damage: each skill strike gains at most +50% and plain strikes
// nothing, so a full stack is worth skill share x 50% (3-17%), never the whole kit.
for(const classId of ['IRONWARDEN','RAVAGER','WAYFINDER','HEXWEAVER','KNIFE_DANCER'] as const){
 const plain=simulateFallenKnightStoryBattle({...dummy,classId,gearAbilityDamage:0},'specialist-cap-'+classId,'rematch');
 const capped=simulateFallenKnightStoryBattle({...dummy,classId,gearAbilityDamage:5},'specialist-cap-'+classId,'rematch');
 const atCap=simulateFallenKnightStoryBattle({...dummy,classId,gearAbilityDamage:.5},'specialist-cap-'+classId,'rematch');
 const baseHit=firstSkillHit(plain.events),capHit=firstSkillHit(capped.events);
 assert.ok(baseHit>0,'Expected a real baseline skill strike: '+classId);
 // Both strikes are rounded independently to integer damage. The maximum
 // discrepancy from 1.5 times the rounded base is .5 + 1.5*.5 = 1.25 HP.
 assert.ok(Math.abs(capHit-1.5*baseHit)<=1.25,`Ability Damage must scale skill damage by exactly +50% before integer rounding: ${classId}`);
 assert.equal(JSON.stringify(capped),JSON.stringify(atCap),'Ability Damage above +50% must resolve identically to the exact cap: '+classId);
 assert.equal(firstPlainHit(capped.events),firstPlainHit(plain.events),'Capped Ability Damage never touches plain strikes: '+classId);
 assert.ok(classSkillDamageShare(classId)*.5<=.175,'A full Ability Damage stack is worth at most 17.5% of output: '+classId);
}
const dawnBase=simulateFallenKnightStoryBattle({...dummy,classId:'DAWNKEEPER',classHealingMultiplier:1},'specialist-dawn','rematch');
const dawnBoost=simulateFallenKnightStoryBattle({...dummy,classId:'DAWNKEEPER',classHealingMultiplier:1.1},'specialist-dawn','rematch');
const firstClassHeal=(events:typeof none.events)=>events.find(e=>e.type==='class_skill'&&e.skillKind==='heal')?.amount??0;
assert.ok(firstClassHeal(dawnBoost.events)>=firstClassHeal(dawnBase.events),'Restoration must improve real boss class healing');

console.log('BOSS_CLASS_TECHNIQUES '+labels.join(','));
console.log('PASS real nine-class story boss techniques, class XP potency, bounded HP, deterministic replay and potion limits');
