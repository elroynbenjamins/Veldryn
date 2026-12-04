/** Review-only launch acquisition gap report. No authority or grant mutation. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const [billsPath,cataloguePath]=process.argv.slice(2);
assert(billsPath&&cataloguePath,'Pass generated individual bills and catalogue crosswalk');
const bills=read(billsPath),catalogue=read(cataloguePath);
const sun=read(path.join(root,'docs/2-0/sunscar-material-family-review-v1.json'));
const other=read(path.join(root,'docs/2-0/asterfall-frostmarch-material-family-review-v1.json'));
assert.equal(bills.status,'REVIEW_ONLY_NOT_AUTHORIZED');
assert.equal(catalogue.status,'REVIEW_ONLY_NOT_AUTHORIZED');
const sources=new Map();
for(const region of [{...sun,region:'Sunscar'},...other.regions]){
 for(const s of region.sources){
  assert(!sources.has(s.id),'duplicate source '+s.id);
  sources.set(s.id,{...s,region:region.region});
 }
}
const allowed=new Set(['gather','gather_candidate','hunt_candidate','existing_gather_definition','legacy_enemy_candidate','frostmarch_gather_candidate','frostmarch_enemy_candidate','unresolved_gather_candidate']);
const demands=new Map(),byPiece=new Map(),tierResults=[];
const missingEconomics=r=>['gold','xp','seconds','profession','professionLevel'].filter(k=>r[k]===null||r[k]===undefined);
const classification=s=>s.status==='existing_identity'&&(s.source.kind==='existing_gather_definition'||s.source.existingDrop===true)?'legacy_source_reference':s.source.kind==='unresolved_gather_candidate'?'unresolved_node':'candidate_source_needs_authority';
for(const r of bills.recipes){
 assert(Number.isInteger(r.tier)&&r.tier>=1&&r.tier<=5);
 assert(r.reviewOnly&&!r.craftable&&!r.mayMint&&!r.mayDrop&&!r.mayEquip&&!r.mayTrade);
 assert(r.sourceFloor<=r.wearLevelCandidate,'entry floor '+r.id);
 assert.equal(r.route,'foundation');assert(!byPiece.has(r.pieceId),'duplicate launch recipe '+r.pieceId);byPiece.set(r.pieceId,r);
 for(const [id,q] of Object.entries(r.raw)){
  const s=sources.get(id);assert(s,'unregistered design identity '+id);
  assert(allowed.has(s.source.kind),'Non-core or unknown mandatory acquisition '+r.id+' '+id+' '+s.source.kind);
  assert(Number.isSafeInteger(q)&&q>0);
  const d=demands.get(id)??{id,tier:s.tier,region:s.region,classification:classification(s),sourceKind:s.source.kind,source:s.source,routeCount:0,recipePieces:new Set(),routeQuantitySum:0,maxSingleRouteQuantity:0};
  d.routeCount++;d.recipePieces.add(r.pieceId);d.routeQuantitySum+=q;d.maxSingleRouteQuantity=Math.max(d.maxSingleRouteQuantity,q);demands.set(id,d);
 }
}
for(let tier=1;tier<=5;tier++){
 const rs=bills.recipes.filter(r=>r.tier===tier),rows=catalogue.rows.filter(r=>r.tier===tier);
 const gaps=rs.filter(r=>Object.keys(r.raw).some(id=>classification(sources.get(id))!=='legacy_source_reference'));
 tierResults.push({tier,designIdentities:rows.length,craftDesigns:new Set(rs.map(r=>r.pieceId)).size,recipeRoutes:rs.length,
 dungeonExclusive:rows.filter(r=>r.acquisition==='dungeon_drop_candidate').length,
 rareBlueprintRoutes:rs.filter(r=>r.blueprintRequired).length,
 routesWithCandidateSource:gaps.length,distinctPiecesWithCandidateSource:new Set(gaps.map(r=>r.pieceId)).size,
 routesMissingEconomics:rs.filter(r=>missingEconomics(r).length).length,
 missingEconomicsByField:Object.fromEntries(['gold','xp','seconds','profession','professionLevel'].map(k=>[k,rs.filter(r=>missingEconomics(r).includes(k)).length]))
 });
}
assert.equal(byPiece.size,469);
assert.equal(bills.recipes.length,469);
assert.equal(bills.recipePolicy,'one_per_item');
for(const row of catalogue.rows)assert.equal(byPiece.has(row.id),row.acquisition!=='dungeon_drop_candidate');
assert.equal(catalogue.rows.length,498);
assert.equal(tierResults.reduce((n,r)=>n+r.dungeonExclusive,0),29);
const demand=[...demands.values()].map(({recipePieces,...d})=>({...d,distinctPieces:recipePieces.size})).sort((a,b)=>a.tier-b.tier||b.distinctPieces-a.distinctPieces||a.id.localeCompare(b.id));
const result={status:'REVIEW_ONLY_BLOCKED_PENDING_AUTHORITY',deferredAcquisitionKindsAllowed:false,recipePolicy:'one_per_item',
 tierResults,usedRawIdentities:demand.length,sourceGaps:demand.filter(d=>d.classification!=='legacy_source_reference'),legacyReferences:demand.filter(d=>d.classification==='legacy_source_reference'),
 limitations:['Source definitions and legacy references are not proof of actual 2.0 reward registration or region/profession access.','Quantity sums represent one copy of each unique item design, not player acquisition demand.','Blueprint grants and dungeon drop tables still require authoritative verification.','No pricing, grant, inventory or release changes.']};
console.log(JSON.stringify(result,null,2));
