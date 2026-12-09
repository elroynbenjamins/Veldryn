// Review-only: never import into gameplay, loot, inventory, or market routes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const readJSON=p=>JSON.parse(readFileSync(p,'utf8'));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const unique=a=>new Set(a).size===a.length;
const families=['mining','woodcutting','fishing','herbalism','exploration','hidden_elite','dungeon_chest','world_boss_chest'];
const gathering=new Set(families.slice(0,4));

export function reviewCatalogue(policy,staged,sourceBytes){
 assert.equal(policy.status,'REVIEW_ONLY_NOT_AUTHORIZED');
 assert.equal(policy.releaseEnabled,false);
 assert.equal(staged.releaseEnabled,false);
 const {candidateDigest,...body}=staged;assert.equal(hash(body),candidateDigest);
 assert.equal(sourceBytes.length,3);
 for(let i=0;i<3;i++){const b=sourceBytes[i];assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),policy.sourcePins[i].blob);}
 const sets=[...JSON.parse(sourceBytes[0]).sets,...JSON.parse(sourceBytes[1]).proposedRareSets];
 const historical=JSON.parse(sourceBytes[2].toString().match(/Object\.freeze\((\[\{.*?\}\])\.map/)[1]);
 const recipes=staged.recipes.map(r=>r.terms);
 assert.equal(recipes.length,469);assert.equal(staged.dungeonExclusiveIds.length,29);
 assert(unique(recipes.map(r=>r.pieceId)));assert(unique(recipes.map(r=>r.recipeId)));
 const byPiece=new Map(recipes.map(r=>[r.pieceId,r]));
 const gated=recipes.filter(r=>r.blueprintRequired);
 assert.equal(gated.length,20);
 const bp=policy.blueprints;
 assert.equal(bp.length,10);assert(unique(bp.map(r=>r.blueprintId)));assert(unique(bp.flatMap(r=>r.pieceIds)));
 assert.equal(bp.flatMap(r=>r.pieceIds).length,26);
 for(const row of bp){
  assert(row.tier>=2&&row.tier<=5);
  assert(row.sourceFamilies.length&&unique(row.sourceFamilies)&&row.sourceFamilies.every(x=>families.includes(x)));
  assert.equal(row.sourceAuthority,'UNBOUND');assert(!row.mayDrop&&!row.mayLearn&&!row.mayTrade);
  assert(row.pieceIds.every(id=>!staged.dungeonExclusiveIds.includes(id)));
  if(row.kind==='master'){
   const set=sets.find(x=>x.masterBlueprintId===row.blueprintId);
   assert(set);assert.equal(row.setId,set.setId);
   assert.deepEqual([...row.pieceIds].sort(),set.members.map(m=>m.id??m.itemId).sort());
   for(const id of row.pieceIds){const t=byPiece.get(id);assert(t?.blueprintRequired&&t.blueprintId===row.blueprintId&&t.tier===5);}
  }else{
   const h=historical.find(x=>x.blueprintId===row.blueprintId);assert(h);
   assert.deepEqual(row.pieceIds,[h.itemId]);assert.equal(row.tier,h.tier);
   assert.equal(row.historicalEliteBps,h.proposedEligibleEliteBps);assert.equal(row.historicalZoneBossBps,h.proposedZoneBossBps);
   assert.equal(row.catalogueStatus,'MISSING_CANONICAL_RECIPE');assert(!byPiece.has(h.itemId));
  }
 }
 assert(gated.every(t=>bp.some(b=>b.blueprintId===t.blueprintId&&b.pieceIds.includes(t.pieceId))));
 assert(recipes.filter(r=>r.tier===1).every(r=>!r.blueprintRequired));
 assert.deepEqual([...new Set(bp.flatMap(x=>x.sourceFamilies))].sort(),[...families].sort());
 // Candidates only: region is NOT sufficient evidence of a source receipt.
 const pools=[];
 for(const tier of [2,3,4,5])for(const family of families){
  const ids=bp.filter(x=>x.tier===tier&&x.sourceFamilies.includes(family)).map(x=>x.blueprintId).sort();
  if(ids.length)pools.push({tier,family,blueprintIds:ids,ratePpmRange:policy.ratesPpm[family],sourceIds:[],enabled:false});
 }
 return {status:'BLOCKED_PENDING_REAL_SOURCE_AND_KNOWLEDGE_AUTHORITY',scope:'HISTORICAL_DISCOVERY_BASELINE_ONLY_CURRENT_OVERLAY_FILTERS_RETIREMENTS',releaseEnabled:false,craftableDesigns:recipes.length,ordinaryDesigns:recipes.length-gated.length,stagedGatedDesigns:gated.length,masterBlueprints:4,missingIndividualRecipes:6,dungeonExclusive:29,pools};
}

