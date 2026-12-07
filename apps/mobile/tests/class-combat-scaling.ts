import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {CLASS_COMBAT_SCALING,LEGACY_POWER_WEIGHTS,LEGACY_RATING_WEIGHTS,classScaledOffense,classScaledPower,classScaledRating} from '../src/core/class-stat-identity';
import {CLASS_COMBAT_STYLES} from '../src/core/class-combat';
import {createCharacter,effectiveStats,newGame} from '../src/core/game';
import {classCombatSkillTotalXpAtLevel} from '../src/core/progression';
import {classSkillsFor} from '../src/content/class-skills';
import {FALLEN_KNIGHT_SKILL_KITS} from '../src/core/story-boss';
import type {ClassId,GameState} from '../src/core/types';

const almost=(actual:number,expected:number,message:string)=>
 assert.ok(Math.abs(actual-expected)<1e-6,`${message}: ${actual} vs ${expected}`);
const legacyPower=(a:number,d:number,h:number)=>LEGACY_POWER_WEIGHTS.attack*a+LEGACY_POWER_WEIGHTS.defense*d+LEGACY_POWER_WEIGHTS.hp*h;
const legacyRating=(a:number,d:number,h:number)=>LEGACY_RATING_WEIGHTS.attack*a+LEGACY_RATING_WEIGHTS.defense*d+LEGACY_RATING_WEIGHTS.hp*h;

assert.equal(CLASSES.length,9,'all playable classes must be scaled');
for(const cls of CLASSES){
 const label=cls.id,scaling=CLASS_COMBAT_SCALING[cls.id];
 assert.ok(!!scaling,label+' must have a combat scaling vector');
 almost(scaling.shares[0]+scaling.shares[1]+scaling.shares[2],1,label+' shares must sum to 1');
 for(const share of scaling.shares)assert.ok(share>=0&&share<=1,label+' shares must be fractions');

 if(cls.role!=='Damage'){
  // A Tank or Support must draw most of its throughput from Defense and HP, or this
  // whole mechanism has regressed to Attack-led scaling with extra steps.
  assert.ok(scaling.shares[1]+scaling.shares[2]>=.55,
   label+' Tanks and Supports must draw the majority of throughput from Defense and HP, got '+(scaling.shares[1]+scaling.shares[2]).toFixed(3));
  assert.ok(scaling.scaled&&scaling.shares[1]>0&&scaling.shares[2]>0,label+' scaled-role offense must read Defense and HP');
  // The flat per-class hunt multiplier is replaced by the conversion, not stacked with it.
  assert.equal(CLASS_COMBAT_STYLES[cls.id].soloHuntDamageMultiplier,1,
   label+' scaled-role solo-hunt offense must come from scaling, not a flat multiplier');
  // Supports are the HP-and-ability-power role: HP must be a real share of the
  // vector, and ability power a real third axis. damageShare is what decides how
  // much of their output flows through skill strikes, and so what gear/tonic
  // Ability Damage is worth to them; Tanks sit far below this.
  if(cls.role==='Support'){
   assert.ok(scaling.shares[2]>=.3,label+' Support HP share must be substantial, got '+scaling.shares[2].toFixed(3));
   const tankShares=CLASSES.filter(row=>row.role==='Tank').map(row=>FALLEN_KNIGHT_SKILL_KITS[row.id].damageShare);
   assert.ok(FALLEN_KNIGHT_SKILL_KITS[cls.id].damageShare>Math.max(...tankShares),
    label+' Support ability power must outweigh every Tank, damageShare '+FALLEN_KNIGHT_SKILL_KITS[cls.id].damageShare);
  }
 }else{
  // Damage classes keep Attack as their scaling stat, exactly.
  assert.equal(scaling.scaled,false,label+' Damage must not use the per-class form');
  assert.deepEqual([...scaling.shares],[1,0,0],label+' Damage draws throughput from Attack alone');
  for(const [a,d,h] of [[100,50,300],[7,3,19],[512.5,331.25,1480.75]]){
   almost(classScaledOffense(cls.id,a,d,h),a,label+' offense is Attack');
   almost(classScaledPower(cls.id,a,d,h),legacyPower(a,d,h),label+' power is unchanged');
   almost(classScaledRating(cls.id,a,d,h),legacyRating(a,d,h),label+' rating is unchanged');
  }
 }

 // Normalization: at this class's own reference spread the projections reproduce
 // today's numbers, so the change is a re-attribution and not a buff.
 const {defensePerAttack,hpPerAttack}=scaling.reference;
 if(defensePerAttack>0){
  for(const attack of [1,37,214.5]){
   const defense=attack*defensePerAttack,hp=attack*hpPerAttack;
   almost(classScaledPower(cls.id,attack,defense,hp),legacyPower(attack,defense,hp),label+' power is unchanged at its reference spread');
   almost(classScaledRating(cls.id,attack,defense,hp),legacyRating(attack,defense,hp),label+' rating is unchanged at its reference spread');
   almost(classScaledOffense(cls.id,attack,defense,hp),attack*scaling.offenseAtReference,label+' offense is its reference value at the reference spread');
  }
 }

 // The shares are elasticities: a 1% rise in one stat must raise throughput by
 // share% at EVERY spread, not only at the reference one. This is what keeps a new
 // gear paradigm from quietly re-weighting a role, as the old linear form allowed.
 if(scaling.scaled){
  for(const [a,d,h] of [[100,200,600],[640,2800,9000],[1200,180,17000]]){
   const base=classScaledOffense(cls.id,a,d,h),step=1.0001;
   const elasticity=(moved:number)=>Math.log(moved/base)/Math.log(step);
   almost(elasticity(classScaledOffense(cls.id,a*step,d,h))
    +elasticity(classScaledOffense(cls.id,a,d*step,h))
    +elasticity(classScaledOffense(cls.id,a,d,h*step)),1,label+' elasticities must sum to 1 at any spread');
   assert.ok(Math.abs(elasticity(classScaledOffense(cls.id,a,d*step,h))-scaling.shares[1])<1e-3,
    label+' Defense elasticity must equal its share at any spread');
   assert.ok(Math.abs(elasticity(classScaledOffense(cls.id,a,d,h*step))-scaling.shares[2])<1e-3,
    label+' HP elasticity must equal its share at any spread');
  }
  // A uniform gear upgrade must scale throughput proportionally for every class,
  // so no role gains or loses ground purely from gear tier inflation.
  for(const k of [1.5,4,12])
   almost(classScaledOffense(cls.id,100*k,200*k,600*k)/classScaledOffense(cls.id,100,200,600),k,
    label+' a uniform stat upgrade must scale throughput proportionally');
 }

 // Zero and malformed inputs must never produce NaN or negative throughput.
 for(const [a,d,h] of [[0,0,0],[-5,-5,-5],[Number.NaN,1,1],[Number.POSITIVE_INFINITY,0,0]]){
  for(const value of [classScaledOffense(cls.id,a,d,h),classScaledPower(cls.id,a,d,h),classScaledRating(cls.id,a,d,h)])
   assert.ok(Number.isFinite(value)&&value>=0,label+' scaling must stay finite and non-negative');
 }
}

