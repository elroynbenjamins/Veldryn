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
// Initial launch-specific component quantities; retain historic weights for
// the exact baseline comparison. Final acquisition-time balance is separate.
const launchWeightsT5={
 plate:[7,5,5,3],leather:[5,6,5,3],cloth:[11,8,3],jewelry:[5,4,2],
 melee:[8,6,5,3],ranged:[12,4,5,3],arcane:[10,7,6],shield:[8,6,5,4],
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
  const pool=row.entryComponentPool,w=row.tier===5&&walk.componentPolicy==='launch_diversified'?launchWeightsT5[row.archetype]:weights[row.tier][row.archetype];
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
  // Keep the existing foundation ID and economy fields; historical alternate
  // bills remain evidence only, not a second launch recipe.
  const prior=row.recipeIds.map(id=>{const r=original.get(id);assert(r&&r.pieceId===row.id);return r;});
  const foundation=prior.filter(r=>r.route==='foundation');
  assert.equal(foundation.length,row.recipeIds.length?1:0,'Missing canonical recipe '+row.id);
  const routes=[{id:foundation[0]?.id??row.id+'_FOUNDATION_REVIEW',route:'foundation',original:foundation[0]??null}];
  for(const route of routes){
   const inputs={...base};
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
 assert.equal(result.length,469);
 // Deterministic T5 assembly budget, based on the actual T4 foundation
 // slot medians, not on raw-unit counts across unlike material families.
 // Rare pieces already have a signature and blueprint acquisition cost.
 // Do not add a second premium or alternative recipe.
 const median=values=>{const a=[...values].sort((a,b)=>a-b);assert(a.length);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
 const t4=result.filter(r=>r.tier===4);
 const slotEconomics=Object.fromEntries(Object.keys(slotScale).map(slot=>{
  const peers=t4.filter(r=>r.slot===slot);
  assert(peers.length>0&&peers.every(r=>['gold','xp','seconds'].every(k=>Number.isSafeInteger(r[k])&&r[k]>0)));
  const base={gold:median(peers.map(r=>r.gold)),xp:median(peers.map(r=>r.xp)),seconds:median(peers.map(r=>r.seconds))};
  return [slot,{peers:peers.length,base,gold:Math.max(100,Math.round(base.gold*1.15/100)*100),xp:Math.round(base.xp*1.20),seconds:Math.round(base.seconds*1.20)}];
 }));
 for(const r of result.filter(r=>r.tier===5)){
  const e=slotEconomics[r.slot];assert(e);
  assert(['smithing','tailoring'].includes(r.profession)&&Number.isSafeInteger(r.professionLevel)&&r.professionLevel>0);
  assert(r.gold===null&&r.xp===null&&r.seconds===null);
  Object.assign(r,{gold:e.gold,xp:e.xp,seconds:e.seconds,economicsPolicy:'eq2-t5-slot-median-v1'});
 }
 assert.equal(result.filter(r=>r.tier===5).length,96);
 assert.equal(result.filter(r=>r.tier===5&&r.blueprintRequired).length,20);
 assert(result.every(r=>['gold','xp','seconds','professionLevel'].every(k=>Number.isSafeInteger(r[k])&&r[k]>0)&&['smithing','tailoring'].includes(r.profession)));
 const byPiece=new Map();
 for(const r of result){const a=byPiece.get(r.pieceId)??[];a.push(r);byPiece.set(r.pieceId,a);}
 assert.equal(byPiece.size,469);
 for(const rows of byPiece.values())assert.equal(rows.length,1,'One canonical recipe per item');
 const tiers=[1,2,3,4,5].map(tier=>{
  const rows=result.filter(r=>r.tier===tier),types=rows.map(r=>Object.keys(r.raw).length);
  return {tier,routes:rows.length,pieces:new Set(rows.map(r=>r.pieceId)).size,meanRawTypes:round(types.reduce((a,b)=>a+b,0)/types.length),minRawTypes:Math.min(...types),maxRawTypes:Math.max(...types),rareRoutes:rows.filter(r=>r.rareIds.length).length};
 });
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',pieces:byPiece.size,routes:result.length,recipePolicy:'one_per_item',retiredHistoricalAlternateRoutes:373,preservedDungeonDrops:walk.rows.filter(r=>r.acquisition==='dungeon_drop_candidate').length,tiers,t5Economics:{policy:'eq2-t5-slot-median-v1',goldMultiplier:1.15,xpMultiplier:1.20,durationMultiplier:1.20,slots:slotEconomics,releaseEnabled:false},recipes:result,limits:'Initial slot-scaled quantities, not balanced effort. No source registration, drop rates, profession or cross-profession feasibility, rare blueprint drop chance or end-to-end acquisition balance validated. T5 assembly economics are modeled against T4 slot medians. One canonical foundation route per craftable identity; historical alternatives excluded. Raw batch totals assume zero stock and one recipe; set-wide batching differs. T1-T4 original Gold/XP/time retained; T5 has one proposed slot-based assembly budget.'};
}
/** Compare recursively expanded raw demand, not just displayed components.
 * Quantities are per-design zero-stock estimates, never player demand forecasts.
 */
export function compareComponentDiversity(before,after){
 assert.equal(before.recipes.length,469);assert.equal(after.recipes.length,469);
 const oldById=new Map(before.recipes.map(r=>[r.id,r]));
 const unique=rows=>new Set(rows.flatMap(r=>Object.keys(r.raw))).size;
 const summarize=rows=>{
  const incidence={},quantity={};
  for(const r of rows)for(const [id,n] of Object.entries(r.raw)){
   incidence[id]=(incidence[id]??0)+1;quantity[id]=(quantity[id]??0)+n;
  }
  const ranked=Object.entries(incidence).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const total=Object.values(quantity).reduce((a,b)=>a+b,0);
  return {recipes:rows.length,distinctRawIdentities:unique(rows),
   distinctDirectInputs:new Set(rows.flatMap(r=>Object.keys(r.inputs))).size,
   universalRawIdentities:ranked.filter(([,n])=>n===rows.length).map(([id])=>id),
   meanRawTypes:round(rows.reduce((n,r)=>n+Object.keys(r.raw).length,0)/rows.length),
   highestIncidencePct:round(100*ranked[0][1]/rows.length),
   rawUnitSum:total,
   incidence:ranked.map(([id,n])=>({id,recipes:n,pct:round(100*n/rows.length),units:quantity[id]}))};
 };
 for(const r of after.recipes){
  const old=oldById.get(r.id);assert(old,'recipe identity changed '+r.id);
  for(const key of ['pieceId','tier','slot','profession','professionLevel','gold','xp','seconds','blueprintRequired','wearLevelCandidate'])
   assert.deepEqual(r[key],old[key],'Changed identity, economy, or gate '+r.id+' '+key);
  assert.deepEqual([...r.rareIds].sort(),[...old.rareIds].sort(),'Rare signature changed '+r.id);
 }
 const tiers=[1,2,3,4,5].map(tier=>{
  const prior=summarize(before.recipes.filter(r=>r.tier===tier)),next=summarize(after.recipes.filter(r=>r.tier===tier));
  return {tier,before:prior,after:next,rawUnitDeltaPct:round((next.rawUnitSum/prior.rawUnitSum-1)*100)};
 });
 for(const tier of [1])assert.deepEqual(tiers[tier-1].before,tiers[tier-1].after,'Starter economy must remain unchanged');
 for(const tier of [4,5]){
  const t=tiers[tier-1];
  assert(t.after.universalRawIdentities.length<t.before.universalRawIdentities.length,'Universal dependency not reduced T'+tier);
 }
 assert.equal(tiers[4].after.universalRawIdentities.length,0,'No universal raw bottleneck in T5');
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',tiers,limits:'Incidence includes recursive components and batch rounding. Unit sums are not equivalent acquisition time. All new quantities require throughput and registration validation.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2);assert.equal(files.length,PINS.length);
 const input={};
 for(let i=0;i<files.length;i++){const bytes=readFileSync(files[i]);const [key,,,blob]=PINS[i];assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob);input[key]=bytes.toString('utf8');}
 const text=p=>readFileSync(path.join(root,p),'utf8'),read=p=>JSON.parse(text(p));
 const sun=read('docs/2-0/sunscar-material-family-review-v1.json'),other=read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json');
 const evidence={skills:text('apps/mobile/src/content/skills.ts'),herbalism:text('apps/mobile/src/content/herbalism.ts')};
 const walk=crosswalk(input,sun,other,evidence),baseline=JSON.parse(input.recipes);
 const after=generateIndividualRecipes(walk,baseline,sun,other);
 const historicalOther=structuredClone(other);
 const historicalWeave=historicalOther.regions.find(r=>r.region==='Frostmarch').components.find(c=>c.id==='EQ2_FROSTFLAX_WEAVE');
 historicalWeave.inputs={EQ2_FROSTFLAX:3,EQ2_FROSTCLOTH:1};
 const historicalSun=structuredClone(sun);
 historicalSun.components.find(c=>c.id==='EQ2_GLASSBOUND_ALLOY_BAR').inputs={SUNSTONE_INGOT:2,EQ2_GLASSBOUND_DUST:1,AMBERGLASS:1};
 const before=generateIndividualRecipes(crosswalk(input,historicalSun,historicalOther,evidence,{historicalPools:true}),baseline,historicalSun,historicalOther);
 console.log(JSON.stringify({...after,diversity:compareComponentDiversity(before,after)},null,2));
}
