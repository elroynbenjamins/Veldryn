import {summarizeMasteryTradeoffsDraft} from './stat-tree-mastery-tradeoffs-draft';
import {summarizeMasteryOutcomeDraft,compareMasteryOutcomeDraft} from './stat-tree-mastery-outcomes-draft';
import {summarizeTalentBarrierReplayDraft} from './stat-tree-talent-barrier-draft';
import {CANDIDATE_MASTERY_POLICY} from './stat-tree-mastery-migration-draft';
/** Private matched synthetic combat review. NOT release balance evidence.
 * Uses actual authored class skill compiler, both specs, fixed level/gear
 * baseline and same encounter seed within a cohort. No gems, inventory,
 * reward, database, network, or public combat input access.
 */
import type {CombatInput,CombatResult,CombatantDefinition} from '../types';
import {ACTION_STREAM_RNG_QA_V2} from '../deterministic-rng-v2-review';
import {launchPlayer} from '../content/launch-combat';
import {simulateCombatWithServerAuthoritiesV2} from '../engine-v2-review';
import {compileServerSkillBuildV2} from './skill-build-compiler';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SPECIALIZATIONS_V2} from './skill-catalog';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {masteryBuildFixturesDraft,masteryEndgameBuildFixturesDraft,type MasteryBuildFixtureDraft} from './stat-tree-mastery-build-fixtures';
import {prepareMasteryReviewArmDraft,readTalentReviewCoverageDraft,type MasteryReviewArmDraft} from './stat-tree-talent-engine-review';
import {RESOURCE_CAP_V2,RESOURCE_BY_CLASS_V2} from './class-resource-policy-v2';
import {MASTERY_DRAFTS} from './stat-tree-mastery-draft';
import {MAJOR_TALENT_DRAFTS} from './stat-tree-major-talent-draft';
const ARMS=['baseline','static_only','full'] as const;
export type MasteryScenarioDraft='solo_duel'|'party_pressure';
type MatrixOptions={classIds?:readonly ClassIdV2[];scenarios?:readonly MasteryScenarioDraft[];seeds?:readonly number[];includeThreePath?:boolean;pointBudget?:'partial'|'endgame';rngMode?:'matched'|'legacy';maxCases?:number;verifyReplay?:boolean};
const finite=(n:number)=>Number.isFinite(n)&&n>=0;
const round=(n:number)=>Math.round(n*1000)/1000;
const fail=(reason:string):never=>{throw Error('mastery_combat_matrix_'+reason);};
const LEVEL=60; // intentionally partial equal-investment trees at max skill level
function compileActor(cls:ClassIdV2,specIndex:number,id:string):CombatantDefinition{
 const actor={...launchPlayer(CLASS_NAMES_V2[cls],LEVEL),id};
 const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===cls),spec=specs[specIndex];
 const skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===cls);
 if(!spec||skills.length!==6)return fail('authored_kit');
 // Fixed by class and specialization, never chosen per stat-tree arm.
 // Cover the actual authored spender, offensive/elemental and support
 // mechanics where possible within the legal three active skill slots.
 const kits:Partial<Record<ClassIdV2,readonly [readonly [string,number],readonly [string,number],readonly [string,number]]>>={
  BASTION:[['Bastion Challenge',specIndex],['Layered Fortress',specIndex],['Citadel Slam',1]],
  DREADGUARD:[['Dread Challenge',specIndex],['Grim Resolve',specIndex],['Harbinger Strike',1]],
  WAYFINDER:[['Perfect Quarry',specIndex],['Windshot',0],['Heartseeker',1]],
  RAVAGER:[['Crush Guard',specIndex],['Titan Swing',specIndex],['Overpower',specIndex]],
  HEXWEAVER:[['Black Thread',specIndex===0?0:2],['Curse of Frailty',specIndex],['Hex Detonation',specIndex]],
  DAWNKEEPER:[['Dawn Mend',specIndex],['Sun Smite',specIndex],['Solar Hymn',specIndex]],
  STONECALLER:[['Resonant Armor',specIndex],['Thunder Totem',specIndex],['Resonance Burst',specIndex]],
 };
 const selected=(kits[cls]??[[skills[0].name,specIndex],[skills[1].name,specIndex],[skills[5].name,specIndex]]).map(([name,variant])=>{
  const skill=skills.find(s=>s.name===name);
  if(!skill||!skill.variants[variant])return fail('authored_kit_variant');
  return {skillId:skill.id,variantId:skill.variants[variant].id};
 });
 const compiled=compileServerSkillBuildV2(true,{actor,verified:{classId:cls,level:LEVEL,ownedInstanceIds:new Set()},
  selected:{specializationId:spec.id,equipment:{},activeSkills:selected,
   talentRanks:{},signaturePassiveIds:[],capstoneId:spec.capstoneId},ownedItemsById:{},setsById:{}},true);
 assertMasteryKitCoverageDraft(cls,compiled);
 return compiled;
}
/** Necessary authored capability checks, not a guarantee of trigger frequency
 * or a claim that the enemy/simulation actually supplies the opportunity. */
