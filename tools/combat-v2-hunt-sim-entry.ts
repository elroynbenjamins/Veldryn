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
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../backend/src/server/combat/v2/skill-catalog';
import {BUILD_RULES_V2,CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2,type EquipmentInstanceV2} from '../backend/src/server/combat/v2/build-contract';
import {choiceClassStatsAtLevelV2} from '../backend/src/server/combat/v2/choice-progression-class-curve';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from '../backend/src/server/combat/v2/choice-progression-engine-authority';
import {simulateUnifiedEquipmentCombatV2,type TrustedEquipmentRuntimeV2} from '../backend/src/server/combat/v2/unified-equipment-encounter';
import type {VerifiedSkillBuildV2} from '../backend/src/server/combat/v2/skill-effects';
import type {ServerAffixPolicyV2,TrustedEquipmentItemAffixesV2} from '../backend/src/server/combat/v2/equipment-affixes';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from '../backend/src/server/combat/v2/equipment-base-stats';
import {equipmentQualityMultiplierV2} from '../backend/src/server/combat/v2/equipment-scaling-policy';
import {candidateEnemyElementsV2} from '../backend/src/server/combat/v2/choice-enemy-elements';
import {chooseReviewPath,PATHS,type PathKind} from '../backend/src/server/combat/v2/__tests__/choice-progression-paths-review';
import {candidateLoadoutV2,type CandidatePieceV2} from '../backend/src/server/combat/v2/__tests__/choice-equipment-budget-review';
import {HUNT_BALANCE_CANDIDATE_V2,candidateClassStatsAtLevelV2,candidateGearStatFactorV2,candidateHuntEnemyStatsV2,candidateHuntXpScaleV2,type HuntBalanceKnobsV2} from '../backend/src/server/combat/v2/hunt-balance-candidate';
import {COMBAT_LEVEL_CAP_V2,combatXpForNextLevelV2} from '../backend/src/server/progression/v2/combat-xp-curve';
import {LAUNCH_MOBILE_HUNT_LEVELS,LAUNCH_TIER_WEAR_FLOORS} from '../backend/src/server/progression/v2/combat-launch-balance';

type Arm='unallocated'|PathKind;
type Region='asterfall'|'sunscar'|'frostmarch';
type Tier=1|2|3|4|5;
const env=process.env;
const list=(v:string|undefined)=>v?v.split(',').map(s=>s.trim()).filter(Boolean):undefined;
const SEEDS=Math.max(1,Math.min(20,Number(env.VELDRYN_V2_SIM_SEEDS??'3')|0));
const ONLY_MONSTERS=list(env.VELDRYN_V2_SIM_MONSTERS),ONLY_CLASSES=list(env.VELDRYN_V2_SIM_CLASSES);
const ARMS=(list(env.VELDRYN_V2_SIM_ARMS)??['unallocated','offense','defense']) as Arm[];
const LEVEL_OFFSET=Number(env.VELDRYN_V2_SIM_LEVEL_OFFSET??'0')|0; // player level relative to the hunt level
const DETAIL=env.VELDRYN_V2_SIM_DETAIL==='1';
const MAX_FIGHT_MS=300000;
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
const GEAR_PROFILES=[{id:'q25-common',quality:25,rarity:'common' as const},{id:'q75-common',quality:75,rarity:'common' as const},{id:'q75-rare',quality:75,rarity:'rare' as const}].filter(g=>!ONLY_GEAR||ONLY_GEAR.includes(g.id));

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
const affixLimits=Object.fromEntries(['attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct','accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct','class_healing_pct','hex_potency_pct'].map(k=>[k,{min:.01,max:.1}])) as ServerAffixPolicyV2['limits'];
// Candidate class start stats, identical to the backend tier matrix.
const statsFor=(role:string):CombatStats=>({
 maxHp:role==='tank'?180:role==='support'?135:115,
 attackPower:role==='damage'?28:role==='tank'?20:18,
 healingPower:role==='support'?29:role==='tank'?12:8,
 defense:role==='tank'?24:role==='support'?15:11,
 accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
});
const round=(v:number,d=2)=>{const f=10**d;return Math.round(v*f)/f;};
const mean=(a:readonly number[])=>a.length?a.reduce((n,x)=>n+x,0)/a.length:0;
const median=(a:readonly number[])=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2;};

