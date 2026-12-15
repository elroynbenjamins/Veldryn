/**
 * 2.0 hunt simulator: the mobile hunt roster fought inside the hidden 2.0
 * combat engine with Launch60 candidate classes, skills, choice nodes and
 * source-linked candidate equipment. Read-only analysis. Nothing here grants
 * items, mounts 2.0 or is approved release balance: class start stats, gear
 * budgets and enemy secondary stats are the same review candidates the
 * backend tier matrix uses (choice-progression-tier-matrix.ts, source mode).
 *
 * Run through tools/combat-v2-hunt-sim.mjs (bundles this file; JSON on stdout).
 */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {MONSTERS,REGIONAL_CHAPTER_NEW_MONSTER_IDS,type MonsterDef} from '../apps/mobile/src/content/monsters';
import {characterCombatXpScale} from '../apps/mobile/src/core/combat-progression-pacing';
import {launchPlayer} from '../backend/src/server/combat/content/launch-combat';
import type {AbilityDefinition,CombatInput,CombatStats,CombatantDefinition,DamageType} from '../backend/src/server/combat/types';
import {selectMasteryReviewSkillsDraft} from '../backend/src/server/combat/v2/stat-tree-mastery-skill-kits-draft';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../backend/src/server/combat/v2/skill-catalog';
import {BUILD_RULES_V2,CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2,type EquipmentInstanceV2} from '../backend/src/server/combat/v2/build-contract';
import {choiceClassStatsAtLevelV2} from '../backend/src/server/combat/v2/choice-progression-class-curve';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from '../backend/src/server/combat/v2/choice-progression-engine-authority';
import {simulateUnifiedEquipmentCombatV2,prepareMasteryEquipmentEncounterReviewV2,type TrustedEquipmentRuntimeV2} from '../backend/src/server/combat/v2/unified-equipment-encounter';
import {masteryProgressionBuildFixturesDraft,type MasteryBuildFixtureDraft} from '../backend/src/server/combat/v2/stat-tree-mastery-build-fixtures';
import {runMasteryContentCaseDraft,type MasteryContentAllocationDraft} from '../backend/src/server/combat/v2/stat-tree-mastery-content-review-draft';
import {CANDIDATE_MASTERY_POLICY} from '../backend/src/server/combat/v2/stat-tree-mastery-migration-draft';
import {LAUNCH_ZONE_BANDS} from '../backend/src/server/progression/v2/combat-launch-balance';
import type {VerifiedSkillBuildV2} from '../backend/src/server/combat/v2/skill-effects';
import {EQUIPMENT_AFFIXES_V2} from '../backend/src/server/combat/v2/equipment-affixes';
import type {EquipmentAffixIdV2,ServerAffixPolicyV2,TrustedEquipmentItemAffixesV2} from '../backend/src/server/combat/v2/equipment-affixes';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from '../backend/src/server/combat/v2/equipment-base-stats';
import {equipmentQualityMultiplierV2} from '../backend/src/server/combat/v2/equipment-scaling-policy';
import {candidateEnemyElementsV2} from '../backend/src/server/combat/v2/choice-enemy-elements';
import {chooseReviewPath,PATHS,type PathKind} from '../backend/src/server/combat/v2/__tests__/choice-progression-paths-review';
import {candidateLoadoutV2,type CandidatePieceV2} from '../backend/src/server/combat/v2/__tests__/choice-equipment-budget-review';
import {HUNT_BALANCE_CANDIDATE_V2,candidateClassStatsAtLevelV2,candidateGearStatFactorV2,candidateHuntEnemyStatsV2,candidateHuntGoldScaleV2,candidateHuntXpScaleV2,candidateOffenseScaleBpsV2,type HuntBalanceKnobsV2,type StoryBossIdV2} from '../backend/src/server/combat/v2/hunt-balance-candidate';
import {createStoryBossCandidateV2} from '../backend/src/server/combat/v2/story-boss-kit-candidate';
import {applyCharacterCompanionAssist} from '../backend/src/server/companions/character-assist';
import type {OwnedCompanionSnapshot} from '../backend/src/server/companions/domain';
import {COMBAT_LEVEL_CAP_V2,combatXpForNextLevelV2} from '../backend/src/server/progression/v2/combat-xp-curve';
import {LAUNCH_MOBILE_HUNT_LEVELS,LAUNCH_TIER_WEAR_FLOORS} from '../backend/src/server/progression/v2/combat-launch-balance';

type Arm='unallocated'|PathKind;
type Region='asterfall'|'sunscar'|'frostmarch';
type Tier=1|2|3|4|5;
const env=process.env;
const MASTERY_REVIEW=env.VELDRYN_V2_SIM_MASTERY==='1';
const list=(v:string|undefined)=>v?v.split(',').map(s=>s.trim()).filter(Boolean):undefined;
const SEEDS=Math.max(1,Math.min(20,Number(env.VELDRYN_V2_SIM_SEEDS??'3')|0));
const ONLY_MONSTERS=list(env.VELDRYN_V2_SIM_MONSTERS),ONLY_CLASSES=list(env.VELDRYN_V2_SIM_CLASSES);
const ARMS=(list(env.VELDRYN_V2_SIM_ARMS)??['unallocated','offense','defense']) as Arm[];
const LEVEL_OFFSET=Number(env.VELDRYN_V2_SIM_LEVEL_OFFSET??'0')|0; // player level relative to the hunt level
const DETAIL=env.VELDRYN_V2_SIM_DETAIL==='1';
const MAX_FIGHT_MS=300000;
// Story bosses are fought with one preparation tonic and one combat companion; no healing potions. 0 = neither (shows the bare wall).
const BOSS_AIDS=env.VELDRYN_V2_SIM_BOSS_AIDS!=='0';
// baseline = the untuned 2.0 review numbers against shipped monster stats.
// candidate = hunt-balance-candidate.ts (class growth, gear, 2.0 enemy stats) plus tank/support secondary offense.
const PROFILE=(env.VELDRYN_V2_SIM_PROFILE??'candidate') as 'baseline'|'candidate';
if(PROFILE!=='baseline'&&PROFILE!=='candidate')throw Error('invalid_sim_profile');
const CANDIDATE=PROFILE==='candidate';
// Tuning only: JSON overrides for individual knobs. Frozen values live in hunt-balance-candidate.ts.
const KNOBS:HuntBalanceKnobsV2={...HUNT_BALANCE_CANDIDATE_V2.knobs,...(env.VELDRYN_V2_SIM_KNOBS?JSON.parse(env.VELDRYN_V2_SIM_KNOBS):{})};
// Mirrors SEARCH_RANGES in apps/mobile/src/core/ordinary-hunt.ts (not exported). Midpoint is used.
const SEARCH_RANGES:Readonly<Record<string,readonly [number,number]>>={Greenfields:[3,6],Silverbrook:[3,6],'Ironwood Forest':[4,7],'Old Mines':[5,8],"King's Road":[5,8],Sunscar:[6,10],Frostmarch:[7,11]};
const ONLY_GEAR=list(env.VELDRYN_V2_SIM_GEAR);
// Stat-variant rare sets: same pieces, quality and one 3-point affix per slot as q75-rare, but the affix follows a theme
// wherever the slot can roll it (EQUIPMENT_AFFIXES_V2 slots); other slots keep the plain attack/defense/health affix.
// Variants only run when named in VELDRYN_V2_SIM_GEAR.
type GearProfile={id:string;quality:number;rarity:'common'|'rare';theme?:readonly EquipmentAffixIdV2[]};
const GEAR_VARIANTS:readonly GearProfile[]=[
 {id:'q75-rare-crit',quality:75,rarity:'rare',theme:['crit_rate_pp','crit_damage_pct']},
 {id:'q75-rare-haste',quality:75,rarity:'rare',theme:['haste_pp']},
 {id:'q75-rare-pen',quality:75,rarity:'rare',theme:['penetration_pp']},
 {id:'q75-rare-ability',quality:75,rarity:'rare',theme:['ability_damage_pct']},
 {id:'q75-rare-ward',quality:75,rarity:'rare',theme:['ward_pp','tenacity_pp']},
 {id:'q75-rare-evasion',quality:75,rarity:'rare',theme:['evasion_pp']},
 {id:'q75-rare-sustain',quality:75,rarity:'rare',theme:['shield_strength_pct','class_healing_pct']}];
