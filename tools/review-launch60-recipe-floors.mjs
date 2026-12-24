/** Read-only source-floor screen for the existing one-recipe-per-item catalogue. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const d=read(process.argv[2]);
const launch=read(new URL('../docs/2-0/frostmarch-launch60-source-review-v1.json',import.meta.url));
assert.equal(d.recipePolicy,'one_per_item');assert.equal(d.recipes.length,469);
assert.equal(new Set(d.recipes.map(r=>r.pieceId)).size,469);
const sources=new Map(launch.sources.map(s=>[s.id,s]));
const rows=d.recipes.filter(r=>r.tier===5).map(r=>{
 const ids=Object.keys(r.raw);
 const found=ids.map(id=>sources.get(id));
 const unknown=ids.filter(id=>!sources.has(id));
 const late=found.filter(s=>s&&s.candidateCombatFloor>=60).map(s=>s.id);
 const floor=unknown.length?null:Math.max(45,...found.map(s=>s.candidateCombatFloor));
 const postBoss=found.filter(s=>s?.kind==='post_boss').map(s=>s.id);
 return {pieceId:r.pieceId,blueprintRequired:r.blueprintRequired,originalWearCandidate:r.wearLevelCandidate,launchWearCandidate:floor,unknown,late,postBoss,professionLevel:r.professionLevel,sourceAuthorityVerified:false};
});
assert(rows.length>0);
const missing=rows.filter(r=>r.unknown.length||r.late.length||r.postBoss.length);
const candidates=read(new URL('../docs/2-0/choice-equipment-t5-budget-candidates-v1.json',import.meta.url));
assert.equal(candidates.releaseActivation,false);assert.equal(candidates.rows.length,64);
const slots=['helmet','chest','gloves','legs','boots','cape','weapon','offhand','amulet','ring'];
const weapons=candidates.rows.filter(r=>r.slot==='weapon');assert.equal(weapons.length,9);
const byId=new Map(rows.map(r=>[r.pieceId,r]));
// Reproduce candidateLoadoutV2's exact lexical selection; never substitute a
// different convenient item and claim the tested loadout was obtainable.
const preparationLoadouts=weapons.map(w=>{
 const pieces=slots.filter(slot=>slot!=='offhand'||w.hands==='one').flatMap(slot=>{
  const options=candidates.rows.filter(p=>p.tier===5&&p.slot===slot&&p.role===w.role&&(!p.classRestriction||p.classRestriction===w.classRestriction)).sort((a,b)=>a.id.localeCompare(b.id));
  if(!options.length&&slot==='offhand')return [];
  assert(options.length,'Missing '+w.classRestriction+':'+slot);
  const p=options[0],r=byId.get(p.id);
  const blockers=!r?['MISSING_RECIPE']: [ ...(r.blueprintRequired?['BLUEPRINT_SOURCE_UNVERIFIED']:[]), ...(r.unknown.length?['UNKNOWN_RAW_SOURCE']:[]), ...(r.late.length||r.postBoss.length?['AT_CAP_OR_POST_BOSS_SOURCE']:[]) ];
  return [{slot,itemId:p.id,rawSourceFloor:r?.launchWearCandidate??null,originalWearCandidate:r?.originalWearCandidate??null,blockers,sourceAuthorityVerified:false}];
 });
 return {classId:w.classRestriction,role:w.role,pieces,allCandidateMaterialRoutesBeforeBoss:pieces.every(p=>!p.blockers.length),runtimeObtainabilityVerified:false};
});
const catalogue=process.argv[3]?read(process.argv[3]):null;
const t5Catalogue=catalogue?.rows.filter(r=>r.tier===5)??[];
if(catalogue){assert.equal(t5Catalogue.length,125);assert.equal(new Set(t5Catalogue.map(r=>r.id)).size,125);assert.equal(rows.length,96);assert.equal(t5Catalogue.filter(r=>r.acquisition==='dungeon_drop_candidate').length,29);}
const catalogueCoverage=t5Catalogue.map(p=>({itemId:p.id,acquisition:p.acquisition,recipePresent:byId.has(p.id),candidateMaterialBeforeBoss:byId.has(p.id)&&!missing.some(r=>r.pieceId===p.id),additionalProof:p.acquisition==='dungeon_drop_candidate'?'DUNGEON_ACCESS_AND_DROP':p.acquisition==='rare_blueprint_craft_candidate'?'BLUEPRINT_AND_RECIPE_AUTHORITY':'RECIPE_AND_SOURCE_AUTHORITY',runtimeObtainabilityVerified:false}));
if(catalogue)assert(catalogueCoverage.every(p=>p.recipePresent===(p.acquisition!=='dungeon_drop_candidate')));
console.log(JSON.stringify({releaseEnabled:false,recipeCount:d.recipes.length,t5Recipes:rows.length,knownBeforeBoss:rows.length-missing.length,blockedOrUnknown:missing.length,byLevel:Object.fromEntries([45,46,47,48,49,50,51,52,53,54,55,56,57,58,59].map(l=>[l,rows.filter(r=>r.launchWearCandidate===l&&!r.late.length).length])),rows,preparationLoadouts,classesWithCandidateRouteGaps:preparationLoadouts.filter(r=>!r.allCandidateMaterialRoutesBeforeBoss).map(r=>r.classId),catalogueCoverage,limits:'Candidate source reachability only, never actual acquisition or wear authority. Catalogue coverage separates dungeon and blueprint gates. Keep profession gates independent, and verify actual source registration, blueprints, safe access and custody before enabling. No existing recipe modified.'},null,2));
