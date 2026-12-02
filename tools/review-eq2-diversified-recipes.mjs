// Hidden review, not runtime crafting or source authorization.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {SOURCE_BLOB,projectRecipe,expandKnownProcessing} from './review-eq2-slower-pacing.mjs';

// Replace only proposed, unregistered processes. Canonical recipes are references.
export const PROCESS_CANDIDATES=Object.freeze({
 EQ2_WOLF_LEATHER:{WOLF_PELT:2,THORN_SAP:1},
 EQ2_TREATED_DUNEWOOD:{DUNEWOOD:3,SUNSCALE:1},
 EQ2_SUNSCAR_LEATHER:{EQ2_SUNSCAR_HIDE:2,SUNSCALE:1},
 EQ2_DUNE_CLOTH:{EQ2_DUNE_FIBRE:3,SUNSCALE:1},
 EQ2_GLASSBOUND_ALLOY_BAR:{SUNSTONE_INGOT:1,AMBERGLASS:1,EQ2_GLASSBOUND_DUST:1,SUNSCALE:1},
 EQ2_REINFORCED_DUNEWOOD:{DUNEWOOD:3,SUNSCALE:1,EQ2_GLASSBOUND_DUST:1},
 EQ2_HARDENED_SUNSCAR_LEATHER:{EQ2_SUNSCAR_HIDE:2,SUNSCALE:1,EQ2_GLASSBOUND_DUST:1,EQ2_SOUL_FIBRE:1},
 EQ2_SOULWEAVE_CLOTH:{EQ2_SOUL_FIBRE:3,SUNSCALE:1,DUNEWOOD:1},
});
export const DESIGN=Object.freeze({
 ordinary:{maxEnemyEffortShare:.30,preferredEnemyEffortShare:.25,rareDropTypes:[0,1,1,2,3],premium:1},
 unique:{maxEnemyEffortShare:.40,preferredEnemyEffortShare:.30,totalEffortPremium:[1.25,1.50],rareUnits:'small, individually authored; no automatic multiplication'},
});
export const TIER_TARGETS=Object.freeze({
 1:{raw:[3,4],components:[1,2],enemyFamilies:[1,1]},
 2:{raw:[4,6],components:[2,3],enemyFamilies:[1,2]},
 3:{raw:[5,8],components:[3,4],enemyFamilies:[2,3]},
 4:{raw:[7,10],components:[4,5],enemyFamilies:[2,4]},
 5:{raw:[8,12],components:[4,6],enemyFamilies:[3,4]},
});
// Existing single-output binder routes from apps/mobile/src/content/alchemy.ts.
// Reference only; alternate paths, pre-unlock access and source receipts still need validation.
const binders=[
 {output:'VERDANT_BINDING_RESIN',quantity:1,inputs:{DEWLEAF:5,MOSS_FIBER:12,WISP_DUST:3,ASTERFALL_BOTANICAL_ESSENCE:1}},
 {output:'IRONWOOD_BINDING_RESIN',quantity:1,inputs:{IRONWOOD_LOG:6,THORN_SAP:6,IRONWOOD_FANG:2}},
 {output:'SUNSCAR_DUNE_BINDER',quantity:1,inputs:{DUNEWOOD:4,SUNSCALE:2,SUNSTONE_ORE:3}},
 {output:'GLASSBOUND_BINDER',quantity:1,inputs:{SUNSTONE_ORE:4,ASTRAL_SCRIPT:1,GLASSBOUND_CORE:1}},
];
// Hypothetical units per hour for conservative single-source screening;
// not class measurements or live loot. Co-drops are not treated as independent elapsed time.
// Sources with a shared family are aggregated; unverified sourcing stays visible.
const sources={
 COPPER_ORE:['mining',60],GREENWOOD_LOG:['woodcutting',60],BOAR_HIDE:['boar',78],EQ2_BOAR_TUSK:['boar',24],
 MOSS_FIBER:['herbalism/fibre',60],EQ2_RIVERSTONE:['fishing',30],DEWLEAF:['herbalism/fibre',60],WISP_DUST:['wisp',24],ASTERFALL_BOTANICAL_ESSENCE:['herbalism/fibre',20],
 ASTER_IRON_ORE:['mining',60],IRONWOOD_LOG:['woodcutting',60],WOLF_PELT:['wolf',78],IRONWOOD_FANG:['wolf',24],EQ2_TROLL_SINEW:['troll',4.8],EQ2_THORN_FIBRE:['herbalism/fibre',60],EQ2_THORNSTONE:['mining',30],THORN_SAP:['herbalism/fibre',40],
 DUNEWOOD:['woodcutting',60],SUNSTONE_ORE:['mining',60],EQ2_SUNSCAR_HIDE:['hide fauna',78],EQ2_DUNE_FIBRE:['herbalism/fibre',60],SUNSCALE:['herbalism/fibre',60],EQ2_SUNSCAR_SCALE:['scorpion',21],EQ2_MIRAGEFANG_CORE:['mirage',4.8],AMBERGLASS:['mining',30],
 EQ2_GLASSBOUND_DUST:['mining',60],EQ2_SOUL_FIBRE:['herbalism/fibre',60],EQ2_GLASSBOUND_PLATE:['construct',21],EQ2_GLASSHEART_FRAGMENT:['construct',4],EQ2_GLASSBOUND_SHARD:['mining',30],ASTRAL_SCRIPT:['observatory',12],GLASSBOUND_CORE:['construct',20],
};
const nonEnemy=new Set(['mining','woodcutting','herbalism/fibre','fishing']);
const round=n=>Math.round(n*100)/100;
function screening(raw){
 const groups={};const individual=[];const unknown=[];
 for(const [id,q] of Object.entries(raw)){
  const s=sources[id];if(!s){unknown.push(id);continue;}
  groups[s[0]]=(groups[s[0]]??0)+q/s[1];individual.push([id,q/s[1]]);
 }
 const total=Object.values(groups).reduce((a,b)=>a+b,0);
 const largestMaterial=individual.sort((a,b)=>b[1]-a[1])[0];
 const largest=Object.entries(groups).sort((a,b)=>b[1]-a[1])[0];
 const enemy=Object.entries(groups).filter(([id])=>!nonEnemy.has(id)).sort((a,b)=>b[1]-a[1]);
 return {unknown,totalProxyHours:round(total),enemyFamilies:enemy.length,dominantEnemy:enemy[0]?.[0]??null,dominantMaterial:largestMaterial?.[0]??null,dominantMaterialShare:total?round((largestMaterial?.[1]??0)/total*100):null,dominantSource:largest?.[0]??null,dominantSourceShare:total?round((largest?.[1]??0)/total*100):null,dominantEnemyShare:total?round((enemy[0]?.[1]??0)/total*100):null};
}
export function review(dataset){
 assert.equal(dataset.schema,'eq2-t1-t4-48-set-unified-recipe-review-v3');
 const base=new Map([...dataset.processingReview,...binders].map(row=>[row.output,row]));
 const changed=new Map(base);
 for(const [id,inputs] of Object.entries(PROCESS_CANDIDATES)){
  const old=base.get(id);
  if(!old||old.authoringMode!=='NEW_PROCESSED_OUTPUT_UNREGISTERED')throw Error('Not an unregistered proposed process '+id);
  changed.set(id,{...old,inputs,reviewOnly:true,authoritative:false,mayProcess:false});
 }
 const stats={};const rows=[];const ids=new Set();
 for(const recipe of dataset.recipes){
  if(ids.has(recipe.id))throw Error('Duplicate recipe');ids.add(recipe.id);
  // Prior projected final quantities retained only as a comparison baseline;
  // no new blanket scaling or automatic premium here.
  const proposal=projectRecipe(recipe);
  const old=expandKnownProcessing(proposal.inputs,base);
  const next=expandKnownProcessing(proposal.inputs,changed);
  const before=screening(old),after=screening(next);
  const t=stats[recipe.tier]??={routes:0,over30Before:0,over30After:0,anySourceOver30Before:0,anySourceOver30After:0,materialOver30Before:0,materialOver30After:0,originalEffort:0,belowRawMinimum:0,aboveRawGuideline:0,unknown:0,effortBefore:0,effortAfter:0,maxHideBefore:0,maxHideAfter:0,maxDustBefore:0,maxDustAfter:0};
  t.routes++;
  t.over30Before+=Number(before.dominantEnemyShare>30);t.over30After+=Number(after.dominantEnemyShare>30);
  t.anySourceOver30Before+=Number(before.dominantSourceShare>30);t.anySourceOver30After+=Number(after.dominantSourceShare>30);
  t.materialOver30Before+=Number(before.dominantMaterialShare>30);t.materialOver30After+=Number(after.dominantMaterialShare>30);
  t.originalEffort+=screening(expandKnownProcessing(recipe.inputs,base)).totalProxyHours;
  const count=Object.keys(next).length;
  t.belowRawMinimum+=Number(count<TIER_TARGETS[recipe.tier].raw[0]);t.aboveRawGuideline+=Number(count>TIER_TARGETS[recipe.tier].raw[1]);
  t.unknown+=Number(after.unknown.length>0);
  t.effortBefore+=before.totalProxyHours;t.effortAfter+=after.totalProxyHours;
  t.maxHideBefore=Math.max(t.maxHideBefore,old.EQ2_SUNSCAR_HIDE??0);t.maxHideAfter=Math.max(t.maxHideAfter,next.EQ2_SUNSCAR_HIDE??0);
  t.maxDustBefore=Math.max(t.maxDustBefore,old.EQ2_GLASSBOUND_DUST??0);t.maxDustAfter=Math.max(t.maxDustAfter,next.EQ2_GLASSBOUND_DUST??0);
  rows.push({id:recipe.id,tier:recipe.tier,before,after,rawBefore:old,rawAfter:next,needsReview:after.unknown.length>0||after.dominantEnemyShare>30||after.dominantMaterialShare>30||after.dominantSourceShare>30||count<TIER_TARGETS[recipe.tier].raw[0]});
  assert.equal(proposal.craftable,false);assert.equal(proposal.mayMint,false);
 }
 for(const t of Object.values(stats)){t.effortVsOriginalPct=round((t.effortAfter/t.originalEffort-1)*100);t.originalEffort=round(t.originalEffort);t.effortChangePct=round((t.effortAfter/t.effortBefore-1)*100);t.effortBefore=round(t.effortBefore);t.effortAfter=round(t.effortAfter);}
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',sourceRecipes:rows.length,processCandidates:Object.keys(PROCESS_CANDIDATES).length,stats,rows,limitations:'Proxy hours add marginal source work and omit processing time, co-drop overlap, real unlocks, actual material availability, alternate binder paths and class throughput. Shares are diagnostic, not release pass. No rarity classification inferred from set names; T5 and premiums remain design targets.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const filename=process.argv[2];if(!filename)throw Error('Usage: node tools/review-eq2-diversified-recipes.mjs <pinned-v3-json>');
 const raw=readFileSync(filename);
 if(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')!==SOURCE_BLOB)throw Error('Recipe source changed');
 console.log(JSON.stringify(review(JSON.parse(raw.toString('utf8'))),null,2));
}
