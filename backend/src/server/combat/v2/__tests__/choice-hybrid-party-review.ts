/** Private matched party probe. Source-linked candidate gear, synthetic foes.
 * Does not grant gear or approve any stats, skill changes or role substitution. */
import {strict as assert} from 'node:assert';
import {launchPlayer} from '../../content/launch-combat';
import type {CombatStats,CombatantDefinition,CombatInput,CombatantState,CombatResult,CombatEvent} from '../../types';
import {CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2,type EquipmentInstanceV2} from '../build-contract';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../skill-catalog';
import {simulateUnifiedEquipmentCombatV2,type TrustedEquipmentRuntimeV2} from '../unified-equipment-encounter';
import {compileServerSkillBuildV2,type VerifiedSkillBuildV2} from '../skill-effects';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from '../equipment-base-stats';
import type {TrustedEquipmentItemAffixesV2,ServerAffixPolicyV2} from '../equipment-affixes';
import {equipmentQualityMultiplierV2} from '../equipment-scaling-policy';
import {choiceClassStatsAtLevelV2} from '../choice-progression-class-curve';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from '../choice-progression-engine-authority';
import {candidateEnemyElementsV2} from '../choice-enemy-elements';
import {candidateLoadoutV2} from './choice-equipment-budget-review';
import {loadHistoricalCandidateEquipmentV2} from './choice-equipment-budget-matrix';
import {candidateHybridGearV2,normalizedHybridBudgetV2,type HybridGearStyleV2} from './choice-hybrid-gear-review';
import {observedRoleContributionV2} from './choice-hybrid-contribution-review';
const pieces=loadHistoricalCandidateEquipmentV2();
const styles:readonly HybridGearStyleV2[]=['original','role_utility','hybrid'];
const tiers=[1,2,3,4,5] as const,levels=[10,25,40,55,75] as const;
const tanks=['IRONWARDEN','BASTION','DREADGUARD'] as const,supports=['DAWNKEEPER','STONECALLER'] as const;
const keys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
const ceilings=Object.fromEntries(keys.map(k=>[k,1e8])) as Record<keyof CombatStats,number>;
const limits=Object.fromEntries(['attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct','accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct','class_healing_pct','hex_potency_pct'].map(k=>[k,{min:.01,max:.1}])) as ServerAffixPolicyV2['limits'];
const base=(role:string):CombatStats=>({maxHp:role==='tank'?180:role==='support'?135:115,attackPower:role==='damage'?28:role==='tank'?20:18,healingPower:role==='support'?29:role==='tank'?12:8,defense:role==='tank'?24:role==='support'?15:11,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0});
type Kit=0|1|2;
const pureSupportSkills:Partial<Record<ClassIdV2,readonly string[]>>={DAWNKEEPER:['Dawn Mend','Sunthread','Solar Hymn','Beacon of Hope','Purifying Light'],STONECALLER:['Resonant Armor','River Stone','Seismic Shelter','Resonance Burst']};
const hybridSkills:Partial<Record<ClassIdV2,readonly [string,string,string]>>={
 IRONWARDEN:['Rune Challenge','Oathwall','Runic Judgment'],BASTION:['Bastion Challenge','Layered Fortress','Citadel Slam'],
 DREADGUARD:['Dread Challenge','Grim Resolve','Soul Rend'],DAWNKEEPER:['Dawn Mend','Sun Smite','Solar Hymn'],
 STONECALLER:['River Stone','Thunder Totem','Resonance Burst'],
};
function skillsFor(classId:ClassIdV2,level:number,kit:Kit){
 const unlocked=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(x=>x.id===s.id&&x.unlockLevel<=level));
 const names=kit===2?pureSupportSkills[classId]:hybridSkills[classId];
 const picks=kit!==0&&names?names.map(n=>unlocked.find(s=>s.name===n)).filter((s):s is (typeof unlocked)[number]=>!!s).slice(0,3):unlocked.slice(0,3);
 if(kit!==2)for(const s of unlocked)if(picks.length<3&&!picks.includes(s))picks.push(s);
 const preferred:Record<string,string>={'Rune Challenge':'War Cry','Oathwall':'Shared Oath','Runic Judgment':'Binding Seal','Bastion Challenge':'Defender','Layered Fortress':'Shelter','Citadel Slam':'Quake','Dread Challenge':'Terror Call','Grim Resolve':'Defiance','Soul Rend':'Terror Rend','Dawn Mend':'Battle Dawn','Sun Smite':'Dazzling','Solar Hymn':'War Hymn','River Stone':'Cleansing Stream','Thunder Totem':'Storm Drum','Resonance Burst':'Earth Song'};
 return picks.map(s=>({skillId:s.id,variantId:kit===1&&level>=20?(s.variants.find(v=>v.name===preferred[s.name])??s.variants[0]).id:s.variants[0].id}));
}
function fixture(classId:ClassIdV2,tier:typeof tiers[number],level:number,kit:Kit,style:HybridGearStyleV2){
 const role=CLASS_ROLES_V2[classId],actor={...launchPlayer(CLASS_NAMES_V2[classId],level),id:'QA_PARTY_'+classId};
 const characterId='QA_CHAR_'+classId,gearTier=`T${tier}` as const;
 const spec=SPECIALIZATIONS_V2.filter(s=>s.classId===classId)[role==='damage'||kit===2?0:kit];
 const equipment:Partial<Record<GearSlotV2,string>>={},ownedItemsById:Record<string,EquipmentInstanceV2>={};
 const instancesById:Record<string,StoredEquipmentInstanceV2>={},definitionsByItemId:Record<string,EquipmentBaseDefinitionV2>={},affixesByInstanceId:Record<string,TrustedEquipmentItemAffixesV2>={};
 for(const item of candidateLoadoutV2(pieces,classId,tier)){
  const p=item.piece,id=characterId+'_'+p.slot;
  const gear=candidateHybridGearV2(p,role==='damage'?'original':style);
  equipment[p.slot]=id;ownedItemsById[id]={instanceId:id,slot:p.slot,tier:gearTier,eligibleRoles:[role],requiredLevel:1};
  instancesById[id]={id,itemId:p.id,tier:gearTier,ownerCharacterId:characterId,rarity:'common',quality:50};
  definitionsByItemId[p.id]=gear.definition;
  affixesByInstanceId[id]={instanceId:id,slot:p.slot,tier:gearTier,rarity:'common',quality:50,affixes:[]};
 }
 const build:VerifiedSkillBuildV2={actor,verified:{classId,level,ownedInstanceIds:new Set(Object.values(equipment).filter((x):x is string=>typeof x==='string'))},selected:{specializationId:spec.id,equipment,activeSkills:skillsFor(classId,level,role==='damage'?0:kit),talentRanks:{},signaturePassiveIds:[],capstoneId:level>=50?spec.capstoneId:null},ownedItemsById,setsById:{}};
 const runtime:TrustedEquipmentRuntimeV2={actorId:actor.id,characterId,classBaselinePolicy:{version:'hybrid-party-synthetic-class-v1',profiles:{[classId]:{classId,minLevel:1,maxLevel:75,statsAtLevel:()=>choiceClassStatsAtLevelV2(base(role),level),basicAttackMs:actor.basicAttackMs,basicAttackCoeff:actor.basicAttackCoeff,abilities:actor.abilities}}},instancesById,definitionsByItemId,affixesByInstanceId,basePolicy:{rarityMultipliers:{common:1,rare:1.05},qualityMultiplier:equipmentQualityMultiplierV2,ceilings},rarityPolicy:{version:'party-fixture',order:['common','rare'],multipliers:{common:1,rare:1.05}},setsPolicy:{effectsByThreshold:{},ceilings},affixPolicy:{limits,countsByTierRarity:{[`${gearTier}:common`]:0},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10}};
 const source:ChoicePlayerSource={actorId:actor.id,characterId,accountId:'QA_PARTY_ACCOUNT_'+classId,classId,level,treeLevel:Math.min(level,60),revision:1,policyVersion:CHOICE_POLICY_VERSION,selectedNodeIds:[]};
 return {actor,build,runtime,source};
}
// Compile exact authored protection variants and verify their effective target,
 // including inheritance of the original cleanse target for Shielded Purity.
 const targetCases=[
  ['IRONWARDEN','Shieldline','Battle Line','all_allies'],
  ['BASTION','Stone Brace','Shared Brace','threatened_ally'],
  ['DAWNKEEPER','Beacon of Hope','Bastion Sun','self'],
  ['DAWNKEEPER','Beacon of Hope','Shared Light','all_allies'],
  ['DAWNKEEPER','Beacon of Hope','Renewal','all_allies'],
  ['DAWNKEEPER','Purifying Light','Shielded Purity','lowest_hp_ally_with_dot'],
 ] as const;
 for(const [classId,skill,variant,expected] of targetCases){
  const level=75,actor=launchPlayer(CLASS_NAMES_V2[classId],level),spec=SPECIALIZATIONS_V2.find(s=>s.classId===classId)!;
  const row=SKILL_IDENTITIES_V2.find(s=>s.classId===classId&&s.name===skill)!;
  const chosen=row.variants.find(v=>v.name===variant)!;
  const compiled=compileServerSkillBuildV2(true,{actor,verified:{classId,level,ownedInstanceIds:new Set()},selected:{specializationId:spec.id,equipment:{},activeSkills:[{skillId:row.id,variantId:chosen.id}],talentRanks:{},signaturePassiveIds:[],capstoneId:null},ownedItemsById:{},setsById:{}},true);
  const a=compiled.abilities[0];
  const protective=a.effects.find(e=>e.kind==='buff'&&e.tag==='damage_taken');
  assert.ok(protective);assert.equal(protective.target??a.target,expected);
  if(skill==='Purifying Light')assert.equal(protective.target,undefined);
 }
 // Verify the ally-targeted shield variants actually use the ally-pressure
 // condition, while self variants still keep their original self condition.
 const extraCases=[
  ['IRONWARDEN','Oathwall','Shared Oath','shield','threatened_ally','ally_below_80_or_targeted'],
  ['IRONWARDEN','Oathwall','Stone Oath','shield','self','self_below_50'],
  ['BASTION','Layered Fortress','Shelter','shield','threatened_ally','ally_below_80_or_targeted'],
  ['BASTION','Layered Fortress','Granite','shield','self','self_below_50'],
  ['DREADGUARD','Dark Mantle','Oppressive','debuff','current_target','always'],
  ['DREADGUARD','Harbinger Strike','Unnerving','debuff','current_target','always'],
 ] as const;
 for(const [classId,skill,variant,kind,target,condition] of extraCases){
  const level=75,actor=launchPlayer(CLASS_NAMES_V2[classId],level),spec=SPECIALIZATIONS_V2.find(s=>s.classId===classId)!;
  const row=SKILL_IDENTITIES_V2.find(s=>s.classId===classId&&s.name===skill)!;
  const chosen=row.variants.find(v=>v.name===variant)!;
  const a=compileServerSkillBuildV2(true,{actor,verified:{classId,level,ownedInstanceIds:new Set()},selected:{specializationId:spec.id,equipment:{},activeSkills:[{skillId:row.id,variantId:chosen.id}],talentRanks:{},signaturePassiveIds:[],capstoneId:null},ownedItemsById:{},setsById:{}},true).abilities[0];
  const effect=a.effects.find(e=>e.kind===kind);
  assert.ok(effect);assert.equal(effect.target??a.target,target);assert.equal(a.aiCondition??'always',condition);
  if(skill==='Dark Mantle')assert.equal(effect.value,-.05);
  if(skill==='Harbinger Strike'){assert.equal(effect.tag,'crit_taken');assert.equal(effect.value,.04);}
 }
 let profileCases=0;
