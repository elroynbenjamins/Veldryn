/** Disabled exact join between the boss matrix and generated recipe/template candidates. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const [recipePath,templatePath,floorPath]=process.argv.slice(2);
assert(recipePath&&templatePath&&floorPath);
const {candidateDigest,...stage}=read(recipePath);
const {templateCatalogueDigest,...catalogue}=read(templatePath);
const floors=read(floorPath);
assert.equal(hash(stage),candidateDigest);
assert.equal(hash(catalogue),templateCatalogueDigest);
assert.equal(catalogue.recipeCandidateDigest,candidateDigest);
assert.equal(stage.releaseEnabled,false);assert.equal(catalogue.releaseEnabled,false);
assert.equal(floors.releaseEnabled,false);
assert.equal(stage.recipes.length,469);assert.equal(catalogue.templates.length,469);
const source=read(new URL('../docs/2-0/choice-equipment-t5-budget-candidates-v1.json',import.meta.url));
assert.equal(source.releaseActivation,false);assert.equal(source.rows.length,64);
const recipes=new Map(stage.recipes.map(r=>[r.terms.pieceId,r]));
const templates=new Map(catalogue.templates.map(t=>[t.template.id,t]));
const rawFloors=new Map(floors.rows.map(r=>[r.pieceId,r]));
assert.equal(recipes.size,469);assert.equal(templates.size,469);assert.equal(rawFloors.size,96);
const budgets={helmet:6,chest:11,gloves:5.5,legs:8,boots:5.75,cape:6.25,weapon:9,offhand:10,amulet:6,ring:5.5};
const splits={attack:[1,0,0],defense:[0,1,0],health:[0,0,1],attack_defense:[.6,.4,0],attack_health:[.6,0,.4],defense_health:[0,2/3,1/3]};
const round=n=>Math.round(n*100)/100;
const joined=source.rows.map(p=>{
 const r=recipes.get(p.id),t=templates.get(p.id),f=rawFloors.get(p.id);
 assert(r&&t&&f,'Missing exact candidate '+p.id);
 const {templateDigest,...body}=t;assert.equal(hash(body),templateDigest);
 assert.equal(hash(r.terms),r.termsDigest);assert.equal(t.recipeTermsDigest,r.termsDigest);
 assert(!r.mayRegister&&!r.mayStart&&!r.mayClaim&&!r.mayMint&&!t.mayRegister&&!t.mayMint&&!t.mayEquip&&!t.combatReady);
 for(const key of ['tier','slot','role','profile','setId','classRestriction','hands'])assert.equal(t.template[key]??null,p[key]??null,p.id+':'+key);
 const points=(p.slot==='weapon'&&p.hands!=='one'?budgets.weapon+budgets.offhand:budgets[p.slot])*p.tier*1.08;
 const [a,d,h]=splits[p.profile];
 const stats={attack:round(points*a),defense:round(points*d),hp:round(points*h*4)};
 assert.deepEqual(t.baseStats,stats,p.id+': base budget');
 assert.equal(r.terms.wearLevelCandidate,t.wearLevelCandidate);
 return {id:p.id,slot:p.slot,role:p.role,recipeId:r.terms.recipeId,templateDigest,termsDigest:r.termsDigest,baseStats:stats,
  rawSourceFloor:f.launchWearCandidate,authoredWearLevel:r.terms.wearLevelCandidate,
  earliestCandidateCombatLevel:Math.max(f.launchWearCandidate??60,r.terms.wearLevelCandidate),
  profession:r.terms.profession,professionLevel:r.terms.professionLevel,blueprintId:r.terms.blueprintId,
  gold:r.terms.gold,xp:r.terms.xp,seconds:r.terms.seconds,authorityVerified:false};
});
const byId=new Map(joined.map(r=>[r.id,r]));
assert.equal(floors.preparationLoadouts.length,9);
const loadouts=floors.preparationLoadouts.map(l=>{
 const pieces=l.pieces.map(p=>{const r=byId.get(p.itemId);assert(r);assert.equal(r.slot,p.slot);assert.equal(r.role,l.role);return r;});
 const blockers=pieces.filter(p=>p.earliestCandidateCombatLevel>=60||p.blueprintId!==null).map(p=>p.id);
 return {classId:l.classId,role:l.role,slots:pieces.length,earliestCandidateCombatLevel:Math.max(...pieces.map(p=>p.earliestCandidateCombatLevel)),blockedItemIds:blockers,
  assemblyGold:pieces.reduce((s,p)=>s+p.gold,0),assemblySeconds:pieces.reduce((s,p)=>s+p.seconds,0),
  professionRequirements:Object.fromEntries(['smithing','tailoring'].map(k=>[k,Math.max(0,...pieces.filter(p=>p.profession===k).map(p=>p.professionLevel))])),
  itemIds:pieces.map(p=>p.id),runtimeObtainabilityVerified:false};
});
console.log(JSON.stringify({releaseEnabled:false,matchedSimulationPieces:joined.length,recipeCandidateDigest:candidateDigest,templateCatalogueDigest,loadouts,joined,
 classesBlockedByAuthoredWearOrBlueprint:loadouts.filter(l=>l.blockedItemIds.length).map(l=>l.classId),
 limitations:['Base budgets compared before rarity and quality scaling; actual rolled equipment, set effects and affixes not validated by this join.','Source floor is not a wear level; preserve authored wear and independent profession gates.','No material grants, recipe registration, blueprint ownership or production custody authorized.']},null,2));