// Reference math only; no RNG, receipt acceptance or award. Continuous
// survival normalization avoids speed/claim frequency increasing odds/hour.
// Use the actual frozen eligible action duration, not elapsed wall time.
export function gatheringChancePpm(referencePpm,creditedSeconds){
 assert(Number.isInteger(referencePpm)&&referencePpm>=50&&referencePpm<=150);
 assert(Number.isFinite(creditedSeconds)&&creditedSeconds>0&&creditedSeconds<=86400);
 return -Math.expm1(Math.log1p(-referencePpm/1e6)*creditedSeconds/15)*1e6;
}

// Disposable copy-state model. In real code owner, inventory, uniqueness,
// and idempotent command receipt must be verified/locked in one DB transaction.
export function simulateLearn(state,{accountId,copyId,commandId}){
 const next=structuredClone(state);
 assert(typeof commandId==='string'&&commandId.length>0);
 const prior=next.receipts.find(r=>r.accountId===accountId&&r.commandId===commandId);
 if(prior){assert.equal(prior.copyId,copyId,'command collision');return {state:next,outcome:prior.outcome};}
 const copy=next.copies.find(c=>c.id===copyId);
 assert(copy&&copy.accountId===accountId&&copy.location==='inventory','copy unavailable');
 assert(next.eligibleBlueprintIds.includes(copy.blueprintId),'unregistered blueprint');
 const known=next.knowledge.some(k=>k.accountId===accountId&&k.blueprintId===copy.blueprintId);
 const outcome=known?'already_known':'learned';
 if(!known){next.knowledge.push({accountId,blueprintId:copy.blueprintId});next.copies=next.copies.filter(c=>c.id!==copyId);}
 next.receipts.push({accountId,commandId,copyId,outcome});
 return {state:next,outcome};
}
export function selfTest(){
 // Split settlement and speed changes preserve probability at equal effort.
 for(const rate of [50,100,150]){
  const survival=s=>1-gatheringChancePpm(rate,s)/1e6;
  assert(Math.abs(survival(15)**240-survival(5)**720)<1e-10);
  assert(Math.abs(survival(10)*survival(20)-survival(30))<1e-12);
 }
 const state={eligibleBlueprintIds:['BP'],copies:[{id:'one',accountId:'A',blueprintId:'BP',location:'inventory'},{id:'two',accountId:'A',blueprintId:'BP',location:'inventory'},{id:'escrow',accountId:'A',blueprintId:'BP',location:'escrow'},{id:'other',accountId:'B',blueprintId:'BP',location:'inventory'}],knowledge:[],receipts:[]};
 const command={accountId:'A',copyId:'one',commandId:'1'};
 const first=simulateLearn(state,command);assert.equal(first.outcome,'learned');assert.equal(state.copies.length,4);assert.equal(first.state.copies.length,3);
 let retry=first;for(let i=0;i<16;i++)retry=simulateLearn(retry.state,command);
 assert.deepEqual(retry,first);
 const dup=simulateLearn(first.state,{...command,copyId:'two',commandId:'2'});
 assert.equal(dup.outcome,'already_known');assert.equal(dup.state.copies.length,3);assert.equal(dup.state.knowledge.length,1);
 for(const copyId of ['escrow','other','missing'])assert.throws(()=>simulateLearn(dup.state,{...command,copyId,commandId:'3'}));
 assert.throws(()=>simulateLearn(dup.state,{...command,copyId:'two'}));
 const other=simulateLearn(dup.state,{accountId:'B',copyId:'other',commandId:'1'});
 assert.equal(other.state.knowledge.length,2);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 selfTest();
 const [staged,a,b,c]=process.argv.slice(2);
 if(staged){assert(a&&b&&c);const policy=readJSON(path.join(root,'docs/2-0/eq2-blueprint-discovery-review-v1.json'));console.log(JSON.stringify(reviewCatalogue(policy,readJSON(staged),[a,b,c].map(p=>readFileSync(p))),null,2));}
 else console.log('PASS: isolated blueprint reference checks; catalogue inputs not supplied');
}