export function assertMasteryKitCoverageDraft(cls:ClassIdV2,actor:CombatantDefinition){
 const authored=actor.abilities,effects=authored.flatMap(a=>a.effects);
 const rows=[...MASTERY_DRAFTS,...MAJOR_TALENT_DRAFTS].filter(r=>r.classId===cls);
 const cap=RESOURCE_CAP_V2[RESOURCE_BY_CLASS_V2[cls]];
 const hasSpend=authored.some(a=>a.combatV2?.spend==='all'||typeof a.combatV2?.spend==='number'&&a.combatV2.spend>0);
 const hasFullSpend=authored.some(a=>a.combatV2?.spend==='all'||a.combatV2?.spend===cap);
 const hasDirect=effects.some(e=>e.kind==='damage'&&e.damageType!=='true');
 const hasNature=effects.some(e=>e.kind==='damage'&&e.damageType==='nature');
 const hasDot=effects.some(e=>e.kind==='dot'&&e.damageType!=='true');
 const hasShield=effects.some(e=>e.kind==='shield');
 const hasHeal=effects.some(e=>e.kind==='heal');
 const hasDebuff=effects.some(e=>e.kind==='debuff');
 if(authored.length!==3||!hasDirect)return fail('kit_direct_'+cls);
 for(const row of rows){
  if(row.trigger==='resource_spend'&&!hasSpend||row.trigger==='full_resource_spend'&&!hasFullSpend||
    row.trigger==='periodic_hit'&&!hasDot||row.trigger==='native_debuff_apply'&&!hasDebuff||
    (row.trigger==='shield_absorb'||row.trigger==='shield_depleted'||row.action==='armor_to_shield_multiplier')&&!hasShield||
    (row.trigger==='effective_heal'||row.action==='queued_heal_echo')&&!hasHeal||
    (row.action==='queued_nature_damage'||row.action==='queued_spender_damage'&&cls==='WAYFINDER')&&!hasNature)
     return fail('kit_trigger_'+cls+'_'+row.name);
 }
 return true;
}
function enemy(scenario:MasteryScenarioDraft):CombatantDefinition{
 const party=scenario==='party_pressure';
 return {id:'QA_ENEMY',name:party?'Training raid sentinel':'Training duelist',team:'enemies',role:'enemy',level:LEVEL,boss:party,
  stats:{maxHp:party?200000:45000,attackPower:party?3000:1200,healingPower:0,defense:1400,accuracy:1000,evasion:120,
   critChance:.05,critMultiplier:1.5,haste:0},
  basicAttackMs:2200,basicAttackCoeff:1,abilities:party?[{id:'QA_PRESSURE',name:'Training pressure',target:'all_enemies',
   cooldownMs:9000,castTimeMs:1000,priority:100,interruptible:true,
   effects:[{kind:'damage',damageType:'arcane',coeff:.30}]}]:[]};
}
function inputFor(cls:ClassIdV2,specIndex:number,scenario:MasteryScenarioDraft,seed:number):CombatInput{
 const hero=compileActor(cls,specIndex,'QA_PLAYER_HERO'),players=[hero];
 if(scenario==='party_pressure'){
  const allies:ClassIdV2[]=[];
  if(hero.role!=='tank')allies.push(cls==='BASTION'?'IRONWARDEN':'BASTION');
  if(hero.role!=='support')allies.push(cls==='DAWNKEEPER'?'STONECALLER':'DAWNKEEPER');
  for(const damage of ['RAVAGER','WAYFINDER','HEXWEAVER','KNIFE_DANCER'] as const){
   if(players.length+allies.length>=4)break;
   if(damage!==cls)allies.push(damage);
  }
  for(const [i,ally] of allies.entries())players.push(compileActor(ally,0,'QA_PLAYER_ALLY_'+i));
 }
 return {seed:['mastery-matrix',cls,specIndex,scenario,seed].join(':'),players,enemies:[enemy(scenario)],maxDurationMs:60000,tickMs:100};
}
export function summarizeMasteryCombatDraft(result:CombatResult){
 const hero=result.players.find(p=>p.definition.id==='QA_PLAYER_HERO');
 if(!hero)return fail('missing_hero');
 const own=result.events.filter(e=>e.actorId===hero.definition.id);
 const resource=own.filter(e=>e.type==='resource_gain'||e.type==='resource_spend');
 for(const e of resource){if(!e.resource||!Number.isInteger(e.resourceAfter)||e.resourceAfter!<0||e.resourceAfter!>RESOURCE_CAP_V2[e.resource])fail('resource_bounds');}
 for(const p of [...result.players,...result.enemies]){
  if(![p.hp,p.shield,p.damageDone,p.healingDone,p.damageTaken].every(finite)||p.hp>p.definition.stats.maxHp+1e-6)fail('nonfinite_output');
 }
 if(result.events.length>25000)fail('event_limit');
 const seconds=Math.max(.001,result.durationMs/1000);
 return {
  durationMs:result.durationMs,victory:result.victory,reason:result.reason,
  outcome:summarizeMasteryOutcomeDraft(result),
  damage:round(hero.damageDone),dps:round(hero.damageDone/seconds),healed:round(hero.healingDone),
  hps:round(hero.healingDone/seconds),damageTaken:round(hero.damageTaken),hpRatio:round(hero.hp/hero.definition.stats.maxHp),
  downed:hero.downed,teamSurvivors:result.players.filter(p=>p.alive).length,
  shieldGranted:round(own.filter(e=>e.type==='shield').reduce((n,e)=>n+(e.amount??0),0)),
  damageAbsorbed:round(result.events.filter(e=>e.targetId===hero.definition.id&&(e.type==='damage'||e.type==='dot_tick')).reduce((n,e)=>n+(e.absorbed??0),0)),
  resourceGained:resource.filter(e=>e.type==='resource_gain').reduce((n,e)=>n+Math.max(0,(e.resourceAfter??0)-(e.resourceBefore??0)),0),
  resourceSpent:resource.filter(e=>e.type==='resource_spend').reduce((n,e)=>n+Math.max(0,(e.resourceBefore??0)-(e.resourceAfter??0)),0),
  masteryBarrier:summarizeTalentBarrierReplayDraft(result.events,hero.definition.id,result.durationMs),
  talentCoverage:readTalentReviewCoverageDraft(result).find(r=>r.actorId===hero.definition.id)?.nodes??[],
  observedTalentTraceEvents:own.filter(e=>e.abilityId?.startsWith('V2_MASTERY:')).length,
  eventCount:result.events.length,
 };
}
export function masteryCombatMatrixDraft(options:MatrixOptions={}){
 if(process.env.NODE_ENV==='production')fail('production_scope');
 const classes:readonly ClassIdV2[]=options.classIds??Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
 const scenarios:readonly MasteryScenarioDraft[]=options.scenarios??['solo_duel','party_pressure'];
 const seeds=options.seeds??[1];
 const pointBudget=options.pointBudget??'partial';
 const rngMode=options.rngMode??'matched';
 if(rngMode!=='matched'&&rngMode!=='legacy')return fail('rng_mode');
 const rngReviewPolicy=rngMode==='matched'?ACTION_STREAM_RNG_QA_V2:undefined;
 if(pointBudget!=='partial'&&pointBudget!=='endgame')return fail('point_budget');
 const maxCases=options.maxCases??(pointBudget==='endgame'?432:252);
 if(!Number.isSafeInteger(maxCases)||maxCases<1||maxCases>10000||!classes.length||!scenarios.length||!seeds.length||
  new Set(classes).size!==classes.length||classes.some(c=>!Object.hasOwn(CLASS_ROLES_V2,c))||
  new Set(scenarios).size!==scenarios.length||scenarios.some(s=>s!=='solo_duel'&&s!=='party_pressure')||
  new Set(seeds).size!==seeds.length||seeds.some(s=>!Number.isSafeInteger(s)||s<0))return fail('invalid_options');
 const fixtures=(pointBudget==='endgame'?masteryEndgameBuildFixturesDraft():masteryBuildFixturesDraft()).filter(b=>classes.includes(b.classId)&&(options.includeThreePath!==false||(b.kind!=='three_path'&&b.kind!=='endgame_three_path')));
 const plannedCases=fixtures.length*2*scenarios.length*seeds.length;
 if(plannedCases>maxCases)return fail('case_budget');
 const results: Array<{buildId:string;classId:ClassIdV2;kind:MasteryBuildFixtureDraft['kind'];paths:readonly number[];points:number;staticCapLoss:MasteryBuildFixtureDraft['staticCapLoss'];specializationId:string;scenario:MasteryScenarioDraft;seed:number;arm:MasteryReviewArmDraft;metrics:ReturnType<typeof summarizeMasteryCombatDraft>}>=[];
 for(const build of fixtures)for(let specIndex=0;specIndex<2;specIndex++)for(const scenario of scenarios)for(const seed of seeds){
  const base=inputFor(build.classId,specIndex,scenario,seed),original=JSON.stringify(base);
  const allocation={encounterId:'qa:'+base.seed,actorId:'QA_PLAYER_HERO',accountId:'qa-account',characterId:'qa-character',
   classId:build.classId,level:LEVEL,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:build.selectedNodeIds};
  for(const arm of ARMS){
   const prepared=prepareMasteryReviewArmDraft(base,[allocation],arm,rngReviewPolicy);
   const authorities={talentReview:prepared.authority,aiPolicy:'tactical' as const,...(rngReviewPolicy?{rngReviewPolicy}:{})};
   const result=simulateCombatWithServerAuthoritiesV2(prepared.input,authorities);
   if(result.events[0]?.type!=='combat_start'||result.events[0].detail!==rngReviewPolicy)return fail('rng_policy_readback');
   if(options.verifyReplay&&JSON.stringify(result)!==JSON.stringify(simulateCombatWithServerAuthoritiesV2(prepared.input,authorities)))fail('non_deterministic_replay');
   if(JSON.stringify(base)!==original)fail('baseline_mutated');
   const metrics=summarizeMasteryCombatDraft(result);
   if(arm!=='full'&&(metrics.observedTalentTraceEvents!==0||metrics.talentCoverage.length!==0))fail('unexpected_talent_trace');
   if(arm==='full'&&JSON.stringify(metrics.talentCoverage.map(r=>r.nodeId).sort())!==JSON.stringify([...build.talentNodeIds].sort()))fail('missing_talent_coverage');
   results.push({buildId:build.id,classId:build.classId,kind:build.kind,paths:build.paths,points:build.selectedNodeIds.length,staticCapLoss:build.staticCapLoss,
    specializationId:base.players[0].combatV2!.specializationId,scenario,seed,arm,metrics});
  }
 }
 return {policy:'mastery-combat-matrix-draft-20261215',level:LEVEL,pointBudget,rngMode,rngPolicy:rngReviewPolicy??'legacy-sequential',equipment:'none',gems:'none',skillKit:'fixed-class-spec-trigger-coverage-v2',plannedCases,
  runCount:results.length,replayChecks:!!options.verifyReplay,results};
}

