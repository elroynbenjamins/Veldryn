// Exact launch-design vs current server manifest reconciliation. No grants.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8');
const [designPath,crosswalkPath,stagedOutputPath,rareInheritedPath,rareExpansionPath,historicalPinsDir]=process.argv.slice(2);
assert(designPath&&crosswalkPath&&rareInheritedPath&&rareExpansionPath&&historicalPinsDir,'Pass design, catalogue, staged output, two pinned rare set sources and historical manifest pin directory');
const design=JSON.parse(readFileSync(designPath,'utf8')),catalogue=JSON.parse(readFileSync(crosswalkPath,'utf8'));
assert.equal(design.status,'REVIEW_ONLY_NOT_AUTHORIZED');
assert.equal(catalogue.status,'REVIEW_ONLY_NOT_AUTHORIZED');
assert.equal(design.recipes.length,469);assert.equal(catalogue.rows.length,498);
// The Dec 7 scope decision removed the armor-single expansion manifest.
 // Keep immutable pre-removal fixtures separate from current server authority.
 const manifests=[
  ['CORE','equipment-crafting-v2-manifest.ts','core','d9da079bf924f94ac66ad5d8c33ae7221c8edf5d'],
  ['EXPANSION','equipment-crafting-v2-expansion-manifest.ts','expansion','e338736eb9592ebe8ff64a26d8f79f035a21a60f'],
  ['ARMAMENT','equipment-crafting-v2-armament-manifest.ts','arms','800cd8cf98f6641892650b10419f8d0f784c88c6'],
 ];
 const retiredId=id=>/^EQ2_(EXP|ALT|SOLO)_/.test(id);
 const manifestRoot='backend/src/server/equipment/';
 const recipes=[],pieces=[],historicalRecipes=[],historicalPieces=[];
 function parseManifest(source,kind,recipeRows,pieceRows){
  const extract=suffix=>{
   const match=source.match(new RegExp('V2_SERVER_'+kind+'_'+suffix+':[^=]+=(\\[[\\s\\S]*?\\])(?: as const)?;'));
   assert(match,'Missing manifest array '+kind+' '+suffix);return JSON.parse(match[1]);
  };
  recipeRows.push(...extract('RECIPES'));pieceRows.push(...extract('PIECES'));
 }
 for(const [kind,file,pin,blob] of manifests){
  const archived=readFileSync(path.join(historicalPinsDir,pin));
  assert.equal(createHash('sha1').update('blob '+archived.length+'\0').update(archived).digest('hex'),blob,'Historical manifest drift: '+kind);
  parseManifest(archived.toString('utf8'),kind,historicalRecipes,historicalPieces);
  const currentPath=manifestRoot+file;
  if(kind==='EXPANSION'){
   assert(!existsSync(path.join(root,currentPath)),'Retired armor-single expansion manifest must not return to launch source');
   continue;
  }
  parseManifest(read(currentPath),kind,recipes,pieces);
 }
 assert(pieces.every(p=>!retiredId(p.id))&&recipes.every(r=>!retiredId(r.pieceId)),'Retired armor singles returned to current server manifests');
 const archiveByPiece=new Map(historicalPieces.map(p=>[p.id,p]));
 const retiredPieceIds=design.recipes.filter(r=>retiredId(r.pieceId)).map(r=>r.pieceId).sort();
 assert(retiredPieceIds.length>0,'Expected historical design to retain retired identities for disposable review');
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
 if(retiredId(r.pieceId))blockers.push('retired_from_launch_scope');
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
// Build a deterministic, versioned staging payload for future registration.
 // This is intentionally NOT the V2ServerRecipe interface: blueprint, wear
 // gates and full template authority cannot be represented by that old shape.
 const stageVersion='eq2-core-assembly-candidate-v1';
 const readPinned=(file,blob)=>{
  const bytes=readFileSync(file);
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob,'Rare set source drift');
  return JSON.parse(bytes.toString('utf8'));
 };
 const inherited=readPinned(rareInheritedPath,'d918a45319405903e9f9e74d2c0809dbaebf8a8f');
 const expansion=readPinned(rareExpansionPath,'38defcd1b31b348e0a27d38b83b5421f1b4e5e52');
 const blueprintByPiece=new Map(),blueprintIds=new Set();
 for(const set of [...inherited.sets,...expansion.proposedRareSets]){
  assert(/^EQ2_BP_RARE_T5_[A-Z0-9_]+$/.test(set.masterBlueprintId));
  assert(!blueprintIds.has(set.masterBlueprintId));blueprintIds.add(set.masterBlueprintId);
  for(const member of set.members){
   const pieceId=member.id??member.itemId;
   assert(!blueprintByPiece.has(pieceId));
   blueprintByPiece.set(pieceId,{setId:set.setId,blueprintId:set.masterBlueprintId});
  }
 }
 assert.equal(blueprintIds.size,4);assert.equal(blueprintByPiece.size,20);
 const stagedRecipes=design.recipes.map(r=>{
  const c=cross.get(r.pieceId),current=serverPieces.get(r.pieceId),existing=current??(retiredId(r.pieceId)?archiveByPiece.get(r.pieceId):undefined);
  assert(['smithing','tailoring'].includes(r.profession));
  assert(['gold','xp','seconds','professionLevel'].every(k=>Number.isSafeInteger(r[k])&&r[k]>0));
  assert(Number.isSafeInteger(r.wearLevelCandidate)&&r.wearLevelCandidate>0);
  assert(Object.keys(r.inputs).length&&Object.entries(r.inputs).every(([id,q])=>/^[A-Z0-9_]+$/.test(id)&&Number.isSafeInteger(q)&&q>0));
  const blueprint=blueprintByPiece.get(r.pieceId);
  assert.equal(Boolean(blueprint),r.blueprintRequired,'Blueprint member mismatch '+r.pieceId);
  if(blueprint)assert.equal(blueprint.setId,c.setId,'Blueprint set mismatch '+r.pieceId);
  const terms={recipeId:r.id,pieceId:r.pieceId,tier:r.tier,route:'foundation',profession:r.profession,professionLevel:r.professionLevel,craftCombatLevelRequired:0,wearLevelCandidate:r.wearLevelCandidate,gold:r.gold,xp:r.xp,seconds:r.seconds,inputs:Object.entries(sortedBill(r.inputs)).map(([itemId,quantity])=>({itemId,quantity})),blueprintRequired:r.blueprintRequired,blueprintId:blueprint?.blueprintId??null,rareSignatureIds:[...r.rareIds].sort()};
  return {version:stageVersion,terms,termsDigest:createHash('sha256').update(JSON.stringify(terms)).digest('hex'),
   pieceCandidate:{id:r.pieceId,slot:c.slot,role:c.role,material:c.material,setId:c.setId,classRestriction:c.classRestriction,existingTemplate:existing??null,retiredFromLaunch:retiredId(r.pieceId),templateScope:current?'CURRENT_SERVER':existing?'HISTORICAL_ONLY':'UNREGISTERED_CANDIDATE'},
   prerequisites:{exactBlueprintIdRequired:r.blueprintRequired,authoritativeBlueprintOwnershipRequired:r.blueprintRequired,authoritativeTemplateRequired:true,authoritativeMaterialCustodyRequired:true,authoritativeRollAndSetRulesRequired:true},
   state:'STAGED_DISABLED',mayRegister:false,mayStart:false,mayClaim:false,mayMint:false};
 }).sort((a,b)=>a.terms.recipeId.localeCompare(b.terms.recipeId));
 assert.equal(stagedRecipes.length,469);assert.equal(new Set(stagedRecipes.map(r=>r.terms.pieceId)).size,469);
 assert.equal(stagedRecipes.filter(r=>r.terms.blueprintRequired).length,20);
 // Preserve both old foundation and retired alternate definitions. Claims
 // must resolve the version accepted at start, never silently reprice.
 const historical={version:'eq2-hidden-draft-20261119-d',pieces:[...historicalPieces].sort((a,b)=>a.id.localeCompare(b.id)),recipes:[...historicalRecipes].sort((a,b)=>a.id.localeCompare(b.id))};
 const dungeon=catalogue.rows.filter(c=>c.acquisition==='dungeon_drop_candidate');