// The defect this replaced: Defense and HP had to actually move a Tank's damage,
// and must still not move a Damage class's.
for(const cls of CLASSES){
 const base=classScaledOffense(cls.id,100,200,600);
 const moreDefense=classScaledOffense(cls.id,100,260,600),moreHp=classScaledOffense(cls.id,100,200,780);
 if(cls.role!=='Damage'){
  assert.ok(moreDefense>base*1.01,cls.id+' stacking Defense must raise throughput');
  assert.ok(moreHp>base*1.01,cls.id+' stacking HP must raise throughput');
 }else{
  almost(moreDefense,base,cls.id+' Defense must not change Attack-scaled throughput');
  almost(moreHp,base,cls.id+' HP must not change Attack-scaled throughput');
 }
 assert.ok(classScaledOffense(cls.id,130,200,600)>base,cls.id+' Attack must always still raise throughput');
}

// Guardcraft and Warding grant Defense and Ward and never Attack. Before per-class
// scaling, Ironwarden and Bastion were the only classes whose mastery could not move
// their damage at all. Through the real stat pipeline it now must.
const maxed=(state:GameState,classId:ClassId):GameState=>({...state,character:{...state.character!,
 classSkills:classSkillsFor(classId).map(skill=>({skillId:skill.id,xp:classCombatSkillTotalXpAtLevel(100),level:100}))}});
for(const cls of CLASSES){
 const fresh=createCharacter(newGame(0),cls.id,'Mastery');
 const untrained=effectiveStats(fresh),trained=effectiveStats(maxed(fresh,cls.id));
 assert.ok(trained.offense>untrained.offense*1.01,
  cls.id+' maxed class mastery must raise combat throughput: '+untrained.offense.toFixed(2)+' -> '+trained.offense.toFixed(2));
}
console.log('PASS: per-class combat scaling -- Tanks and Supports scale by Defense and HP, Supports also by ability power, Damage unchanged, mastery moves every class');