type MatrixResultDraft=ReturnType<typeof masteryCombatMatrixDraft>;
/** Separate absolute outcomes, marginal conditional uplift, and matched
 * equal-investment comparisons. Do not rank unlike roles or point budgets.
 * A zero denominator is reported as null, never Infinity or an invented %.
 */
export function compareMasteryCombatMatrixDraft(report:MatrixResultDraft){
 const groups=new Map<string,MatrixResultDraft['results']>();
 for(const row of report.results){
  const key=JSON.stringify([row.buildId,row.specializationId,row.scenario,row.seed]);
  groups.set(key,[...(groups.get(key)??[]),row]);
 }
 const ratio=(after:number,before:number)=>before>0?round((after/before-1)*100):null;
 const marginal=(after:ReturnType<typeof summarizeMasteryCombatDraft>,before:ReturnType<typeof summarizeMasteryCombatDraft>)=>({
  dpsPct:ratio(after.dps,before.dps),hpsPct:ratio(after.hps,before.hps),
  outcome:compareMasteryOutcomeDraft(after.outcome,before.outcome),
  damageTakenDelta:round(after.damageTaken-before.damageTaken),
  hpRatioDelta:round(after.hpRatio-before.hpRatio),
  shieldGrantedDelta:round(after.shieldGranted-before.shieldGranted),
  absorbedDelta:round(after.damageAbsorbed-before.damageAbsorbed),
  resourceSpentDelta:after.resourceSpent-before.resourceSpent,
  survivalChanged:after.downed!==before.downed,victoryChanged:after.victory!==before.victory,
 });
 const buildComparisons=[...groups.values()].map(rows=>{
  const baseline=rows.find(r=>r.arm==='baseline'),staticOnly=rows.find(r=>r.arm==='static_only'),full=rows.find(r=>r.arm==='full');
  if(rows.length!==3||!baseline||!staticOnly||!full)return fail('comparison_arm_missing');
  return {buildId:full.buildId,classId:full.classId,kind:full.kind,paths:full.paths,points:full.points,staticCapLoss:full.staticCapLoss,
   specializationId:full.specializationId,scenario:full.scenario,seed:full.seed,
   staticVsBaseline:marginal(staticOnly.metrics,baseline.metrics),
   conditionalVsStatic:marginal(full.metrics,staticOnly.metrics),
   fullVsBaseline:marginal(full.metrics,baseline.metrics),
   full:full.metrics};
 });
 // For a hybrid p->q compare against BOTH neighboring specialized builds.
 // Never silently choose the weaker comparator or compare a 36-point build.
 const hybridComparisons=buildComparisons.filter(r=>r.kind==='hybrid').flatMap(h=>{
  const paths=h.buildId.split(':').at(-1)!.split('-');
  return paths.flatMap(path=>{
   const s=buildComparisons.find(r=>r.buildId===h.classId+':specialized:'+path&&
    r.points===h.points&&r.specializationId===h.specializationId&&r.scenario===h.scenario&&r.seed===h.seed);
   if(!s)return fail('comparison_neighbor_missing');
   return [{hybrid:h.buildId,specialized:s.buildId,specializationId:h.specializationId,scenario:h.scenario,seed:h.seed,
    points:h.points,delta:marginal(h.full,s.full),hybridDowned:h.full.downed,specializedDowned:s.full.downed}];
  });
 });
 // Max-level comparisons: same pair, both orientations; each three-path
 // rotation against all three balanced two-path pairs at identical points.
 const cohort=(a:typeof buildComparisons[number],b:typeof buildComparisons[number])=>a.classId===b.classId&&a.points===59&&b.points===59&&a.specializationId===b.specializationId&&a.scenario===b.scenario&&a.seed===b.seed;
 const endgameComparisons=buildComparisons.filter(r=>r.kind==='endgame_hybrid'||r.kind==='endgame_three_path').flatMap(row=>{
  const comparators=buildComparisons.filter(other=>cohort(row,other)&&(row.kind==='endgame_hybrid'?
   other.kind==='endgame_focused'&&other.paths.length===2&&other.paths.every(p=>row.paths.includes(p)):
   other.kind==='endgame_hybrid'));
  if(comparators.length!==(row.kind==='endgame_hybrid'?2:3))return fail('endgame_comparison_missing');
  return comparators.map(other=>({build:row.buildId,comparator:other.buildId,kind:row.kind,points:59,
   specializationId:row.specializationId,scenario:row.scenario,seed:row.seed,delta:marginal(row.full,other.full)}));
 });
 // Aggregate only full-arm observations. Do not rank unlike roles or
 // interpret no emission as proof that an authored talent is broken.
 const byTalent=new Map<string,{nodeId:string;action:string;trigger:string;allocatedRuns:number;positiveRuns:number;projectionAvailableRuns:number;acceptedTriggers:number;chargesConsumed:number;positiveIntents:number}>();
 for(const run of report.results)if(run.arm==='full')for(const node of run.metrics.talentCoverage){
  const key=node.nodeId,entry=byTalent.get(key)??{nodeId:key,action:node.action,trigger:node.trigger,allocatedRuns:0,positiveRuns:0,projectionAvailableRuns:0,acceptedTriggers:0,chargesConsumed:0,positiveIntents:0};
  entry.allocatedRuns++;if(node.positiveIntents>0)entry.positiveRuns++;if(node.projectionAvailable)entry.projectionAvailableRuns++;
  entry.acceptedTriggers+=node.acceptedTriggers;entry.chargesConsumed+=node.chargesConsumed;entry.positiveIntents+=node.positiveIntents;
  byTalent.set(key,entry);
 }
 const talentCoverage=[...byTalent.values()].sort((a,b)=>a.nodeId.localeCompare(b.nodeId));
 const layoutCapLoss=[...new Map(report.results.map(r=>[r.buildId,{buildId:r.buildId,classId:r.classId,kind:r.kind,points:r.points,staticCapLoss:r.staticCapLoss}])).values()];
 const specializationTradeoffs=summarizeMasteryTradeoffsDraft([
  ...hybridComparisons.map(h=>({...h,build:h.hybrid,comparator:h.specialized})),
  ...endgameComparisons,
 ]);
 return {buildComparisons,hybridComparisons,endgameComparisons,specializationTradeoffs,talentCoverage,layoutCapLoss,unobservedTalentNodes:talentCoverage.filter(r=>!r.positiveRuns&&!r.projectionAvailableRuns).map(r=>r.nodeId)};
}
