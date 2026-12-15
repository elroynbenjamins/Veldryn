import assert from 'node:assert/strict';
import type {CombatInput,CombatantDefinition} from '../../types';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {masteryProgressionBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
import {statTreeV2,statTreeSanitizeV2} from '../stat-tree-constellation.generated';
import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
import {prepareMasteryReviewArmDraft,authorizeMasteryMatchedRngDraft,authorizeMasteryStaticReviewDraft} from '../stat-tree-talent-engine-review';
import {ACTION_STREAM_RNG_QA_V2} from '../../deterministic-rng-v2-review';
import {runMasteryContentCaseDraft} from '../stat-tree-mastery-content-review-draft';
import {RESOURCE_BY_CLASS_V2} from '../class-resource-policy-v2';
import {prepareMasteryEquipmentEncounterReviewV2} from '../unified-equipment-encounter';
import {selectMasteryReviewSkillsDraft} from '../stat-tree-mastery-skill-kits-draft';
import {SKILLS_V2} from '../skill-catalog';
let count=0;
for(const cls of Object.keys(CLASS_ROLES_V2) as ClassIdV2[])for(const spec of [0,1])for(let level=1;level<=60;level++){
 const kit=selectMasteryReviewSkillsDraft(cls,spec,level);
 assert.equal(kit.length,level<10?2:3);
 assert.equal(new Set(kit.map(s=>s.skillId)).size,kit.length);
 for(const pick of kit){
  const rule=SKILLS_V2.find(s=>s.id===pick.skillId)!;
  assert.equal(rule.classId,cls);
  assert.ok(rule.unlockLevel<=level&&rule.variantIds.includes(pick.variantId));
  if(level<20)assert.equal(pick.variantId,rule.defaultVariantId);
 }
 assert.deepEqual(selectMasteryReviewSkillsDraft(cls,spec,level),kit);
}
for(const cls of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 for(const level of [1,2,10,12,13,22,25,30,31,32,33,37,42,45,55,59,60]){
  const rows=masteryProgressionBuildFixturesDraft(cls,level);
  assert.equal(rows.length,level===1?0:level<25?3:level<37?6:level<60?9:12);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  for(const f of rows){
   assert.equal(f.level,level);
   assert.equal(f.selectedNodeIds.length,level-1);
   assert.equal(new Set(f.selectedNodeIds).size,level-1);
   assert.equal(statTreeSanitizeV2(statTreeV2(cls),f.selectedNodeIds,level,true).length,level-1);
   const keystones=f.selectedNodeIds.filter(id=>id.endsWith(':k'));
   if(level<13)assert.equal(keystones.length,0);
   else assert.ok(keystones.length>=1);
   if(f.kind==='hybrid'||f.kind==='endgame_hybrid')assert.ok(keystones.length>=2);
   if(f.kind==='endgame_three_path')assert.equal(keystones.length,3);
   count++;
  }
  assert.deepEqual(masteryProgressionBuildFixturesDraft(cls,level),rows);
 }
}
assert.throws(()=>masteryProgressionBuildFixturesDraft('IRONWARDEN',61),/scope/);
assert.throws(()=>masteryProgressionBuildFixturesDraft('IRONWARDEN',0),/scope/);
const make=(cls:ClassIdV2,i:number):CombatantDefinition=>({id:'QA_PLAYER_'+i,classId:cls,level:25,name:cls,team:'players',role:CLASS_ROLES_V2[cls],
 stats:{maxHp:1000,attackPower:100,defense:100,healingPower:50,accuracy:900,evasion:100,critChance:.1,critMultiplier:1.5,haste:0},
 abilities:[],basicAttackMs:1000,basicAttackCoeff:1,combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2[cls],specializationId:'review'}});