const GEAR_PROFILES:GearProfile[]=[{id:'q25-common',quality:25,rarity:'common'},{id:'q75-common',quality:75,rarity:'common'},{id:'q75-rare',quality:75,rarity:'rare'},...GEAR_VARIANTS].filter(g=>ONLY_GEAR?ONLY_GEAR.includes(g.id):!g.theme);

const root=process.cwd();
function loadPieces():CandidatePieceV2[]{
 const s=JSON.parse(readFileSync(resolve(root,'docs/2-0/choice-equipment-source-review-v1.json'),'utf8'));
 const t=JSON.parse(readFileSync(resolve(root,'docs/2-0/choice-equipment-t5-budget-candidates-v1.json'),'utf8'));
 if(s.releaseActivation!==false||t.releaseActivation!==false)throw Error('candidate_equipment_must_be_inactive');
 return [...s.forge,...t.rows];
}
const pieces=loadPieces();
const keys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
const ceilings=Object.fromEntries(keys.map(k=>[k,1e8])) as Record<keyof CombatStats,number>;
const affixLimits=Object.fromEntries(['attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct','accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct','class_healing_pct','hex_potency_pct','tenacity_pp','ability_damage_pct','forge_healing_power_pct'].map(k=>[k,{min:.01,max:.1}])) as ServerAffixPolicyV2['limits'];
// Candidate class start stats, identical to the backend tier matrix.
const statsFor=(role:string):CombatStats=>({
 maxHp:role==='tank'?180:role==='support'?135:115,
 attackPower:role==='damage'?28:role==='tank'?20:18,
 healingPower:role==='support'?29:role==='tank'?12:8,
 defense:role==='tank'?24:role==='support'?15:11,
 accuracy:440,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
});
const round=(v:number,d=2)=>{const f=10**d;return Math.round(v*f)/f;};
const mean=(a:readonly number[])=>a.length?a.reduce((n,x)=>n+x,0)/a.length:0;
const median=(a:readonly number[])=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2;};

const launchLevels=new Map<string,number>(LAUNCH_MOBILE_HUNT_LEVELS.map(h=>[h.id,h.level]));
const tierForLevel=(level:number):Tier=>([5,4,3,2,1] as const).find(t=>level>=LAUNCH_TIER_WEAR_FLOORS[t])??1;
const launchRegions=new Map<string,Region>(LAUNCH_MOBILE_HUNT_LEVELS.map(h=>{
 const z=LAUNCH_ZONE_BANDS.find(b=>b.id===h.zoneId);
 if(!z)throw Error('hunt_sim_launch_zone_missing:'+h.id);
 return [h.id,z.region==='SUNSCAR'?'sunscar':'frostmarch'] as const;
}));
const regionOf=(zone:string):Region=>zone==='Sunscar'?'sunscar':zone==='Frostmarch'?'frostmarch':'asterfall';
type Hunt={monster:MonsterDef;huntLevel:number;playerLevel:number;tier:Tier;region:Region;kind:'normal'|'elite'|'boss';reference?:true;storyBoss?:CombatantDefinition};
const hunts:Hunt[]=MONSTERS.filter(m=>!m.boss&&(Object.hasOwn(SEARCH_RANGES,m.zone)||(MASTERY_REVIEW&&launchRegions.has(m.id)))&&(!ONLY_MONSTERS||ONLY_MONSTERS.includes(m.id))).map(monster=>{
 const huntLevel=launchLevels.get(monster.id)??Math.min(25,monster.level);
 const playerLevel=Math.max(1,Math.min(COMBAT_LEVEL_CAP_V2,huntLevel+LEVEL_OFFSET));
 return {monster,huntLevel,playerLevel,tier:tierForLevel(playerLevel),region:(MASTERY_REVIEW?launchRegions.get(monster.id):undefined)??regionOf(monster.zone),kind:REGIONAL_CHAPTER_NEW_MONSTER_IDS.has(monster.id)?'elite' as const:'normal' as const};
}).sort((a,b)=>a.huntLevel-b.huntLevel||a.monster.id.localeCompare(b.monster.id));
// Calibration rows: the backend tier matrix's own synthetic normal foe, fought
// at the last level each gear tier is worn. Shows what the 2.0 candidate
// numbers were sized against; excluded from class and gear aggregates.
const REFERENCE_SCALE=[1,1.8,2.7,3.8,5.2] as const,REFERENCE_LEVELS=[12,25,35,44,59] as const;
if(!ONLY_MONSTERS)for(const tier of [1,2,3,4,5] as const){
 const m=REFERENCE_SCALE[tier-1],level=REFERENCE_LEVELS[tier-1];
 hunts.push({reference:true,huntLevel:level,playerLevel:level,tier,region:tier<=2?'asterfall':tier<=4?'sunscar':'frostmarch',kind:'normal',
  monster:{id:'REFERENCE_T'+tier,name:'Tier matrix synthetic normal T'+tier,level,hp:Math.round(450*m),attack:Math.round(180*m)/10,defense:Math.round(350*m)/10,xp:0,gold:0,secondsPerKill:0,unlockLevel:level,zone:'Reference',drops:[]} as MonsterDef});
}
// Solo story bosses: the candidate 2.0 kits (three acts, telegraphed casts, a standing wound) with the candidate's numbers. No search time, no XP.
if(CANDIDATE)for(const [id,b] of Object.entries(KNOBS.storyBosses) as [StoryBossIdV2,HuntBalanceKnobsV2['storyBosses'][StoryBossIdV2]][]){
 if(ONLY_MONSTERS&&!ONLY_MONSTERS.includes(id))continue;
 const built=createStoryBossCandidateV2(id,b);
 hunts.push({storyBoss:built.enemy,huntLevel:b.level,playerLevel:b.level,tier:b.gearTier as Tier,region:id==='FALLEN_KNIGHT'?'asterfall':id==='BOSS_002'?'sunscar':'frostmarch',kind:'boss',
  monster:{id,name:built.enemy.name,level:b.level,hp:b.maxHp,attack:b.attackPower,defense:b.defense,xp:0,gold:0,secondsPerKill:0,unlockLevel:b.level,zone:'Story boss',drops:[]} as MonsterDef});
}
const rosterHunts=hunts.filter(h=>!h.reference&&!h.storyBoss);

