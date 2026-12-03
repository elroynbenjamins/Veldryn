/** Test-only generated equipment compatibility. Do not mount in gameplay. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadDisabledCoreCatalogue,coreDigest} from '../../../equipment/equipment-crafting-v2-core-catalogue';
import {CORE_AFFIXES,CORE_RARITY_BANDS,previewCoreRoll,coreRollCandidateConsistent,coreQualityMultiplier} from '../../../equipment/equipment-crafting-v2-core-roll-policy';
import {V2_SERVER_RARITY_BASE_MULTIPLIER} from '../../../equipment/equipment-crafting-v2-rolls';
import {EQUIPMENT_AFFIXES_V2} from '../equipment-affixes';
import type {GearSlotV2} from '../build-contract';
const [stagePath,templatePath,joinPath]=process.argv.slice(2);
assert(stagePath&&templatePath&&joinPath);
const stageText=readFileSync(stagePath,'utf8'),templatesText=readFileSync(templatePath,'utf8');
const stage=JSON.parse(stageText),templates=JSON.parse(templatesText),join=JSON.parse(readFileSync(joinPath,'utf8'));
// Self-derived expected hashes are acceptable ONLY for this offline fixture.
const expected={recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest};
const catalogue=loadDisabledCoreCatalogue(stageText,templatesText,expected);
assert.equal(catalogue.count,469);
assert.equal(join.recipeCandidateDigest,expected.recipeDigest);
assert.equal(join.templateCatalogueDigest,expected.templateDigest);
assert.equal(join.matchedSimulationPieces,64);
assert.throws(()=>loadDisabledCoreCatalogue(stageText,templatesText,{...expected,recipeDigest:'0'.repeat(64)}),/digest_mismatch/);
const bands=CORE_RARITY_BANDS.map((b,i)=>({...b,start:CORE_RARITY_BANDS.slice(0,i).reduce((s,x)=>s+x.buckets,0)}));
const round=(n:number)=>Math.round(n*100)/100;
const drawForQuality=(q:number)=>{for(let n=0;n<1000000;n+=100){if(Math.floor(Math.pow(n/1000000,1.25)*101)===q)return n;}throw Error('missing_quality_sample');};
const q75=drawForQuality(75);
const rows=join.joined.map((j:{id:string;recipeId:string;termsDigest:string;templateDigest:string})=>{
 const c=catalogue.lookup(j.recipeId);assert(c);assert.equal(c.identity.pieceId,j.id);
 assert.equal(c.identity.recipeTermsDigest,j.termsDigest);assert.equal(c.identity.templateDigest,j.templateDigest);
 const slot=c.template.template.slot as GearSlotV2;
 const eligible=CORE_AFFIXES.filter(a=>EQUIPMENT_AFFIXES_V2[a.id].slots.includes(slot)).map(a=>a.id);
 const blocked=CORE_AFFIXES.filter(a=>!EQUIPMENT_AFFIXES_V2[a.id].slots.includes(slot)).map(a=>a.id);
 assert.equal(eligible.length+blocked.length,10);
 for(const a of CORE_AFFIXES)assert.equal(EQUIPMENT_AFFIXES_V2[a.id].unit,a.unit);
 const examples=[];
 for(const rarity of ['common','rare'] as const){
  const b=bands.find(b=>b.rarity===rarity)!;
  // Enumerate all ten possible first affixes, including ineligible slots.
  for(let index=0;index<CORE_AFFIXES.length;index++){
   let n=0;const r=previewCoreRoll(c.identity,max=>{const draw=[b.start,q75,index,5000][n++];assert(draw!==undefined&&draw<max);return draw;});
   assert(coreRollCandidateConsistent(r,c.identity));assert.equal(r.quality,75);assert.equal(r.affixes.length,1);
   assert.equal(r.affixes[0].id,CORE_AFFIXES[index].id);
   assert.equal(r.baseStatMultiplier,V2_SERVER_RARITY_BASE_MULTIPLIER[rarity]*coreQualityMultiplier(75));
   assert(!coreRollCandidateConsistent({...r,recipeTermsDigest:'f'.repeat(64)},c.identity));
   const base=c.template.baseStats;
   const scaled={attack:round(base.attack*r.baseStatMultiplier),defense:round(base.defense*r.baseStatMultiplier),hp:round(base.hp*r.baseStatMultiplier)};
   examples.push({rarity,affix:r.affixes[0],slotCompatible:eligible.includes(r.affixes[0].id),scaledBase:scaled,rollDigest:coreDigest(r)});
  }
 }
 return {id:j.id,slot,eligible,blocked,examples,mayEquip:false};
});
assert.equal(rows.length,64);
const examples=rows.flatMap((r:typeof rows[number])=>r.examples);
assert.equal(examples.length,1280);
console.log(JSON.stringify({releaseEnabled:false,policy:'eq2-core-roll-candidate-v1',exactItems:rows.length,cases:examples.length,slotCompatibleCases:examples.filter((e:typeof examples[number])=>e.slotCompatible).length,slotRejectedCases:examples.filter((e:typeof examples[number])=>!e.slotCompatible).length,
 currentFixtureDifferences:{commonAffixCount:{matrix:0,core:1},rareMultiplier:{matrix:1.05,core:V2_SERVER_RARITY_BASE_MULTIPLIER.rare},quality75Multiplier:coreQualityMultiplier(75)},
 rows,limits:'No persisted assembly claim, no actual combat compilation, no slot bypass. Resolve version-bound provenance and authored affix eligibility before equipping.'},null,2));
