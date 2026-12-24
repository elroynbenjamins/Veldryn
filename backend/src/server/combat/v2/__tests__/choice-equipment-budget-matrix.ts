import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {equipmentQualityMultiplierV2} from '../equipment-scaling-policy';
import {candidateBudgetV2,candidateLoadoutV2,CANDIDATE_RARITY_MULTIPLIERS,type CandidatePieceV2} from './choice-equipment-budget-review';
const docs=resolve(__dirname,'../../../../../../docs/2-0');
/** Current retained source catalogue; deliberately incomplete T1–T4.
 * Never confuse this with the pre-removal full-loadout benchmark. */
export function loadCurrentCandidateEquipmentV2():CandidatePieceV2[]{
 const s=JSON.parse(readFileSync(resolve(docs,'choice-equipment-source-review-v1.json'),'utf8'));
 const t=JSON.parse(readFileSync(resolve(docs,'choice-equipment-t5-budget-candidates-v1.json'),'utf8'));
 assert.equal(s.releaseActivation,false);assert.equal(t.releaseActivation,false);
 assert.equal(s.forge.length,94);assert.equal(t.rows.length,64);
 const pieces:CandidatePieceV2[]=[...s.forge,...t.rows];
 assert.equal(new Set(pieces.map(p=>p.id)).size,158);
 assert.ok(pieces.every(p=>!/^EQ2_(EXP|ALT|SOLO)_/.test(p.id)));
 return pieces;
}
/** Archived review-only full-loadout benchmark. Never used by production.
 * The former singles are preserved only as fixture evidence, not live gear. */
export function loadHistoricalCandidateEquipmentV2():CandidatePieceV2[]{
 const archive=JSON.parse(readFileSync(resolve(docs,'../../backend/tests/fixtures/choice-equipment-historical-forge.json'),'utf8'));
 assert.equal(archive.scope,'HISTORICAL_COMBAT_BENCHMARK_ONLY_NOT_LAUNCH_OR_RUNTIME');
 assert.equal(archive.sourceCommit,'8f9b4f8eca3f2c9f0f9a2958fb074fb69c3850a1');
 assert.equal(archive.sourceBlob,'424dfc0d0d30e6937cfdd7d27ecb461d4f29afc8');
 assert.equal(archive.releaseActivation,false);assert.equal(archive.forge.length,169);
 const current=loadCurrentCandidateEquipmentV2();
 const survivors=archive.forge.filter((p:CandidatePieceV2)=>!/^EQ2_(EXP|ALT|SOLO)_/.test(p.id));
 assert.equal(archive.forge.length-survivors.length,75);
 assert.deepEqual(survivors,current.filter(p=>p.tier<=4));
 const pieces:CandidatePieceV2[]=[...archive.forge,...current.filter(p=>p.tier===5)];
 assert.equal(new Set(pieces.map(p=>p.id)).size,233);
 return pieces;
}
export function auditCandidateEquipmentBudgetsV2(){
 const current=loadCurrentCandidateEquipmentV2();
 // Validate every surviving authored piece and make current source gaps explicit.
 let currentScaledChecks=0;
 for(const p of current){
  const c=candidateBudgetV2(p),stats=c.definition.primaryStats;
  assert.equal(c.releaseActivation,false);
  assert.ok(Math.abs((stats.attackPower??0)+(stats.defense??0)+(stats.maxHp??0)/4-c.budget)<1e-8);
  for(const rarity of Object.values(CANDIDATE_RARITY_MULTIPLIERS))for(const q of [0,25,50,75,100]){
   const factor=rarity*equipmentQualityMultiplierV2(q);
   assert.ok(Object.values(stats).every(x=>Number.isFinite(x!*factor)&&x!*factor>0));currentScaledChecks++;
  }
 }
 assert.equal(currentScaledChecks,4740);
 let currentComplete=0;
 for(const tier of [1,2,3,4,5])for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  if(tier===5){const loadout=candidateLoadoutV2(current,classId,tier);const expectedBudget=(loadout.length===10?73:63)*tier*1.08;assert.ok(Math.abs(loadout.reduce((s,x)=>s+x.budget,0)-expectedBudget)<1e-8);currentComplete++;}
  else assert.throws(()=>candidateLoadoutV2(current,classId,tier),/choice_budget_missing_slot:/);
 }
 assert.equal(currentComplete,9);
 const pieces=loadHistoricalCandidateEquipmentV2();
 const round=(n:number)=>Math.round(n*1e6)/1e6;
 let scaledChecks=0,expanded=0;
 for(const p of pieces){
  const c=candidateBudgetV2(p),stats=c.definition.primaryStats;
  assert.equal(c.releaseActivation,false);
  assert.ok(Object.keys(stats).length>=1&&Object.keys(stats).length<=2);
  assert.ok(Math.abs((stats.attackPower??0)+(stats.defense??0)+(stats.maxHp??0)/4-c.budget)<1e-8);
  if(c.expandedProfile)expanded++;
  for(const rarity of Object.values(CANDIDATE_RARITY_MULTIPLIERS))for(const q of [0,25,50,75,100]){
   const factor=rarity*equipmentQualityMultiplierV2(q);
   const scaled=Object.values(stats).map(x=>x!*factor);
   assert.ok(scaled.every(x=>Number.isFinite(x)&&x>0));scaledChecks++;
  }
 }
 assert.equal(expanded,18);assert.equal(scaledChecks,6990);
 const rows=[];
 for(const tier of [1,2,3,4,5])for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  const loadout=candidateLoadoutV2(pieces,classId,tier);
  const weapon=loadout.find(x=>x.piece.slot==='weapon')!,offhand=loadout.find(x=>x.piece.slot==='offhand');
  assert.ok(loadout.length===10||loadout.length===9);
  const armament=weapon.budget+(offhand?.budget??0);
  const expectedArmament=(offhand?19:9)*tier*1.08;
  assert.ok(Math.abs(armament-expectedArmament)<1e-8);
  const total=loadout.reduce((s,x)=>s+x.budget,0);
  const expectedTotal=(loadout.length===10?73:63)*tier*1.08;
  assert.ok(Math.abs(total-expectedTotal)<1e-8);
  const stats=loadout.reduce((out,x)=>({attack:out.attack+(x.definition.primaryStats.attackPower??0),defense:out.defense+(x.definition.primaryStats.defense??0),hp:out.hp+(x.definition.primaryStats.maxHp??0)}),{attack:0,defense:0,hp:0});
  rows.push({classId,tier,slots:loadout.length,budget:round(total),armamentBudget:round(armament),attack:round(stats.attack),defense:round(stats.defense),hp:round(stats.hp),itemIds:loadout.map(x=>x.piece.id)});
 }
 assert.equal(rows.length,45);
 const one=pieces.find(p=>p.slot==='weapon'&&p.hands==='one')!;
 assert.throws(()=>candidateBudgetV2({...one,hands:'two' as never}),/hands/);
 const mismatch=pieces.find(p=>candidateBudgetV2(p).expandedProfile)!;
 assert.throws(()=>candidateBudgetV2({...mismatch,profileSource:'unverified'}),/slot_profile/);
 return {scope:'HISTORICAL_FULL_LOADOUT_BENCHMARK',rows,scaledChecks,expanded,currentCatalogue:{pieces:current.length,scaledChecks:currentScaledChecks,completeLoadouts:currentComplete,missingFullLoadouts:36},releaseActivation:false};
}
if(require.main===module)console.log('CHOICE_EQUIPMENT_BUDGET_REVIEW '+JSON.stringify(auditCandidateEquipmentBudgetsV2()));
