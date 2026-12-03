// Exact launch-design vs current server manifest reconciliation. No grants.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8');
const [designPath,crosswalkPath]=process.argv.slice(2);
assert(designPath&&crosswalkPath,'Pass individual recipe and catalogue reports');
const design=JSON.parse(readFileSync(designPath,'utf8')),catalogue=JSON.parse(readFileSync(crosswalkPath,'utf8'));
assert.equal(design.status,'REVIEW_ONLY_NOT_AUTHORIZED');
assert.equal(catalogue.status,'REVIEW_ONLY_NOT_AUTHORIZED');
assert.equal(design.recipes.length,469);assert.equal(catalogue.rows.length,498);
const manifests=[
 ['CORE','equipment-crafting-v2-manifest.ts'],
 ['EXPANSION','equipment-crafting-v2-expansion-manifest.ts'],
 ['ARMAMENT','equipment-crafting-v2-armament-manifest.ts'],
];
const recipes=[],pieces=[];
for(const [kind,file] of manifests){
 const source=read('backend/src/server/equipment/'+file);
 const extract=suffix=>{
  const match=source.match(new RegExp('V2_SERVER_'+kind+'_'+suffix+':[^=]+=(\\[[\\s\\S]*?\\])(?: as const)?;'));
  assert(match,'Missing manifest array '+kind+' '+suffix);return JSON.parse(match[1]);
 };
 recipes.push(...extract('RECIPES'));pieces.push(...extract('PIECES'));
}
const mapUnique=(rows,key)=>{const m=new Map(rows.map(r=>[r[key],r]));assert.equal(m.size,rows.length,'Duplicate '+key);return m;};
const serverPieces=mapUnique(pieces,'id'),serverAll=mapUnique(recipes,'id');
const foundations=mapUnique(recipes.filter(r=>r.route==='foundation'),'pieceId');
const designPieces=mapUnique(design.recipes,'pieceId'),designIds=mapUnique(design.recipes,'id');
const cross=mapUnique(catalogue.rows,'id');
for(const r of recipes){assert(serverPieces.has(r.pieceId));assert(['foundation','alternate'].includes(r.route));}
const sortedBill=x=>Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)));
const normalizeBill=r=>sortedBill(Object.fromEntries(r.inputs.map(i=>[i.itemId,i.quantity])));
const rows=design.recipes.map(r=>{
 const c=cross.get(r.pieceId);assert(c&&c.acquisition!=='dungeon_drop_candidate');
 assert(r.reviewOnly&&!r.craftable&&!r.mayMint&&!r.mayDrop&&!r.mayEquip&&!r.mayTrade);
 assert(r.route==='foundation');
 const prior=foundations.get(r.pieceId);
 const exact=prior?.id===r.id;
 const missingEconomics=['gold','xp','seconds','profession','professionLevel'].filter(k=>r[k]===null||r[k]===undefined);
 const blockers=[];
 if(!serverPieces.has(r.pieceId))blockers.push('missing_server_piece');
 if(!prior)blockers.push('missing_server_foundation');
 else if(!exact)blockers.push('recipe_identity_conflict');
 if(prior&&JSON.stringify(normalizeBill(prior))!==JSON.stringify(sortedBill(r.inputs)))blockers.push('ingredient_bill_differs');
 if(prior&&['gold','xp','seconds','profession','professionLevel'].some(k=>r[k]!==prior[k]))blockers.push('economics_differ');
 if(missingEconomics.length)blockers.push('missing_economics');
 if(r.blueprintRequired)blockers.push('blueprint_authority_required');
 blockers.push('material_and_inventory_authority_required');
 return {recipeId:r.id,pieceId:r.pieceId,tier:r.tier,serverRecipeId:prior?.id??null,serverPiecePresent:serverPieces.has(r.pieceId),exactRecipeId:exact,
  missingEconomics,blockers,proposedInputs:sortedBill(r.inputs),existingInputs:prior?normalizeBill(prior):null,
  proposedTerms:{profession:r.profession,professionLevel:r.professionLevel,gold:r.gold,xp:r.xp,seconds:r.seconds},
  proposedBillDigest:createHash('sha256').update(JSON.stringify(sortedBill(r.inputs))).digest('hex'),
  mayCraft:false,mayRegister:false,mayMint:false};
});
const dungeon=catalogue.rows.filter(c=>c.acquisition==='dungeon_drop_candidate');
assert.equal(dungeon.length,29);
for(const c of dungeon)assert(!designPieces.has(c.id),'Dungeon exclusive in launch recipe list');
const extraServer=[...foundations.values()].filter(r=>!designPieces.has(r.pieceId)).map(r=>({id:r.id,pieceId:r.pieceId,tier:r.tier,dungeonConflict:dungeon.some(c=>c.id===r.pieceId)}));
const tiers=[1,2,3,4,5].map(t=>{
 const group=rows.filter(r=>r.tier===t);
 return {tier:t,designs:group.length,serverFoundations:[...foundations.values()].filter(r=>r.tier===t).length,exactMatched:group.filter(r=>r.exactRecipeId).length,missingFoundation:group.filter(r=>r.blockers.includes('missing_server_foundation')).length,billDiffers:group.filter(r=>r.blockers.includes('ingredient_bill_differs')).length,missingEconomics:group.filter(r=>r.missingEconomics.length).length,blueprints:group.filter(r=>r.blockers.includes('blueprint_authority_required')).length};
});
console.log(JSON.stringify({status:'BLOCKED_PENDING_AUTHORITATIVE_REGISTRATION',releaseEnabled:false,mayRegister:false,designCount:rows.length,serverPieceCount:pieces.length,serverFoundationCount:foundations.size,serverHistoricalAlternates:recipes.length-foundations.size,exactRecipeCount:rows.filter(r=>r.exactRecipeId).length,missingFoundationCount:rows.filter(r=>r.blockers.includes('missing_server_foundation')).length,dungeonExclusiveCount:dungeon.length,extraServer,tiers,rows,limits:['Exact identity and bill comparisons only. Existing server presence is not approval for the revised bill.','Do not bulk-register missing pieces, mint gear, or retire historical receipts. T5 economics and source/blueprint authority must be completed first.']},null,2));