const launchLevels=new Map<string,number>(LAUNCH_MOBILE_HUNT_LEVELS.map(h=>[h.id,h.level]));
const tierForLevel=(level:number):Tier=>([5,4,3,2,1] as const).find(t=>level>=LAUNCH_TIER_WEAR_FLOORS[t])??1;
const regionOf=(zone:string):Region=>zone==='Sunscar'?'sunscar':zone==='Frostmarch'?'frostmarch':'asterfall';
type Hunt={monster:MonsterDef;huntLevel:number;playerLevel:number;tier:Tier;region:Region;kind:'normal'|'elite';reference?:true};
const hunts:Hunt[]=MONSTERS.filter(m=>!m.boss&&Object.hasOwn(SEARCH_RANGES,m.zone)&&(!ONLY_MONSTERS||ONLY_MONSTERS.includes(m.id))).map(monster=>{
 const huntLevel=launchLevels.get(monster.id)??Math.min(25,monster.level);
 const playerLevel=Math.max(1,Math.min(COMBAT_LEVEL_CAP_V2,huntLevel+LEVEL_OFFSET));
 return {monster,huntLevel,playerLevel,tier:tierForLevel(playerLevel),region:regionOf(monster.zone),kind:REGIONAL_CHAPTER_NEW_MONSTER_IDS.has(monster.id)?'elite' as const:'normal' as const};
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
const rosterHunts=hunts.filter(h=>!h.reference);

function enemyFor(h:Hunt,channel:DamageType):CombatantDefinition{
 const m=h.monster;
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

type Fight={victory:boolean;reason:string;seconds:number;hpLostPct:number;dps:number;hps:number;enemyDps:number;enemyHpLeftPct:number};
type Case={monsterId:string;zone:string;huntLevel:number;playerLevel:number;tier:number;kind:string;classId:string;spec:string;role:string;gear:string;arm:Arm;
 winRate:number;timeouts:number;fightSeconds:number;cycleSeconds:number;killsPerHour:number;hpLostPctPerKill:number;hpLostPctPerHour:number;
 dps:number;hps:number;enemyDps:number;xpPerHour:number;goldPerHour:number;hoursPerLevel:number|null;player:{hp:number;atk:number;def:number;heal:number}};
const cases:Case[]=[];
let fights=0;const failures:string[]=[];
const classIds=(Object.keys(CLASS_ROLES_V2) as ClassIdV2[]).filter(c=>!ONLY_CLASSES||ONLY_CLASSES.includes(c));

type Prepared={build:VerifiedSkillBuildV2;runtime:TrustedEquipmentRuntimeV2;actor:CombatantDefinition;characterId:string};
const preparedCache=new Map<string,Prepared>();
function prepare(classId:ClassIdV2,specId:string,level:number,tier:Tier,gear:typeof GEAR_PROFILES[number]):Prepared{
 const key=[classId,specId,level,tier,gear.id].join('|'),hit=preparedCache.get(key);if(hit)return hit;
 const role=CLASS_ROLES_V2[classId],spec=SPECIALIZATIONS_V2.find(s=>s.id===specId)!,specialized=level>=BUILD_RULES_V2.specializationLevel,gearTier=`T${tier}` as const;
 const launch=launchPlayer(CLASS_NAMES_V2[classId],level);
 const actor={...launch,id:'SIM_PLAYER_'+classId};
 const classStats=CANDIDATE?candidateClassStatsAtLevelV2(role,level,KNOBS,tier):choiceClassStatsAtLevelV2(statsFor(role),level);
 const gearFactor=(stat:string)=>CANDIDATE?candidateGearStatFactorV2(role,tier,stat,KNOBS):1;
 const unlocked=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(x=>x.id===s.id&&x.unlockLevel<=level));
 const activeSkills=unlocked.slice(0,Math.min(3,level>=10?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots)).map(s=>({skillId:s.id,variantId:s.variants[0].id}));
 const characterId='SIM_CHAR_'+classId;
 const equipment:Partial<Record<GearSlotV2,string>>={},ownedItemsById:Record<string,EquipmentInstanceV2>={};
 const instancesById:Record<string,StoredEquipmentInstanceV2>={},definitionsByItemId:Record<string,EquipmentBaseDefinitionV2>={},affixesByInstanceId:Record<string,TrustedEquipmentItemAffixesV2>={};
 for(const source of candidateLoadoutV2(pieces,classId,tier)){
  const slot=source.piece.slot,id='SIM_'+classId+'_'+tier+'_'+slot,itemId=source.piece.id;
  equipment[slot]=id;ownedItemsById[id]={instanceId:id,slot,tier:gearTier,eligibleRoles:[role],requiredLevel:1};
  instancesById[id]={id,itemId,tier:gearTier,ownerCharacterId:characterId,rarity:gear.rarity,quality:gear.quality};
  definitionsByItemId[itemId]=CANDIDATE?{...source.definition,primaryStats:Object.fromEntries(Object.entries(source.definition.primaryStats).map(([k,v])=>[k,(v as number)*gearFactor(k)]))}:source.definition;
  const affixId=slot==='weapon'||slot==='gloves'||slot==='amulet'||slot==='ring'?'attack_pct':slot==='cape'?'max_hp_pct':'defense_pct';
  affixesByInstanceId[id]={instanceId:id,slot,tier:gearTier,rarity:gear.rarity,quality:gear.quality,affixes:gear.rarity==='rare'?[{id:affixId,value:.03}]:[]};
 }
 const build:VerifiedSkillBuildV2={actor,verified:{classId,level,ownedInstanceIds:new Set(Object.values(equipment).filter((id):id is string=>typeof id==='string'))},selected:{
  specializationId:specialized?spec.id:null,equipment,activeSkills,talentRanks:{},signaturePassiveIds:[],capstoneId:specialized&&level>=50?spec.capstoneId:null},ownedItemsById,setsById:{}};
 const multipliers={common:1,rare:1.05};
 const runtime:TrustedEquipmentRuntimeV2={actorId:actor.id,characterId,
  classBaselinePolicy:{version:'hunt-sim-candidate-role-stats',profiles:{[classId]:{classId,minLevel:1,maxLevel:75,
    statsAtLevel:()=>({...classStats}),basicAttackMs:actor.basicAttackMs,basicAttackCoeff:actor.basicAttackCoeff,abilities:actor.abilities,secondaryOffense:CANDIDATE&&env.VELDRYN_V2_SIM_SECONDARY!=='0'}}},
  instancesById,definitionsByItemId,affixesByInstanceId,
  basePolicy:{rarityMultipliers:multipliers,qualityMultiplier:equipmentQualityMultiplierV2,ceilings},
  rarityPolicy:{version:'fixture-rarity',order:['common','rare'],multipliers},
  setsPolicy:{effectsByThreshold:{},ceilings},
  affixPolicy:{limits:affixLimits,countsByTierRarity:{[`${gearTier}:common`]:0,[`${gearTier}:rare`]:1},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10}};
 const out={build,runtime,actor,characterId};preparedCache.set(key,out);return out;
}

for(const h of hunts){
 const elements=candidateEnemyElementsV2(h.region,h.tier,h.kind),channel:DamageType=elements.resistance;
 const enemy=enemyFor(h,channel),m=h.monster;
 const range=SEARCH_RANGES[m.zone]??[0,0],search=(range[0]+range[1])/2;
 for(const classId of classIds){
  const role=CLASS_ROLES_V2[classId],level=h.playerLevel;
  for(const spec of SPECIALIZATIONS_V2.filter(s=>s.classId===classId))for(const gear of GEAR_PROFILES){
   try{
    const {build,runtime,actor,characterId}=prepare(classId,spec.id,level,h.tier,gear);
    const run=(ids:readonly string[],seed:number)=>{
     const input:CombatInput={seed:['v2-hunt',m.id,classId,spec.id,gear.id,seed].join('|'),players:[actor],enemies:[enemy],maxDurationMs:MAX_FIGHT_MS};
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
      results.push({victory:r.combat.victory,reason:r.combat.reason,seconds:sec,hpLostPct:100*(1-p.hp/stats.maxHp),dps:p.damageDone/sec,hps:p.healingDone/sec,enemyDps:p.damageTaken/sec,enemyHpLeftPct:100*e.hp/e.definition.stats.maxHp});
     }
     const wins=results.filter(r=>r.victory),winRate=wins.length/results.length;
     const fightSeconds=mean((wins.length?wins:results).map(r=>r.seconds)),cycleSeconds=search+fightSeconds;
     const killsPerHour=winRate>0?3600/cycleSeconds*winRate:0;
     const hpLost=mean((wins.length?wins:results).map(r=>r.hpLostPct));
     const xpPerHour=killsPerHour*m.xp*characterCombatXpScale(m.level,false)*(CANDIDATE&&!h.reference?candidateHuntXpScaleV2(h.huntLevel,h.kind==='elite',KNOBS):1);
     cases.push({monsterId:m.id,zone:m.zone,huntLevel:h.huntLevel,playerLevel:level,tier:h.tier,kind:h.kind,classId,spec:spec.id,role,gear:gear.id,arm,
      winRate:round(winRate),timeouts:results.filter(r=>r.reason==='timeout').length,fightSeconds:round(fightSeconds),cycleSeconds:round(cycleSeconds),
      killsPerHour:round(killsPerHour,1),hpLostPctPerKill:round(hpLost),hpLostPctPerHour:round(hpLost*killsPerHour,0),
      dps:round(mean(results.map(r=>r.dps))),hps:round(mean(results.map(r=>r.hps))),enemyDps:round(mean(results.map(r=>r.enemyDps))),
      xpPerHour:round(xpPerHour,0),goldPerHour:round(killsPerHour*m.gold,0),
      hoursPerLevel:level<COMBAT_LEVEL_CAP_V2&&xpPerHour>0?round(combatXpForNextLevelV2(level)/xpPerHour):null,
      player:{hp:round(stats.maxHp,0),atk:round(stats.attackPower,0),def:round(stats.defense,0),heal:round(stats.healingPower,0)}});
    }
   }catch(error){failures.push([m.id,classId,spec.id,gear.id,String((error as Error)?.message??error)].join(' | '));}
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
  return [g.id,{specsWinningAllSeeds:picked.filter(c=>c.winRate===1).length,specs:picked.length,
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
const monsterRows=rosterHunts.map(huntRow),referenceRows=hunts.filter(h=>h.reference).map(huntRow);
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
  player:'Launch60 candidate: tier-matrix role start stats through choiceClassStatsAtLevelV2, launch abilities, first three unlocked 2.0 skills (first variant), capstone from level 50, no talents/sets/potions/companions.',
  equipment:'Source-linked candidate EQ2 loadout (9-10 slots) at the highest tier wearable at the player level (floors '+JSON.stringify(LAUNCH_TIER_WEAR_FLOORS)+'); profiles Q25 common, Q75 common, Q75 rare with one 3% affix per slot.',
  enemies:'Shipped mobile monster HP/attack/defense. Accuracy 450, evasion 200, 2.5s basic attack at 0.65, typed 1.15 strike every 6s (plus a small dot on chapter-new hunts, treated as elites) are tier-matrix probes; ordinary hunts have no approved 2.0 kits.',
  levels:'Sunscar/Frostmarch hunts use LAUNCH_MOBILE_HUNT_LEVELS; Asterfall hunts use the mobile monster level (cap 25). Player fights at hunt level'+(LEVEL_OFFSET?` ${LEVEL_OFFSET>0?'+':''}${LEVEL_OFFSET}`:'')+'. Ashlands and bosses excluded.',
  reference:'reference[] rows fight the backend tier matrix synthetic normal foe (450/18/35 x tier scale) at levels '+REFERENCE_LEVELS.join('/')+' for calibration; no search time, no XP.',
  pacing:'Each fight starts at full HP. Cycle = live search-time midpoint for the zone + simulated fight time. XP/gold per kill are the shipped mobile values (XP x characterCombatXpScale); hours/level uses the 2.0 Launch60 curve. targetHoursPerLevel is launchCombatXpBudget\'s candidate target (levels 26-59).',
  aggregation:'Per class/spec the best allocation arm is used (highest win rate, then XP/h); arms simulated: '+ARMS.join(', ')+'; '+SEEDS+' seed(s) per case.',
 },
 totals:{hunts:rosterHunts.length,referenceRows:referenceRows.length,specs:classRows.length,cases:cases.length,fights,failures:failures.length},
 failures:failures.slice(0,40),monsters:monsterRows,reference:referenceRows,classes:classRows,gear:gearRows,arms:armRows,...(DETAIL?{cases}:{}),
}));