// Per-fighter conditions of a solo story-boss fight, emulated as fight-long effects cast by the boss at the start:
//  - solo rule: the healing and shields a lone fighter gives themself keep only a per-role share
//  - tonic: damage classes drink a Ward tonic (less damage taken), tanks and supports a Vigor tonic (more damage dealt)
// In a one-on-one fight "boss deals X% less" equals "fighter takes X% less", and likewise for damage dealt.
function soloBossConditions(enemy:CombatantDefinition,role:'tank'|'damage'|'support',tonicPct:number):CombatantDefinition{
 const cut=1-KNOBS.soloBossSelfSustainKept[role],extra:AbilityDefinition[]=[];
 if(cut>0)extra.push({id:'SIM_SOLO_SUSTAIN_RULE',name:'Fighting alone',cooldownMs:10000,castTimeMs:0,priority:100,interruptible:false,target:'current_target',effects:[
  {kind:'debuff',tag:'healing_received',value:-cut,durationMs:10000},{kind:'debuff',tag:'shield_received',value:-cut,durationMs:10000}]});
 const stealCut=1-KNOBS.soloBossLifestealKept[role];
 if(stealCut>0)extra.push({id:'SIM_SOLO_LIFESTEAL_RULE',name:'Fighting alone (life steal)',cooldownMs:10000,castTimeMs:0,priority:100,interruptible:false,target:'current_target',effects:[{kind:'debuff',tag:'lifesteal',value:-stealCut,durationMs:10000}]});
 if(BOSS_AIDS&&tonicPct>0)extra.push({id:'SIM_TONIC',name:role==='damage'?'Ward tonic':'Vigor tonic',cooldownMs:600000,castTimeMs:0,priority:101,interruptible:false,target:'self',effects:[
  role==='damage'?{kind:'buff',tag:'damage_done',value:-tonicPct,durationMs:600000}:{kind:'debuff',tag:'damage_taken',value:tonicPct,durationMs:600000}]});
 return extra.length?{...enemy,abilities:[...enemy.abilities,...extra]}:enemy;
}
function enemyFor(h:Hunt,channel:DamageType):CombatantDefinition{
 const m=h.monster;
 if(h.storyBoss)return h.storyBoss;
 const strike:AbilityDefinition={id:'SIM_REGIONAL_STRIKE',name:'Typed encounter probe',cooldownMs:6000,castTimeMs:800,priority:55,
  interruptible:true,target:'current_target',effects:[{kind:'damage',coeff:1.15,damageType:channel},
  ...(h.kind==='normal'?[]:[{kind:'dot' as const,coeff:.12,damageType:channel,durationMs:3000,tickMs:1000,tag:'sim_periodic'}])]};
 // HP/attack/defense are the shipped mobile monster stats. Accuracy, evasion,
 // attack speed and the typed strike are the tier-matrix candidate probe: 2.0
 // has no approved per-monster kits for ordinary hunts yet.
 const core=CANDIDATE&&!h.reference?candidateHuntEnemyStatsV2({level:h.huntLevel,elite:h.kind==='elite',hp:m.hp,attack:m.attack,defense:m.defense},KNOBS):{maxHp:m.hp,attackPower:m.attack,defense:m.defense};
 return {id:'SIM_ENEMY',name:m.name,team:'enemies',role:'enemy',level:h.huntLevel,
  stats:{...core,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0},
  basicAttackMs:2500,basicAttackCoeff:.65,abilities:[strike],boss:false};
}

type Fight={lifestealPct:number;retaliationPct:number;takenPct:number;healedPct:number;shieldedPct:number;assists:number;assistDamage:number;victory:boolean;reason:string;seconds:number;hpLostPct:number;dps:number;hps:number;enemyDps:number;enemyHpLeftPct:number};
type Case={monsterId:string;zone:string;huntLevel:number;playerLevel:number;tier:number;kind:string;classId:string;spec:string;role:string;gear:string;arm:Arm;
 winRate:number;takenPct:number;healedPct:number;shieldedPct:number;companionCastsPerFight:number;companionDamageSharePct:number;timeouts:number;fightSeconds:number;cycleSeconds:number;killsPerHour:number;hpLostPctPerKill:number;hpLostPctPerHour:number;
 dps:number;hps:number;enemyDps:number;xpPerHour:number;goldPerHour:number;hoursPerLevel:number|null;player:{hp:number;atk:number;def:number;heal:number}};
const cases:Case[]=[];
let fights=0;const failures:string[]=[];
const classIds=(Object.keys(CLASS_ROLES_V2) as ClassIdV2[]).filter(c=>!ONLY_CLASSES||ONLY_CLASSES.includes(c));

type Prepared={build:VerifiedSkillBuildV2;runtime:TrustedEquipmentRuntimeV2;actor:CombatantDefinition;characterId:string};
const preparedCache=new Map<string,Prepared>();
function prepare(classId:ClassIdV2,specId:string,level:number,tier:Tier,gear:typeof GEAR_PROFILES[number],boss?:{companion?:OwnedCompanionSnapshot}):Prepared{
 const key=[classId,specId,level,tier,gear.id,env.VELDRYN_V2_SIM_LIFESTEAL??'',boss?'boss:'+(boss.companion?.companionId??'none')+':'+(boss.companion?.level??0):''].join('|'),hit=preparedCache.get(key);if(hit)return hit;
 const role=CLASS_ROLES_V2[classId],spec=SPECIALIZATIONS_V2.find(s=>s.id===specId)!,specialized=level>=BUILD_RULES_V2.specializationLevel,gearTier=`T${tier}` as const;
 const launch=launchPlayer(CLASS_NAMES_V2[classId],level);
 // Boss fights use the private potion probe's actor scope and the live companion assist ability.
 const named={...launch,id:'SIM_PLAYER_'+classId};
 const actor=boss?.companion?{...applyCharacterCompanionAssist({...named,classId} as CombatantDefinition,boss.companion),classId:(named as CombatantDefinition).classId}:named;
 const classStats=CANDIDATE?candidateClassStatsAtLevelV2(role,level,KNOBS,tier,classId):choiceClassStatsAtLevelV2(statsFor(role),level);
 const gearFactor=(stat:string)=>CANDIDATE?candidateGearStatFactorV2(role,tier,stat,KNOBS,classId):1;
 const unlocked=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(x=>x.id===s.id&&x.unlockLevel<=level));
 const baseSkills=unlocked.slice(0,Math.min(3,level>=10?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots)).map(s=>({skillId:s.id,variantId:s.variants[0].id}));
 // VELDRYN_V2_SIM_LIFESTEAL=1: the two life steal skill variants in the catalog take the last active slot when unlocked.
 const stealPick=env.VELDRYN_V2_SIM_LIFESTEAL==='1'?({DREADGUARD:['Soul Rend',0],HEXWEAVER:['Hex Detonation',1]} as Partial<Record<ClassIdV2,[string,number]>>)[classId]:undefined;
 const steal=stealPick?unlocked.find(s=>s.name===stealPick[0]):undefined;
 const activeSkills=MASTERY_REVIEW?selectMasteryReviewSkillsDraft(classId,SPECIALIZATIONS_V2.filter(s=>s.classId===classId).findIndex(s=>s.id===specId),level):steal&&stealPick&&baseSkills.length?[...baseSkills.filter(s=>s.skillId!==steal.id).slice(0,baseSkills.length-1),{skillId:steal.id,variantId:steal.variants[stealPick[1]].id}]:baseSkills;
 const characterId='SIM_CHAR_'+classId;
 const equipment:Partial<Record<GearSlotV2,string>>={},ownedItemsById:Record<string,EquipmentInstanceV2>={};
 const instancesById:Record<string,StoredEquipmentInstanceV2>={},definitionsByItemId:Record<string,EquipmentBaseDefinitionV2>={},affixesByInstanceId:Record<string,TrustedEquipmentItemAffixesV2>={};
 for(const source of candidateLoadoutV2(pieces,classId,tier)){
  const slot=source.piece.slot,id='SIM_'+classId+'_'+tier+'_'+slot,itemId=source.piece.id;
  equipment[slot]=id;ownedItemsById[id]={instanceId:id,slot,tier:gearTier,eligibleRoles:[role],requiredLevel:1};
  instancesById[id]={id,itemId,tier:gearTier,ownerCharacterId:characterId,rarity:gear.rarity,quality:gear.quality};
  definitionsByItemId[itemId]=CANDIDATE?{...source.definition,primaryStats:Object.fromEntries(Object.entries(source.definition.primaryStats).map(([k,v])=>[k,(v as number)*gearFactor(k)]))}:source.definition;
  const plainAffix:EquipmentAffixIdV2=slot==='weapon'||slot==='gloves'||slot==='amulet'||slot==='ring'?'attack_pct':slot==='cape'?'max_hp_pct':'defense_pct';
  const affixId=gear.theme?.find(a=>EQUIPMENT_AFFIXES_V2[a].slots.includes(slot))??plainAffix;
  affixesByInstanceId[id]={instanceId:id,slot,tier:gearTier,rarity:gear.rarity,quality:gear.quality,affixes:gear.rarity==='rare'?[{id:affixId,value:.03}]:[]};
 }
 const build:VerifiedSkillBuildV2={actor,verified:{classId,level,ownedInstanceIds:new Set(Object.values(equipment).filter((id):id is string=>typeof id==='string'))},selected:{
  specializationId:specialized?spec.id:null,equipment,activeSkills,talentRanks:{},signaturePassiveIds:[],capstoneId:specialized&&level>=50?spec.capstoneId:null},ownedItemsById,setsById:{}};
 const multipliers={common:1,rare:1.05};
 const runtime:TrustedEquipmentRuntimeV2={actorId:actor.id,characterId,
  classBaselinePolicy:{version:'hunt-sim-candidate-role-stats',profiles:{[classId]:{classId,minLevel:1,maxLevel:75,
    statsAtLevel:()=>({...classStats}),basicAttackMs:actor.basicAttackMs,basicAttackCoeff:actor.basicAttackCoeff,abilities:actor.abilities,secondaryOffense:CANDIDATE&&env.VELDRYN_V2_SIM_SECONDARY!=='0',...(CANDIDATE&&env.VELDRYN_V2_SIM_SECONDARY!=='0'&&role!=='damage'?{secondaryOffenseScaleBps:candidateOffenseScaleBpsV2(role,tier,classId,KNOBS,level)}:{})}}},
  instancesById,definitionsByItemId,affixesByInstanceId,
  basePolicy:{rarityMultipliers:multipliers,qualityMultiplier:equipmentQualityMultiplierV2,ceilings},
  rarityPolicy:{version:'fixture-rarity',order:['common','rare'],multipliers},
  setsPolicy:{effectsByThreshold:{},ceilings},
  affixPolicy:{limits:affixLimits,countsByTierRarity:{[`${gearTier}:common`]:0,[`${gearTier}:rare`]:1},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,maxAdvancedEffects:{accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,shieldStrengthPct:1,hexPotencyPct:1,tenacityPp:1,abilityDamagePct:1,forgeHealingPowerPct:1}}};
 const out={build,runtime,actor,characterId};preparedCache.set(key,out);return out;
}

