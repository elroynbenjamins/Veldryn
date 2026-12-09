import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {equipmentQualityMultiplierV2} from '../equipment-scaling-policy';
import {candidateBudgetV2,candidateLoadoutV2,CANDIDATE_RARITY_MULTIPLIERS,type CandidatePieceV2} from './choice-equipment-budget-review';
const docs=resolve(__dirname,'../../../../../../docs/2-0');
export function loadCandidateEquipmentV2():CandidatePieceV2[]{
 const s=JSON.parse(readFileSync(resolve(docs,'choice-equipment-source-review-v1.json'),'utf8'));
 const t=JSON.parse(readFileSync(resolve(docs,'choice-equipment-t5-budget-candidates-v1.json'),'utf8'));
 const retained=JSON.parse(readFileSync(resolve(docs,'choice-equipment-retained-set-budget-candidates-v1.json'),'utf8'));
 assert.equal(s.releaseActivation,false);assert.equal(t.releaseActivation,false);assert.equal(retained.releaseActivation,false);
 assert.equal(retained.schema,'choice-equipment-retained-set-budget-candidates-v1');
 assert.equal(retained.source.commit,'6416159f7fdd7c759496a10f5fca8eaedb89f4ab');
 assert.equal(retained.source.blobSha,'561ee4af93935b6f9dac3b5a0243dbea678e4d6a');
 assert.equal(s.forge.length,94);assert.equal(t.rows.length,64);
 assert.equal(retained.sourceCount,204);assert.equal(retained.excludedCount,46);assert.equal(retained.rows.length,158);
 const pieces:CandidatePieceV2[]=[...s.forge,...retained.rows,...t.rows];
 assert.equal(new Set(pieces.map(p=>p.id)).size,316);
 // Match every QA candidate against the actual retained design identities.
 const source=readFileSync(resolve(docs,'../../apps/mobile/src/content/equipment-v2-launch-preview.generated.ts'),'utf8');
 const block=source.match(/LAUNCH_PIECES_V2:[^=]+=\s*(\[[\s\S]*?\n\]);/);
 assert.ok(block);
 const rows:unknown[][]=JSON.parse(block[1].replace(/,\s*\]$/,']'));
 assert.equal(rows.length,423);
 const launch=new Map(rows.map(row=>[row[0],row] as const));
 assert.equal(launch.size,423);
 for(const p of pieces){
  assert.ok(!/^EQ2_(EXP_|SOLO_|ALT_(?!WEAPON))/.test(p.id));
  const row=launch.get(p.id);assert.ok(row,'Candidate must be retained: '+p.id);
  assert.deepEqual([p.tier,p.slot,p.classRestriction??null,p.setId??null],[row[2],row[3],row[5],row[6]]);
  assert.ok(row[4]===p.role||row[4]==='all'&&p.classRestriction&&CLASS_ROLES_V2[p.classRestriction]===p.role);
 }
 for(const p of retained.rows as CandidatePieceV2[]){
  assert.equal(p.combatEnabled,false);assert.equal(p.profileSource,'exact_t1_t4_set_draft');
  assert.ok(p.tier<=4&&p.setId);assert.equal(candidateBudgetV2(p).expandedProfile,false);
 }
 return pieces;
}
export function auditCandidateEquipmentBudgetsV2(){
 const pieces=loadCandidateEquipmentV2();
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
 assert.equal(expanded,18);assert.equal(scaledChecks,9480);
 const rows=[];
 for(const tier of [1,2,3,4,5])for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  const loadout=candidateLoadoutV2(pieces,classId,tier);
  const weapon=loadout.find(x=>x.piece.slot==='weapon')!,offhand=loadout.find(x=>x.piece.slot==='offhand');
  assert.equal(loadout.length,weapon.piece.hands==='one'?10:9);
  assert.equal(!!offhand,weapon.piece.hands==='one');
  const armament=weapon.budget+(offhand?.budget??0);
  assert.ok(Math.abs(armament-19*tier*1.08)<1e-8);
  const total=loadout.reduce((s,x)=>s+x.budget,0);
  assert.ok(Math.abs(total-73*tier*1.08)<1e-8);
  const stats=loadout.reduce((out,x)=>({attack:out.attack+(x.definition.primaryStats.attackPower??0),defense:out.defense+(x.definition.primaryStats.defense??0),hp:out.hp+(x.definition.primaryStats.maxHp??0)}),{attack:0,defense:0,hp:0});
  rows.push({classId,tier,slots:loadout.length,budget:round(total),armamentBudget:round(armament),attack:round(stats.attack),defense:round(stats.defense),hp:round(stats.hp),itemIds:loadout.map(x=>x.piece.id)});
 }
 assert.equal(rows.length,45);
 const one=pieces.find(p=>p.slot==='weapon'&&p.hands==='one')!;
 assert.throws(()=>candidateBudgetV2({...one,hands:'two'}),/hands/);
 const mismatch=pieces.find(p=>candidateBudgetV2(p).expandedProfile)!;
 assert.throws(()=>candidateBudgetV2({...mismatch,profileSource:'unverified'}),/slot_profile/);
 return {rows,scaledChecks,expanded,releaseActivation:false};
}
if(require.main===module)console.log('CHOICE_EQUIPMENT_BUDGET_REVIEW '+JSON.stringify(auditCandidateEquipmentBudgetsV2()));