const players=(['IRONWARDEN','RAVAGER','HEXWEAVER','DAWNKEEPER'] as const).map(make);
const enemies=Array.from({length:3},(_,i):CombatantDefinition=>({...players[0],id:'QA_ENEMY_'+i,classId:undefined,combatV2:undefined,team:'enemies',role:'enemy',name:'Review pack '+i}));
const input:CombatInput={seed:'mastery-content-pack',players,enemies,maxDurationMs:2000,tickMs:100};
const builds=(['IRONWARDEN','RAVAGER','HEXWEAVER','DAWNKEEPER'] as const).map(cls=>masteryProgressionBuildFixturesDraft(cls,25)[0]);
const allocations=builds.map((b,i)=>({encounterId:'QA_CONTENT_PACK',actorId:players[i].id,accountId:'QA_ACCOUNT_'+i,characterId:'QA_CHAR_'+i,classId:b.classId,
 level:25,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:b.selectedNodeIds}));
const resistance=enemies.map(e=>({actorId:e.id,resistanceBps:{fire:900}}));
const prepared=prepareMasteryReviewArmDraft(input,allocations,'full',ACTION_STREAM_RNG_QA_V2,resistance);
assert.equal(authorizeMasteryMatchedRngDraft(prepared.input,prepared.authority,ACTION_STREAM_RNG_QA_V2),true);
assert.equal(authorizeMasteryStaticReviewDraft(prepared.input,prepared.authority)?.get(enemies[1].id)?.resistance.fire,900);
resistance[1].resistanceBps.fire=200;
assert.equal(authorizeMasteryStaticReviewDraft(prepared.input,prepared.authority)?.get(enemies[1].id)?.resistance.fire,900);
assert.throws(()=>prepareMasteryReviewArmDraft(input,allocations,'full',ACTION_STREAM_RNG_QA_V2,resistance.slice(1)),/enemy_resistance_scope/);
assert.throws(()=>prepareMasteryReviewArmDraft(input,allocations,'full',ACTION_STREAM_RNG_QA_V2,resistance.map(r=>({...r,resistanceBps:{fire:3001}}))),/enemy_resistance_scope/);
const solo={...input,players:[players[0]]};
const bad=prepareMasteryReviewArmDraft(solo,[allocations[0]],'full',ACTION_STREAM_RNG_QA_V2);
assert.throws(()=>authorizeMasteryMatchedRngDraft(bad.input,bad.authority,ACTION_STREAM_RNG_QA_V2),/matched_rng_scope/);
const bigger={...input,enemies:[...enemies,{...enemies[0],id:'QA_ENEMY_4'}]};
const tooMany=prepareMasteryReviewArmDraft(bigger,allocations,'full',ACTION_STREAM_RNG_QA_V2);
assert.throws(()=>authorizeMasteryMatchedRngDraft(tooMany.input,tooMany.authority,ACTION_STREAM_RNG_QA_V2),/matched_rng_scope/);
const wrongRoles={...input,players:players.map((p,i)=>i===0?{...p,role:'damage' as const}:p)};
const wrong=prepareMasteryReviewArmDraft(wrongRoles,allocations,'full',ACTION_STREAM_RNG_QA_V2);
assert.throws(()=>authorizeMasteryMatchedRngDraft(wrong.input,wrong.authority,ACTION_STREAM_RNG_QA_V2),/matched_rng_scope/);
assert.throws(()=>prepareMasteryEquipmentEncounterReviewV2(input,[],[]),/scope/);
assert.throws(()=>prepareMasteryEquipmentEncounterReviewV2(input,[],[],true),/complete_build/);
const result=runMasteryContentCaseDraft({id:'QA_CONTENT_PACK',input,allocations:allocations.map((allocation,i)=>({allocation,talentNodeIds:builds[i].talentNodeIds})),enemyResistance:resistance},true);
assert.equal(result.rows.length,3);
assert.ok(result.rows.every(r=>r.metrics.actors.length===4));
assert.equal(result.releaseEnabled,false);
assert.ok(result.rows[2].metrics.actors.every((p,i)=>p.talentCoverage.length===builds[i].talentNodeIds.length));
console.log('PASS: '+count+' full-budget progression fixtures, exact resistance and pack RNG scope, three-arm replay.');