for(const p of pieces)for(const style of styles){
 const c=candidateHybridGearV2(p,style);
 assert.ok(Math.abs(normalizedHybridBudgetV2(c.definition.primaryStats)-c.budget)<1e-8);
 assert.ok(Object.keys(c.definition.primaryStats).length<=2);assert.equal(c.definition.itemId,p.id);assert.equal(c.releaseActivation,false);profileCases++;
}
// A controlled event fixture guards against counting self buffs, enemy
// heals, non-enemy debuffs or shield grant amounts as absorbed protection.
const metricActor=(id:string,classId:ClassIdV2,damage:number,taken:number):CombatantState=>{
 const definition={...launchPlayer(CLASS_NAMES_V2[classId],10),id};
 return {definition,hp:definition.stats.maxHp,shield:0,alive:true,downed:false,threat:{},cooldownReadyAt:{},nextBasicAt:0,periodic:[],modifiers:[],damageDone:damage,healingDone:0,damageTaken:taken,interrupts:0,triggeredPhases:[]};
};
const metricSupport=metricActor('S','DAWNKEEPER',60,10),metricTank=metricActor('T','IRONWARDEN',70,60),metricD1=metricActor('D1','WAYFINDER',100,20),metricD2=metricActor('D2','HEXWEAVER',100,10),metricEnemy=metricActor('E','RAVAGER',100,0);
metricEnemy.definition={...metricEnemy.definition,team:'enemies',role:'enemy'};
const metricEvents:CombatEvent[]=[
 {atMs:1,type:'status_apply',actorId:'S',targetId:'S',statusKind:'buff',statusTag:'haste'},
 {atMs:2,type:'status_apply',actorId:'S',targetId:'T',statusKind:'buff',statusTag:'damage_taken'},
 {atMs:3,type:'status_apply',actorId:'S',targetId:'D1',statusKind:'buff',statusTag:'damage_done'},
 {atMs:4,type:'status_apply',actorId:'S',targetId:'E',statusKind:'debuff',statusTag:'damage_taken'},
 {atMs:5,type:'status_apply',actorId:'S',targetId:'S',statusKind:'debuff',statusTag:'damage_taken'},
 {atMs:6,type:'heal',actorId:'S',targetId:'T',amount:20},
 {atMs:7,type:'hot_tick',actorId:'S',targetId:'D1',amount:5},
 {atMs:8,type:'heal',actorId:'S',targetId:'S',amount:8},
 {atMs:9,type:'shield',actorId:'S',targetId:'T',amount:80},
 {atMs:10,type:'damage',actorId:'E',targetId:'T',amount:12,absorbed:9},
 {atMs:11,type:'damage',actorId:'S',targetId:'E',amount:12,absorbed:11},
 {atMs:12,type:'status_remove',actorId:'S',targetId:'T',statusKind:'dot'},
];
const metricResult:CombatResult={victory:false,durationMs:1000,reason:'timeout',events:metricEvents,players:[metricTank,metricD1,metricD2,metricSupport],enemies:[metricEnemy]};
const metric=observedRoleContributionV2(metricResult,'S');
assert.equal(metric.damagePctOfMeanDamageRole,60);assert.equal(metric.allyBuffApplications,2);assert.equal(metric.allyBuffTargets,2);assert.equal(metric.enemyDebuffApplications,1);
assert.equal(metric.loggedAllyHealing,25);assert.equal(metric.loggedSelfHealing,8);assert.equal(metric.allyShieldGranted,80);assert.equal(metric.partyObservedShieldAbsorbed,9);assert.equal(metric.cleansedAllyDots,1);assert.equal(metric.damageTakenShare,10);
assert.equal(observedRoleContributionV2({...metricResult,players:[metricSupport]},'S').damagePctOfMeanDamageRole,null);
assert.throws(()=>observedRoleContributionV2(metricResult,'missing'),/missing_actor/);
type HybridPartyActivity = {damage:number;buffs:number;debuffs:number;shields:number};
type HybridPartyRow = {
 tier:typeof tiers[number];tank:typeof tanks[number];support:typeof supports[number];
 kit:Kit;supportKit:Kit;seed:number;tankStyle:HybridGearStyleV2;supportStyle:HybridGearStyleV2;
 tankContribution:ReturnType<typeof observedRoleContributionV2>;supportContribution:ReturnType<typeof observedRoleContributionV2>;
 victory:boolean;reason:CombatResult['reason'];duration:number;tankDamage:number;tankTaken:number;tankInterrupts:number;
 supportDamage:number;supportHealing:number;supportActivity:HybridPartyActivity;tankActivity:HybridPartyActivity;
 damageRoleDamage:number;survivors:number;
};
const rows:HybridPartyRow[]=[];
for(const tier of tiers)for(const tank of tanks)for(const support of supports)for(const kit of [0,1] as const)for(const supportKit of [0,1,2] as const)for(const seed of [0,1])for(const tankStyle of styles)for(const supportStyle of styles){
 const level=levels[tier-1],m=[1,1.8,2.7,3.8,5.2][tier-1],classes:ClassIdV2[]=[tank,'WAYFINDER','HEXWEAVER',support];
 const party=classes.map(c=>fixture(c,tier,level,CLASS_ROLES_V2[c]==='support'?supportKit:kit,CLASS_ROLES_V2[c]==='tank'?tankStyle:supportStyle));
 if(supportKit===2){const supportBuild=party[3].build;const compiled=compileServerSkillBuildV2(true,supportBuild,true);assert.ok(compiled.abilities.length>=2&&compiled.abilities.length<=3);assert.ok(compiled.abilities.every(a=>a.effects.every(e=>e.kind!=='damage'&&e.kind!=='dot')));}
 const region=tier<=2?'asterfall':tier<=4?'sunscar':'frostmarch',element=candidateEnemyElementsV2(region,tier,'boss');
 const foe:CombatantDefinition={id:'QA_PARTY_BOSS',name:'Synthetic party pressure',team:'enemies',role:'enemy',level,boss:true,stats:{maxHp:2000*m,attackPower:46*m,defense:45*m,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0},basicAttackMs:2200,basicAttackCoeff:.8,abilities:[{id:'QA_PARTY_CAST',name:'Interrupt probe',cooldownMs:7500,castTimeMs:1600,target:'all_enemies',priority:70,interruptible:true,effects:[{kind:'damage',coeff:.65,damageType:element.resistance}]}]};
 // For an enemy actor, all_enemies targets the opposing party.
 const input:CombatInput={seed:'hybrid-party-'+tier+'-'+tank+'-'+support+'-'+kit+'-'+supportKit+'-'+seed,players:party.map(x=>x.actor),enemies:[foe],maxDurationMs:60000};
 const result=simulateUnifiedEquipmentCombatV2(input,party.map(x=>x.build),party.map(x=>x.runtime),true,undefined,undefined,undefined,{choice:{players:party.map(x=>x.source),enemies:[{actorId:foe.id,kitId:'QA_PARTY_BOSS',revision:1,resistanceBps:element.resistanceBps}],verify:()=>true}});
 const [t,d1,d2,s]=party.map(x=>result.combat.players.find(p=>p.definition.id===x.actor.id)!);
 assert.ok([t,d1,d2,s].every(p=>p&&Number.isFinite(p.damageDone)&&Number.isFinite(p.healingDone)));
 const ev=result.combat.events;
 const activity=(id:string)=>({damage:ev.filter(e=>e.actorId===id&&(e.type==='damage'||e.type==='dot_tick')).length,buffs:ev.filter(e=>e.actorId===id&&e.type==='status_apply'&&e.statusKind==='buff').length,debuffs:ev.filter(e=>e.actorId===id&&e.type==='status_apply'&&e.statusKind==='debuff').length,shields:ev.filter(e=>e.actorId===id&&e.type==='shield').length});
 rows.push({tier,tank,support,kit,supportKit,seed,tankStyle,supportStyle,tankContribution:observedRoleContributionV2(result.combat,t.definition.id),supportContribution:observedRoleContributionV2(result.combat,s.definition.id),victory:result.combat.victory,reason:result.combat.reason,duration:result.combat.durationMs,tankDamage:t.damageDone,tankTaken:t.damageTaken,tankInterrupts:t.interrupts,supportDamage:s.damageDone,supportHealing:s.healingDone,supportActivity:activity(s.definition.id),tankActivity:activity(t.definition.id),damageRoleDamage:d1.damageDone+d2.damageDone,survivors:result.combat.players.filter(p=>p.alive).length});
}
assert.equal(profileCases,699);assert.equal(rows.length,3240);
const mean=(a:number[])=>a.length?Math.round(a.reduce((s,n)=>s+n,0)/a.length*100)/100:null;
const summary=tiers.flatMap(tier=>styles.flatMap(tankStyle=>styles.map(supportStyle=>{const g=rows.filter(r=>r.tier===tier&&r.tankStyle===tankStyle&&r.supportStyle===supportStyle);return {tier,tankStyle,supportStyle,cases:g.length,wins:g.filter(r=>r.victory).length,avgTankDamage:mean(g.map(r=>r.tankDamage)),avgSupportDamage:mean(g.map(r=>r.supportDamage)),avgSupportHealing:mean(g.map(r=>r.supportHealing)),avgTankInterrupts:mean(g.map(r=>r.tankInterrupts)),avgSurvivors:mean(g.map(r=>r.survivors)),avgTankDamagePctOfDps:mean(g.flatMap(r=>r.tankContribution.damagePctOfMeanDamageRole===null?[]:[r.tankContribution.damagePctOfMeanDamageRole])),avgSupportDamagePctOfDps:mean(g.flatMap(r=>r.supportContribution.damagePctOfMeanDamageRole===null?[]:[r.supportContribution.damagePctOfMeanDamageRole])),avgAllyShieldGranted:mean(g.map(r=>r.supportContribution.allyShieldGranted)),avgAllyHealing:mean(g.map(r=>r.supportContribution.loggedAllyHealing)),avgPartyAbsorbed:mean(g.map(r=>r.supportContribution.partyObservedShieldAbsorbed)),supportBuffs:g.reduce((n,r)=>n+r.supportContribution.allyBuffApplications,0),supportDebuffs:g.reduce((n,r)=>n+r.supportContribution.enemyDebuffApplications,0),supportShields:g.reduce((n,r)=>n+r.supportActivity.shields,0)};})));
const groupKey=(r:typeof rows[number])=>[r.tier,r.tank,r.support,r.kit,r.supportKit,r.seed].join('|');
const baseline=new Map(rows.filter(r=>r.tankStyle==='original'&&r.supportStyle==='original').map(r=>[groupKey(r),r]));
assert.equal(baseline.size,360);
// Each matched scenario must contain exactly one of each tank/support gear-style pair.
const matchedStyles=new Map<string,Set<string>>();
for(const r of rows){
 const key=groupKey(r),styleKey=r.tankStyle+'|'+r.supportStyle;
 assert.ok(baseline.has(key),'Missing original-style baseline: '+key);
 const seen=matchedStyles.get(key)??new Set<string>();
 assert.ok(!seen.has(styleKey),'Duplicate matched gear-style pair: '+key+'|'+styleKey);
 seen.add(styleKey);matchedStyles.set(key,seen);
}
assert.equal(matchedStyles.size,baseline.size);
for(const seen of matchedStyles.values())assert.equal(seen.size,styles.length*styles.length);
const pureSupport=tiers.flatMap(tier=>supports.flatMap(support=>styles.map(supportStyle=>{const g=rows.filter(r=>r.tier===tier&&r.support===support&&r.supportKit===2&&r.supportStyle===supportStyle);return {tier,support,supportStyle,cases:g.length,wins:g.filter(r=>r.victory).length,avgAllyHealing:mean(g.map(r=>r.supportContribution.loggedAllyHealing)),avgAllyShieldGranted:mean(g.map(r=>r.supportContribution.allyShieldGranted)),avgSurvivors:mean(g.map(r=>r.survivors)),avgSupportDamage:mean(g.map(r=>r.supportDamage))};})));
const matched=tiers.flatMap(tier=>styles.flatMap(tankStyle=>styles.map(supportStyle=>{
 const g=rows.filter(r=>r.tier===tier&&r.tankStyle===tankStyle&&r.supportStyle===supportStyle),pairs=g.map(r=>({r,b:baseline.get(groupKey(r))!}));
 assert.ok(pairs.every(x=>x.b));
 return {tier,tankStyle,supportStyle,cases:g.length,newlyWon:pairs.filter(({r,b})=>r.victory&&!b.victory).length,newlyLost:pairs.filter(({r,b})=>!r.victory&&b.victory).length,partyDamageDelta:mean(pairs.map(({r,b})=>r.tankDamage+r.supportDamage+r.damageRoleDamage-b.tankDamage-b.supportDamage-b.damageRoleDamage)),supportAllyHealingDelta:mean(pairs.map(({r,b})=>r.supportContribution.loggedAllyHealing-b.supportContribution.loggedAllyHealing)),tankDamageShareDelta:mean(pairs.filter(({r,b})=>r.tankContribution.damageTakenShare!==null&&b.tankContribution.damageTakenShare!==null).map(({r,b})=>r.tankContribution.damageTakenShare!-b.tankContribution.damageTakenShare!)),survivorDelta:mean(pairs.map(({r,b})=>r.survivors-b.survivors))};
})));
console.log('CHOICE_HYBRID_PARTY_REVIEW '+JSON.stringify({fixture:'SOURCE_LINKED_PROVISIONAL_GEAR_SYNTHETIC_PARTY_FACTORIAL_V2',profileCases,targetCases:targetCases.length+extraCases.length,cases:rows.length,summary,matched,pureSupport,releaseActivation:false}));
