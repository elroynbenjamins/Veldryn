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
 return {pieceId:r.pieceId,blueprintRequired:r.blueprintRequired,originalWearCandidate:r.wearLevelCandidate,launchWearCandidate:floor,unknown,late,professionLevel:r.professionLevel,sourceAuthorityVerified:false};
});
assert(rows.length>0);
const missing=rows.filter(r=>r.unknown.length||r.late.length);
console.log(JSON.stringify({releaseEnabled:false,recipeCount:d.recipes.length,t5Recipes:rows.length,knownBeforeBoss:rows.length-missing.length,blockedOrUnknown:missing.length,byLevel:Object.fromEntries([45,46,47,48,49,50,51,52,53,54,55,56,57,58,59].map(l=>[l,rows.filter(r=>r.launchWearCandidate===l&&!r.late.length).length])),rows,limits:'Candidate source reachability only. Keep profession gates independent, and verify actual source registration, blueprints, safe access and custody before enabling. No existing recipe modified.'},null,2));
