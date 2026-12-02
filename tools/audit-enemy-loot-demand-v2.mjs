import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=relative=>readFileSync(path.join(root,relative),'utf8');
const readJson=relative=>JSON.parse(read(relative));
// These are planning datasets, not runtime drop tables or authorization to mint.
const recipeFile='backend/data/equipment_exact_recipes_v33.json';
const sourceFile='backend/data/equipment_pve_sources_v30.json';
const recipes=readJson(recipeFile).recipes;
const sourceRows=readJson(sourceFile).combatSources;
const sources=new Map(sourceRows.map(row=>[row[0],row]));
if(sources.size!==sourceRows.length)throw Error('Duplicate combat source ID');
const sets=new Map();
const pieces=new Set();
const demand=new Map();
for(const recipe of recipes){
  if(pieces.has(recipe.pieceId))throw Error('Duplicate recipe piece '+recipe.pieceId);
  pieces.add(recipe.pieceId);
  const set=sets.get(recipe.setId)??{tier:recipe.tier,direct:{},raw:{}};
  if(set.tier!==recipe.tier)throw Error('Set spans tiers '+recipe.setId);
  sets.set(recipe.setId,set);
  const req=recipe.regionalCombatRequirement;
  if(req?.sourceId){
    if(!sources.has(req.sourceId))throw Error('Unknown source '+req.sourceId);
    if(!Number.isSafeInteger(req.qty)||req.qty<1)throw Error('Invalid direct material quantity '+recipe.pieceId);
    set.direct[req.sourceId]=(set.direct[req.sourceId]??0)+req.qty;
    const d=demand.get(req.sourceId)??{pieces:0,quantity:0};
    d.pieces++;d.quantity+=req.qty;demand.set(req.sourceId,d);
  }
  for(const [key,qty] of Object.entries(recipe.expandedRawRequirements??{})){
    if(!Number.isFinite(qty)||qty<0)throw Error('Invalid raw material quantity '+recipe.pieceId);
    set.raw[key]=(set.raw[key]??0)+qty;
  }
}
const aliases={
 SUN_SCORPION_VENOM:{raw:'sunscar.scorpion_venom',regional:'SUNRES_009',item:'SCORPION_VENOM'},
 SUN_ASTRAL_SCRIPT:{raw:'sunscar.astral_script',regional:'SUNRES_011',item:'ASTRAL_SCRIPT'},
 SUN_ROYAL_CHITIN:{raw:'sunscar.royal_chitin',regional:'SUNRES_010',item:'ROYAL_CHITIN'},
};
const content=read('backend/src/server/content/sunscar-region-v20.ts');
const enemyHooks=[...content.matchAll(/id:'(SUNMON_\d+)',name:'([^']+)'.*?drops:\[([^\]]*)\]/g)].map(m=>({enemyId:m[1],name:m[2],hooks:[...m[3].matchAll(/'([^']+)'/g)].map(x=>x[1])}));
if(!enemyHooks.length)throw Error('Sunscar enemy hook parser matched nothing; review content format');
const resourceMap=read('backend/src/server/equipment/equipment-resource-map-v25.ts');
const range=values=>values.length?[Math.min(...values),Math.max(...values)]:null;
const sourceAudit=sourceRows.map(row=>{
  const [id,tier,region,enemy,material,itemId,chance,qty]=row;
  const alias=aliases[id];
  const directSets=[...sets.values()].filter(s=>s.direct[id]);
  const combinedSets=[...sets.values()].filter(s=>s.direct[id]||(alias&&s.raw[alias.raw]));
  const combined=combinedSets.map(s=>(s.direct[id]??0)+(alias?s.raw[alias.raw]??0:0));
  const parts=String(qty).split(/[–-]/).map(Number);
  if(!parts.length||parts.some(n=>!Number.isFinite(n)||n<=0)||!Number.isFinite(chance)||chance<=0||chance>1)throw Error('Review source quantity/chance '+id);
  const mean=parts.reduce((s,n)=>s+n,0)/parts.length;
  const expected=chance*mean;
  const linkedResourceLine=alias?resourceMap.split('\n').find(l=>l.includes("key:'"+alias.raw+"'")):undefined;
  const aliasMatch=alias?!!linkedResourceLine?.includes("itemId:'"+alias.item+"'")&&!!linkedResourceLine?.includes("regionalResourceId:'"+alias.regional+"'"):null;
  return {id,tier,region,enemy,material,sourceManifestItemId:itemId??null,
    directRecipePieces:demand.get(id)?.pieces??0,directSetCount:directSets.length,
    directUnitsPerSet:range(directSets.map(s=>s.direct[id])),
    knownRawAlias:alias??null,aliasMatchesResourceMap:aliasMatch,
    declaredSunscarEnemyHooks:alias?enemyHooks.filter(e=>e.hooks.includes(alias.regional)).map(e=>e.enemyId):[],
    combinedSetCount:combinedSets.length,combinedUnitsPerSet:range(combined),
    expectedUnitsPerKillWithoutPity:expected,
    expectedKillsAtLargestCombinedDemand:combined.length?Math.max(...combined)/expected:null,
    flags:[...(!itemId?['MISSING_SOURCE_MANIFEST_ITEM_ID']:[]),
      ...(!directSets.length?['NO_DIRECT_RECIPE_CONSUMER_IN_V33']:[]),
      ...(alias&&!aliasMatch?['RESOURCE_ALIAS_MISMATCH']:[])]};
});
const report={scope:'Planning datasets only; direct and known raw demands added provisionally pending double-count review. No runtime source, pity, unlock, live economy or latest equipment redesign validation.',recipeFile,sourceFile,recipeCount:recipes.length,setCount:sets.size,
  tiers:Object.fromEntries([...new Set(recipes.map(r=>r.tier))].map(t=>[t,recipes.filter(r=>r.tier===t).length])),
  sunscarEnemyCount:enemyHooks.length,uniqueSunscarHooks:new Set(enemyHooks.flatMap(e=>e.hooks)).size,
  enemyHooks,sources:sourceAudit};
console.log(JSON.stringify(report,null,2));
