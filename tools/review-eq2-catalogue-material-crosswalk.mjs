// Catalogue reconciliation only: all rows remain non-authorizing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const PINS=[
 ['recipes','6416159f7fdd7c759496a10f5fca8eaedb89f4ab','docs/equipment-2-0/t1-t4-48-set-unified-recipe-review-v3.json','0c8b9f0c0209ea3bf075664e37d864b64cc9a792'],
 ['core','a6ec83b858b868f0cf4de0fb2a7784cb145a1667','backend/src/server/equipment/equipment-crafting-v2-manifest.ts','d9da079bf924f94ac66ad5d8c33ae7221c8edf5d'],
 ['expansion','a6ec83b858b868f0cf4de0fb2a7784cb145a1667','backend/src/server/equipment/equipment-crafting-v2-expansion-manifest.ts','e338736eb9592ebe8ff64a26d8f79f035a21a60f'],
 ['arms','a6ec83b858b868f0cf4de0fb2a7784cb145a1667','backend/src/server/equipment/equipment-crafting-v2-armament-manifest.ts','800cd8cf98f6641892650b10419f8d0f784c88c6'],
 ['t5','49e8202594390dafddc70236b716714689791dc2','apps/mobile/src/content/equipment-v2-t5-review.ts','25e6a0fe7f2992b1a9984d3a6f25ff89b1c0e29c'],
];
// Component pools are conceptual candidates, not required inputs or costs.
// Entry pool must be reviewed separately from late optional additions.
export const POOLS={
 1:{
 plate:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_BOAR_LEATHER'],
 leather:['EQ2_BOAR_LEATHER','EQ2_GREENWOOD_PLANK','EQ2_BONE_CLASP'],
 cloth:['EQ2_MOSS_CLOTH','EQ2_GREENWOOD_PLANK','EQ2_WISP_POLISH'],
 jewelry:['COPPER_INGOT','EQ2_WISP_POLISH'],
 melee:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_BOAR_LEATHER'],
 ranged:['EQ2_GREENWOOD_PLANK','EQ2_BOAR_LEATHER','EQ2_BONE_CLASP'],
 arcane:['EQ2_GREENWOOD_PLANK','EQ2_WISP_POLISH','EQ2_MOSS_CLOTH'],
 shield:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_BOAR_LEATHER']},
 2:{
 plate:['ASTER_IRON_INGOT','EQ2_WOLF_LEATHER','EQ2_IRONWOOD_FASTENING'],
 leather:['EQ2_WOLF_LEATHER','EQ2_IRONWOOD_PLANK','EQ2_IRONWOOD_FASTENING'],
 cloth:['EQ2_MOSS_CLOTH','EQ2_IRONWOOD_PLANK','EQ2_WISP_POLISH'],
 jewelry:['ASTER_IRON_INGOT','EQ2_WISP_POLISH','EQ2_IRONWOOD_FASTENING'],
 melee:['ASTER_IRON_INGOT','EQ2_IRONWOOD_FASTENING','EQ2_WOLF_LEATHER'],
 ranged:['EQ2_IRONWOOD_PLANK','EQ2_WOLF_LEATHER','EQ2_IRONWOOD_FASTENING'],
 arcane:['EQ2_IRONWOOD_PLANK','EQ2_WISP_POLISH','EQ2_MOSS_CLOTH'],
 shield:['ASTER_IRON_INGOT','EQ2_IRONWOOD_PLANK','EQ2_IRONWOOD_FASTENING']},
 3:{
 plate:['SUNSTONE_INGOT','EQ2_SHELL_LAMINATE','EQ2_DUNE_ARMOR_LINING'],
 leather:['EQ2_SUNSCAR_LEATHER','EQ2_DUNE_ARMOR_LINING','EQ2_REED_BINDING'],
 cloth:['EQ2_DUNE_CLOTH','EQ2_DUNE_ARMOR_LINING','EQ2_REED_BINDING'],
 jewelry:['SUNSTONE_INGOT','EQ2_REED_BINDING','EQ2_SHELL_LAMINATE'],
 melee:['SUNSTONE_INGOT','EQ2_TREATED_DUNEWOOD','EQ2_SHELL_LAMINATE'],
 ranged:['EQ2_TREATED_DUNEWOOD','EQ2_FEATHER_FLETCHING','EQ2_REED_BINDING'],
 arcane:['EQ2_TREATED_DUNEWOOD','EQ2_DUNE_CLOTH','EQ2_REED_BINDING'],
 shield:['SUNSTONE_INGOT','EQ2_SHELL_LAMINATE','EQ2_TREATED_DUNEWOOD']},
 4:{
 plate:['EQ2_GLASSBOUND_ALLOY_BAR','EQ2_HARDENED_SUNSCAR_LEATHER','EQ2_GLASSBOUND_RIVETS','EQ2_DUNE_ARMOR_LINING'],
 leather:['EQ2_HARDENED_SUNSCAR_LEATHER','EQ2_DUNE_ARMOR_LINING','EQ2_SHELL_LAMINATE','EQ2_REED_BINDING'],
 cloth:['EQ2_DUNE_CLOTH','EQ2_MIRAGE_THREAD','EQ2_AMBER_FOCUS','EQ2_REED_BINDING'],
 jewelry:['EQ2_AMBER_FOCUS','EQ2_GLASSBOUND_RIVETS','EQ2_MIRAGE_THREAD'],
 melee:['EQ2_GLASSBOUND_ALLOY_BAR','EQ2_GLASSBOUND_RIVETS','EQ2_TREATED_DUNEWOOD','EQ2_HARDENED_SUNSCAR_LEATHER'],
 ranged:['EQ2_TREATED_DUNEWOOD','EQ2_FEATHER_FLETCHING','EQ2_HARDENED_SUNSCAR_LEATHER','EQ2_GLASSBOUND_RIVETS'],
 arcane:['EQ2_TREATED_DUNEWOOD','EQ2_MIRAGE_THREAD','EQ2_AMBER_FOCUS','EQ2_REED_BINDING'],
 shield:['EQ2_GLASSBOUND_ALLOY_BAR','EQ2_TREATED_DUNEWOOD','EQ2_GLASSBOUND_RIVETS','EQ2_DUNE_ARMOR_LINING']},
 5:{
 plate:['EQ2_SALT_TEMPERED_PLATE','EQ2_INSULATED_LINING','EQ2_FROSTIRON_FASTENING','EQ2_WHITEPINE_PLANK','EQ2_FROSTFLAX_WEAVE'],
 leather:['EQ2_SALT_CURED_LEATHER','EQ2_INSULATED_LINING','EQ2_FROSTFLAX_WEAVE','EQ2_FROSTIRON_FASTENING'],
 cloth:['EQ2_FROSTFLAX_WEAVE','EQ2_INSULATED_LINING','EQ2_WHITEPINE_PLANK','EQ2_WINTER_OIL','EQ2_SALT_CURED_LEATHER'],
 jewelry:['FROSTIRON_INGOT','EQ2_WHITEPINE_PLANK','EQ2_FROSTFLAX_WEAVE','EQ2_WINTER_OIL','EQ2_FROSTSALT'],
 melee:['EQ2_SALT_TEMPERED_PLATE','EQ2_FROSTIRON_FASTENING','EQ2_WHITEPINE_PLANK','EQ2_SALT_CURED_LEATHER','EQ2_FROSTFLAX_WEAVE'],
 ranged:['EQ2_WHITEPINE_PLANK','EQ2_SALT_CURED_LEATHER','EQ2_FROSTFLAX_WEAVE','EQ2_FROSTIRON_FASTENING','EQ2_WINTER_OIL'],
 arcane:['EQ2_WHITEPINE_PLANK','EQ2_FROSTFLAX_WEAVE','EQ2_INSULATED_LINING','EQ2_WINTER_OIL','EQ2_FROSTSALT'],
 shield:['EQ2_SALT_TEMPERED_PLATE','EQ2_WHITEPINE_PLANK','EQ2_FROSTIRON_FASTENING','EQ2_INSULATED_LINING','EQ2_FROSTFLAX_WEAVE']},

};
// Entry alternatives deliberately omit late specialized materials. A candidate
// source at/before the wear floor is not proof of an actual source grant.
export const ENTRY_POOLS={
 1:{
 plate:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_STARTER_SOFT_LEATHER'],
 leather:['EQ2_STARTER_SOFT_LEATHER','EQ2_MOSS_CLOTH','EQ2_GREENWOOD_PLANK'],
 cloth:['EQ2_MOSS_CLOTH','EQ2_GREENWOOD_PLANK','EQ2_WISP_POLISH'],
 jewelry:['COPPER_INGOT','EQ2_WISP_POLISH'],
 melee:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_STARTER_SOFT_LEATHER'],
 ranged:['EQ2_GREENWOOD_PLANK','EQ2_STARTER_SOFT_LEATHER','EQ2_MOSS_CLOTH'],
 arcane:['EQ2_GREENWOOD_PLANK','EQ2_WISP_POLISH','EQ2_MOSS_CLOTH'],
 shield:['COPPER_INGOT','EQ2_GREENWOOD_PLANK','EQ2_STARTER_SOFT_LEATHER']},
 3:{
 plate:['SUNSTONE_INGOT','EQ2_DUNE_ARMOR_LINING','EQ2_DUNE_RESIN','EQ2_TREATED_DUNEWOOD'],
 leather:['EQ2_SUNSCAR_LEATHER','EQ2_DUNE_CLOTH','EQ2_DUNE_RESIN'],
 cloth:['EQ2_DUNE_CLOTH','EQ2_DUNE_ARMOR_LINING','EQ2_DUNE_RESIN'],
 jewelry:['SUNSTONE_INGOT','EQ2_DUNE_RESIN','EQ2_DUNE_CLOTH'],
 melee:['SUNSTONE_INGOT','EQ2_TREATED_DUNEWOOD','EQ2_SUNSCAR_LEATHER','EQ2_DUNE_RESIN'],
 ranged:['EQ2_TREATED_DUNEWOOD','EQ2_DUNE_BOWSTRING','EQ2_SUNSCAR_LEATHER','EQ2_DUNE_RESIN'],
 arcane:['EQ2_TREATED_DUNEWOOD','EQ2_DUNE_CLOTH','EQ2_DUNE_RESIN'],
 shield:['SUNSTONE_INGOT','EQ2_TREATED_DUNEWOOD','EQ2_DUNE_ARMOR_LINING','EQ2_DUNE_RESIN']},
};
// Owner-directed launch refinement: fixed archetype-specific component bills.
// Reuse existing candidate materials and avoid universal raw dependencies.
// Historical pools remain available for exact before/after demand comparison.
export const LAUNCH_COMPONENT_POOLS={
 2:{
  cloth:['EQ2_THORN_CLOTH','EQ2_IRONWOOD_PLANK','EQ2_WISP_POLISH'],
  arcane:['EQ2_IRONWOOD_PLANK','EQ2_WISP_POLISH','EQ2_THORN_CLOTH'],
 },
 3:{
  plate:['SUNSTONE_INGOT','EQ2_TREATED_DUNEWOOD','EQ2_DUNE_CLOTH','EQ2_SUNSCAR_LEATHER'],
  cloth:['EQ2_DUNE_CLOTH','EQ2_DUNE_BOWSTRING','SUNSCALE'],
  jewelry:['SUNSTONE_INGOT','EQ2_DUNE_RESIN','SUNSCALE'],
  ranged:['EQ2_TREATED_DUNEWOOD','EQ2_DUNE_BOWSTRING','EQ2_SUNSCAR_LEATHER','SUNSCALE'],
  shield:['SUNSTONE_INGOT','EQ2_TREATED_DUNEWOOD','EQ2_SUNSCAR_LEATHER','EQ2_DUNE_CLOTH'],
 },
 4:{
  leather:['EQ2_SUNSCAR_LEATHER','EQ2_MIRAGE_THREAD','EQ2_SHELL_LAMINATE','CHARBARK'],
  cloth:['EQ2_SOULWEAVE_CLOTH','EQ2_MIRAGE_THREAD','EQ2_REED_BINDING','MIRAGE_BLOOM'],
  ranged:['EQ2_TREATED_DUNEWOOD','EQ2_FEATHER_FLETCHING','EQ2_SUNSCAR_LEATHER','EQ2_VENOM_TREATED_GRIP'],
 },
 5:{
  plate:['EQ2_SALT_TEMPERED_PLATE','EQ2_INSULATED_LINING','FROSTIRON_INGOT','EQ2_WHITEPINE_PLANK'],
  leather:['EQ2_RIMEWOLF_LEATHER','EQ2_INSULATED_LINING','EQ2_FROSTFLAX_WEAVE','EQ2_NEEDLEFANG_PELT'],
  cloth:['EQ2_FROSTFLAX_WEAVE','EQ2_INSULATED_LINING','WINTERMINT'],
  jewelry:['FROSTIRON_INGOT','EQ2_WINTER_OIL','EQ2_FROSTSALT'],
  melee:['EQ2_SALT_TEMPERED_PLATE','EQ2_FROSTIRON_FASTENING','EQ2_WHITEPINE_PLANK','EQ2_RIMEWOLF_LEATHER'],
  ranged:['EQ2_WHITEPINE_PLANK','EQ2_RIMEWOLF_LEATHER','EQ2_FROSTFLAX_WEAVE','EQ2_NEEDLEFANG_PELT'],
  arcane:['EQ2_WHITEPINE_PLANK','EQ2_FROSTFLAX_WEAVE','EQ2_WINTER_OIL'],
  shield:['FROSTIRON_INGOT','EQ2_WHITEPINE_PLANK','EQ2_FROSTIRON_FASTENING','EQ2_INSULATED_LINING'],
 },
};

// Explicit set material proposals, not inferred from profession or role.
// T5 browser lacks material metadata; set assignments require owner/art reconciliation.
const t5SetMaterial={
 eq2_t5_oathplate:'steel',eq2_t5_rimewatch:'steel',eq2_t5_rimebrand:'mail',eq2_t5_snowveil:'leather',
 eq2_t5_whitefang:'leather',eq2_t5_farwind:'leather',eq2_t5_nightglass:'cloth',eq2_t5_avalanche:'steel',
 eq2_t5_dawnweave:'cloth',eq2_t5_stormthread:'cloth',eq2_t5_winterroot:'cloth',eq2_t5_echohide:'leather',
 eq2_rare_t5_shardrunner:'leather',eq2_rare_t5_dawnspire:'cloth',eq2_rare_t5_citadel:'steel',eq2_rare_t5_bloodsteel:'mail',
 eq2_combo_t5_frostclasp_aegis:'steel',eq2_combo_t5_stonewinter_frame:'steel',eq2_combo_t5_glacier_talons:'leather',
 eq2_combo_t5_astral_rime:'cloth',eq2_combo_t5_dawnmender_chain:'cloth',eq2_combo_t5_runeforge_link:'mail',
};
function extract(text,name){
 const m=text.match(new RegExp(name+':[^=]+=(\\[[\\s\\S]*?\\])(?: as const)?;'));
 assert(m,'Missing source array '+name);return JSON.parse(m[1]);
}
function archetype(piece){
 if(piece.slot==='ring'||piece.slot==='amulet')return 'jewelry';
 if(piece.slot==='weapon'||piece.slot==='offhand'){
  const cls=piece.classRestriction;
  assert(cls,'Weapon/offhand class missing '+piece.id);
  if(cls==='HEXWEAVER'||cls==='STONECALLER')return 'arcane';
  if(cls==='WAYFINDER')return 'ranged';
  return piece.slot==='offhand'?'shield':'melee';
 }
 const material=piece.material;
 assert(['steel','mail','leather','cloth','jewelry'].includes(material),'Unknown armor material '+piece.id);
 return material==='steel'||material==='mail'?'plate':material;
}
export function crosswalk(inputs,sun,other,legacyEvidence,{historicalPools=false}={}){
 assert(legacyEvidence?.skills&&legacyEvidence?.herbalism,'Missing legacy entry-node evidence');
 const ore=sun.sources.find(s=>s.id==='SUNSTONE_ORE');
 const bloom=sun.sources.find(s=>s.id==='SUNSCALE');
 const oreNode=legacyEvidence.skills.split('\n').find(l=>l.includes("id:'"+ore.source.entryCandidate.legacyNode+"'"));
 assert(oreNode?.includes("itemId:'SUNSTONE_ORE'")&&oreNode.includes('unlockLevel:'+ore.source.entryCandidate.level),'Legacy Sunstone entry node changed');
 const bloomNode=legacyEvidence.herbalism.split('\n').find(l=>l.includes("id:'"+bloom.source.legacyNode+"'"));
 assert(bloomNode?.includes("itemId:'SUNSCALE'")&&bloomNode.includes('unlockLevel:'+bloom.source.level),'Legacy Sunscale entry node changed');
 const baseline=JSON.parse(inputs.recipes);
 assert.equal(baseline.schema,'eq2-t1-t4-48-set-unified-recipe-review-v3');
 const manifest=[...extract(inputs.core,'V2_SERVER_CORE_PIECES'),...extract(inputs.expansion,'V2_SERVER_EXPANSION_PIECES'),...extract(inputs.arms,'V2_SERVER_ARMAMENT_PIECES')];
 const metadata=new Map(manifest.map(x=>[x.id,x]));
 assert.equal(metadata.size,169);
 const grouped=new Map();
 for(const r of baseline.recipes){assert.equal(r.reviewOnly,true);assert.equal(r.craftable,false);assert.equal(r.mayMint,false);const pair=grouped.get(r.pieceId)??[];pair.push(r);grouped.set(r.pieceId,pair);}
 assert.equal(grouped.size,373);
 const raw=new Map(),components=new Map();
 for(const region of [sun,...other.regions]){
  for(const s of region.sources){assert(!raw.has(s.id));raw.set(s.id,s);}
  for(const c of region.components){assert(!components.has(c.id));components.set(c.id,c);}
 }
 const sourceFloor=s=>s.source.enemies?Math.min(...s.source.enemies.map(x=>x.level)):s.source.level??null;
 const entryFloor=s=>s.source.entryCandidate?.level??sourceFloor(s);
 const expand=(id,out,ancestors)=>{
  assert(!ancestors.has(id),'Cycle '+id);
  if(raw.has(id)){out.add(id);return;}
  const c=components.get(id);assert(c,'Unknown pool component '+id);
  for(const key of Object.keys(c.inputs))expand(key,out,new Set([...ancestors,id]));
 };
 const rows=[],ids=new Set();
 const add=(piece,acquisition,wear,recipeIds,materialProvisional=false)=>{
  assert(!ids.has(piece.id),'Duplicate piece '+piece.id);ids.add(piece.id);
  const base={id:piece.id,tier:piece.tier,slot:piece.slot,role:piece.role??null,material:piece.material??null,setId:piece.setId??null,classRestriction:piece.classRestriction??null,acquisition,wearLevelCandidate:wear,professionCandidate:piece.profession??null,craftLevelCandidate:piece.craftLevelCandidate??null,recipeIds,materialProvisional,mayCraft:false,mayDrop:false,mayEquip:false,mayMint:false,mayTrade:false};
  if(acquisition==='dungeon_drop_candidate'){rows.push({...base,archetype:null,componentPool:[],flags:['PRESERVE_DUNGEON_EXCLUSIVITY']});return;}
  const a=archetype(piece),pool=POOLS[piece.tier]?.[a];assert(pool,'Missing pool');
  const ingredients=new Set();for(const id of pool)expand(id,ingredients,new Set());
  const levels=[...ingredients].map(id=>sourceFloor(raw.get(id)));
  const late=[...ingredients].filter(id=>sourceFloor(raw.get(id))!==null&&sourceFloor(raw.get(id))>wear);
  const unresolved=[...ingredients].filter(id=>sourceFloor(raw.get(id))===null);
  const entryPool=(!historicalPools?LAUNCH_COMPONENT_POOLS[piece.tier]?.[a]:undefined)??ENTRY_POOLS[piece.tier]?.[a]??pool;
  const entryIngredients=new Set();for(const id of entryPool)expand(id,entryIngredients,new Set());
  const entryLate=[...entryIngredients].filter(id=>entryFloor(raw.get(id))!==null&&entryFloor(raw.get(id))>wear);
  const entryUnknown=[...entryIngredients].filter(id=>entryFloor(raw.get(id))===null);
  const entrySourceOverrides=[...entryIngredients].filter(id=>raw.get(id).source.entryCandidate&&sourceFloor(raw.get(id))>wear);
  const flags=['COMPONENT_POOL_ONLY_NO_QUANTITIES','SOURCE_AND_PROFESSION_AUTHORITY_UNVERIFIED'];
  if(materialProvisional)flags.push('T5_MATERIAL_ARCHETYPE_REVIEW');
  if(late.length)flags.push('LATE_SOURCE_IN_POOL_NEEDS_ENTRY_ALTERNATIVE');
  if(unresolved.length)flags.push('SOURCE_LEVEL_UNRESOLVED');
  if(entryLate.length||entryUnknown.length)flags.push('ENTRY_POOL_FLOOR_UNRESOLVED');
  if(entrySourceOverrides.length)flags.push('ENTRY_NODE_CONTINUITY_REQUIRES_VERIFICATION');
  if(acquisition==='rare_blueprint_craft_candidate')flags.push('PRESERVE_RARE_BLUEPRINT_AND_AUTHOR_SIGNATURE_COMPONENT');
  rows.push({...base,archetype:a,componentPool:pool,entryComponentPool:entryPool,entryLateSources:entryLate,entryUnresolvedSources:entryUnknown,entrySourceOverrides,underlyingResourceTypes:ingredients.size,latestKnownSourceFloor:Math.max(...levels.filter(n=>n!==null)),lateSources:late,unresolvedSources:unresolved,flags});
 };
 for(const [id,pair] of grouped){
  assert.equal(pair.length,2);assert.equal(new Set(pair.map(x=>x.route)).size,2);
  const r=pair.find(x=>x.route==='foundation');assert(r);
  const old=metadata.get(id);
  assert.equal(Boolean(old),r.group==='existing_169');
  if(old)assert.equal(old.tier,r.tier);
  const piece=old??{id,tier:r.tier,slot:r.slot,role:r.role,material:r.material,setId:r.setId};
  add(piece,'t1_t4_craft_review',r.equipCombatLevelCandidate,pair.map(x=>x.id));
 }
 const t5=extract(inputs.t5,'EQUIPMENT_V2_T5_REVIEW_ITEMS');assert.equal(t5.length,125);
 for(const p of t5){
  assert.equal(p.tier,5);assert.equal(p.dropOnlyCandidate,p.acquisition==='dungeon_drop_candidate');
  assert.equal(p.craftableCandidate,p.acquisition!=='dungeon_drop_candidate');
  const material=p.slot==='weapon'||p.slot==='offhand'||p.slot==='ring'||p.slot==='amulet'?null:t5SetMaterial[p.setId];
  if(p.acquisition!=='dungeon_drop_candidate'&&!['weapon','offhand','ring','amulet'].includes(p.slot))assert(material,'Missing T5 set material review '+p.setId);
  add({...p,material},p.acquisition,p.wearLevelCandidate,[],p.acquisition!=='dungeon_drop_candidate');
 }
 const count=(arr,key)=>Object.fromEntries([...new Set(arr.map(x=>x[key]))].map(k=>[k,arr.filter(x=>x[key]===k).length]));
 const craft=rows.filter(r=>r.acquisition!=='dungeon_drop_candidate');
 assert.equal(rows.length,498);assert.equal(craft.length,469);
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',componentPolicy:historicalPools?'historical_single_recipe':'launch_diversified',counts:{total:rows.length,byTier:count(rows,'tier'),acquisition:count(rows,'acquisition'),archetype:count(craft,'archetype'),latePoolRows:craft.filter(r=>r.lateSources.length).length,unresolvedPoolRows:craft.filter(r=>r.unresolvedSources.length).length,entryFloorBlockedRows:craft.filter(r=>r.entryLateSources.length||r.entryUnresolvedSources.length).length,entryOverrideRows:craft.filter(r=>r.entrySourceOverrides.length).length},rows,limits:'Pools are suggestions, not bills or costs. 373 T1–T4 identities from #1598 include 169 pinned plus 204 expanded; 125 T5 from #2180. No claim these are final distinct launch gear versus other catalogues. Source floors use historical design data; actual profession/region gates, rare source registration, quantities, role balance and T5 scope remain unresolved.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2);assert.equal(files.length,PINS.length,'Pass five pinned files in PINS order');
 const inputs={};
 for(let i=0;i<files.length;i++){const bytes=readFileSync(files[i]);const [key,,,blob]=PINS[i];assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob,'Source changed '+key);inputs[key]=bytes.toString('utf8');}
 const text=p=>readFileSync(path.join(root,p),'utf8');
 const read=p=>JSON.parse(text(p));
 console.log(JSON.stringify(crosswalk(inputs,read('docs/2-0/sunscar-material-family-review-v1.json'),read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json'),{skills:text('apps/mobile/src/content/skills.ts'),herbalism:text('apps/mobile/src/content/herbalism.ts')}),null,2));
}
