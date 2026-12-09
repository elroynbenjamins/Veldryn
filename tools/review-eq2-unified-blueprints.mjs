// Review-only unified catalogue and acquisition economy. Never imported by gameplay.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [stagePath,overlayPath,outputPath]=process.argv.slice(2);
assert(outputPath);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const stage=read(stagePath),overlay=read(overlayPath);
const {candidateDigest,...stageBody}=stage;
const {digest,...overlayBody}=overlay;
assert.equal(hash(stageBody),candidateDigest);assert.equal(hash(overlayBody),digest);
assert.equal(overlay.baseRecipeDigest,candidateDigest);
assert(!stage.releaseEnabled&&!overlay.releaseEnabled);
const policy=read('docs/2-0/eq2-blueprint-discovery-review-v1.json');
const gathering=read('docs/2-0/gathering-v2-resource-families-review-v1.json');
assert(!policy.releaseEnabled&&!gathering.releaseEnabled);
const skills=['mining','woodcutting','fishing','herbalism'];
const families=[...skills,'exploration','hidden_elite','dungeon_chest','world_boss_chest'];
// Supplement missing gathering skill/tier combinations, not extra rolls.
const supplemental={
 EQ2_BP_T2_IRONROOT_GUARD:['fishing'],
 EQ2_BP_T2_WOODLAND_MENDING:['herbalism'],
 EQ2_BP_T3_MIRAGE_PRECISION:['woodcutting'],
 EQ2_BP_T3_AMBERGLASS_WARD:['mining'],
 EQ2_BP_T4_STEADFAST_ANCHOR:['woodcutting'],
 EQ2_BP_T4_SPELLTHREAD_ECHO:['fishing'],
};
const allTerms=[...stage.recipes.map(r=>r.terms),...overlay.rows.map(r=>r.terms)];
assert.equal(allTerms.length,484);
assert.deepEqual(overlay.retiredBlueprintIds,["EQ2_BP_T2_WOODLAND_MENDING","EQ2_BP_T3_AMBERGLASS_WARD","EQ2_BP_T3_MIRAGE_PRECISION"]);
assert.deepEqual(overlay.retiredPieceIds,["EQ2_RARE_T2_WOODLAND_MENDING","EQ2_RARE_T3_AMBERGLASS_WARD","EQ2_RARE_T3_MIRAGE_PRECISION"]);
assert(allTerms.every(t=>!overlay.retiredBlueprintIds.includes(t.blueprintId)&&!overlay.retiredPieceIds.includes(t.pieceId)));
const unique=a=>new Set(a).size===a.length;
assert(unique(allTerms.map(t=>t.pieceId)));assert(unique(allTerms.map(t=>t.recipeId)));
assert(allTerms.every(t=>!stage.dungeonExclusiveIds.includes(t.pieceId)));
const blueprintMap=new Map(policy.blueprints.filter(b=>!overlay.retiredBlueprintIds.includes(b.blueprintId)).map(b=>[b.blueprintId,{id:b.blueprintId,tier:b.tier,kind:b.kind,pieceIds:[...b.pieceIds].sort(),sourceFamilies:[...b.sourceFamilies],supplementalFamilies:supplemental[b.blueprintId]??[]}]));
for(const row of overlay.rows){
 const t=row.terms;
 assert(t.blueprintRequired&&t.blueprintId&&!row.mayLearn&&!row.mayDrop&&!row.mayTrade);
 if(blueprintMap.has(t.blueprintId)){
  const b=blueprintMap.get(t.blueprintId);assert.equal(b.kind,'individual');assert.deepEqual(b.pieceIds,[t.pieceId]);assert.equal(b.tier,t.tier);
  assert.deepEqual(b.sourceFamilies,row.sourceFamilies);
 }else blueprintMap.set(t.blueprintId,{id:t.blueprintId,tier:t.tier,kind:'individual',pieceIds:[t.pieceId],sourceFamilies:row.sourceFamilies,supplementalFamilies:[]});
}
const blueprints=[...blueprintMap.values()].sort((a,b)=>a.id.localeCompare(b.id)).map(b=>({...b,sourceFamilies:[...new Set([...b.sourceFamilies,...b.supplementalFamilies])].sort(),weight:b.kind==='master'?1:3,knowledgeScope:'account_candidate',futureMarket:true,mayDrop:false,mayLearn:false,mayTrade:false}));
assert.equal(blueprints.length,19);assert.equal(blueprints.filter(b=>b.kind==='master').length,4);
const gated=allTerms.filter(t=>t.blueprintRequired);
assert.equal(gated.length,35);
assert.equal(blueprints.flatMap(b=>b.pieceIds).length,35);assert(unique(blueprints.flatMap(b=>b.pieceIds)));
for(const b of blueprints)for(const id of b.pieceIds){const t=gated.find(x=>x.pieceId===id);assert(t&&t.blueprintId===b.id&&t.tier===b.tier);}
assert(allTerms.filter(t=>t.tier===1).every(t=>!t.blueprintRequired));
const rate=(tier,family)=>skills.includes(family)?({2:100,3:90,4:75,5:60})[tier]:({
 exploration:{2:15000,3:12000,4:10000,5:8000},
 hidden_elite:{2:5000,3:4000,4:3000,5:2500},
 dungeon_chest:{2:25000,3:22000,4:20000,5:15000},
 world_boss_chest:{2:75000,3:75000,4:75000,5:75000},
})[family][tier];
const poolRows=[];
for(const tier of [2,3,4,5])for(const family of families){
 const rows=blueprints.filter(b=>b.tier===tier&&b.sourceFamilies.includes(family));
 if(!rows.length)continue;
 const chancePpm=rate(tier,family),range=policy.ratesPpm[family];
 assert(chancePpm>=range[0]&&chancePpm<=range[1]);
 const sources=skills.includes(family)?gathering.resources.filter(r=>r.tier===tier&&r.skill===family&&r.source.kind==='targeted_node').map(r=>({id:r.source.candidateNodeId,existingNodeId:r.source.existingNodeId,location:r.source.authoredLocation??r.source.locationCandidate,requiresSourceRegistration:true})).sort((a,b)=>a.id.localeCompare(b.id)):[];
 if(skills.includes(family))assert.equal(sources.length,4);
 assert(unique(sources.map(s=>s.id)));
 const weight=rows.reduce((n,b)=>n+b.weight,0);
 const perHour=skills.includes(family)?240:({exploration:2,hidden_elite:6,dungeon_chest:2,world_boss_chest:null})[family];
 const entries=rows.map(b=>{
  const p=chancePpm/1e6*b.weight/weight;
  return {blueprintId:b.id,weight:b.weight,perEventChancePpm:p*1e6,expectedActiveHours:perHour?1/(p*perHour):null,expectedDaysAtThreeChestsPer14Days:perHour?null:14/(3*p)};
 });
 poolRows.push({id:'T'+tier+':'+family,tier,family,chancePpm,referenceSeconds:skills.includes(family)?15:null,entries,sources,expectedHoursAny:perHour?1/(chancePpm/1e6*perHour):null,expectedDaysAnyAtThreeChestsPer14Days:perHour?null:14/(3*chancePpm/1e6),enabled:false});
}
assert.deepEqual(poolRows.filter(p=>skills.includes(p.family)).map(p=>p.id),['T2:mining','T2:fishing','T4:mining','T4:woodcutting','T4:fishing','T4:herbalism','T5:mining','T5:woodcutting','T5:fishing','T5:herbalism']);
assert.equal(poolRows.flatMap(p=>p.sources).length,40);
assert(poolRows.every(p=>p.entries.every(e=>!overlay.retiredBlueprintIds.includes(e.blueprintId))));
assert(unique(poolRows.flatMap(p=>p.sources.map(s=>s.id))));
const body={schema:'eq2-unified-blueprint-review-v2',status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,baseRecipeDigest:candidateDigest,overlayDigest:digest,blueprints,pools:poolRows,scope:'DISABLED_HISTORICAL_BASE_WITH_CURRENT_RARE_OVERLAY',retiredBlueprintIds:overlay.retiredBlueprintIds,totals:{blueprints:19,gatedPieces:35,ordinaryPieces:449,exclusiveDungeonPieces:29},assumptions:{gathering:'One independent opportunity per 15 seconds of completed credited action time, persistent carry across claims and activities within character/pool.',explorationEventsPerHour:2,hiddenEliteEventsPerHour:6,dungeonChestsPerHour:2,worldBossChestsPer14Days:3,scenarioOnly:true,marketDemandNotModeled:true,ordinaryRarityModifiersExcluded:true}};
writeFileSync(outputPath,JSON.stringify({...body,digest:hash(body)},null,2)+'\n');
console.log(JSON.stringify({totals:body.totals,pools:poolRows.length,gatheringNodes:40,t5:poolRows.filter(p=>p.tier===5).map(p=>({family:p.family,entries:p.entries.length,hours:p.expectedHoursAny,days:p.expectedDaysAnyAtThreeChestsPer14Days})),releaseEnabled:false},null,2));
