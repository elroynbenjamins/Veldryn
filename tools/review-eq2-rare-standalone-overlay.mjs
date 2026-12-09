// Standalone design overlay only. No runtime registry writes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [stagePath,templatePath,legacyPath,outputPath]=process.argv.slice(2);
assert(outputPath);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const stage=read(stagePath),templates=read(templatePath);
const {candidateDigest,...stageBody}=stage;
const {templateCatalogueDigest,...templateBody}=templates;
assert.equal(digest(stageBody),candidateDigest);assert.equal(digest(templateBody),templateCatalogueDigest);
assert.equal(templates.recipeCandidateDigest,candidateDigest);
assert(!stage.releaseEnabled&&!templates.releaseEnabled);
const policy=read('docs/2-0/eq2-rare-standalone-overlay-v1.json');
const discovery=read('docs/2-0/eq2-blueprint-discovery-review-v1.json');
assert.equal(policy.status,'REVIEW_ONLY_NOT_AUTHORIZED');assert(!policy.releaseEnabled);
const oldBytes=readFileSync(legacyPath);
assert.equal(createHash('sha1').update('blob '+oldBytes.length+'\0').update(oldBytes).digest('hex'),discovery.sourcePins[2].blob);
const historical=JSON.parse(oldBytes.toString().match(/Object\.freeze\((\[\{.*?\}\])\.map/)[1]);
const regions=[read('docs/2-0/sunscar-material-family-review-v1.json'),...read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json').regions];
const raw=new Map(regions.flatMap(r=>r.sources.map(x=>[x.id,x])));
const components=new Map(regions.flatMap(r=>r.components.map(x=>[x.id,x])));
const expand=(id,seen=new Set())=>{assert(!seen.has(id),'cycle');if(raw.has(id))return [raw.get(id)];const c=components.get(id);assert(c,'Unknown input '+id);return Object.keys(c.inputs).flatMap(k=>expand(k,new Set([...seen,id])));};
const floor=x=>x.source.entryCandidate?.level??x.source.level??(x.source.enemies?.length?Math.min(...x.source.enemies.map(e=>e.level)):null);
const affixes=readFileSync('backend/src/server/combat/v2/equipment-affixes.ts','utf8');
const definitions=new Map([...affixes.matchAll(/([a-z_]+):\{id:'([^']+)',unit:'([^']+)',slots:\[([^\]]*)\],runtime:'([^']+)'\}/g)].map(m=>[m[2],{unit:m[3],slots:[...m[4].matchAll(/'([^']+)'/g)].map(x=>x[1]),runtime:m[5]}]));
const byPiece=new Map(stage.recipes.map(r=>[r.terms.pieceId,r]));
const byTemplate=new Map(templates.templates.map(r=>[r.template.id,r]));
assert.equal(byPiece.size,469);assert.equal(byTemplate.size,469);
const unique=a=>new Set(a).size===a.length;
const candidates=policy.items;
// The December 7 removal retired three historical individual designs.
const retired=discovery.blueprints.filter(b=>b.kind==='individual'&&!candidates.some(c=>c.blueprintId===b.blueprintId));
assert.deepEqual(retired.map(b=>b.blueprintId).sort(),["EQ2_BP_T2_WOODLAND_MENDING","EQ2_BP_T3_AMBERGLASS_WARD","EQ2_BP_T3_MIRAGE_PRECISION"]);
assert.deepEqual(retired.flatMap(b=>b.pieceIds).sort(),["EQ2_RARE_T2_WOODLAND_MENDING","EQ2_RARE_T3_AMBERGLASS_WARD","EQ2_RARE_T3_MIRAGE_PRECISION"]);
assert.equal(candidates.length,15);assert(unique(candidates.map(x=>x.pieceId)));assert(unique(candidates.map(x=>x.blueprintId)));
const rows=candidates.map(c=>{
 assert(!byPiece.has(c.pieceId)&&!stage.dungeonExclusiveIds.includes(c.pieceId));
 const ref=byPiece.get(c.referencePieceId),tr=byTemplate.get(c.referencePieceId);
 assert(ref&&tr&&!ref.terms.blueprintRequired);
 const t=ref.terms,p=tr.template;
 assert.equal(t.tier,c.tier);
 const old=historical.find(x=>x.itemId===c.pieceId);
 assert.equal(Boolean(old),c.kind==='historical');
 let name,trait=null,innate=null,baseBudgetMultiplier,sourceFamilies;
 if(old){
  assert.equal(old.blueprintId,c.blueprintId);assert.equal(old.slot,p.slot);assert.equal(old.role,p.role);
  name=old.name;trait={id:old.traitId,status:'UNIMPLEMENTED_REQUIRES_COMBAT_BALANCE'};
  baseBudgetMultiplier=old.baseBudgetMultiplier;
  sourceFamilies=discovery.blueprints.find(x=>x.blueprintId===c.blueprintId).sourceFamilies;
 }else{
  assert.equal(c.kind,'new');assert.equal(c.tier,5);assert(!discovery.blueprints.some(x=>x.blueprintId===c.blueprintId));
  name=c.name;innate=c.innate;baseBudgetMultiplier=c.baseBudgetMultiplier;sourceFamilies=c.sourceFamilies;
  const def=definitions.get(innate.stat);assert(def&&def.runtime==='supported'&&def.unit===innate.unit&&def.slots.includes(p.slot));
  assert(innate.value>0&&innate.value<=3);assert.equal(baseBudgetMultiplier,.96);
 }
 assert(sourceFamilies.length&&sourceFamilies.every(f=>Object.hasOwn(discovery.ratesPpm,f)));
 const signature=raw.get(c.signature);assert(signature);
 const mul=old?policy.policy.historicalBulkMultiplier:policy.policy.newBulkMultiplier;
 const inputs=new Map();
 // Keep at most one rare raw material identity. A prior rare raw input can
 // be replaced only by the explicit signature; no changes to ordinary recipe.
 const replaced=[];
 for(const i of t.inputs){
  const rs=expand(i.itemId);
  if(rs.some(x=>x.scarcity==='rare'&&x.id!==c.signature)){
   assert(raw.has(i.itemId),'Unexpected rare composite needs explicit authoring');replaced.push(i.itemId);continue;
  }
  inputs.set(i.itemId,i.itemId===c.signature?1:Math.ceil(i.quantity*mul));
 }
 inputs.set(c.signature,Math.max(inputs.get(c.signature)??0,1));
 const all=[...inputs.keys()].flatMap(id=>expand(id));
 assert(all.every(x=>floor(x)!==null&&floor(x)<=c.wearLevel&&x.source.kind!=='boss_exclusive_candidate'),'Late or boss-only source '+c.pieceId);
 const rare=[...new Set(all.filter(x=>x.scarcity==='rare').map(x=>x.id))];assert(rare.length<=1);
 assert(c.wearLevel>=t.wearLevelCandidate&&c.wearLevel<=60);
 const {setId,...standalone}=p;
 const terms={...t,recipeId:c.pieceId+'_FOUNDATION_REVIEW',pieceId:c.pieceId,blueprintId:c.blueprintId,blueprintRequired:true,wearLevelCandidate:c.wearLevel,gold:Math.max(t.gold,Math.round(t.gold*1.15/100)*100),seconds:Math.ceil(t.seconds*1.15),inputs:[...inputs].sort(([a],[b])=>a.localeCompare(b)).map(([itemId,quantity])=>({itemId,quantity})),rareSignatureIds:rare};
 const template={...standalone,id:c.pieceId,name};
 return {terms,termsDigest:digest(terms),template,baseBudgetMultiplier,innate,trait,physicalWeights:tr.physicalWeights,sourceFamilies,sourceAuthority:'UNBOUND',knowledgeScope:'account_candidate',futureMarket:true,referencePieceId:c.referencePieceId,referenceTermsDigest:ref.termsDigest,referenceTemplateDigest:tr.templateDigest,signature:c.signature,replacedRareInputs:replaced,maxNumericSourceFloor:Math.max(...all.map(floor)),sourceFloorCaveat:'Skill and combat floors are different domains; not proof of actual access.',mayRegister:false,mayStart:false,mayMint:false,mayDrop:false,mayLearn:false,mayTrade:false,combatReady:false};
});
assert.deepEqual(rows.filter(r=>r.trait).map(r=>r.terms.pieceId).sort(),["EQ2_RARE_T2_IRONROOT_GUARD","EQ2_RARE_T4_SPELLTHREAD_ECHO","EQ2_RARE_T4_STEADFAST_ANCHOR"]);
assert(rows.every(r=>!retired.some(b=>b.blueprintId===r.terms.blueprintId||b.pieceIds.includes(r.terms.pieceId))));
assert.equal(new Set(rows.filter(r=>r.template.slot==='weapon').map(r=>r.template.classRestriction)).size,9);
assert.equal(rows.filter(r=>['ring','amulet'].includes(r.template.slot)&&r.terms.tier===5).length,3);
assert(rows.every(r=>!r.template.setId&&r.terms.craftCombatLevelRequired===0));
const body={schema:'eq2-rare-standalone-candidate-v1',status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,baseRecipeDigest:candidateDigest,baseTemplateDigest:templateCatalogueDigest,scope:'DISABLED_HISTORICAL_BASE_WITH_CURRENT_RARE_OVERLAY',retiredBlueprintIds:retired.map(b=>b.blueprintId).sort(),retiredPieceIds:retired.flatMap(b=>b.pieceIds).sort(),ordinaryDesigns:449,existingMasterMembers:20,additionalIndividualMembers:15,totalCraftableCandidates:484,totalEquipmentCandidates:513,blueprintIdentities:19,dungeonExclusive:29,rows};
writeFileSync(outputPath,JSON.stringify({...body,digest:digest(body)},null,2)+'\n');
console.log(JSON.stringify({total:rows.length,old:3,new:12,byTier:Object.fromEntries([2,3,4,5].map(t=>[t,rows.filter(r=>r.terms.tier===t).length])),sourceFloors:rows.map(r=>[r.terms.pieceId,r.maxNumericSourceFloor]),releaseEnabled:false},null,2));
