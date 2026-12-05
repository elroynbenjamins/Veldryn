/**
 * Candidate 2.0 kits for the three solo story bosses. Hidden review content:
 * no gameplay caller, no reward, no unlock. Numbers come from
 * hunt-balance-candidate.ts; this file owns the shape of each fight.
 *
 * Every boss has three acts:
 *   act 1  learn the telegraphed signature cast (it can be interrupted)
 *   act 2  the boss guards itself and changes the rules for a while
 *   act 3  the boss drops its guard: it hits harder and takes more damage
 * A standing wound takes a share of the fighter's max health all fight long.
 * It ignores armour and shields, so no class can simply sit the fight out.
 *
 * STORY_BOSS_PRESENTATION_V2 lists a name, a short telegraph line and an
 * animation cue id for every ability and act. The cue ids are a contract for
 * the client; no client code reads them yet.
 */
import type {AbilityDefinition,BossPhaseDefinition,CombatantDefinition,DamageType} from '../types';

export type StoryBossKitIdV2='FALLEN_KNIGHT'|'BOSS_002'|'BOSS_003';
export interface StoryBossKitTuningV2{
 level:number;maxHp:number;attackPower:number;defense:number;
 /** Standing wound: percent of the target's max health per 2s tick, all fight. */
 woundPctPerTick:number;
 /** Extra boss damage from act 2 and (on top) from act 3. */
 act2DamagePct:number;act3DamagePct:number;
}
export interface StoryBossCueV2{id:string;kind:'cast'|'wound'|'act';name:string;telegraph:string;animationCue:string;counterplay:string}

const FIGHT_MS=600000;
const cast=(id:string,name:string,cooldownMs:number,castTimeMs:number,priority:number,effects:AbilityDefinition['effects']):AbilityDefinition=>
 ({id,name,cooldownMs,castTimeMs,priority,target:'current_target',effects,interruptible:true});
const wound=(id:string,name:string,pct:number,tag:string):AbilityDefinition=>
 ({id,name,cooldownMs:10000,castTimeMs:0,priority:97,target:'current_target',interruptible:false,
  effects:[{kind:'dot',coeff:0,targetMaxHpPct:pct/100,damageType:'true',tag,tickMs:2000,durationMs:10000}]});
const act=(id:string,name:string,hpPct:number,target:BossPhaseDefinition['target'],effects:BossPhaseDefinition['effects']):BossPhaseDefinition=>({id,name,hpPct,target,effects});

type Kit={name:string;basicAttackMs:number;basicAttackCoeff:number;element:DamageType;
 build(t:StoryBossKitTuningV2):{abilities:AbilityDefinition[];phases:BossPhaseDefinition[]};cues:readonly StoryBossCueV2[]};

