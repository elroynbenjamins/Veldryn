/** Disabled source catalogue, not a reward issuer. Reads exact checked-out sources. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const sink=read('backend/src/server/equipment/equipment-crafting-v2-core-combat-materials.ts');
const ids=[...sink.match(/CORE_COMBAT_MATERIAL_IDS=Object.freeze\(\[([\s\S]*?)\] as const\)/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
assert.equal(ids.length,18);assert.equal(new Set(ids).size,18);
const sun=json('docs/2-0/sunscar-material-family-review-v1.json');
const other=json('docs/2-0/asterfall-frostmarch-material-family-review-v1.json');
const definitions=new Map();
for(const region of [{...sun,region:'Sunscar'},...other.regions])for(const s of region.sources){
 assert(!definitions.has(s.id));definitions.set(s.id,{...s,region:region.region});
}
const legacy=read('apps/mobile/src/content/monsters.ts'),items=read('apps/mobile/src/content/items.ts');
const resourceMap=read('backend/src/server/equipment/equipment-resource-map-v25.ts');
const server=read('backend/online/gameplay.ts');
assert(server.includes("import {MONSTERS} from '../../apps/mobile/src/content/monsters'"));
assert(legacy.includes("const relativeChanceScale=drop.itemId===HOLY_WATER_ID?1:drop.chance<1?.95:1"));
assert(legacy.includes("const adjustedChance=drop.chance*(ordinaryMaterial?.5:1)*relativeChanceScale*toolBlueprintScale"));
assert(legacy.includes("itemDef(drop.itemId).type==='material'"));
const exactLegacyIds=new Set(['WISP_DUST','WOLF_PELT','IRONWOOD_FANG','ASTRAL_SCRIPT','SCORPION_VENOM']);
for(const id of exactLegacyIds)assert(items.includes("id:'"+id+"'")&&items.split('\n').some(l=>l.includes("id:'"+id+"'")&&l.includes("type:'material'")),id);
const rawRows=[];
const rebalanced=new Map([...legacy.matchAll(/^ ([A-Z_]+):\{level:(\d+),[^\n]*?unlockLevel:(\d+)\},?$/gm)].map(m=>[m[1],{level:+m[2],unlockLevel:+m[3]}]));
for(const l of legacy.split('\n')){
 const m=l.match(/^\{id:'([^']+)',name:'([^']+)',level:(\d+),.*?drops:\[(.*)\]\},?$/);
 if(!m)continue;
 const unlock=l.match(/unlockLevel:(\d+)/),zone=l.match(/zone:(?:'([^']+)'|"([^"]+)")/);
 assert(unlock&&zone,m[1]);
 for(const d of m[4].matchAll(/\{itemId:'([^']+)',chance:([\d.]+),min:(\d+),max:(\d+)\}/g)){
  if(!ids.includes(d[1]))continue;
  assert(exactLegacyIds.has(d[1]),'New legacy material requires reconciliation');
  assert(!l.includes('boss:true'),'Boss normalization differs');
  const rawChance=Number(d[2]);assert(rawChance>0&&rawChance<1);
  rawRows.push({materialId:d[1],enemyId:m[1],enemyName:m[2],authoredLevel:+m[3],
    chapterLevel:rebalanced.get(m[1])?.level??+m[3],chapterUnlockLevel:rebalanced.get(m[1])?.unlockLevel??+unlock[1],
    zone:zone[1]??zone[2],rawChance,normalizedChance:rawChance*.5*.95,min:+d[3],max:+d[4],
    status:'existing_shared_catalogue_preserve_existing_roll'});
 }
}
assert.equal(new Set(rawRows.map(x=>x.materialId)).size,5);
const regional=new Map();
for(const file of ['backend/src/server/content/sunscar-region-v20.ts','backend/src/server/content/frostmarch-region-v21.ts']){
 for(const l of read(file).split('\n')){
  const m=l.match(/id:'((?:SUN|FR)MON_\d+)',name:'([^']+)',level:(\d+),zoneId:'([^']+)'/);
  if(!m)continue;
  const h=l.match(/drops:\[([^\]]*)\]/);assert(h,m[1]);
  assert(!regional.has(m[1]));regional.set(m[1],{enemyId:m[1],enemyName:m[2],authoredLevel:+m[3],zoneId:m[4],hooks:[...h[1].matchAll(/'([^']+)'/g)].map(x=>x[1])});
 }
}
// Current map, not the historical regional concept's level range.
// The overlay is an explicitly disabled source proposal, never a travel grant.
const areasText=read('apps/mobile/src/content/regional-areas.ts');
const areas=new Map([...areasText.matchAll(/\{id:'(ZONE_\d+)',regionId:'(SUNSCAR|FROSTMARCH)',name:.*?,minLevel:(\d+),maxLevel:(\d+),/g)].map(m=>[m[1],{id:m[1],region:m[2],min:+m[3],max:+m[4]}]));
assert.equal(areas.size,8);
const areaAliases=new Map([...areasText.matchAll(/^  (ZONE_\d+):'(ZONE_\d+)'/gm)].map(m=>[m[1],m[2]]));
assert.equal(areaAliases.get('ZONE_009'),'ZONE_010');
assert.equal(areaAliases.get('ZONE_014'),'ZONE_015');
const regionFloor={SUNSCAR:26,FROSTMARCH:51};
const world=read('apps/mobile/src/content/world-map.ts');
assert(world.includes("minLevel:zone.id==='SUNSCAR'?26:zone.id==='FROSTMARCH'?51:"));
assert(world.includes("maxLevel:zone.id==='SUNSCAR'?50:zone.id==='FROSTMARCH'?75:"));
const access=read('apps/mobile/src/core/world-navigation.ts');
assert(access.includes('REGION_SCOUT_REQUIREMENTS[zone.id]'));
assert(access.includes('FIRST_CHAPTER_BOSS_ID'));
assert(access.includes('retainedRegionalVisit(state,zone)'));
function proposedAccess(enemy){
 const currentAreaId=areaAliases.get(enemy.zoneId)??enemy.zoneId;
 const area=areas.get(currentAreaId);assert(area,enemy.zoneId);
 const minimum=Math.max(regionFloor[area.region],area.min,enemy.authoredLevel);
 assert(minimum<=area.max,enemy.enemyId+' outside current area band');
 return {currentAreaId,areaMinLevel:area.min,areaMaxLevel:area.max,
  candidateCharacterLevel:minimum,requiresVerifiedRegionAccess:true,
  requiresRegisteredEncounter:true,mayAuthorize:false};
}
// New isolated hook definitions; the old enemy content remains untouched.
// Ordinary crafting does not consume any of these rare signature identities.
const signatureOverlay={
 EQ2_FROSTBOUND_INSIGNIA:{enemyId:'FRMON_003',hook:'eq2_frostbound_insignia',chance:.05},
 EQ2_SNOWHORN_HORN:{enemyId:'FRMON_001',hook:'eq2_snowhorn_horn',chance:.06},
 EQ2_RIMECAP_HEART:{enemyId:'FRMON_006',hook:'eq2_rimecap_heart',chance:.04},
};
// Candidate base chances, not approved rates. No pity, no extra roll for old IDs.
// Old source planning already proposed 40% hide and 30% needlefang; the others
// are initial ordinary/rare review values to measure against actual kill times.
const proposed={
 EQ2_SUNSCAR_SCALE:[.40,1,1],EQ2_ASH_FEATHER:[.45,1,1],
 EQ2_MIRAGE_ESSENCE:[.35,1,1],EQ2_GLASSBOUND_PLATE:[.35,1,1],
 EQ2_SNOWHORN_FUR:[.45,1,1],EQ2_FROSTCLOTH:[.40,1,1],
 EQ2_RIMEWOLF_HIDE:[.40,1,1],EQ2_NEEDLEFANG_PELT:[.30,1,1],
 EQ2_RIME_ESSENCE:[.35,1,1],EQ2_RIME_FANG:[.06,1,1],
};
const missingSignatures=new Set(['EQ2_FROSTBOUND_INSIGNIA','EQ2_SNOWHORN_HORN','EQ2_RIMECAP_HEART']);
const rareSignatures=new Set([...missingSignatures,'EQ2_RIME_FANG']);
const aliases={ASTRAL_SCRIPT:'SUNRES_011',SCORPION_VENOM:'SUNRES_009'};
for(const [id,hook] of Object.entries(aliases))assert(resourceMap.split('\n').some(l=>l.includes("itemId:'"+id+"'")&&l.includes("regionalResourceId:'"+hook+"'")));
const sourcePlan=json('backend/data/equipment_pve_sources_v30.json').combatSources;
for(const [id,plan] of [['EQ2_RIMEWOLF_HIDE','FRO_RIMEWOLF_HIDE'],['EQ2_NEEDLEFANG_PELT','FRO_NEEDLEFANG_PELT']]){
 const row=sourcePlan.find(x=>x[0]===plan);assert(row);assert.equal(proposed[id][0],row[6]);
}
const bills=JSON.parse(readFileSync(process.argv[2],'utf8'));assert.equal(bills.recipes.length,469);
const rows=ids.map(id=>{
 const d=definitions.get(id);assert(d,id);
 const legacySources=rawRows.filter(r=>r.materialId===id);
 const regionalSources=(d.source.enemies??[]).map(e=>{
  const actual=regional.get(e.id);assert(actual,e.id);assert.equal(actual.authoredLevel,e.level);
  const hookPresent=e.hook!==null&&actual.hooks.includes(e.hook);
  if(e.hook!==null)assert(hookPresent,id+':'+e.id);
  if(aliases[id])assert.equal(e.hook,aliases[id]);
  const rate=hookPresent&&!exactLegacyIds.has(id)?proposed[id]:null;
  assert(!hookPresent||exactLegacyIds.has(id)||rate,id);
  const {hooks,...enemy}=actual;
  const overlay=signatureOverlay[id];
  if(overlay){assert.equal(overlay.enemyId,e.id);assert(!hookPresent&&!hooks.includes(overlay.hook));}
  return {...enemy,hook:e.hook,hookPresent,access:proposedAccess(enemy),
   isolatedHookProposal:overlay?{hook:overlay.hook,chance:overlay.chance,min:1,max:1,pity:null,mayRegister:false,mayGrant:false}:null,
   proposedRoll:rate?{chance:rate[0],min:rate[1],max:rate[2],pity:null}:null,
   status:!hookPresent?'missing_hook':exactLegacyIds.has(id)?'alias_no_second_roll':'provisional_hook_rate',
   requiresCanonicalAccessReview:true};
 });
 const consumers=bills.recipes.filter(r=>r.raw[id]>0);
 assert(consumers.length>0,id);
 const earliestWear=Math.min(...consumers.map(r=>r.wearLevelCandidate));
 const largestDemand=Math.max(...consumers.map(r=>r.raw[id]));
 const candidateChance=proposed[id]?.[0]??signatureOverlay[id]?.chance;
 const maxExpectedKills=candidateChance?largestDemand/candidateChance:null;
 const gatedSources=regionalSources.filter(s=>s.proposedRoll||s.isolatedHookProposal);
 const candidateFloor=gatedSources.length?Math.min(...gatedSources.map(s=>s.access.candidateCharacterLevel)):null;
 const lateConsumers=candidateFloor===null?[]:consumers.filter(r=>r.wearLevelCandidate<candidateFloor);
 if(rareSignatures.has(id))assert(consumers.every(r=>r.blueprintRequired),'Rare signature leaked into ordinary gear '+id);
 return {id,region:d.region,tier:d.tier,rareSignature:rareSignatures.has(id),legacySources,regionalSources,
  recipeDemand:{pieces:consumers.length,earliestWearLevel:earliestWear,maxUnitsPerPiece:largestDemand,maxExpectedKillsAtCandidateRate:maxExpectedKills,
   candidateCharacterFloor:candidateFloor,latePieceIds:lateConsumers.map(r=>r.pieceId),lateOrdinaryPieceIds:lateConsumers.filter(r=>!r.blueprintRequired).map(r=>r.pieceId)},
  status:legacySources.length?'preserve_legacy_roll':regionalSources.some(s=>s.hookPresent)?'hook_backed_rate_candidate':'missing_signature_hook',
  mayGrant:false,mayRegister:false};
});
assert.equal(rows.filter(r=>r.status==='preserve_legacy_roll').length,5);
assert.equal(rows.filter(r=>r.status==='hook_backed_rate_candidate').length,10);
assert.equal(rows.filter(r=>r.status==='missing_signature_hook').length,3);
assert(rows.filter(r=>missingSignatures.has(r.id)).every(r=>r.regionalSources.every(s=>!s.hookPresent&&s.proposedRoll===null)));
assert(rows.filter(r=>r.rareSignature).every(r=>r.regionalSources.every(s=>!s.proposedRoll||s.proposedRoll.chance<=.06)));
assert.equal(rows.flatMap(r=>r.regionalSources).filter(s=>!s.hookPresent).length,4);
const allLate=new Set(rows.flatMap(r=>r.recipeDemand.latePieceIds));
const ordinaryLate=new Set(rows.flatMap(r=>r.recipeDemand.lateOrdinaryPieceIds));
assert.equal(rows.flatMap(r=>r.regionalSources).filter(s=>s.isolatedHookProposal).length,3);
const body={version:'eq2-core-combat-source-review-v2',releaseEnabled:false,mayGrant:false,
 counts:{identities:rows.length,legacyIdentities:5,hookBackedCandidates:10,missingSignatureHooks:3,legacySourceRows:rawRows.length,regionalHookRows:rows.flatMap(r=>r.regionalSources).filter(s=>s.hookPresent).length,missingHookRows:4,isolatedSignatureHookProposals:3,lateCandidatePieces:allLate.size,lateOrdinaryPieces:ordinaryLate.size},
 accessReview:{latePieceIds:[...allLate].sort(),lateOrdinaryPieceIds:[...ordinaryLate].sort(),noAutomaticGateChanges:true},
 limitations:['Existing normalized legacy rates are source references, not an instruction to roll twice.','New rates are proposals; real kill cadence, access, item registration and reward authority are not established.','Candidate access floors use current map area minimums and old enemy levels, not registered enemy unlocks. Never infer authorization from a level floor; actual region, scouting, boss and encounter access must be checked.','Three absent rare signature hooks now have disabled overlay proposals; optional Solar Construct plate hook remains un-authored. No legacy enemy mutation.','No pity policy is introduced; no boss or deferred content is required.'],
 rows};
console.log(JSON.stringify({...body,digest:createHash('sha256').update(JSON.stringify(body)).digest('hex')},null,2));
