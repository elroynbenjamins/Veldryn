import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(prof,l,e,a,b,v,p){
 const errors=[],check=(x,m)=>{if(!x)errors.push(m);};const unique=(xs,k)=>new Set(xs.map(x=>x[k])).size===xs.length;
 const base=new Map([...e.sources.map(x=>[x.materialId,x.skill]),...e.componentRecipes.map(x=>[x.outputId,x.profession])]),raw=new Map(prof.resources.map(x=>[x.id,x])),outputs=new Map(prof.outputs.map(x=>[x.id,x]));
 check(!prof.policy.releaseActivation&&!l.policy.releaseActivation&&prof.policy.noMandatoryCombatMaterials&&prof.policy.oneRecipePerOutput&&prof.policy.noNoncombatSpeedMeal&&prof.policy.foodBuffMaxStoredDurationHours===24,'release/profession policy');
 check(prof.resources.length===14&&prof.outputs.length===15&&unique(prof.resources,'id')&&unique(prof.outputs,'id')&&unique(prof.outputs.map(x=>x.recipe),'id'),'profession counts');
 const used=new Set();
 function trace(id,seen=new Set()){
  if(seen.has(id))throw Error('cycle '+id);
  if(raw.has(id)){used.add(id);return raw.get(id).kind==='rare_gathering';}
  if(base.has(id)){if(base.get(id)==='combat')throw Error('combat material '+id);return false;}
  const x=outputs.get(id);if(!x)throw Error('unknown '+id);
  const next=new Set([...seen,id]);return x.recipe.inputs.map(i=>trace(i.materialId,next)).some(Boolean);
 }
 for(const x of prof.resources)check(!base.has(x.id)&&x.registered===false&&x.skillLevel===null&&x.dropProbability===null&&['mining','woodcutting','fishing','herbalism'].includes(x.skill),'resource '+x.id);
 for(const x of prof.outputs){const q=x.recipe;check(!base.has(x.id)&&!raw.has(x.id)&&x.registered===false&&q.registered===false&&x.effect===null&&q.skillLevel===null&&q.combatLevelRequired===null&&q.inputs.length===3&&unique(q.inputs,'materialId')&&[q.gold,q.xp,q.seconds,q.outputQuantity,...q.inputs.map(i=>i.quantity)].every(n=>Number.isSafeInteger(n)&&n>0),'recipe '+x.id);try{const rare=trace(x.id);check(rare===x.kind.startsWith('rare_'),'optional rare '+x.id);}catch(e){errors.push(String(e));}}
 check(used.size===14,'all resources useful');
 const catalogue=new Map([...b.items,...v.items].map(x=>[x.id,x])),inn=new Map(p.innateOverrides.map(x=>[x.id,x])),sets=new Map(p.setEffectOverrides.map(x=>[x.id,x]));
 const alias=x=>Object.hasOwn({elemental_ward_pp:'ward_pp',healing_power_pct:null,haste_pct:null,penetration_pct:null},x)?{elemental_ward_pp:'ward_pp',healing_power_pct:null,haste_pct:null,penetration_pct:null}[x]:x;
 check(l.rows.length===9&&unique(l.rows,'classId')&&l.policy.twoHandedOffhandExcluded&&l.policy.rollCountRarityAndPoolEligibilityUnverified,'loadout coverage');
 for(const x of l.rows){const ch=a.channels.find(q=>q.id===x.channel);check(ch&&ch.unit===x.unit&&unique(x.selected,'slot')&&(!x.twoHanded||!x.selected.some(y=>y.slot==='offhand')),'loadout slots '+x.classId);
 const counts=new Map();
 for(const y of x.selected){const item=catalogue.get(y.itemId),i=inn.get(y.itemId);check(item&&item.slot===y.slot&&(item.role===x.role||item.role==='all')&&(!item.classRestriction||item.classRestriction===x.classId)&&y.setId===(item.setId??null),'selection '+y.itemId);
 check(y.affixBps===(ch?.slots.includes(y.slot)?ch.ranges[5].maxBps:0)&&y.innateBps===(i&&alias(i.stat)===x.channel&&i.unit===x.unit?i.proposedBps:0),'value '+y.itemId);if(y.setId)counts.set(y.setId,(counts.get(y.setId)??0)+1);}
 const effects=[];for(const [id,n] of counts)for(const t of sets.get(id)?.thresholds??[])if(n>=t.pieces&&alias(t.stat)===x.channel&&t.unit===x.unit)effects.push({id,pieces:t.pieces,bps:t.proposedBps,kind:t.kind});
 check(JSON.stringify(effects)===JSON.stringify(x.activeSetEffects),'set effects '+x.classId);
 const ordinary=x.selected.reduce((n,y)=>n+y.affixBps,0),innate=x.selected.reduce((n,y)=>n+y.innateBps,0),stat=effects.filter(t=>t.kind==='static_review').reduce((n,t)=>n+t.bps,0),cond=effects.filter(t=>t.kind==='conditional_review').reduce((n,t)=>n+t.bps,0);
 check(ordinary===x.ordinaryMaxBps&&innate===x.innateBps&&stat===x.staticSetBps&&cond===x.conditionalPeakBps&&x.staticTotalBps===ordinary+innate+stat&&x.peakTotalBps===ordinary+innate+stat+cond,'arithmetic '+x.classId);
 }
 return errors;
}
const load=p=>JSON.parse(readFileSync(new URL('../docs/equipment-2-0/'+p,import.meta.url),'utf8'));
assert.deepEqual(audit(...["t6-ashlands-profession-expansion-review-v1.json","t6-ashlands-specialization-loadout-review-v1.json","t6-ashlands-economy-review-v1.json","t6-ordinary-affix-tier-review-v1.json","t6-catalogue-foundation-review-v1.json","t6-ashlands-specialized-variants-review-v1.json","t6-ashlands-percentage-progression-review-v1.json"].map(load)),[]);
console.log('PASS Ashlands profession expansion and specialization loadout review');
