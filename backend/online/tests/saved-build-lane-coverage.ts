/** What each live lane actually executes from a legally saved build.
 *
 * A build that saves must be a build combat runs. Where a lane cannot run part
 * of one, `projectCompactRuntimeSupportV2` reports the omission instead of
 * refusing the encounter — an honest contract, but one that is only honest if
 * somebody reads the report. This is that reader: it compiles a full level-60
 * build for all nine classes and prints, per lane, exactly what is set aside.
 *
 * It is a baseline, not a gate. The assertions pin two things: no class is
 * refused outright, and the story lane keeps the coverage it has today. The
 * printed table is the input to a balance pass — a class whose capstone and
 * resource meter do not run in hunts is not a class you can tune by numbers.
 */
import assert from 'node:assert/strict';
import {statTreeV2,statTreePointsV2,statTreeSanitizeV2} from '../../src/server/combat/v2/stat-tree-constellation.generated';
import {serverBuildCatalogV2} from '../../src/server/combat/v2/skill-catalog';
import {talentPointsAtLevelV2} from '../../src/server/combat/v2/build-contract';
import {projectCompactRuntimeSupportV2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import {CLASS_ROLES_V2} from '../../src/server/combat/v2/build-contract';
import {CLASS_NAMES_V2} from '../../src/server/combat/v2/skill-catalog';
import {compileServerSkillBuildV2} from '../../src/server/combat/v2/skill-build-compiler';
import {simulateCombat} from '../../src/server/combat/engine';
import {launchPlayer} from '../../src/server/combat/content/launch-combat';
import type {CombatantDefinition} from '../../src/server/combat/types';
import {compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';
import type {ClassId} from '../../../apps/mobile/src/core/types';

const CLASSES:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER',
 'HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'] as ClassId[];
const LEVEL=60;

/** The deepest connected allocation the level budget affords, walking the
 * authored order. Not an optimal build — a representative full one, so every
 * class is measured against a tree that actually reaches its keystones. */
function fullAllocation(classId:ClassId){
 const tree=statTreeV2(classId),budget=statTreePointsV2(LEVEL),taken:string[]=[];
 for(const node of tree.nodes){
  if(taken.length>=budget)break;
  const candidate=[...taken,node.id];
  if(statTreeSanitizeV2(tree,candidate,LEVEL).length===candidate.length)taken.push(node.id);
 }
 const keystones=tree.nodes.filter(n=>n.kind==='keystone'&&n.effect&&taken.includes(n.id)).map(n=>n.effect!);
 return {taken,keystones,budget};
}
/** A complete, legal selection: one specialization with its capstone, every
 * active slot filled, and the talent budget spent from the top of the list. */
function fullSelection(classId:ClassId){
 const catalog=serverBuildCatalogV2({},{});
 const spec=Object.values(catalog.specializationsById).find(s=>s.classId===classId);
 const skills=Object.values(catalog.skillsById).filter(s=>s.classId===classId&&(s.unlockLevel??1)<=LEVEL);
 const passives=Object.values(catalog.passivesById).filter(s=>s.classId===classId&&(s.unlockLevel??1)<=LEVEL);
 const talentRanks:Record<string,number>={};
 let left=talentPointsAtLevelV2(LEVEL);
 // Prerequisites are walked, not assumed: a talent only takes points once the
 // node it depends on already holds the rank it asks for, so the selection the
 // report measures is one the build contract actually accepts.
 for(let sweep=0;sweep<6&&left>0;sweep++)for(const talent of passives){
  if(left<=0)break;
  const held=talentRanks[talent.id]??0,max=Math.min(talent.maxRank??3,3);
  if(held>=max)continue;
  if(talent.prerequisite&&(talentRanks[talent.prerequisite.id]??0)<talent.prerequisite.rank)continue;
  const take=Math.min(max-held,left);talentRanks[talent.id]=held+take;left-=take;
 }
 return {specializationId:spec?.id??null,capstoneId:spec?.capstoneId??null,
  activeSkills:skills.slice(0,3).map(s=>({skillId:s.id,variantId:s.defaultVariantId})),
  talentRanks,
  // A signature passive must be a talent the build actually ranked.
  signaturePassiveIds:passives.filter(p=>talentRanks[p.id]).slice(0,2).map(s=>s.id)};
}

const rows=CLASSES.map(classId=>{
 const {taken,keystones,budget}=fullAllocation(classId);
 assert.equal(taken.length,budget,classId+' must be able to spend its whole tree budget');
 assert.ok(keystones.length>0,classId+' must reach at least one keystone at level '+LEVEL);
 // A legal selection must compile. This is the hard failure: a build the
 // server cannot compile is a build a player could save and never fight with.
 const compact=compileGameplayCompactSkillsV2(classId,LEVEL,fullSelection(classId));
 const lanes=(['hunt','story'] as const).map(lane=>{
  const {omitted}=projectCompactRuntimeSupportV2(compact,lane);
  return {lane,omitted};
 });
 return {classId,keystones,capstoneId:compact.capstoneId,lanes};
});

const label=(omitted:readonly string[])=>omitted.length?omitted.length+' omitted':'full';
console.log('Saved-build coverage at level '+LEVEL+', per lane:');
for(const row of rows){
 const by=Object.fromEntries(row.lanes.map(l=>[l.lane,label(l.omitted)]));
 console.log('  '+row.classId.padEnd(13)+' keystones '+row.keystones.length+
  '  hunt '+String(by.hunt).padEnd(11)+' story '+by.story);
 for(const {lane,omitted} of row.lanes)for(const item of omitted)console.log('      '+lane+': '+item);
}

/** What the omissions cost, in the one place that can price them: the shared
 * engine. The lane's own planner has no defense model, so it cannot answer
 * this; the engine can. For each class we run the whole compiled build, then
 * run it again with exactly what the lane sets aside taken off the compiled
 * actor — capstone, talent ranks, resource meter, and any ability the lane
 * refuses outright. Points stay spent either way, so the gap is the mechanics
 * and nothing else.
 *
 * An 'effect:' omission is NOT removed: the compiler keeps that ability and
 * only leaves out the payload it cannot express, so dropping the whole skill
 * would overstate the cost several times over.
 */
const NAMES:Readonly<Record<string,string>>={IRONWARDEN:'Ironwarden',BASTION:'Bastion',
 DREADGUARD:'Dreadguard',WAYFINDER:'Wayfinder',RAVAGER:'Ravager',HEXWEAVER:'Hexweaver',
 KNIFE_DANCER:'Knife Dancer',DAWNKEEPER:'Dawnkeeper',STONECALLER:'Stonecaller'};
function buildActor(classId:ClassId):CombatantDefinition{
 const base=launchPlayer(NAMES[classId],LEVEL);
 const actor={...base,id:'HERO',classId:CLASS_NAMES_V2[classId as keyof typeof CLASS_NAMES_V2],
  role:CLASS_ROLES_V2[classId as keyof typeof CLASS_ROLES_V2],level:LEVEL,team:'players'} as CombatantDefinition;
 return compileServerSkillBuildV2(true,{actor,verified:{classId,level:LEVEL,ownedInstanceIds:new Set()},
  selected:{...fullSelection(classId),equipment:{}},ownedItemsById:{},setsById:{}} as never,true);
}
function withoutLaneOmissions(actor:CombatantDefinition,omitted:readonly string[]):CombatantDefinition{
 const meta={...actor.combatV2} as Record<string,unknown>;
 if(omitted.some(o=>o.startsWith('capstone:')))delete meta.capstoneId;
 const dropped=new Set(omitted.filter(o=>o.startsWith('passive:')).map(o=>o.slice('passive:'.length)));
 if(dropped.size&&meta.passiveRanks)meta.passiveRanks=Object.fromEntries(
  Object.entries(meta.passiveRanks as Record<string,number>).filter(([id])=>!dropped.has(id)));
 if(omitted.some(o=>o.startsWith('resource:')))delete meta.resource;
 const refused=new Set(omitted.filter(o=>o.startsWith('control:')).map(o=>o.slice(o.indexOf(':')+1)));
 return {...actor,combatV2:meta as never,
  abilities:refused.size?actor.abilities.filter(a=>!refused.has(a.id)):actor.abilities};
}
/** One shared, long target so the comparison is throughput, not a race to a
 * kill: both runs face the same enemy with the same seed. */
function sparringPartner():CombatantDefinition{
 const enemy=launchPlayer('Ravager',LEVEL);
 return {...enemy,id:'DUMMY',name:'Dummy',team:'enemies',role:'enemy',boss:true,
  stats:{...enemy.stats,maxHp:enemy.stats.maxHp*60},abilities:enemy.abilities.slice(0,2)} as CombatantDefinition;
}
function throughput(actor:CombatantDefinition){
 const result=simulateCombat({seed:'lane-mechanic-cost',players:[actor],enemies:[sparringPartner()],
  maxDurationMs:120_000});
 const player=result.players[0];
 return {dps:player.damageDone/(result.durationMs/1000),taken:player.damageTaken};
}

console.log('\nWhat each lane\'s omissions cost, priced in the shared engine:');
console.log('  class         lane   dps whole  dps lane   damage lost  damage taken');
const costs=rows.map(row=>{
 const whole=buildActor(row.classId),measured=throughput(whole);
 const lanes=row.lanes.map(({lane,omitted})=>{
  if(!omitted.length)return {lane,lost:0,taken:0};
  const reduced=throughput(withoutLaneOmissions(whole,omitted));
  const lost=measured.dps>0?1-reduced.dps/measured.dps:0;
  const taken=measured.taken>0?reduced.taken/measured.taken-1:0;
  console.log('  '+row.classId.padEnd(13)+' '+lane.padEnd(6)+' '+
   measured.dps.toFixed(0).padEnd(11)+reduced.dps.toFixed(0).padEnd(11)+
   (lost*100).toFixed(1).padStart(6)+'%      '+(taken>=0?'+':'')+(taken*100).toFixed(1)+'%');
  return {lane,lost,taken};
 });
 return {classId:row.classId,lanes};
});
const worst=(lane:'hunt'|'story')=>Math.max(0,...costs.map(c=>c.lanes.find(l=>l.lane===lane)!.lost));
console.log('  worst case: hunt '+(worst('hunt')*100).toFixed(1)+'%, story '+(worst('story')*100).toFixed(1)+'%');
// The story lane is the regional-boss lane. Its omissions must stay cosmetic:
// anything that moves a boss fight by more than a point belongs in the engine
// before release, not in a balance table afterwards.
assert.ok(worst('story')<=.02,'story-lane omissions now cost '+(worst('story')*100).toFixed(1)+'% of output');

const storyFull=rows.filter(row=>!row.lanes.find(l=>l.lane==='story')!.omitted.length);
// Regional bosses run the story lane. Six of nine classes execute a whole
// saved build there today; that floor must not drop while the lane is live.
assert.ok(storyFull.length>=6,'story-lane coverage regressed: '+storyFull.length+' of '+rows.length+' classes full');
// Every class must at least reach a lane. A refusal would have thrown above.
assert.equal(rows.length,9);

console.log('PASS: every class compiles a full saved build; '+storyFull.length+'/9 run it whole in the story lane');
