import {reviewSimplifiedRatingInputsQA} from '../role-rating-candidate-review';
/** Private matched-seed sensitivity matrix. All gear and foes are synthetic.
 * No item grants, canonical gear claim, live balance or public CP. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadDisabledCoreCatalogue,type CoreContract} from '../../../equipment/equipment-crafting-v2-core-catalogue';
import {CORE_AFFIXES,CORE_RARITY_BANDS,previewCoreRoll,previewSimplifiedCoreRoll,simplifiedInternalAffixId} from '../../../equipment/equipment-crafting-v2-core-roll-policy';
import {V2_SERVER_RARITY_BASE_MULTIPLIER} from '../../../equipment/equipment-crafting-v2-rolls';
import {launchPlayer} from '../../content/launch-combat';
import type {AbilityDefinition,CombatInput,CombatStats,CombatantDefinition,DamageType} from '../../types';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2,variantIdV2} from '../skill-catalog';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type ClassIdV2,type GearSlotV2,type EquipmentInstanceV2} from '../build-contract';
import {choiceClassStatsAtLevelV2} from '../choice-progression-class-curve';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from '../choice-progression-engine-authority';
import {compileConstellationV2} from '../stat-tree-constellation-authority';
import {statTreeV2} from '../stat-tree-constellation.generated';
import {simulateUnifiedEquipmentCombatV2,type TrustedEquipmentRuntimeV2,type CoreCandidateEncounterQA} from '../unified-equipment-encounter';
import type {VerifiedSkillBuildV2} from '../skill-effects';
import type {ServerAffixPolicyV2,TrustedEquipmentItemAffixesV2,SimplifiedCoreReceiptQA} from '../equipment-affixes';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from '../equipment-base-stats';
import {equipmentQualityMultiplierV2} from '../equipment-scaling-policy';
import {candidateEnemyElementsV2} from '../choice-enemy-elements';
import {CHOICE_ELEMENTAL_VARIANTS_V2} from '../choice-elemental-variants';
import {chooseReviewPath,reviewTreeLevel,PATHS,type PathKind} from './choice-progression-paths-review';
import {extraAbilityDefinitionV2} from '../extra-active-skills';

import {loadHistoricalCandidateEquipmentV2} from './choice-equipment-budget-matrix';
import {candidateLoadoutV2} from './choice-equipment-budget-review';
import {frostWyrmLaunchCandidateV2,sandTyrantLaunchCandidateV2,FROST_WYRM_TUNING_PROFILES_V2} from './frost-wyrm-launch-balance-review';
const launchMode=process.env.FROST_WYRM_LAUNCH_REVIEW==='1'||process.env.SAND_TYRANT_LAUNCH_REVIEW==='1';
const sandMode=process.env.SAND_TYRANT_LAUNCH_REVIEW==='1';
const pressureBps=Number(process.env.FROST_WYRM_PRESSURE_BPS??'10000');
const tuningProfile=(process.env.FROST_WYRM_TUNING_PROFILE??'baseline') as keyof typeof FROST_WYRM_TUNING_PROFILES_V2;
const seedIndex=Number(process.env.REGIONAL_LAUNCH_SEED_INDEX??'0');
if(!Number.isSafeInteger(seedIndex)||seedIndex<0||seedIndex>4||!launchMode&&seedIndex!==0||tuningProfile!=='baseline'&&(!launchMode||sandMode))throw Error('invalid_regional_sensitivity_scope');
const launchBoss=launchMode?(sandMode?sandTyrantLaunchCandidateV2(pressureBps):frostWyrmLaunchCandidateV2(pressureBps,tuningProfile)):undefined;
// Boss fights allow no healing potions; the retired potion profiles must not run.
const potionProfile=process.env.SOLO_POTION_REVIEW_PROFILE??'none';
if(potionProfile!=='none')throw Error('boss_healing_potions_retired');
const sourceMode=launchMode||process.env.CHOICE_SOURCE_EQUIPMENT_REVIEW==='1';
const sourcePieces=sourceMode?loadHistoricalCandidateEquipmentV2():[];
const simplifiedCore=process.env.REGIONAL_LAUNCH_GEAR_POLICY==='core-roll-v2';
const exactCore=simplifiedCore||process.env.REGIONAL_LAUNCH_GEAR_POLICY==='core-roll-v1';
if(exactCore&&(!launchMode||sandMode||process.env.NODE_ENV==='production'))throw Error('core_roll_qa_frost_only');
const coreData=exactCore?(()=>{
 const stageText=readFileSync(process.env.EQ2_STAGE_PATH!,'utf8'),templatesText=readFileSync(process.env.EQ2_TEMPLATE_PATH!,'utf8');
 const stage=JSON.parse(stageText),templates=JSON.parse(templatesText);
 const catalogue=loadDisabledCoreCatalogue(stageText,templatesText,{recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest,rollVersion:simplifiedCore?'eq2-core-roll-candidate-v2':'eq2-core-roll-candidate-v1'});
 const byPiece=new Map<string,string>(stage.recipes.map((r:{terms:{pieceId:string;recipeId:string}})=>[r.terms.pieceId,r.terms.recipeId]));
 return {catalogue,byPiece};
})():undefined;
const qualityDraw=(q:number)=>{for(let n=0;n<1000000;n+=100)if(Math.floor(Math.pow(n/1000000,1.25)*101)===q)return n;throw Error('core_roll_qa_quality_sample');};
function fixedCoreRoll(c:CoreContract,classId:string,quality:number,rarity:'common'|'rare'){
 const index=CORE_RARITY_BANDS.findIndex(b=>b.rarity===rarity);
 const rarityDraw=CORE_RARITY_BANDS.slice(0,index).reduce((n,b)=>n+b.buckets,0);
 // Fixed loadout per class/profile across encounter seeds. Conditional
 // rarity and quality are controlled test factors, not acquisition odds.
 const h=createHash('sha256').update('launch60-core-gear-v1|'+classId+'|'+c.terms.pieceId+'|'+quality+'|'+rarity).digest();
 let draw=0;const r=(simplifiedCore?previewSimplifiedCoreRoll:previewCoreRoll)(c.identity,max=>{
  const n=draw++;return n===0?rarityDraw:n===1?qualityDraw(quality):h.readUInt32BE((n-2)*4)%max;
 });
 assert.equal(r.quality,quality);assert.equal(r.rarity,rarity);return r;
}
const tiers:readonly (1|2|3|4|5)[]=launchMode?(sandMode?[4]:[5]):[1,2,3,4,5];
const levels=launchMode?[10,25,40,45,60]:[10,25,40,55,75]; // candidate checkpoints, NOT wear gates
const scale=[1,1.8,2.7,3.8,5.2] as const;
const keys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
const ceilings=Object.fromEntries(keys.map(k=>[k,1e8])) as Record<keyof CombatStats,number>;
const affixLimits=Object.fromEntries(['attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct','accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct','class_healing_pct','hex_potency_pct'].map(k=>[k,{min:.01,max:.1}])) as ServerAffixPolicyV2['limits'];
type Kind='normal'|'elite'|'boss';
const kinds:readonly Kind[]=launchMode?['boss']:['normal','elite','boss'];
type Arm='unallocated'|PathKind;
const arms:readonly Arm[]=['unallocated',...PATHS];
type Row={potionsUsed:number;potionHealing:number;rarity:'common'|'rare';classId:ClassIdV2;spec:string;role:string;tier:number;level:number;quality:number;kind:Kind;arm:Arm;spent:number;wasted:number;partial:number;unusedElement:number;attackGainPct:number;hpGainPct:number;defenseGainPct:number;healGainPct:number;damage:number;healing:number;damageTaken:number;remainingHpPct:number;remainingEnemyPct:number;durationMs:number;victory:boolean;reason:string;retaliation:number;incomingChannel:DamageType;dps:number;hps:number};
const rows:Row[]=[];
/** Named class paths: the full focus sector first, the rest spent the same way for every path. */
type BuildRow={classId:ClassIdV2;role:string;tier:number;kind:Kind;path:string;channel:string;victory:boolean;baseVictory:boolean;reason:string;dps:number;baseDps:number;hpPct:number;baseHpPct:number;durationMs:number;baseDurationMs:number;taken:number;baseTaken:number;support:number;baseSupport:number;retaliation:number;damage:number};
const buildRows:BuildRow[]=[];
const round=(v:number)=>Math.round(v*100)/100;
const gain=(a:number,b:number)=>round((a/b-1)*100);
const statsFor=(role:string):CombatStats=>({
 maxHp:role==='tank'?180:role==='support'?135:115,
 attackPower:role==='damage'?28:role==='tank'?20:18,
 healingPower:role==='support'?29:role==='tank'?12:8,
 defense:role==='tank'?24:role==='support'?15:11,
 // 440 vs the reference 200 evasion is ~92% to hit before any investment.
 accuracy:440,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
});
function itemStats(slot:GearSlotV2,role:string,m:number):Partial<CombatStats>{
 if(slot==='weapon')return {attackPower:(role==='damage'?28:20)*m,healingPower:(role==='support'?20:5)*m};
 if(slot==='offhand')return {attackPower:8*m,defense:10*m};
 if(slot==='amulet'||slot==='ring')return {attackPower:5*m,healingPower:6*m};
 if(slot==='chest'||slot==='legs')return {maxHp:(role==='tank'?48:32)*m,defense:(role==='tank'?20:12)*m};
 return {maxHp:18*m,defense:7*m};
}
let comparisons=0,distinctAllocations=0,repeatChecks=0;
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const role=CLASS_ROLES_V2[classId];
 for(const spec of SPECIALIZATIONS_V2.filter(s=>s.classId===classId)){
  for(const tier of tiers){
   const level=levels[tier-1],m=scale[tier-1],gearTier=`T${tier}` as const;
   const actor={...launchPlayer(CLASS_NAMES_V2[classId],level),id:'QA_PLAYER_'+classId};
   const classStart=statsFor(role),classStats=choiceClassStatsAtLevelV2(classStart,level);
   const unlocked=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(x=>x.id===s.id&&x.unlockLevel<=level));
   const skills=unlocked.slice(0,3);
   const classSpecs=SPECIALIZATIONS_V2.filter(s=>s.classId===classId);
   // Second specialization samples an eligible elemental variant when present.
   // Preserve the first two core skills; the alternate third slot is fixed
   // across all allocation arms. Never bypass level/variant unlock gates.
   const candidate=classSpecs[1]?.id===spec.id?CHOICE_ELEMENTAL_VARIANTS_V2.filter(r=>r.classId===classId&&unlocked.some(s=>s.name===r.skill&&
    (level>=20||s.variants[0].id===variantIdV2(r.classId,r.skill,r.variant)))).at(-1):undefined;
   if(candidate&&!skills.some(s=>s.name===candidate.skill)){
    const alternate=unlocked.find(s=>s.name===candidate.skill)!;
    skills.splice(Math.min(2,skills.length),1,alternate);
   }
   const selectedSkills=skills.map(s=>({skillId:s.id,variantId:candidate&&s.name===candidate.skill?variantIdV2(candidate.classId,candidate.skill,candidate.variant):s.variants[0].id}));
   assert.ok(skills.length>0&&skills.length<=3);
   const characterId='QA_CHAR_'+classId;
   const gearProfiles:readonly {quality:number;rarity:'common'|'rare'}[]=launchMode?[{quality:25,rarity:'common'},{quality:75,rarity:'common'},{quality:75,rarity:'rare'}]:[{quality:25,rarity:'common'},{quality:75,rarity:'common'}];
   for(const {quality,rarity} of gearProfiles){
    const equipment:Partial<Record<GearSlotV2,string>>={},ownedItemsById:Record<string,EquipmentInstanceV2>={};
    const instancesById:Record<string,StoredEquipmentInstanceV2>={},definitionsByItemId:Record<string,EquipmentBaseDefinitionV2>={},affixesByInstanceId:Record<string,TrustedEquipmentItemAffixesV2>={};
    const receipts=new Map<string,NonNullable<ReturnType<CoreCandidateEncounterQA['readVerified']>>>();
    const simplifiedReceipts=new Map<string,SimplifiedCoreReceiptQA>();
    const sourceLoadout=sourceMode?candidateLoadoutV2(sourcePieces,classId,tier):[];
    const selectedSlots=sourceMode?sourceLoadout.map(x=>x.piece.slot):GEAR_SLOTS_V2;
    for(const slot of selectedSlots){
     const source=sourceLoadout.find(x=>x.piece.slot===slot);
     const id='QA_'+classId+'_'+tier+'_'+slot,itemId=source?.piece.id??'QA_DEF_'+classId+'_'+tier+'_'+slot;
     equipment[slot]=id;ownedItemsById[id]={instanceId:id,slot,tier:gearTier,eligibleRoles:[role],requiredLevel:1};
     instancesById[id]={id,itemId,tier:gearTier,ownerCharacterId:characterId,rarity,quality};
     definitionsByItemId[itemId]=source?.definition??{itemId,tier:gearTier,slot,primaryStats:itemStats(slot,role,m)};
     // One modest, slot-valid 3% candidate affix per rare piece. No perfect rolls, mythic or next-tier gear.
     const affixId=slot==='weapon'||slot==='gloves'||slot==='amulet'||slot==='ring'?'attack_pct':slot==='cape'?'max_hp_pct':'defense_pct';
     affixesByInstanceId[id]={instanceId:id,slot,tier:gearTier,rarity,quality,affixes:rarity==='rare'?[{id:affixId,value:.03}]:[]};
     if(coreData){
      const recipeId=coreData.byPiece.get(itemId),c=recipeId?coreData.catalogue.lookup(recipeId):undefined;
      if(!c||c.terms.blueprintRequired||c.template.innate.length!==0||c.template.template.slot!==slot)throw Error('missing eligible exact core fixture: '+itemId);
      const r=fixedCoreRoll(c,classId,quality,rarity),b=c.template.baseStats;
      ownedItemsById[id]={...ownedItemsById[id],requiredLevel:c.terms.wearLevelCandidate};
      definitionsByItemId[itemId]={itemId,tier:gearTier,slot,statSource:'authored-unscaled-v2',primaryStats:{...(b.attack?{attackPower:b.attack}:{}),...(b.defense?{defense:b.defense}:{}),...(b.hp?{maxHp:b.hp}:{})}};
      const projected=r.version==='eq2-core-roll-candidate-v2'
       ?r.affixes.map(a=>({id:simplifiedInternalAffixId(a.id),value:a.percent/100}))
       :r.affixes.map(a=>({id:a.id,value:a.percent/100}));
      affixesByInstanceId[id]={instanceId:id,slot,tier:gearTier,rarity,quality,affixes:projected};
      const identity={accountId:'QA_ACCOUNT',characterId,candidateId:id,equippedSlot:slot,mayMint:false as const,mayEquip:false as const};
      if(r.version==='eq2-core-roll-candidate-v2')simplifiedReceipts.set(id,{...identity,roll:r});
      else receipts.set(id,{...identity,roll:r});
     }
    }
    const build:VerifiedSkillBuildV2={actor,verified:{classId,level,ownedInstanceIds:new Set(Object.values(equipment).filter((id):id is string=>typeof id==='string'))},selected:{
     specializationId:spec.id,equipment,activeSkills:selectedSkills,
     talentRanks:{},signaturePassiveIds:[],capstoneId:level>=50?spec.capstoneId:null},ownedItemsById,setsById:{}};
    const coreCandidateQA:CoreCandidateEncounterQA|undefined=coreData?{principal:{accountId:'QA_ACCOUNT',characterId,classId,level},lookup:id=>coreData.catalogue.lookup(id),readVerified:id=>receipts.get(id),...(simplifiedCore?{readSimplifiedVerified:(id:string)=>simplifiedReceipts.get(id)}:{})}:undefined;
    const multipliers=exactCore?{common:V2_SERVER_RARITY_BASE_MULTIPLIER.common,rare:V2_SERVER_RARITY_BASE_MULTIPLIER.rare}:{common:1,rare:1.05};
    const limits=exactCore?{...affixLimits,...Object.fromEntries(CORE_AFFIXES.map(a=>[a.id,{min:a.ranges[4][0]/100,max:a.ranges[4][1]/100}]))}:affixLimits;
    const runtime:TrustedEquipmentRuntimeV2={actorId:actor.id,characterId,
     classBaselinePolicy:{version:'choice-matrix-independent-synthetic-role-stats',profiles:{[classId]:{classId,minLevel:1,maxLevel:75,
       statsAtLevel:()=>({...classStats}),basicAttackMs:actor.basicAttackMs,basicAttackCoeff:actor.basicAttackCoeff,abilities:actor.abilities,
       // Tanks and supports turn Defense/HP/Healing into attack, so defensive stats also pay in damage.
       ...(role==='damage'?{}:{secondaryOffense:true})}}},
     instancesById,definitionsByItemId,affixesByInstanceId,
     basePolicy:{rarityMultipliers:multipliers,qualityMultiplier:equipmentQualityMultiplierV2,ceilings},
     rarityPolicy:{version:simplifiedCore?'eq2-core-roll-candidate-v2':exactCore?'eq2-core-roll-candidate-v1':'fixture-rarity',order:['common','rare'],multipliers},
     setsPolicy:{effectsByThreshold:{},ceilings},
     affixPolicy:{limits,countsByTierRarity:{[`${gearTier}:common`]:exactCore?1:0,[`${gearTier}:rare`]:1},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,...(exactCore?{maxAdvancedEffects:{accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,shieldStrengthPct:1,hexPotencyPct:1,abilityDamagePct:1,forgeHealingPowerPct:1,tenacityPp:0}}:{})}};
    for(const kind of kinds){
     const region=tier<=2?'asterfall':tier<=4?'sunscar':'frostmarch';
     const elementalProfile=candidateEnemyElementsV2(region,tier,kind);
     const channel:DamageType=elementalProfile.resistance;
     const pressure=kind==='normal'?1:kind==='elite'?1.45:2.1;
     const enemySkill:AbilityDefinition={id:'QA_REGIONAL_STRIKE',name:'Typed encounter probe',cooldownMs:6000,castTimeMs:800,priority:55,
      interruptible:true,target:'current_target',effects:[{kind:'damage',coeff:1.15,damageType:channel},
      ...(kind==='normal'?[]:[{kind:'dot' as const,coeff:.12,damageType:channel,durationMs:3000,tickMs:1000,tag:'qa_periodic'}])]};
     const enemy:CombatantDefinition=launchBoss?launchBoss.enemy:{id:'QA_ENEMY',name:'Synthetic '+kind,team:'enemies',role:'enemy',level,
      stats:{maxHp:450*m*pressure,attackPower:18*m*Math.sqrt(pressure),defense:35*m*pressure,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0},
      basicAttackMs:2500,basicAttackCoeff:.65,abilities:[enemySkill],boss:kind==='boss'};
     const input:CombatInput={seed:'choice-matrix-'+classId+'-'+spec.id+'-'+tier+'-'+kind+(seedIndex?'-seed-'+seedIndex:''),players:[actor],enemies:[enemy],maxDurationMs:launchMode?180000:kind==='normal'?30000:60000};
     const run=(ids:readonly string[],selectedBuild:VerifiedSkillBuildV2=build)=>{
      const source:ChoicePlayerSource={actorId:actor.id,accountId:'QA_ACCOUNT',characterId,classId,level,treeLevel:reviewTreeLevel(level),revision:1,policyVersion:CHOICE_POLICY_VERSION,selectedNodeIds:ids};
      return simulateUnifiedEquipmentCombatV2(input,[selectedBuild],[runtime],true,undefined,undefined,undefined,{coreCandidateQA,choice:{
       players:[source],enemies:[{actorId:enemy.id,kitId:'QA_SYNTHETIC_KIT',revision:1,resistanceBps:elementalProfile.resistanceBps}],verify:()=>true}});
     };
     const baseline=run([]),base=baseline.combat.players[0].definition.stats;
     const channels=new Set<DamageType>(['physical']);
     for(const a of baseline.combat.players[0].definition.abilities)for(const e of a.effects)
      if(e.kind==='damage'||e.kind==='dot')channels.add(e.damageType??'physical');
     const allocations=PATHS.map(path=>chooseReviewPath(classId,level,role,path,base,channels,channel,baseline.combat.enemies[0].definition.stats));
     if(new Set(allocations.map(a=>[...a.ids].sort().join(','))).size===3)distinctAllocations++;
     for(const [index,arm] of arms.entries()){
      const choice=index===0?undefined:allocations[index-1],result=index===0?baseline:run(choice!.ids);
      if(choice)assert.equal(choice.ids.length,reviewTreeLevel(level)-1);
      const p=result.combat.players[0],e=result.combat.enemies[0],after=p.definition.stats;
      const evidence=result.equipmentEvidence[0];
      assert.equal(evidence.baseSources.length,selectedSlots.length);
      if(simplifiedCore){
       assert.ok(p.definition.tags?.includes('combat-v2-core-simplified-stats-v2'));
       const inputs=reviewSimplifiedRatingInputsQA(p.definition);
       assert.equal(Object.keys(inputs.values).length,10);
       assert.equal(inputs.cp,null);
       assert.ok(Number.isFinite(p.definition.combatV2?.simplifiedSkillSpeedQA));
       assert.ok(inputs.sourceEvidence.nominalSpeed>=inputs.sourceEvidence.skillSpeed);
       const nodes=compileConstellationV2(classId,reviewTreeLevel(level),choice?.ids??[]);
       const original=baseline.combat.players[0].definition.combatV2!.simplifiedStatTotalsQA!;
       const round5=(n:number)=>Math.round(n*100000)/100000;
       assert.equal(inputs.sourceEvidence.nominalSpeed,round5(original.speed+(nodes.hasteBps??0)/10000+((nodes.evasionFlat??0)+(nodes.evasionBps??0)*.14)/1400));
       assert.equal(inputs.values.abilityPower,round5(original.abilityPower+((nodes.shieldStrengthBps??0)+(nodes.healingPowerBps??0))/10000));
       assert.equal(p.definition.combatV2?.equipmentEffects?.shieldStrengthPct,0);
       assert.equal(after.evasion,base.evasion);


       assert.equal(evidence.simplifiedAffixSources?.length,selectedSlots.length);
       assert.equal(p.definition.combatV2?.equipmentEffects?.abilityDamagePct,p.definition.combatV2?.equipmentEffects?.forgeHealingPowerPct);
       assert.ok(evidence.simplifiedAffixSources?.every(a=>!['haste_pp','ability_damage_pct','forge_healing_power_pct','evasion_pp'].includes(a.id)));
      }
      if(sourceMode)assert.deepEqual(evidence.baseSources.map(x=>x.itemId).sort(),sourceLoadout.map(x=>x.piece.id).sort());
      assert.deepEqual(evidence.statStages.afterAffixes,baseline.equipmentEvidence[0].statStages.afterAffixes);
      assert.equal(result.combat.players[0].definition.role,role);
      assert.ok(result.combat.events.length<20000);
      for(const value of [p.damageDone,p.healingDone,p.damageTaken,p.hp,e.hp])assert.ok(Number.isFinite(value)&&value>=0);
      if(tier===(sandMode?4:5)&&quality===75&&kind==='boss'&&arm==='utility'){
       assert.deepEqual(run(choice!.ids),result);repeatChecks++;
      }
      const potionEvents=result.combat.events.filter(e=>e.type==='heal'&&e.abilityId?.startsWith('QA_STORY_HEALING_POTION:'));
      assert.equal(potionEvents.length,0,'boss fights never drink healing potions');
      rows.push({potionsUsed:potionEvents.length,potionHealing:round(potionEvents.reduce((n,e)=>n+(e.amount??0),0)),rarity,classId,spec:spec.id,role,tier,level,quality,kind,arm,spent:choice?.ids.length??0,wasted:choice?.spentWithoutEffect??0,
       partial:choice?.partialCapNodes??0,unusedElement:choice?.unusedElementNodes??0,
       attackGainPct:gain(after.attackPower,base.attackPower),hpGainPct:gain(after.maxHp,base.maxHp),
       defenseGainPct:gain(after.defense,base.defense),healGainPct:gain(after.healingPower,base.healingPower),
       damage:round(p.damageDone),healing:round(p.healingDone),damageTaken:round(p.damageTaken),
       remainingHpPct:round(100*p.hp/after.maxHp),remainingEnemyPct:round(100*e.hp/e.definition.stats.maxHp),
       durationMs:result.combat.durationMs,victory:result.combat.victory,reason:result.combat.reason,
       retaliation:round(result.combat.events.filter(x=>x.type==='passive_trigger'&&x.abilityId==='V2_PASSIVE:RETALIATION').reduce((n,x)=>n+(x.amount??0),0)),
       incomingChannel:channel,dps:round(p.damageDone/Math.max(1,result.combat.durationMs)*1000),hps:round(p.healingDone/Math.max(1,result.combat.durationMs)*1000)});
     }
     if(!launchMode)for(const [pathIndex,pathName] of statTreeV2(classId).paths.entries()){
      // An elemental path is played with the class's skills of that element.
      const typed:Record<string,number>={};
      for(const n of statTreeV2(classId).nodes)if(n.path===pathIndex&&!n.bridge)for(const e of n.effects)if(e.amount>0&&e.stat.endsWith('DamageBps')&&e.stat!=='physicalDamageBps'&&e.stat!=='critDamageBps')typed[e.stat.slice(0,-9)]=(typed[e.stat.slice(0,-9)]??0)+e.amount;
      const element=Object.entries(typed).filter(([,v])=>v>=400).sort((a,b)=>b[1]-a[1])[0]?.[0] as DamageType|undefined;
      let pathBuild=build;
      if(element){
       const picks:{skillId:string;variantId:string}[]=[];
       for(const skill of unlocked){
        const baseAbility=actor.abilities.find(a=>a.name===skill.name)??extraAbilityDefinitionV2(skill.name,classId);
        const conversion=CHOICE_ELEMENTAL_VARIANTS_V2.find(r=>r.classId===classId&&r.skill===skill.name&&r.channel===element&&(level>=20||skill.variants[0].id===variantIdV2(r.classId,r.skill,r.variant)));
        if(baseAbility?.effects.some(e=>(e.kind==='damage'||e.kind==='dot')&&e.damageType===element))picks.push({skillId:skill.id,variantId:skill.variants[0].id});
        else if(conversion)picks.push({skillId:skill.id,variantId:variantIdV2(conversion.classId,conversion.skill,conversion.variant)});
       }
       const active=picks.slice(0,2);
       for(const slot of selectedSkills)if(active.length<selectedSkills.length&&!active.some(a=>a.skillId===slot.skillId))active.push(slot);
       pathBuild={...build,selected:{...build.selected,activeSkills:active.slice(0,selectedSkills.length)}};
      }
      const pathBase=pathBuild===build?baseline:run([],pathBuild),b=pathBase.combat.players[0];
      const pathChannels=new Set<DamageType>(['physical']);
      for(const a of b.definition.abilities)for(const e of a.effects)if(e.kind==='damage'||e.kind==='dot')pathChannels.add(e.damageType??'physical');
      const pick=chooseReviewPath(classId,level,role,'utility',b.definition.stats,pathChannels,channel,pathBase.combat.enemies[0].definition.stats,pathIndex);
      assert.equal(pick.ids.length,reviewTreeLevel(level)-1);
      const outcome=run(pick.ids,pathBuild),p=outcome.combat.players[0];
      const support=(c:typeof outcome.combat)=>c.events.filter(x=>(x.type==='heal'||x.type==='hot_tick'||x.type==='shield')&&x.actorId===actor.id).reduce((n,x)=>n+(x.amount??0),0);
      buildRows.push({classId,role,tier,kind,path:pathName,channel:element??'-',
       victory:outcome.combat.victory,baseVictory:pathBase.combat.victory,reason:outcome.combat.reason,
       dps:p.damageDone/Math.max(1,outcome.combat.durationMs)*1000,baseDps:b.damageDone/Math.max(1,pathBase.combat.durationMs)*1000,
       hpPct:100*p.hp/p.definition.stats.maxHp,baseHpPct:100*b.hp/b.definition.stats.maxHp,
       durationMs:outcome.combat.durationMs,baseDurationMs:pathBase.combat.durationMs,taken:p.damageTaken,baseTaken:b.damageTaken,
       support:support(outcome.combat),baseSupport:support(pathBase.combat),damage:p.damageDone,
       retaliation:outcome.combat.events.filter(x=>x.type==='passive_trigger'&&x.abilityId==='V2_PASSIVE:RETALIATION').reduce((n,x)=>n+(x.amount??0),0)});
     }
     comparisons++;
    }
   }
  }
 }
}
assert.equal(comparisons,launchMode?54:540);assert.equal(rows.length,launchMode?216:2160);assert.equal(repeatChecks,launchMode?36:18);
if(launchMode){
 assert.ok(rows.every(r=>r.level===(sandMode?45:60)&&r.tier===(sandMode?4:5)&&r.kind==='boss'&&r.spent<r.level));
 const optimized=rows.filter(r=>r.quality===75&&r.rarity==='rare'&&r.arm!=='unallocated');
 const bySpec=Object.keys(CLASS_ROLES_V2).flatMap(classId=>SPECIALIZATIONS_V2.filter(s=>s.classId===classId).map(s=>{
  const group=optimized.filter(r=>r.classId===classId&&r.spec===s.id);
  return {classId,spec:s.id,wins:group.filter(r=>r.victory).length,paths:group.map(r=>({arm:r.arm,reason:r.reason,victory:r.victory,durationMs:r.durationMs,hpRemaining:r.remainingHpPct,enemyRemaining:r.remainingEnemyPct,potionsUsed:r.potionsUsed,potionHealing:r.potionHealing}))};
 }));
 const classesWithoutWin=Object.keys(CLASS_ROLES_V2).filter(c=>!optimized.some(r=>r.classId===c&&r.victory));
 // Report all matched allocated builds, not just rare Q75 winners. A common
 // baseline class failure must remain visible even if a rare build wins.
 const preparationRows=rows.filter(r=>r.arm!=='unallocated').map(r=>({
  classId:r.classId,spec:r.spec,role:r.role,quality:r.quality,rarity:r.rarity,arm:r.arm,
  victory:r.victory,reason:r.reason,durationMs:r.durationMs,hpRemaining:r.remainingHpPct,
  enemyRemaining:r.remainingEnemyPct,potionsUsed:r.potionsUsed,potionHealing:r.potionHealing,
 }));
 assert.equal(preparationRows.length,162);
 const commonQ75ClassesWithoutWin=Object.keys(CLASS_ROLES_V2).filter(c=>!preparationRows.some(r=>r.classId===c&&r.quality===75&&r.rarity==='common'&&r.victory));
 console.log('REGIONAL_LAUNCH_PREPARATION '+JSON.stringify({boss:launchBoss!.enemy.id,pressureBps,tuningProfile,seedIndex,gearPolicy:simplifiedCore?'core-roll-v2':exactCore?'core-roll-v1':'synthetic-v1',setEffectsEnabled:false,potionProfile,potionConfig:null,commonQ75ClassesWithoutWin,rows:preparationRows,sourceAuthorityVerified:false,releaseBalanceApproved:false}));
 console.log((sandMode?'SAND_TYRANT_LAUNCH_REVIEW ':'FROST_WYRM_LAUNCH_REVIEW ')+JSON.stringify({pressureBps:launchBoss!.pressureBps,potionProfile,potionConfig:null,totalPotionsUsed:rows.reduce((n,r)=>n+r.potionsUsed,0),totalPotionHealing:round(rows.reduce((n,r)=>n+r.potionHealing,0)),boss:launchBoss!.enemy.id,stats:launchBoss!.enemy.stats,cases:rows.length,profiles:['Q25 common','Q75 common','Q75 rare + one 3% affix per slot'].map((profile,i)=>{const group=rows.filter(r=>r.quality===(i===0?25:75)&&r.rarity===(i===2?'rare':'common'));return {profile,cases:group.length,potionsUsed:group.reduce((n,r)=>n+r.potionsUsed,0),wins:group.filter(r=>r.victory).length,wipes:group.filter(r=>r.reason==='wipe').length,unallocatedWins:group.filter(r=>r.victory&&r.arm==='unallocated').length,medianVictoryMs:group.filter(r=>r.victory).map(r=>r.durationMs).sort((a,b)=>a-b)[Math.floor(group.filter(r=>r.victory).length/2)]??null};}),optimizedCases:optimized.length,optimizedWins:optimized.filter(r=>r.victory).length,classesWithoutWin,bySpec,releaseBalanceApproved:false}));
}
const mean=(a:number[])=>round(a.reduce((n,x)=>n+x,0)/Math.max(1,a.length));
const summary=tiers.flatMap(tier=>arms.map(arm=>{
 const group=rows.filter(r=>r.tier===tier&&r.arm===arm);
 return {tier,arm,cases:group.length,wins:group.filter(r=>r.victory).length,wipes:group.filter(r=>r.reason==='wipe').length,
  avgDps:mean(group.map(r=>r.dps)),avgHps:mean(group.map(r=>r.hps)),hpRemaining:mean(group.map(r=>r.remainingHpPct)),
  avgAttackGainPct:mean(group.map(r=>r.attackGainPct)),avgHpGainPct:mean(group.map(r=>r.hpGainPct)),
  avgDefenseGainPct:mean(group.map(r=>r.defenseGainPct)),avgHealGainPct:mean(group.map(r=>r.healGainPct)),
  cappedWaste:group.reduce((n,r)=>n+r.wasted,0),unusableElement:group.reduce((n,r)=>n+r.unusedElement,0)};
}));
const byClass=Object.keys(CLASS_ROLES_V2).flatMap(classId=>arms.map(arm=>{
 const g=rows.filter(r=>r.classId===classId&&r.arm===arm);
 return {classId,arm,cases:g.length,wins:g.filter(r=>r.victory).length,avgDps:mean(g.map(r=>r.dps)),avgHps:mean(g.map(r=>r.hps)),
  hpRemaining:mean(g.map(r=>r.remainingHpPct)),wasted:g.reduce((n,r)=>n+r.wasted,0),unusedElement:g.reduce((n,r)=>n+r.unusedElement,0)};
}));
// Match each allocated arm against the exact no-point loadout, not another
// class, tier, enemy, quality or spec. Distinguish timeout from wipe.
const matchKey=(r:Row)=>[r.classId,r.spec,r.tier,r.quality,r.rarity,r.kind].join('|');
const bases=new Map(rows.filter(r=>r.arm==='unallocated').map(r=>[matchKey(r),r]));
const matched=tiers.flatMap(tier=>['tank','damage','support'].flatMap(role=>PATHS.map(arm=>{
 const g=rows.filter(r=>r.tier===tier&&r.role===role&&r.arm===arm);
 const pairs=g.map(r=>({r,b:bases.get(matchKey(r))!}));
 assert.ok(pairs.every(x=>x.b&&x.r.spent===reviewTreeLevel(x.r.level)-1));
 const damagePairs=pairs.filter(x=>x.b.damage>0);
 const dpsPairs=pairs.filter(x=>x.b.dps>0);
 return {tier,role,arm,cases:g.length,
  newlyWon:pairs.filter(({r,b})=>r.victory&&!b.victory).length,
  newlyLost:pairs.filter(({r,b})=>!r.victory&&b.victory).length,
  winRate:mean(g.map(r=>r.victory?100:0)),
  timeouts:g.filter(r=>r.reason==='timeout').length,
  wipes:g.filter(r=>r.reason==='wipe').length,
  avgDpsChangePct:dpsPairs.length?mean(dpsPairs.map(({r,b})=>gain(r.dps,b.dps))):null,
  avgTotalDamageChangePct:damagePairs.length?mean(damagePairs.map(({r,b})=>gain(r.damage,b.damage))):null,
  avgRemainingHpPp:mean(pairs.map(({r,b})=>r.remainingHpPct-b.remainingHpPct)),
  avgRemainingEnemyPp:mean(pairs.map(({r,b})=>r.remainingEnemyPct-b.remainingEnemyPct)),
  cappedWaste:g.reduce((n,r)=>n+r.wasted,0),partialCap:g.reduce((n,r)=>n+r.partial,0),
  unusedElement:g.reduce((n,r)=>n+r.unusedElement,0)};
})));
if(!launchMode){
 const pathNames=[...new Set(buildRows.map(r=>r.classId+'|'+r.path))];
 const avg=(a:number[])=>round(a.reduce((n,x)=>n+x,0)/Math.max(1,a.length));
 const paths=[5,0].flatMap(tierOnly=>pathNames.map(key=>{
  const [classId,path]=key.split('|'),g=buildRows.filter(r=>r.classId===classId&&r.path===path&&(tierOnly===0||r.tier===tierOnly));
  return {scope:tierOnly?'T'+tierOnly:'T1-T5',classId,path,element:g[0].channel,cases:g.length,
   winPct:avg(g.map(r=>r.victory?100:0)),unallocatedWinPct:avg(g.map(r=>r.baseVictory?100:0)),timeouts:g.filter(r=>r.reason==='timeout').length,
   dpsChangePct:avg(g.filter(r=>r.baseDps>0).map(r=>gain(r.dps,r.baseDps))),
   hpRemainingPp:avg(g.map(r=>r.hpPct-r.baseHpPct)),durationChangePct:avg(g.map(r=>gain(r.durationMs,r.baseDurationMs))),
   damageTakenPerSecondChangePct:avg(g.filter(r=>r.baseTaken>0).map(r=>gain(r.taken/r.durationMs,r.baseTaken/r.baseDurationMs))),
   healShieldPerSecondChangePct:avg(g.filter(r=>r.baseSupport>0).map(r=>gain(r.support/r.durationMs,r.baseSupport/r.baseDurationMs))),
   retaliationSharePct:avg(g.filter(r=>r.damage>0).map(r=>100*r.retaliation/r.damage))};
 }));
 assert.equal(buildRows.length,rows.length/4*3);
 console.log('CHOICE_BUILD_PATHS '+JSON.stringify({fixture:'SYNTHETIC_QA_NOT_RELEASE_BALANCE',cases:buildRows.length,paths}));
}
console.log('CHOICE_TIER_MATRIX '+JSON.stringify({fixture:sourceMode?'SOURCE_LINKED_BASE_BUDGET_CANDIDATE_SYNTHETIC_FOES':'SYNTHETIC_QA_NOT_RELEASE_BALANCE',comparisons,cases:rows.length,distinctAllocations,repeatChecks,summary,byClass,matched}));
console.log('PASS: '+rows.length+' matched real-engine encounters; '+(sourceMode?'source-linked candidate 9/10 slots':'10 synthetic slots')+', 9 classes, 18 specs, '+tiers.length+' tiers, quality/rarity profiles, '+kinds.length+' enemy probes, 4 allocation arms.');
