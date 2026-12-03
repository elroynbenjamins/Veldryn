// Refresh with node tools/review-eq2-core-visual-checklist.mjs --write
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const paths=[
  "docs/2-0/sunscar-material-family-review-v1.json",
  "docs/2-0/asterfall-frostmarch-material-family-review-v1.json",
  "docs/2-0/gathering-v2-resource-families-review-v1.json",
  "apps/mobile/src/theme/core-material-assets.ts",
  "apps/mobile/src/theme/crafted-item-assets.ts",
  "apps/mobile/src/theme/ingredient-assets.ts",
  "apps/mobile/src/theme/resource-assets.ts",
  "apps/mobile/src/theme/cross-profession-assets.ts",
  "apps/mobile/src/theme/consumable-assets.ts",
  "apps/mobile/src/theme/misc-item-assets.ts",
  "apps/mobile/src/theme/asterfall-ingredient-assets.ts",
  "apps/mobile/src/theme/asterfall-ore-assets.ts",
  "apps/mobile/src/theme/asterfall-gathering-assets.ts",
  "apps/mobile/src/theme/arcane-material-assets.ts",
  "apps/mobile/src/theme/regional-resource-assets.ts",
  "apps/mobile/src/theme/guild-upgrade-component-art.ts",
  "apps/mobile/src/theme/pixel-scene-assets.ts"
];
function buildChecklist(sources){
 const read=p=>JSON.parse(sources[p]);
 const sun=read("docs/2-0/sunscar-material-family-review-v1.json"),other=read("docs/2-0/asterfall-frostmarch-material-family-review-v1.json"),gather=read("docs/2-0/gathering-v2-resource-families-review-v1.json");
 const aliases={EQ2_T5_FROSTFLAX:"EQ2_FROSTFLAX",EQ2_GATHER_FROST_SALT:"EQ2_FROSTSALT"};
 const rows=new Map();
 const ensure=(id,name,tier,kind)=>{if(!rows.has(id))rows.set(id,{id,name,tier,kind,scopes:[],draftAliases:[],gatheringNodes:[]});const r=rows.get(id);if(r.tier!==tier)r.tierReviewRequired=true;return r;};
 for(const region of [{...sun,region:"Sunscar"},...other.regions])for(const [kind,items] of [["raw",region.sources],["component",region.components]])for(const item of items){const r=ensure(item.id,item.name,item.tier,kind);r.scopes.push("equipment_material_family");r.region=region.region;if(kind==="raw"&&region.region==="Sunscar"&&item.source.kind==="gather"&&["SUNRES_002","SUNRES_003","SUNRES_004","SUNRES_006"].includes(item.source.regionalHook))r.gatheringNodes.push({id:item.source.regionalHook,skill:item.source.skill});}
 for(const item of gather.resources.filter(r=>r.tier<=5)){const id=aliases[item.itemId]??item.itemId,r=ensure(id,item.name,item.tier,item.source.kind==="bonus_discovery"?"rare_gathering":"raw");r.scopes.push("gathering_core");if(id!==item.itemId)r.draftAliases.push(item.itemId);if(item.source.kind==="targeted_node")r.gatheringNodes.push({id:item.source.candidateNodeId,skill:item.skill});}
 for(const name of ["CITADEL","BLOODSTEEL","SHARDRUNNER","DAWNSPIRE"]){const id="EQ2_BP_RARE_T5_"+name,r=ensure(id,"Frostmarch "+name[0]+name.slice(1).toLowerCase()+" Master Blueprint",5,"blueprint");r.scopes.push("equipment_master_blueprint");r.region="Frostmarch";}
 const direct=new Map(),cells=new Map(),scenes=new Map(),shared=new Map();
 for(const [file,source] of Object.entries(sources).filter(([f])=>f.endsWith(".ts"))){
  if(file.endsWith("pixel-scene-assets.ts")){
   for(const line of source.split("\n")){const m=line.match(/^\s*([A-Z][A-Z0-9_]+):\{biome:/);if(m)scenes.set(m[1],{file,assets:[...line.matchAll(/require\('([^']+)'\)/g)].map(v=>v[1])});}
   continue;
  }
  for(const line of source.split("\n")){
   const m=line.match(/^\s*([A-Z][A-Z0-9_]+):\s*require\('([^']+)'\)/);
   if(m){const e={file,asset:m[2]};direct.set(m[1],e);const k=m[2];if(!shared.has(k))shared.set(k,new Set());shared.get(k).add(m[1]);}
   const cell=line.match(/^\s*([A-Z][A-Z0-9_]+):\s*\{(?:sheet:'([^']+)',)?column:(\d+),row:(\d+)\}/);
   if(cell){let art=[...source.matchAll(/require\('([^']+)'\)/g)].map(m=>m[1]);if(cell[2])art=art.filter(a=>a.includes(cell[2]));const embedded=[...source.matchAll(/import\s+\w+\s+from\s+'(\.\/generated\/[^']+)'/g)].map(m=>m[1]+".ts");cells.set(cell[1],{file,column:+cell[3],row:+cell[4],assets:art,embedded});}
   const e=line.match(/^\s*([A-Z][A-Z0-9_]+):\{uri:'data:image\/png;base64,'\+(\w+)\}/);
   if(e){const imp=source.match(new RegExp("import "+e[2]+" from '([^']+)'"));if(imp)direct.set(e[1],{file,asset:imp[1]+".ts",embedded:true});}
  }
 }
 const result=[...rows.values()].map(r=>{
  const d=direct.get(r.id),cell=cells.get(r.id),otherIds=d?[...(shared.get(d.asset)??[])].filter(x=>x!==r.id).sort():[];
  const status=d?(otherIds.length?"SHARED_ART_REVIEW":"MAPPED_DIRECT"):cell?"MAPPED_ATLAS":"NEEDS_ICON_MAPPING_OR_ART";
  return {...r,scopes:[...new Set(r.scopes)].sort(),iconStatus:status,iconEvidence:d??cell??null,sharedWith:otherIds,visualReview:"NOT_VISUALLY_INSPECTED",nodeVisuals:r.gatheringNodes.map(n=>({...n,status:scenes.has(r.id)?"EXACT_SCENE_MAPPING":n.skill==="mining"||n.skill==="woodcutting"?"NO_EXACT_SCENE_MAPPING":"GENERIC_SCENE_OR_SPECIALIZED_ART_UNVERIFIED",evidence:scenes.get(r.id)??null}))};
 }).sort((a,b)=>a.tier-b.tier||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
 const counts=Object.fromEntries(["MAPPED_DIRECT","MAPPED_ATLAS","SHARED_ART_REVIEW","NEEDS_ICON_MAPPING_OR_ART"].map(s=>[s,result.filter(r=>r.iconStatus===s).length]));
 return {schema:"eq2-core-visual-checklist-v1",scope:"T1-T5 equipment material families, all core gathering resources and master blueprints; candidate and optional identities included, no T6+.",releaseEnabled:false,notes:["Exact current runtime map keys only. Unmapped does not prove art was never drawn; locate/reuse existing matching artwork before creating it.","Mapped icons are not visually approved. CI checks referenced files; small-size transparency, framing, distinctiveness and native render still require review.","Two exact Frostmarch draft item aliases are consolidated into their canonical IDs. No placeholder is treated as complete.","Equipment-piece and enemy sprite coverage are separate reviews."],counts,tiers:[1,2,3,4,5].map(t=>({tier:t,total:result.filter(r=>r.tier===t).length,unmapped:result.filter(r=>r.tier===t&&r.iconStatus==="NEEDS_ICON_MAPPING_OR_ART").length,shared:result.filter(r=>r.tier===t&&r.iconStatus==="SHARED_ART_REVIEW").length})),rows:result};
}
const result=buildChecklist(Object.fromEntries(paths.map(p=>[p,readFileSync(path.join(root,p),'utf8')])));
const target=path.join(root,'docs/2-0/core-material-visual-checklist.json');
if(process.argv.includes('--write'))writeFileSync(target,JSON.stringify(result,null,2)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync(target,'utf8')),'Visual backlog stale; regenerate using --write');
for(const r of result.rows){
 for(const e of [r.iconEvidence,...r.nodeVisuals.map(n=>n.evidence)].filter(Boolean))for(const f of [e.asset,...(e.assets??[]),...(Array.isArray(e.embedded)?e.embedded:[])].filter(Boolean))assert(existsSync(path.resolve(root,path.dirname(e.file),f)),'Mapped asset missing '+r.id+' '+f);
}
const billsPath=process.argv.find(a=>a.endsWith('eq2-individual.json'));
if(billsPath){const bills=JSON.parse(readFileSync(billsPath,'utf8')),byId=new Map(result.rows.map(r=>[r.id,r]));for(const b of bills.recipes){for(const id of new Set([...Object.keys(b.inputs),...Object.keys(b.raw),...Object.keys(b.batches)])){const r=byId.get(id);assert(r,'Missing visual checklist identity '+id);r.affectedRecipes=(r.affectedRecipes??0)+1;}}}
console.log(JSON.stringify({counts:result.counts,tiers:result.tiers,needsIcon:result.rows.filter(r=>r.iconStatus==='NEEDS_ICON_MAPPING_OR_ART').map(r=>({id:r.id,tier:r.tier,kind:r.kind,affectedRecipes:r.affectedRecipes??0})).sort((a,b)=>b.affectedRecipes-a.affectedRecipes),shared:result.rows.filter(r=>r.iconStatus==='SHARED_ART_REVIEW').map(r=>({id:r.id,sharedWith:r.sharedWith}))},null,2));
if(billsPath){
 const required=result.rows.filter(r=>r.affectedRecipes>0),masterBlueprints=result.rows.filter(r=>r.kind==='blueprint');
 const releasePriority=[...required,...masterBlueprints].filter(r=>r.iconStatus==='NEEDS_ICON_MAPPING_OR_ART'||r.iconStatus==='SHARED_ART_REVIEW').sort((a,b)=>(b.affectedRecipes??0)-(a.affectedRecipes??0)||a.tier-b.tier||a.id.localeCompare(b.id));
 result.requiredMaterialCount=required.length;
 result.requiredMaterialMissingIcons=required.filter(r=>r.iconStatus==='NEEDS_ICON_MAPPING_OR_ART').length;
 result.requiredBlueprintMissingIcons=masterBlueprints.filter(r=>r.iconStatus==='NEEDS_ICON_MAPPING_OR_ART').length;
 result.releasePriority=releasePriority.map(r=>({id:r.id,name:r.name,tier:r.tier,kind:r.kind,affectedRecipes:r.affectedRecipes??0,iconStatus:r.iconStatus}));
 console.log(JSON.stringify({requiredMaterialCount:result.requiredMaterialCount,requiredMaterialMissingIcons:result.requiredMaterialMissingIcons,requiredBlueprintMissingIcons:result.requiredBlueprintMissingIcons,releasePriority:result.releasePriority},null,2));
 writeFileSync('/tmp/eq2-visual-coverage.json',JSON.stringify(result,null,2)+'\n');
}