/** Reuse the exact candidate dungeon pack/boss definition across the old
 * choice simulator and the new mastery mode. No live dungeon route. */
function candidatePartyEnemies(tier:Tier,encounter:'pack'|'boss'){
 const d=KNOBS.partyDungeons[tier-1],region:Region=tier<=2?'asterfall':tier<=4?'sunscar':'frostmarch';
 const el=candidateEnemyElementsV2(region,tier,encounter==='boss'?'boss':'elite'),s=d[encounter];
 const stats:CombatStats={maxHp:s.maxHp,attackPower:s.attackPower,defense:s.defense,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0};
 const enemies:CombatantDefinition[]=encounter==='pack'?Array.from({length:d.packSize},(_,i):CombatantDefinition=>({id:'SIM_PACK_'+i,name:'Dungeon pack',team:'enemies',role:'enemy',level:d.level,stats,basicAttackMs:2500,basicAttackCoeff:.65,boss:false,
   abilities:[{id:'SIM_PACK_STRIKE_'+i,name:'Pack strike',cooldownMs:6000+i*700,castTimeMs:800,priority:55,interruptible:true,target:'current_target',effects:[{kind:'damage',coeff:1.15,damageType:el.resistance}]}]}))
  :[{id:'SIM_DUNGEON_BOSS',name:'Dungeon boss',team:'enemies',role:'enemy',level:d.level,boss:true,stats,basicAttackMs:2200,basicAttackCoeff:.8,abilities:[
    {id:'SIM_BOSS_WAVE',name:'Wave',cooldownMs:7500,castTimeMs:1600,target:'all_enemies',priority:70,interruptible:true,effects:[{kind:'damage',coeff:KNOBS.partyBossWaveCoeff,damageType:el.resistance}]},
    {id:'SIM_BOSS_CRUSH',name:'Crush',cooldownMs:9500,castTimeMs:1200,target:'current_target',priority:60,interruptible:true,effects:[{kind:'damage',coeff:1.4,damageType:'physical'}]}]}];
 return {enemies,el,d,region};
}

/** Opt-in full-budget mastery comparison. Reuses the normal simulator's
 * class/equipment candidate sources and monster/boss/pack constructors.
 * Companions, potions, gems, actual database custody, compact hunt rewards
 * and live story-boss settlements are deliberately outside this review. */