assert.equal(dungeon.length,29);
 const dungeonIds=dungeon.map(c=>c.id).sort();
 const staged={schema:stageVersion,status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,mayRegister:false,mayMint:false,scope:'HISTORICAL_DISPOSABLE_REVIEW_NOT_LAUNCH_CATALOGUE',retiredPieceIds,recipes:stagedRecipes,dungeonExclusiveIds:dungeonIds,historicalManifestDigest:createHash('sha256').update(JSON.stringify(historical)).digest('hex')};
 const candidateDigest=createHash('sha256').update(JSON.stringify(staged)).digest('hex');
 if(stagedOutputPath)writeFileSync(stagedOutputPath,JSON.stringify({...staged,candidateDigest},null,2)+'\n');
for(const c of dungeon)assert(!designPieces.has(c.id),'Dungeon exclusive in launch recipe list');
const extraServer=[...foundations.values()].filter(r=>!designPieces.has(r.pieceId)).map(r=>({id:r.id,pieceId:r.pieceId,tier:r.tier,dungeonConflict:dungeon.some(c=>c.id===r.pieceId)}));
const tiers=[1,2,3,4,5].map(t=>{
 const group=rows.filter(r=>r.tier===t);
 return {tier:t,designs:group.length,serverFoundations:[...foundations.values()].filter(r=>r.tier===t).length,exactMatched:group.filter(r=>r.exactRecipeId).length,missingFoundation:group.filter(r=>r.blockers.includes('missing_server_foundation')).length,billDiffers:group.filter(r=>r.blockers.includes('ingredient_bill_differs')).length,missingEconomics:group.filter(r=>r.missingEconomics.length).length,blueprints:group.filter(r=>r.blockers.includes('blueprint_authority_required')).length};
});
console.log(JSON.stringify({status:'BLOCKED_PENDING_AUTHORITATIVE_REGISTRATION',releaseEnabled:false,mayRegister:false,staging:{version:stageVersion,recipes:stagedRecipes.length,candidateDigest,historicalManifestDigest:staged.historicalManifestDigest,completeEconomics:stagedRecipes.length,exactBlueprintMembers:blueprintByPiece.size,masterBlueprints:[...blueprintIds].sort(),missingExistingTemplate:stagedRecipes.filter(r=>!r.pieceCandidate.existingTemplate).length,releaseEnabled:false},designCount:rows.length,retiredDesignCount:retiredPieceIds.length,nonRetiredDesignCount:rows.length-retiredPieceIds.length,serverPieceCount:pieces.length,serverFoundationCount:foundations.size,serverHistoricalAlternates:recipes.length-foundations.size,exactRecipeCount:rows.filter(r=>r.exactRecipeId).length,missingFoundationCount:rows.filter(r=>r.blockers.includes('missing_server_foundation')).length,dungeonExclusiveCount:dungeon.length,extraServer,tiers,rows,limits:['Historical 469-row payload is a disabled disposable fixture, not the current launch catalogue. Retired armor singles must never be registered or minted.','Exact identity and bill comparisons only. Existing server presence is not approval for the revised bill.','Do not bulk-register missing pieces, mint gear, or retire historical receipts. T5 economics and source/blueprint authority must be completed first.']},null,2));
