// Disabled quantity proposals; never import into gameplay or a recipe registry.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {PINS,crosswalk} from './review-eq2-catalogue-material-crosswalk.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const slotScale={helmet:.8,chest:1,gloves:.55,legs:.85,boots:.65,cape:.65,amulet:.45,ring:.4,weapon:1.15,offhand:.85};
// Quantities correspond to ordered, explicit entry component pools. These
// are initial piece budgets, not calibrated durations or approved prices.
const weights={
 1:{plate:[3,2,2],leather:[3,2,1],cloth:[3,2,1],jewelry:[2,1],melee:[3,2,1],ranged:[3,2,1],arcane:[3,1,1],shield:[3,2,1]},
 2:{plate:[8,3,2],leather:[6,3,2],cloth:[7,4,2],jewelry:[3,2,2],melee:[8,3,2],ranged:[7,3,2],arcane:[7,3,2],shield:[8,4,2]},
 3:{plate:[9,4,2,3],leather:[8,5,3],cloth:[9,4,3],jewelry:[5,3,4],melee:[10,5,4,2],ranged:[8,4,3,2],arcane:[8,5,3],shield:[9,5,3,2]},
 4:{plate:[12,6,6,4],leather:[10,6,4,3],cloth:[8,8,3,4],jewelry:[4,4,3],melee:[13,6,5,4],ranged:[10,5,6,4],arcane:[10,6,4,4],shield:[12,6,5,4]},
 5:{plate:[7,5,5,3,3],leather:[5,6,5,3],cloth:[8,5,4,3,2],jewelry:[5,2,2,2,1],melee:[8,6,5,3,3],ranged:[12,4,5,3,2],arcane:[10,7,4,4,2],shield:[8,6,5,4,3]},
};
const rareSets={
 eq2_rare_t5_shardrunner:'EQ2_RIMEFANG_CLASP',
 eq2_rare_t5_dawnspire:'EQ2_RIMECAP_FOCUS',
 eq2_rare_t5_citadel:'EQ2_INSIGNIA_SETTING',
 eq2_rare_t5_bloodsteel:'EQ2_HORN_INLAY',
};
const round=(n)=>Math.round(n*100)/100;
function model(sun,other){
 const raw=new Map(),components=new Map();
 for(const r of [sun,...other.regions]){
  for(const s of r.sources){assert(!raw.has(s.id));raw.set(s.id,s);}
  for(const c of r.components){assert(!components.has(c.id));components.set(c.id,c);}
 }
 const memo=new Map();
 const depth=(id,ancestors=new Set())=>{
  assert(!ancestors.has(id),'Cycle '+id);
  if(raw.has(id))return 0;if(memo.has(id))return memo.get(id);
  const c=components.get(id);assert(c,'Unknown ingredient '+id);
  const n=1+Math.max(...Object.keys(c.inputs).map(x=>depth(x,new Set([...ancestors,id]))));
  memo.set(id,n);return n;
 };
 const floor=s=>s.source.entryCandidate?.level??(s.source.enemies?Math.min(...s.source.enemies.map(x=>x.level)):s.source.level??null);
 function expand(inputs){
  // Aggregate requirements BEFORE rounding batches, so common intermediate
  // outputs are not charged twice. This is a zero-stock single-bill estimate.
  const pending=new Map(Object.entries(inputs)),batches={},surplus={};
  while([...pending.keys()].some(id=>!raw.has(id))){
   const id=[...pending.keys()].filter(k=>!raw.has(k)).sort((a,b)=>depth(b)-depth(a)||a.localeCompare(b))[0];
   const q=pending.get(id),c=components.get(id);assert(c);
   const count=Math.ceil(q/c.output);batches[id]=count;
   if(count*c.output>q)surplus[id]=count*c.output-q;
   pending.delete(id);
   for(const [key,n] of Object.entries(c.inputs))pending.set(key,(pending.get(key)??0)+n*count);
  }
  return {raw:Object.fromEntries(pending),batches,surplus};
 }
 return {raw,components,expand,floor};
}
export function generateIndividualRecipes(walk,baseline,sun,other){
 assert.equal(walk.status,'REVIEW_ONLY_NOT_AUTHORIZED');
 const {raw,components,expand,floor}=model(sun,other);
 const original=new Map(baseline.recipes.map(r=>[r.id,r]));
 const result=[],keys=new Set();
 for(const row of walk.rows){
  assert(!row.mayCraft&&!row.mayMint&&!row.mayDrop&&!row.mayEquip&&!row.mayTrade);
  if(row.acquisition==='dungeon_drop_candidate')continue;
  const pool=row.entryComponentPool,w=weights[row.tier][row.archetype];
  assert.equal(pool.length,w.length,'Component weights changed '+row.id);
  assert(slotScale[row.slot]);
  const rare=row.acquisition==='rare_blueprint_craft_candidate';
  const base=Object.fromEntries(pool.map((id,i)=>[id,Math.max(1,Math.round(w[i]*slotScale[row.slot]))]));
  // Blueprint gate remains intact; author one distinct functional rare
  // component. Do not silently classify any T1–T4 sets as unique.
  if(rare){const sig=rareSets[row.setId];assert(sig,'Missing signature '+row.setId);base[sig]=1;}
  // Small inscription requirement for selected advanced ordinary archetypes,
  // never at a starter/entry tier. This is a separate material, not more bulk.
  if(row.tier===4&&(['arcane','jewelry'].includes(row.archetype)||row.slot==='chest'&&row.archetype==='plate'))base.ASTRAL_SCRIPT=1;
  const routes=row.recipeIds.length?row.recipeIds.map(id=>{const r=original.get(id);assert(r&&r.pieceId===row.id);return {id,route:r.route,original:r};}):[{id:row.id+'_FOUNDATION_REVIEW',route:'foundation',original:null}];
  for(const route of routes){
   const inputs={...base};
   // Alternative reallocates ordinary components, never changes signature
   // trophies, class restrictions, XP, gold or assembly duration.
   if(route.route==='alternate'&&pool.length>=2){
    const first=pool[0],second=pool[1];
    if(inputs[first]>1){inputs[first]=Math.max(1,inputs[first]-Math.max(1,Math.round(inputs[first]*.15)));inputs[second]+=Math.max(1,Math.round(inputs[second]*.20));}
    else if(inputs[second]>1){inputs[second]--;inputs[first]++;}
   }
   assert(!keys.has(route.id));keys.add(route.id);
   for(const n of Object.values(inputs))assert(Number.isSafeInteger(n)&&n>0);
   const e=expand(inputs),ids=Object.keys(e.raw),rareIds=ids.filter(id=>raw.get(id).scarcity==='rare');
   const unknown=ids.filter(id=>floor(raw.get(id))===null),late=ids.filter(id=>floor(raw.get(id))!==null&&floor(raw.get(id))>row.wearLevelCandidate);
   assert.equal(late.length,0,'Late source '+row.id+' '+late.join(','));
   assert.equal(unknown.length,0,'Unknown floor '+row.id);
   assert(!ids.some(id=>raw.get(id).source.kind==='boss_exclusive_candidate'));
   if(row.tier===1||row.tier===3||row.tier===5&&!rare)assert.equal(rareIds.length,0);
   if(rare)assert.equal(rareIds.length,1,'One rare signature per blueprint piece');
   const old=route.original;
   result.push({id:route.id,pieceId:row.id,tier:row.tier,slot:row.slot,archetype:row.archetype,setId:row.setId,route:route.route,acquisition:row.acquisition,blueprintRequired:rare,inputs,raw:e.raw,batches:e.batches,surplus:e.surplus,rareIds,sourceFloor:Math.max(...ids.map(id=>floor(raw.get(id)))),wearLevelCandidate:row.wearLevelCandidate,profession:old?.profession??row.professionCandidate??null,professionLevel:old?.professionLevel??row.craftLevelCandidate??null,gold:old?.gold??null,xp:old?.xp??null,seconds:old?.seconds??null,reviewOnly:true,craftable:false,mayMint:false,mayDrop:false,mayEquip:false,mayTrade:false});
  }
 }
 assert.equal(result.length,842);
 const byPiece=new Map();
 for(const r of result){const a=byPiece.get(r.pieceId)??[];a.push(r);byPiece.set(r.pieceId,a);}
 assert.equal(byPiece.size,469);
 for(const rows of byPiece.values())if(rows.length===2){
  const signature=r=>JSON.stringify(r.rareIds.sort().map(id=>[id,r.raw[id]]));
  assert.equal(signature(rows[0]),signature(rows[1]),'Alternate rare parity');
  if(JSON.stringify(rows[0].inputs)===JSON.stringify(rows[1].inputs)){
   for(const r of rows)r.routeReview='DUPLICATE_AFTER_ROUNDING_CONSOLIDATE_OR_REDESIGN';
  }
 }
 const tiers=[1,2,3,4,5].map(tier=>{
  const rows=result.filter(r=>r.tier===tier),types=rows.map(r=>Object.keys(r.raw).length);
  return {tier,routes:rows.length,pieces:new Set(rows.map(r=>r.pieceId)).size,meanRawTypes:round(types.reduce((a,b)=>a+b,0)/types.length),minRawTypes:Math.min(...types),maxRawTypes:Math.max(...types),rareRoutes:rows.filter(r=>r.rareIds.length).length,identicalAlternates:[...byPiece.values()].filter(rs=>rs.length===2&&rs[0].tier===tier&&JSON.stringify(rs[0].inputs)===JSON.stringify(rs[1].inputs)).length};
 });
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',pieces:byPiece.size,routes:result.length,preservedDungeonDrops:walk.rows.filter(r=>r.acquisition==='dungeon_drop_candidate').length,tiers,recipes:result,limits:'Initial slot-scaled quantities, not balanced effort. No source registration, drop rates, profession or cross-profession feasibility, rare blueprint drop chance, T5 Gold/XP/time or unique premium validated. Identical alternate routes must be reviewed, not presented as meaningful choices. Raw batch totals assume zero stock and one recipe; set-wide batching differs. T1-T4 original Gold/XP/time retained; T5 unresolved.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2);assert.equal(files.length,PINS.length);
 const input={};
 for(let i=0;i<files.length;i++){const bytes=readFileSync(files[i]);const [key,,,blob]=PINS[i];assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob);input[key]=bytes.toString('utf8');}
 const text=p=>readFileSync(path.join(root,p),'utf8'),read=p=>JSON.parse(text(p));
 const sun=read('docs/2-0/sunscar-material-family-review-v1.json'),other=read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json');
 const walk=crosswalk(input,sun,other,{skills:text('apps/mobile/src/content/skills.ts'),herbalism:text('apps/mobile/src/content/herbalism.ts')});
 console.log(JSON.stringify(generateIndividualRecipes(walk,JSON.parse(input.recipes),sun,other),null,2));
}