function reviewMasteryContent(){
 if(!CANDIDATE||env.NODE_ENV==='production'||LEVEL_OFFSET!==0)throw Error('mastery_content_sim_scope');
 const maxCases=Number(env.VELDRYN_V2_SIM_MASTERY_MAX_CASES??5000);
 if(!Number.isSafeInteger(maxCases)||maxCases<1||maxCases>20000||!classIds.length||!GEAR_PROFILES.length)throw Error('mastery_content_sim_budget');
 const replay=env.VELDRYN_V2_SIM_MASTERY_REPLAY==='1',allParties=env.VELDRYN_V2_SIM_MASTERY_PARTIES==='all';
 const cache=new Map<string,readonly MasteryBuildFixtureDraft[]>();
 const layouts=(cls:ClassIdV2,level:number)=>{
  const key=cls+':'+level;
  let rows=cache.get(key);
  if(!rows){rows=masteryProgressionBuildFixturesDraft(cls,level);cache.set(key,rows);}
  return rows;
 };
 const chosenHunts=hunts.filter(h=>!h.reference);
 if(ONLY_MONSTERS){
  const found=new Set([...chosenHunts.map(h=>h.monster.id),'PARTY']);
  if(ONLY_MONSTERS.some(id=>!found.has(id)))throw Error('mastery_content_unknown_monster:'+ONLY_MONSTERS.filter(id=>!found.has(id)).join(','));
 }
 const requestedTiers=list(env.VELDRYN_V2_SIM_PARTY_TIERS)?.map(Number)??[1,3,5];
 if(new Set(requestedTiers).size!==requestedTiers.length||requestedTiers.some(t=>!Number.isSafeInteger(t)||t<1||t>5))
  throw Error('mastery_content_party_tiers');
 const tanks=['IRONWARDEN','BASTION','DREADGUARD'] as const,supports=['DAWNKEEPER','STONECALLER'] as const,
  damage=['WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'] as const;
 const compositions:ClassIdV2[][]=allParties?
  tanks.flatMap(t=>supports.flatMap(s=>damage.flatMap((a,i)=>damage.slice(i+1).map(b=>[t,a,b,s] as ClassIdV2[])))):
  [['IRONWARDEN','RAVAGER','HEXWEAVER','DAWNKEEPER'],['BASTION','WAYFINDER','KNIFE_DANCER','STONECALLER'],['DREADGUARD','WAYFINDER','HEXWEAVER','DAWNKEEPER']];
 type Job={id:string;mode:'hunt'|'elite_hunt'|'story_boss_candidate'|'dungeon_pack'|'dungeon_boss';contentId:string;
  region:Region;tier:Tier;level:number;gear:GearProfile;classes:readonly ClassIdV2[];specIndex:number;seed:number;
  enemies:CombatantDefinition[];resistanceBps:ReturnType<typeof candidateEnemyElementsV2>['resistanceBps'];builds:readonly MasteryBuildFixtureDraft[]};
 const jobs:Job[]=[],skipped:string[]=[];
 function queue(base:Omit<Job,'id'|'builds'>){
  const byClass=base.classes.map(c=>layouts(c,base.level));
  if(!byClass[0].length)return;
  if(byClass.some(r=>r.length!==byClass[0].length))throw Error('mastery_content_layout_count');
  for(let i=0;i<byClass[0].length;i++){
   const builds=byClass.map(r=>r[i]),tag=builds[0].kind+':'+builds[0].paths.join('-');
   if(builds.some(f=>f.kind+':'+f.paths.join('-')!==tag||f.level!==base.level||f.selectedNodeIds.length!==base.level-1))
    throw Error('mastery_content_layout_alignment');
   if(jobs.length>=maxCases)throw Error('mastery_content_case_budget:'+maxCases);
   jobs.push({...base,builds,id:[base.contentId,base.classes.join('+'),base.specIndex,base.gear.id,base.seed,tag].join('|')});
  }
 }
 for(const h of chosenHunts){
  if(h.playerLevel===1){skipped.push(h.monster.id+':no_stat_tree_points');continue;}
  const el=candidateEnemyElementsV2(h.region,h.tier,h.kind),enemy=enemyFor(h,el.resistance);
  for(const cls of classIds)for(const specIndex of [0,1])for(const gear of GEAR_PROFILES)for(let seed=0;seed<SEEDS;seed++){
   const foe=h.storyBoss?soloBossConditions(enemy,CLASS_ROLES_V2[cls],0):enemy;
   queue({mode:h.storyBoss?'story_boss_candidate':h.kind==='elite'?'elite_hunt':'hunt',contentId:h.monster.id,
    region:h.region,tier:h.tier,level:h.playerLevel,gear,classes:[cls],specIndex,seed,enemies:[foe],resistanceBps:el.resistanceBps});
  }
 }
 if(env.VELDRYN_V2_SIM_PARTY!=='0'&&(!ONLY_MONSTERS||ONLY_MONSTERS.includes('PARTY')))for(const t of requestedTiers){
  const tier=t as Tier;
  for(const encounter of ['pack','boss'] as const){
   const {enemies,el,d,region}=candidatePartyEnemies(tier,encounter);
   for(const classes of compositions)for(const specIndex of [0,1])for(const gear of GEAR_PROFILES)for(let seed=0;seed<SEEDS;seed++)
    queue({mode:encounter==='pack'?'dungeon_pack':'dungeon_boss',contentId:'PARTY_T'+tier+'_'+encounter,
     region,tier,level:d.level,gear,classes,specIndex,seed,enemies,resistanceBps:el.resistanceBps});
  }
 }
 if(!jobs.length)throw Error('mastery_content_no_cases');
 const ids=new Set(jobs.map(j=>j.id));if(ids.size!==jobs.length)throw Error('mastery_content_duplicate_case');
 const baselineByCohort=new Map<string,string>();
 const rows=jobs.map(j=>{
  const cohort=[j.contentId,j.classes.join('+'),j.specIndex,j.gear.id,j.seed].join('|');
  const party=j.classes.map(c=>{
   const spec=SPECIALIZATIONS_V2.filter(s=>s.classId===c)[j.specIndex];
   if(!spec)throw Error('mastery_content_missing_spec');
   return prepare(c,spec.id,j.level,j.tier,j.gear);
  });
  const raw:CombatInput={seed:'mastery-content:'+cohort,players:party.map(p=>p.actor),enemies:j.enemies,maxDurationMs:MAX_FIGHT_MS,tickMs:100};
  const compiled=prepareMasteryEquipmentEncounterReviewV2(raw,party.map(p=>p.build),party.map(p=>p.runtime),true);
  const allocations:MasteryContentAllocationDraft[]=party.map((p,i)=>({
   allocation:{encounterId:'qa:'+cohort,actorId:p.actor.id,accountId:'QA_CONTENT_ACCOUNT_'+i,characterId:p.characterId,
    classId:j.classes[i],level:j.level,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:j.builds[i].selectedNodeIds},
   talentNodeIds:j.builds[i].talentNodeIds
  }));
  const outcome=runMasteryContentCaseDraft({id:j.id,input:compiled.input,allocations,
   enemyResistance:j.enemies.map(e=>({actorId:e.id,resistanceBps:j.resistanceBps}))},replay);
  const control=JSON.stringify(outcome.rows[0].metrics),previous=baselineByCohort.get(cohort);
  if(previous!==undefined&&previous!==control)throw Error('mastery_content_baseline_drift:'+cohort);
  baselineByCohort.set(cohort,control);
  return {cohort,mode:j.mode,contentId:j.contentId,region:j.region,tier:j.tier,level:j.level,
   pointsPerActor:j.level-1,gear:j.gear.id,classes:j.classes,specIndex:j.specIndex,seed:j.seed,
   enemyIds:j.enemies.map(e=>e.id),layouts:j.builds.map(f=>({id:f.id,kind:f.kind,paths:f.paths,selectedNodeIds:f.selectedNodeIds,talentNodeIds:f.talentNodeIds,staticCapLoss:f.staticCapLoss})),
   equipment:compiled.equipmentEvidence.map(e=>({actorId:e.actorId,baseSources:e.baseSources.length,affixSources:e.affixSources.length,statStages:e.statStages})),
   ...outcome};
 });
 return {policy:'mastery-content-review-draft-20261215',releaseBalanceApproved:false,releaseEnabled:false,
  source:'existing hunt simulator + candidate gear and boss/dungeon profiles',limitations:['no actual live idle hunt settlement','no live story-boss simulator','no saved dungeon run or rewards','no gems, companion or tonic','candidate enemy stats and typed resistance'],
  plannedCases:jobs.length,combatExecutions:jobs.length*3*(replay?2:1),replay,skipped,rows};
}
if(MASTERY_REVIEW){
 const report=reviewMasteryContent();
 console.log(JSON.stringify(report));
 console.error('Mastery content review: '+report.plannedCases+' matched layouts, '+report.combatExecutions+' private engine executions; not release balance evidence.');
}else{

for(const h of hunts){
 const elements=candidateEnemyElementsV2(h.region,h.tier,h.kind),channel:DamageType=elements.resistance;
 const enemy=enemyFor(h,channel),m=h.monster;
 const range=SEARCH_RANGES[m.zone]??[0,0],search=(range[0]+range[1])/2;
 for(const classId of classIds){
  const role=CLASS_ROLES_V2[classId],level=h.playerLevel;
  for(const spec of SPECIALIZATIONS_V2.filter(s=>s.classId===classId))for(const gear of GEAR_PROFILES){
   try{
    const boss=h.storyBoss?KNOBS.storyBosses[m.id as StoryBossIdV2]:undefined;
    const foe=boss?soloBossConditions(enemy,role,boss.tonicPct):enemy;
    const {build,runtime,actor,characterId}=prepare(classId,spec.id,level,h.tier,gear,boss?{companion:BOSS_AIDS?{companionId:boss.companionId,level:boss.companionLevel,xp:0,ascensionTier:boss.companionLevel>20?2:boss.companionLevel>10?1:0,bondLevel:Math.max(1,Math.round(boss.companionLevel/4)),bondXp:0,bondTraitUnlocked:false}:undefined}:undefined);
    const run=(ids:readonly string[],seed:number)=>{
     const input:CombatInput={seed:['v2-hunt',m.id,classId,spec.id,gear.id,seed].join('|'),players:[actor],enemies:[foe],maxDurationMs:MAX_FIGHT_MS};
     const source:ChoicePlayerSource={actorId:actor.id,accountId:'SIM_ACCOUNT',characterId,classId,level,revision:1,policyVersion:CHOICE_POLICY_VERSION,selectedNodeIds:ids};
     fights++;
     return simulateUnifiedEquipmentCombatV2(input,[build],[runtime],true,undefined,undefined,undefined,{choice:{
      players:[source],enemies:[{actorId:enemy.id,kitId:'SIM_HUNT_KIT',revision:1,resistanceBps:elements.resistanceBps}],verify:()=>true}});
    };
    const baseline=run([],0),base=baseline.combat.players[0].definition.stats;
    const channels=new Set<DamageType>(['physical']);
    for(const a of baseline.combat.players[0].definition.abilities)for(const e of a.effects)
     if(e.kind==='damage'||e.kind==='dot')channels.add(e.damageType??'physical');
    for(const arm of ARMS){
     const ids=arm==='unallocated'?[]:chooseReviewPath(classId,level,role,arm,base,channels,channel,baseline.combat.enemies[0].definition.stats).ids;
     const results:Fight[]=[];let stats=base;
     for(let seed=0;seed<SEEDS;seed++){
      const r=arm==='unallocated'&&seed===0?baseline:run(ids,seed),p=r.combat.players[0],e=r.combat.enemies[0],sec=Math.max(.001,r.combat.durationMs/1000);
      stats=p.definition.stats;
      results.push({lifestealPct:100*r.combat.events.filter(ev=>ev.type==='heal'&&ev.abilityId?.startsWith('V2_LIFESTEAL:')).reduce((n,ev)=>n+(ev.amount??0),0)/stats.maxHp,retaliationPct:100*r.combat.events.filter(ev=>ev.detail==='retaliation_no_recursive_trigger').reduce((n,ev)=>n+(ev.amount??0),0)/Math.max(1,p.damageDone),takenPct:100*p.damageTaken/stats.maxHp,healedPct:100*p.healingDone/stats.maxHp,shieldedPct:100*r.combat.events.filter(ev=>ev.type==='shield'&&ev.targetId===p.definition.id).reduce((n,ev)=>n+(ev.amount??0),0)/stats.maxHp,assists:r.combat.events.filter(ev=>ev.abilityId?.endsWith(':assist')&&ev.type==='damage').length,assistDamage:r.combat.events.filter(ev=>ev.abilityId?.endsWith(':assist')&&ev.type==='damage').reduce((n,ev)=>n+(ev.amount??0),0)/Math.max(1,p.damageDone),victory:r.combat.victory,reason:r.combat.reason,seconds:sec,hpLostPct:100*(1-p.hp/stats.maxHp),dps:p.damageDone/sec,hps:p.healingDone/sec,enemyDps:p.damageTaken/sec,enemyHpLeftPct:100*e.hp/e.definition.stats.maxHp});
     }
     const wins=results.filter(r=>r.victory),winRate=wins.length/results.length;
     const fightSeconds=mean((wins.length?wins:results).map(r=>r.seconds)),cycleSeconds=search+fightSeconds;
     const killsPerHour=winRate>0?3600/cycleSeconds*winRate:0;
     const hpLost=mean((wins.length?wins:results).map(r=>r.hpLostPct));
     const xpPerHour=killsPerHour*m.xp*characterCombatXpScale(m.level,false)*(CANDIDATE&&!h.reference?candidateHuntXpScaleV2(h.huntLevel,h.kind==='elite',KNOBS):1);
     cases.push({monsterId:m.id,zone:m.zone,huntLevel:h.huntLevel,playerLevel:level,tier:h.tier,kind:h.kind,classId,spec:spec.id,role,gear:gear.id,arm,
      winRate:round(winRate),lifestealHealPct:round(mean(results.map(r=>r.lifestealPct)),1),retaliationDamageSharePct:round(mean(results.map(r=>r.retaliationPct)),1),takenPct:round(mean(results.map(r=>r.takenPct)),0),healedPct:round(mean(results.map(r=>r.healedPct)),0),shieldedPct:round(mean(results.map(r=>r.shieldedPct)),0),companionCastsPerFight:round(mean(results.map(r=>r.assists)),1),companionDamageSharePct:round(100*mean(results.map(r=>r.assistDamage)),1),timeouts:results.filter(r=>r.reason==='timeout').length,fightSeconds:round(fightSeconds),cycleSeconds:round(cycleSeconds),
      killsPerHour:round(killsPerHour,1),hpLostPctPerKill:round(hpLost),hpLostPctPerHour:round(hpLost*killsPerHour,0),
      dps:round(mean(results.map(r=>r.dps))),hps:round(mean(results.map(r=>r.hps))),enemyDps:round(mean(results.map(r=>r.enemyDps))),
      xpPerHour:round(xpPerHour,0),goldPerHour:round(killsPerHour*m.gold*(CANDIDATE&&!h.reference?candidateHuntGoldScaleV2(h.huntLevel,h.kind==='elite',KNOBS):1),0),
      hoursPerLevel:level<COMBAT_LEVEL_CAP_V2&&xpPerHour>0?round(combatXpForNextLevelV2(level)/xpPerHour):null,
      player:{hp:round(stats.maxHp,0),atk:round(stats.attackPower,0),def:round(stats.defense,0),heal:round(stats.healingPower,0)}});
    }
   }catch(error){failures.push([m.id,classId,spec.id,gear.id,String((error as Error)?.message??error)].join(' | '));}
  }
 }
}

// ---- Party dungeons (candidate only): tank + two damage + support against a pack and a dungeon boss ----
type PartyComp='standard'; // dungeons are always one tank, two damage and one healer
type PartyRow={worstComp:string;worstCompHpLostPct:number;lowestMemberHpLeftPct:number;healerHealingPctOfPartyHp:number;tier:number;level:number;encounter:'pack'|'boss';gear:string;comp:PartyComp;runs:number;wins:number;medianSeconds:number;deathsPerRun:number;medianPartyHpLostPct:number;tankDamageTakenSharePct:number|null;
 damageSharePct:{tank:number;damage:number;support:number};enemy:{count:number;hp:number;attack:number;defense:number}};
const partyRows:PartyRow[]=[];
if(CANDIDATE&&env.VELDRYN_V2_SIM_PARTY!=='0'&&(!ONLY_MONSTERS||ONLY_MONSTERS.includes('PARTY'))){
 const TANKS:ClassIdV2[]=['IRONWARDEN','BASTION','DREADGUARD'],SUPPORTS:ClassIdV2[]=['DAWNKEEPER','STONECALLER'];
 const DAMAGE:ClassIdV2[]=['WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'];
 const PAIRS=DAMAGE.flatMap((a,i)=>DAMAGE.slice(i+1).map(b=>[a,b] as [ClassIdV2,ClassIdV2]));
 const comps:{kind:PartyComp;classes:ClassIdV2[]}[]=[
  ...TANKS.flatMap(t=>SUPPORTS.flatMap(s=>PAIRS.map(p=>({kind:'standard' as const,classes:[t,p[0],p[1],s]}))))];
 const onlyTiers=list(env.VELDRYN_V2_SIM_PARTY_TIERS)?.map(Number);
 for(const tier of [1,2,3,4,5] as const){
  if(onlyTiers&&!onlyTiers.includes(tier))continue;
  const d=KNOBS.partyDungeons[tier-1],region:Region=tier<=2?'asterfall':tier<=4?'sunscar':'frostmarch';
  for(const encounter of ['pack','boss'] as const){
   const {enemies,el}=candidatePartyEnemies(tier,encounter);
   for(const gear of GEAR_PROFILES)for(const kind of ['standard'] as const){
    const runs:{comp:string;lowest:number;healed:number;victory:boolean;seconds:number;deaths:number;hpLost:number;tankShare:number|null;dmg:{tank:number;damage:number;support:number}}[]=[];
    for(const comp of comps.filter(c=>c.kind===kind))for(let seed=0;seed<Math.min(2,SEEDS);seed++){
     try{
      const party=comp.classes.map(c=>prepare(c,SPECIALIZATIONS_V2.find(x=>x.classId===c)!.id,d.level,tier,gear));
      const input:CombatInput={seed:['v2-party',tier,encounter,comp.classes.join('+'),gear.id,seed].join('|'),players:party.map(p=>p.actor),enemies,maxDurationMs:MAX_FIGHT_MS};
      fights++;
      const r=simulateUnifiedEquipmentCombatV2(input,party.map(p=>p.build),party.map(p=>p.runtime),true,undefined,undefined,undefined,{choice:{
       players:party.map((p,i):ChoicePlayerSource=>({actorId:p.actor.id,accountId:'SIM_ACCOUNT_'+i,characterId:p.characterId,classId:comp.classes[i],level:d.level,revision:1,policyVersion:CHOICE_POLICY_VERSION,selectedNodeIds:[]})),
       enemies:enemies.map(e=>({actorId:e.id,kitId:'SIM_PARTY_KIT',revision:1,resistanceBps:el.resistanceBps})),verify:()=>true}}).combat;
      const taken=r.players.reduce((n,p)=>n+p.damageTaken,0),done=r.players.reduce((n,p)=>n+p.damageDone,0)||1,tank=r.players.find(p=>p.definition.role==='tank');
      const share=(role:string)=>100*r.players.filter(p=>p.definition.role===role).reduce((n,p)=>n+p.damageDone,0)/done;
      runs.push({comp:comp.classes.join('+'),lowest:Math.min(...r.players.map(p=>p.alive?100*p.hp/p.definition.stats.maxHp:0)),healed:100*r.players.filter(p=>p.definition.role==='support').reduce((n,p)=>n+p.healingDone,0)/r.players.reduce((n,p)=>n+p.definition.stats.maxHp,0),victory:r.victory,seconds:r.durationMs/1000,deaths:r.players.filter(p=>!p.alive).length,hpLost:mean(r.players.map(p=>p.alive?100*(1-p.hp/p.definition.stats.maxHp):100)),
       tankShare:tank&&taken>0?100*tank.damageTaken/taken:null,dmg:{tank:share('tank'),damage:share('damage'),support:share('support')}});
     }catch(error){failures.push(['PARTY',tier,encounter,comp.classes.join('+'),gear.id,String((error as Error)?.message??error)].join(' | '));}
    }
    if(!runs.length)continue;
    const shares=runs.map(x=>x.tankShare).filter((x):x is number=>x!==null);
    const worst=runs.reduce((a,b)=>b.hpLost>a.hpLost?b:a);
    partyRows.push({worstComp:worst.comp,worstCompHpLostPct:round(worst.hpLost,0),lowestMemberHpLeftPct:round(median(runs.map(x=>x.lowest)),0),healerHealingPctOfPartyHp:round(mean(runs.map(x=>x.healed)),0),tier,level:d.level,encounter,gear:gear.id,comp:kind,runs:runs.length,wins:runs.filter(x=>x.victory).length,medianSeconds:round(median(runs.map(x=>x.seconds))),deathsPerRun:round(mean(runs.map(x=>x.deaths))),
     medianPartyHpLostPct:round(median(runs.map(x=>x.hpLost))),tankDamageTakenSharePct:shares.length?round(mean(shares),0):null,
     damageSharePct:{tank:round(mean(runs.map(x=>x.dmg.tank)),0),damage:round(mean(runs.map(x=>x.dmg.damage)),0),support:round(mean(runs.map(x=>x.dmg.support)),0)},
     enemy:{count:enemies.length,hp:s.maxHp,attack:s.attackPower,defense:s.defense}});
   }
  }
 }
}

// ---- Aggregates ---------------------------------------------------------
const best=(g:readonly Case[])=>{ // per class/spec, the allocation arm a sensible player would take: most XP/h among arms that win every seed
 const by=new Map<string,Case>();
 for(const c of g){const k=c.classId+'|'+c.spec,cur=by.get(k);
  if(!cur||(c.winRate>cur.winRate)||(c.winRate===cur.winRate&&c.killsPerHour>cur.killsPerHour))by.set(k,c);}
 return [...by.values()];
};
const targetHours=(level:number)=>level>=26&&level<COMBAT_LEVEL_CAP_V2?round(12+(level-26)*8/33):null;
const huntRow=(h:Hunt)=>{
 const all=cases.filter(c=>c.monsterId===h.monster.id);
 const perGear=Object.fromEntries(GEAR_PROFILES.map(g=>{
  const picked=best(all.filter(c=>c.gear===g.id)),xp=picked.map(c=>c.xpPerHour),winners=picked.filter(c=>c.winRate===1).map(c=>c.killsPerHour),hrs=picked.map(c=>c.hoursPerLevel).filter((x):x is number=>x!==null);
  const byRole=Object.fromEntries(['tank','damage','support'].map(role=>{const r=picked.filter(c=>c.role===role);
   return [role,{xpPerHour:round(median(r.map(c=>c.xpPerHour)),0),killsPerHour:round(median(r.map(c=>c.killsPerHour)),1),fightSeconds:round(median(r.map(c=>c.fightSeconds))),hpLostPctPerKill:round(median(r.map(c=>c.hpLostPctPerKill))),winRate:round(mean(r.map(c=>c.winRate)))}];}));
  return [g.id,{specsWinningAllSeeds:picked.filter(c=>c.winRate===1).length,specs:picked.length,meanWinRate:round(mean(picked.map(c=>c.winRate))),
   bySpec:h.storyBoss?picked.map(c=>({spec:c.spec,role:c.role,winRate:c.winRate,seconds:c.fightSeconds,hpLeftPct:round(100-c.hpLostPctPerKill,0),takenPct:c.takenPct,healedPct:c.healedPct,shieldedPct:c.shieldedPct,lifestealHealPct:c.lifestealHealPct,retaliationDamageSharePct:c.retaliationDamageSharePct,arm:c.arm,companionCasts:c.companionCastsPerFight,companionDamageSharePct:c.companionDamageSharePct})):undefined,
   medianFightSeconds:round(median(picked.map(c=>c.fightSeconds))),medianKillsPerHour:round(median(picked.map(c=>c.killsPerHour)),1),
   medianXpPerHour:round(median(xp),0),minXpPerHour:Math.min(...xp),maxXpPerHour:Math.max(...xp),
   // fastest vs slowest spec among those that win every seed
   classSpreadPct:winners.length>1?round(100*(Math.max(...winners)/Math.min(...winners)-1),0):null,
   medianHpLostPctPerKill:round(median(picked.map(c=>c.hpLostPctPerKill))),medianHpLostPctPerHour:round(median(picked.map(c=>c.hpLostPctPerHour)),0),
   medianGoldPerHour:round(median(picked.map(c=>c.goldPerHour)),0),medianHoursPerLevel:hrs.length?round(median(hrs)):null,byRole}];
 }));
 return {id:h.monster.id,name:h.monster.name,zone:h.monster.zone,reference:!!h.reference,kind:h.kind,huntLevel:h.huntLevel,mobileLevel:h.monster.level,playerLevel:h.playerLevel,gearTier:h.tier,
  enemy:{hp:enemyFor(h,'physical').stats.maxHp,attack:enemyFor(h,'physical').stats.attackPower,defense:enemyFor(h,'physical').stats.defense,shipped:{hp:h.monster.hp,attack:h.monster.attack,defense:h.monster.defense},xp:h.monster.xp,gold:h.monster.gold},targetHoursPerLevel:h.reference?null:targetHours(h.playerLevel),gear:perGear};
};
const monsterRows=rosterHunts.map(huntRow),referenceRows=hunts.filter(h=>h.reference).map(huntRow),bossRows=hunts.filter(h=>h.storyBoss).map(huntRow);
const rosterIds=new Set(rosterHunts.map(h=>h.monster.id)),rosterCases=cases.filter(c=>rosterIds.has(c.monsterId));
const classRows=classIds.flatMap(classId=>SPECIALIZATIONS_V2.filter(s=>s.classId===classId).map(spec=>{
 const own=rosterCases.filter(c=>c.gear==='q75-common'&&c.classId===classId&&c.spec===spec.id);
 // Index each hunt against that hunt's all-spec median so levels compare fairly.
 const rel=rosterHunts.map(h=>{const field=best(rosterCases.filter(c=>c.gear==='q75-common'&&c.monsterId===h.monster.id)),me=field.find(c=>c.classId===classId&&c.spec===spec.id);
  const med=median(field.map(c=>c.xpPerHour));return me&&med>0?me.xpPerHour/med:null;}).filter((x):x is number=>x!==null);
 const arms=Object.fromEntries(ARMS.map(a=>[a,own.filter(c=>c.arm===a&&c.winRate===1).length]));
 return {classId,spec:spec.id,role:CLASS_ROLES_V2[classId],huntsWonAllSeeds:new Set(own.filter(c=>c.winRate===1).map(c=>c.monsterId)).size,
  hunts:rosterHunts.length,xpIndexVsFieldMedian:round(mean(rel)),xpIndexMin:rel.length?round(Math.min(...rel)):null,xpIndexMax:rel.length?round(Math.max(...rel)):null,huntsWonByArm:arms};
}));
const gearRows=([1,2,3,4,5] as const).map(tier=>{
 const at=rosterCases.filter(c=>c.tier===tier),specHunts=(id:string)=>{const by=new Map<string,number>();for(const c of at)if(c.gear===id){const k=c.monsterId+'|'+c.spec;by.set(k,Math.max(by.get(k)??0,c.winRate));}return by;};
 const pair=(a:string,b:string)=>{const A=new Map(at.filter(c=>c.gear===a).map(c=>[[c.monsterId,c.spec,c.arm].join('|'),c]));
  const d=at.filter(c=>c.gear===b).map(c=>{const x=A.get([c.monsterId,c.spec,c.arm].join('|'));return x&&x.xpPerHour>0?c.xpPerHour/x.xpPerHour-1:null;}).filter((x):x is number=>x!==null);
  return round(100*mean(d),1);};
 return {tier,specHuntPairs:specHunts('q75-common').size,xpGainPctQ25toQ75Common:pair('q25-common','q75-common'),xpGainPctCommonToRareAtQ75:pair('q75-common','q75-rare'),
  specHuntPairsNotWinningAllSeeds:Object.fromEntries(GEAR_PROFILES.map(p=>[p.id,[...specHunts(p.id).values()].filter(w=>w<1).length]))};
});
const armRows=([1,2,3,4,5] as const).map(tier=>Object.fromEntries([['tier',tier] as [string,number],...ARMS.map(a=>{const g=rosterCases.filter(c=>c.tier===tier&&c.gear==='q75-common'&&c.arm===a);
 return [a,{winRate:round(mean(g.map(c=>c.winRate))),medianXpPerHour:round(median(g.map(c=>c.xpPerHour)),0),medianHpLostPctPerKill:round(median(g.map(c=>c.hpLostPctPerKill)))}] as [string,unknown];})]));

console.log(JSON.stringify({
 simulator:'combat-v2-hunt-sim',profile:PROFILE,...(CANDIDATE?{candidate:{version:HUNT_BALANCE_CANDIDATE_V2.version,knobs:KNOBS}}:{}),engine:'simulateUnifiedEquipmentCombatV2 (hidden 2.0, complete-v2 path)',choicePolicy:CHOICE_POLICY_VERSION,releaseBalanceApproved:false,
 assumptions:{
  player:'Launch60 candidate: tier-matrix role start stats through choiceClassStatsAtLevelV2, launch abilities, first three unlocked 2.0 skills (first variant), capstone from level 50, no talents/sets. Story bosses: candidate 2.0 kits, no healing potion, one preparation tonic (Ward for damage classes, Vigor for tanks and supports), one companion assist and the solo self-sustain rule, unless VELDRYN_V2_SIM_BOSS_AIDS=0; hunts and dungeons use neither.',
  equipment:'Source-linked candidate EQ2 loadout (9-10 slots) at the highest tier wearable at the player level (floors '+JSON.stringify(LAUNCH_TIER_WEAR_FLOORS)+'); profiles Q25 common, Q75 common, Q75 rare with one 3% affix per slot.',
  enemies:'Shipped mobile monster HP/attack/defense. Accuracy 450, evasion 200, 2.5s basic attack at 0.65, typed 1.15 strike every 6s (plus a small dot on chapter-new hunts, treated as elites) are tier-matrix probes; ordinary hunts have no approved 2.0 kits.',
  levels:'Sunscar/Frostmarch hunts use LAUNCH_MOBILE_HUNT_LEVELS; Asterfall hunts use the mobile monster level (cap 25). Player fights at hunt level'+(LEVEL_OFFSET?` ${LEVEL_OFFSET>0?'+':''}${LEVEL_OFFSET}`:'')+'. Ashlands and bosses excluded.',
  reference:'reference[] rows fight the backend tier matrix synthetic normal foe (450/18/35 x tier scale) at levels '+REFERENCE_LEVELS.join('/')+' for calibration; no search time, no XP.',
  pacing:'Each fight starts at full HP. Cycle = live search-time midpoint for the zone + simulated fight time. XP/gold per kill are the shipped mobile values (XP x characterCombatXpScale); hours/level uses the 2.0 Launch60 curve. targetHoursPerLevel is launchCombatXpBudget\'s candidate target (levels 26-59).',
  aggregation:'Per class/spec the best allocation arm is used (highest win rate, then XP/h); arms simulated: '+ARMS.join(', ')+'; '+SEEDS+' seed(s) per case.',
 },
 totals:{hunts:rosterHunts.length,referenceRows:referenceRows.length,specs:classRows.length,cases:cases.length,fights,failures:failures.length},
 failures:failures.slice(0,40),monsters:monsterRows,reference:referenceRows,storyBosses:bossRows,partyDungeons:partyRows,classes:classRows,gear:gearRows,arms:armRows,...(DETAIL?{cases}:{}),
}));

}
