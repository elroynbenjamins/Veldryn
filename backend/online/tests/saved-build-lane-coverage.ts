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
 for(const talent of passives){
  if(left<=0)break;
  const rank=Math.min(talent.maxRank??3,3,left);
  talentRanks[talent.id]=rank;left-=rank;
 }
 return {specializationId:spec?.id??null,capstoneId:spec?.capstoneId??null,
  activeSkills:skills.slice(0,3).map(s=>({skillId:s.id,variantId:s.defaultVariantId})),
  talentRanks,signaturePassiveIds:passives.slice(0,2).map(s=>s.id)};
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

const storyFull=rows.filter(row=>!row.lanes.find(l=>l.lane==='story')!.omitted.length);
// Regional bosses run the story lane. Six of nine classes execute a whole
// saved build there today; that floor must not drop while the lane is live.
assert.ok(storyFull.length>=6,'story-lane coverage regressed: '+storyFull.length+' of '+rows.length+' classes full');
// Every class must at least reach a lane. A refusal would have thrown above.
assert.equal(rows.length,9);

console.log('PASS: every class compiles a full saved build; '+storyFull.length+'/9 run it whole in the story lane');
