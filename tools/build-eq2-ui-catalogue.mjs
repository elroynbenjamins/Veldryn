/** Deterministic private UI projection; never an item, recipe or loot registry. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {PINS,crosswalk} from './review-eq2-catalogue-material-crosswalk.mjs';
import {generateIndividualRecipes} from './review-eq2-individual-recipes.mjs';
export const EXTRA_PINS=[
 ['expanded','6416159f7fdd7c759496a10f5fca8eaedb89f4ab','docs/equipment-2-0/eq2-expanded-48-set-member-authoring-v1.json','561ee4af93935b6f9dac3b5a0243dbea678e4d6a'],
 ['rareInherited','087be0d98978c7fdf4889f9a1c4f74c13cafb233','docs/equipment-2-0/t5-rare-set-catalogue-review-v1.json','d918a45319405903e9f9e74d2c0809dbaebf8a8f'],
 ['rareExpansion','087be0d98978c7fdf4889f9a1c4f74c13cafb233','docs/equipment-2-0/t5-catalogue-expansion-review-v4.json','38defcd1b31b348e0a27d38b83b5421f1b4e5e52'],
 ['sun','1da2b1d39629efc389bef84301a9f498967f543d','docs/2-0/sunscar-material-family-review-v1.json','7e68f98b8dd2488a724168ebc89701e2c264d66a'],
 ['other','1da2b1d39629efc389bef84301a9f498967f543d','docs/2-0/asterfall-frostmarch-material-family-review-v1.json','f10622e84ed48980abf3b0b31b12dc09667bcba5'],
 ['sets','661d0a7f916dd97b0d686988017037bccd48407e','apps/mobile/src/content/equipment-v2-catalog.ts','b3f631b9d1918a913ea62ca9abadc3be355f4dcc'],
];
const array=(s,name)=>{const m=s.match(new RegExp(name+':[^=]+=(\\[[\\s\\S]*?\\])(?: as const)?;'));assert(m,name);return JSON.parse(m[1]);};
const title=id=>id.split('_').filter(Boolean).map(s=>s[0].toUpperCase()+s.slice(1).toLowerCase()).join(' ');
const sorted=(a,b)=>a<b?-1:a>b?1:0;
export function projectCatalogue(input,legacyEvidence){
 const sun=JSON.parse(input.sun),other=JSON.parse(input.other);
 const walk=crosswalk(input,sun,other,legacyEvidence);
 const design=generateIndividualRecipes(walk,JSON.parse(input.recipes),sun,other);
 const historical=[...array(input.core,'V2_SERVER_CORE_PIECES'),...array(input.expansion,'V2_SERVER_EXPANSION_PIECES'),...array(input.arms,'V2_SERVER_ARMAMENT_PIECES')];
 const expanded=JSON.parse(input.expanded).members;
 const t5=array(input.t5,'EQUIPMENT_V2_T5_REVIEW_ITEMS');
 const pieces=new Map([...historical,...expanded,...t5].map(x=>[x.id,x]));
 assert.equal(pieces.size,498);
 const oldSets=new Map(array(input.sets,'EQUIPMENT_V2_SETS').map(s=>[s.id,s.name]));
 const bp=new Map();
 for(const set of [...JSON.parse(input.rareInherited).sets,...JSON.parse(input.rareExpansion).proposedRareSets]){
  for(const m of set.members){const id=m.id??m.itemId;assert(!bp.has(id));bp.set(id,{setId:set.setId,id:set.masterBlueprintId});}
 }
 assert.equal(bp.size,20);
 const recipes=new Map(design.recipes.map(r=>[r.pieceId,r]));
 assert.equal(recipes.size,469);
 // Historical pinned inputs remain intact. The launch scope excludes the 75 retired armor singles.
 const retained=walk.rows.filter(w=>!/^EQ2_(EXP_|SOLO_|ALT_(?!WEAPON))/.test(w.id));
 assert.equal(retained.length,423);
 assert.equal(retained.filter(w=>recipes.has(w.id)).length,394);
 const rows=retained.map(w=>{
  const p=pieces.get(w.id),r=recipes.get(w.id),blueprint=bp.get(w.id);
  assert(p&&p.tier===w.tier&&p.slot===w.slot&&p.role===w.role);
  assert.equal(!!r,w.acquisition!=='dungeon_drop_candidate');
  assert.equal(!!blueprint,!!r?.blueprintRequired);
  if(blueprint)assert.equal(blueprint.setId,w.setId);
  const name=p.name??p.nameProposal;assert(typeof name==='string'&&name.length);
  const setName=w.setId?(p.setName??oldSets.get(w.setId)??(p.regionTheme&&p.familyId?p.regionTheme+' '+title(p.familyId):title(w.setId.replace(/^eq2_/i,'')))):null;
  // Exact candidate bill. No alternate, no inferred combat level crafting gate.
  const recipe=r?[r.id,r.profession,r.professionLevel,r.gold,r.xp,r.seconds,blueprint?.id??null,Object.entries(r.inputs).sort(([a],[b])=>sorted(a,b))]:null;
  return [w.id,name,w.tier,w.slot,w.role,w.classRestriction,w.setId,setName,w.acquisition,w.wearLevelCandidate,recipe];
 }).sort((a,b)=>a[2]-b[2]||sorted(a[0],b[0]));
 const materials=[];
 for(const region of [sun,...other.regions]){
  const area=region.region??'Sunscar';
  for(const s of region.sources){
   const q=s.source;
   const source=q.kind.replaceAll('_',' '),locations=[q.node,q.location,q.enemy,...(q.enemies??[]).map(e=>e.id??e.enemy??e.name)].filter(v=>typeof v==='string');
   materials.push([s.id,s.name,area,s.tier,source,locations,q.entryCandidate?.level??q.level??null,null,null]);
  }
  for(const c of region.components)materials.push([c.id,c.name,area,c.tier,c.skill.replaceAll('_',' '),[],null,c.output,Object.entries(c.inputs).sort(([a],[b])=>sorted(a,b))]);
 }
 const map=new Map(materials.map(m=>[m[0],m]));assert.equal(map.size,materials.length);
 for(const row of rows)for(const [id,q] of row[10]?.[7]??[])assert(map.has(id)&&Number.isSafeInteger(q)&&q>0);
 const required=new Set();
 function visit(id,stack=[]){assert(!stack.includes(id),'cycle '+id);if(required.has(id))return;const m=map.get(id);assert(m,id);for(const [child] of m[8]??[])visit(child,[...stack,id]);required.add(id);}
 for(const row of rows)for(const [id] of row[10]?.[7]??[])visit(id);
 return {rows,materials:materials.filter(m=>required.has(m[0])).sort((a,b)=>sorted(a[0],b[0]))};
}
export function renderCatalogue(data){
 return '/** GENERATED by tools/build-eq2-ui-catalogue.mjs. Private review only; never authorizes gameplay. */\nimport type {LaunchPieceTupleV2,LaunchMaterialTupleV2} from \'./equipment-v2-launch-preview-types\';\nexport const LAUNCH_PIECES_V2:readonly LaunchPieceTupleV2[]= [\n'+data.rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\nexport const LAUNCH_MATERIALS_V2:readonly LaunchMaterialTupleV2[]= [\n'+data.materials.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [dir,out]=process.argv.slice(2);assert(dir&&out,'Pass pinned source directory and output TS path');
 const input={};
 for(const [key,,,blob] of [...PINS,...EXTRA_PINS]){const bytes=readFileSync(dir+'/'+key);assert.equal(createHash('sha1').update('blob '+bytes.length+String.fromCharCode(0)).update(bytes).digest('hex'),blob,key);input[key]=bytes.toString('utf8');}
 const evidence={skills:readFileSync('apps/mobile/src/content/skills.ts','utf8'),herbalism:readFileSync('apps/mobile/src/content/herbalism.ts','utf8')};
 writeFileSync(out,renderCatalogue(projectCatalogue(input,evidence)));
}