const KITS:Readonly<Record<StoryBossKitIdV2,Kit>>={
 // A duel. Act 2 punishes hitting into his guard; act 3 is an all-out exchange.
 FALLEN_KNIGHT:{name:'Fallen Knight',basicAttackMs:2800,basicAttackCoeff:.75,element:'physical',
  build:t=>({
   abilities:[
    cast('SB_KNIGHT_CLEAVE','Oathbreaker Cleave',8500,1400,90,[{kind:'damage',coeff:1.35,damageType:'physical'}]),
    cast('SB_KNIGHT_SHIELD_BASH','Shield Bash',15500,1100,75,[{kind:'damage',coeff:.6,damageType:'physical'},{kind:'debuff',tag:'damage_done',value:-.1,durationMs:4000,removable:true}]),
    wound('SB_KNIGHT_BROKEN_OATH','Broken Oath',t.woundPctPerTick,'broken_oath')],
   phases:[
    act('SB_KNIGHT_ACT2','Last Stand',.65,'self',[{kind:'shield',flat:Math.round(t.maxHp*.05),shieldReflectPct:.15},{kind:'buff',tag:'damage_done',value:t.act2DamagePct,durationMs:FIGHT_MS}]),
    act('SB_KNIGHT_ACT3','Shattered Oath',.30,'self',[{kind:'buff',tag:'damage_done',value:t.act3DamagePct,durationMs:FIGHT_MS},{kind:'buff',tag:'haste',value:.15,durationMs:FIGHT_MS},{kind:'debuff',tag:'damage_taken',value:.12,durationMs:FIGHT_MS}])],
  }),
  cues:[
   {id:'SB_KNIGHT_CLEAVE',kind:'cast',name:'Oathbreaker Cleave',telegraph:'He drags the greatsword back over his shoulder.',animationCue:'knight.cleave.windup',counterplay:'Interrupt it, or have a shield up when it lands.'},
   {id:'SB_KNIGHT_SHIELD_BASH',kind:'cast',name:'Shield Bash',telegraph:'His shield arm tenses.',animationCue:'knight.bash.windup',counterplay:'Interrupt it; a hit leaves you dealing 10% less damage for 4s.'},
   {id:'SB_KNIGHT_BROKEN_OATH',kind:'wound',name:'Broken Oath',telegraph:'A dull red brand burns on your chest.',animationCue:'knight.oath.brand',counterplay:'Cannot be blocked. The longer the duel, the more it takes.'},
   {id:'SB_KNIGHT_ACT2',kind:'act',name:'Last Stand',telegraph:'He drops to one knee behind his shield.',animationCue:'knight.act2.kneel',counterplay:'His guard returns part of every hit until it breaks.'},
   {id:'SB_KNIGHT_ACT3',kind:'act',name:'Shattered Oath',telegraph:'He hurls the shield aside and grips the sword in both hands.',animationCue:'knight.act3.shield_throw',counterplay:'He strikes faster and harder but takes 12% more damage. Finish it.'}]},
 // Heat. Act 2 softens armour; act 3 is a sandstorm that slows the fighter.
 BOSS_002:{name:'The Sand Tyrant',basicAttackMs:2800,basicAttackCoeff:.75,element:'fire',
  build:t=>({
   abilities:[
    cast('SB_TYRANT_CHARGE','Tyrant Charge',9000,1600,90,[{kind:'damage',coeff:1.5,damageType:'physical'}]),
    cast('SB_TYRANT_PILLAR','Solar Pillar',13000,1500,85,[{kind:'damage',coeff:.7,damageType:'fire'},{kind:'dot',coeff:.13,damageType:'fire',tag:'burn',durationMs:6000,tickMs:2000}]),
    wound('SB_TYRANT_SCORCHED_SANDS','Scorched Sands',t.woundPctPerTick,'scorched_sands')],
   phases:[
    act('SB_TYRANT_ACT2','Crown of Pillars',.66,'self',[{kind:'shield',flat:Math.round(t.maxHp*.07)},{kind:'buff',tag:'damage_done',value:t.act2DamagePct,durationMs:FIGHT_MS}]),
    act('SB_TYRANT_ACT2_HEAT','Molten Air',.66,'current_target',[{kind:'debuff',tag:'defense_pct',value:-.15,durationMs:20000,removable:true}]),
    act('SB_TYRANT_ACT3','Tyrant Sandstorm',.33,'self',[{kind:'buff',tag:'damage_done',value:t.act3DamagePct,durationMs:FIGHT_MS},{kind:'debuff',tag:'damage_taken',value:.10,durationMs:FIGHT_MS}]),
    act('SB_TYRANT_ACT3_SAND','Blinding Sand',.33,'current_target',[{kind:'debuff',tag:'haste',value:-.10,durationMs:15000,removable:true}])],
  }),
  cues:[
   {id:'SB_TYRANT_CHARGE',kind:'cast',name:'Tyrant Charge',telegraph:'He lowers his horned crown and paws the sand.',animationCue:'tyrant.charge.windup',counterplay:'Interrupt it, or have a shield up when it lands.'},
   {id:'SB_TYRANT_PILLAR',kind:'cast',name:'Solar Pillar',telegraph:'A ring of light opens under your feet.',animationCue:'tyrant.pillar.ring',counterplay:'Interrupt it; a hit leaves a burn for 6s. Fire resistance helps.'},
   {id:'SB_TYRANT_SCORCHED_SANDS',kind:'wound',name:'Scorched Sands',telegraph:'The arena floor shimmers with heat.',animationCue:'tyrant.sands.shimmer',counterplay:'Cannot be blocked. The longer the fight, the more it takes.'},
   {id:'SB_TYRANT_ACT2',kind:'act',name:'Crown of Pillars',telegraph:'Pillars of sunfire rise around him.',animationCue:'tyrant.act2.pillars',counterplay:'Break his ward. Your armour is 15% weaker for 20s (cleansable).'},
   {id:'SB_TYRANT_ACT3',kind:'act',name:'Tyrant Sandstorm',telegraph:'He tears the crown apart and the storm closes in.',animationCue:'tyrant.act3.sandstorm',counterplay:'You act 10% slower for 15s (cleansable); he takes 10% more damage.'}]},
 // Cold. Act 2 chills the fighter while the wyrm is warded; act 3 is the storm.
 BOSS_003:{name:'Frost Wyrm',basicAttackMs:2800,basicAttackCoeff:.75,element:'ice',
  build:t=>({
   abilities:[
    cast('SB_WYRM_BREATH','Frost Breath',9500,1800,90,[{kind:'damage',coeff:1.65,damageType:'ice'}]),
    cast('SB_WYRM_DIVE','Wyrm Dive',14500,1700,85,[{kind:'damage',coeff:1.1,damageType:'physical'},{kind:'debuff',tag:'damage_taken',value:.09,durationMs:5000,removable:true}]),
    cast('SB_WYRM_PRISON','Ice Prison Collapse',21000,2000,88,[{kind:'damage',coeff:.75,damageType:'ice'},{kind:'dot',coeff:.15,damageType:'ice',tag:'frostbite',durationMs:6000,tickMs:2000}]),
    wound('SB_WYRM_DEEP_FROST','Deep Frost',t.woundPctPerTick,'deep_frost')],
   phases:[
    act('SB_WYRM_ACT2','Airborne Hunt',.68,'self',[{kind:'shield',flat:Math.round(t.maxHp*.08)},{kind:'buff',tag:'damage_done',value:t.act2DamagePct,durationMs:FIGHT_MS}]),
    act('SB_WYRM_ACT2_CHILL','Chilled to the Bone',.68,'current_target',[{kind:'debuff',tag:'haste',value:-.12,durationMs:15000,removable:true}]),
    act('SB_WYRM_ACT3','Wyrmstorm',.32,'self',[{kind:'buff',tag:'damage_done',value:t.act3DamagePct,durationMs:FIGHT_MS},{kind:'debuff',tag:'damage_taken',value:.10,durationMs:FIGHT_MS}]),
    act('SB_WYRM_ACT3_RIME','Rime Shatter',.32,'current_target',[{kind:'debuff',tag:'crit_taken',value:.10,durationMs:20000,removable:true}])],
  }),
  cues:[
   {id:'SB_WYRM_BREATH',kind:'cast',name:'Frost Breath',telegraph:'It rears back and frost gathers in its throat.',animationCue:'wyrm.breath.inhale',counterplay:'Interrupt it, or have a shield up. Ice resistance helps.'},
   {id:'SB_WYRM_DIVE',kind:'cast',name:'Wyrm Dive',telegraph:'Its shadow sweeps over you.',animationCue:'wyrm.dive.shadow',counterplay:'Interrupt it; a hit makes you take 9% more damage for 5s.'},
   {id:'SB_WYRM_PRISON',kind:'cast',name:'Ice Prison Collapse',telegraph:'Ice spires close in around you.',animationCue:'wyrm.prison.spires',counterplay:'Interrupt it; a hit leaves frostbite for 6s.'},
   {id:'SB_WYRM_DEEP_FROST',kind:'wound',name:'Deep Frost',telegraph:'Your breath hangs white; your hands go numb.',animationCue:'wyrm.frost.numb',counterplay:'Cannot be blocked. The longer the fight, the more it takes.'},
   {id:'SB_WYRM_ACT2',kind:'act',name:'Airborne Hunt',telegraph:'It takes wing behind a wall of driven snow.',animationCue:'wyrm.act2.takeoff',counterplay:'Break its ward. You act 12% slower for 15s (cleansable).'},
   {id:'SB_WYRM_ACT3',kind:'act',name:'Wyrmstorm',telegraph:'It crashes down and the blizzard breaks loose.',animationCue:'wyrm.act3.landing',counterplay:'It crits you more easily for 20s (cleansable) but takes 10% more damage.'}]},
};

export const STORY_BOSS_PRESENTATION_V2:Readonly<Record<StoryBossKitIdV2,readonly StoryBossCueV2[]>>=
 Object.freeze({FALLEN_KNIGHT:KITS.FALLEN_KNIGHT.cues,BOSS_002:KITS.BOSS_002.cues,BOSS_003:KITS.BOSS_003.cues});

export function createStoryBossCandidateV2(id:StoryBossKitIdV2,t:StoryBossKitTuningV2):{enemy:CombatantDefinition;element:DamageType;releaseEnabled:false}{
 const kit=KITS[id];
 if(!kit||![t.level,t.maxHp,t.attackPower,t.defense,t.woundPctPerTick,t.act2DamagePct,t.act3DamagePct].every(Number.isFinite)||
    t.maxHp<=0||t.attackPower<=0||t.defense<0||t.woundPctPerTick<0||t.woundPctPerTick>5||t.act2DamagePct<0||t.act3DamagePct<0)
  throw Error('invalid_story_boss_candidate');
 const {abilities,phases}=kit.build(t);
 return {element:kit.element,releaseEnabled:false,enemy:{id,name:kit.name,team:'enemies',role:'enemy',boss:true,level:t.level,
  stats:{maxHp:t.maxHp,attackPower:t.attackPower,defense:t.defense,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0},
  basicAttackMs:kit.basicAttackMs,basicAttackCoeff:kit.basicAttackCoeff,abilities,phases,tags:['qa:story-boss-candidate']}};
}
