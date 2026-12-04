/** Deterministic V2 authoring projection. Never rewrite pinned V1 artifacts. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [sourcePath,outputPath,reportPath]=process.argv.slice(2);
assert(sourcePath&&outputPath&&reportPath);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const original=JSON.parse(readFileSync(sourcePath,'utf8'));
const {templateCatalogueDigest,...source}=original;
assert.equal(digest(source),templateCatalogueDigest);
assert.equal(source.version,'eq2-complete-template-candidates-v1');
assert.equal(source.rollPolicy,'eq2-core-roll-candidate-v1');
assert.equal(source.releaseEnabled,false);
assert.equal(source.templates.length,469);
const aliases={haste_pp:'speed_pp',ability_damage_pct:'ability_power_pct',forge_healing_power_pct:'ability_power_pct'};
const retired=new Set(['power','power_pct','power_pp','haste_pp','haste_pct','evasion_pp','evasion_pct','ability_damage_pct','forge_healing_power_pct','healing_power_pct','shield_strength_pct','hex_potency_pct','tenacity_pp','resolute_pp']);
const converted=[];
const templates=source.templates.map(t=>{
 const {templateDigest:oldDigest,...body}=t;
 assert.equal(digest(body),oldDigest);
 const seen=new Set();
 const innate=t.innate.map(a=>{
  // The old +2 pp evasion-only boots would need +8% Speed to retain
  // all evasion, granting too much cadence for one innate. Match the other
  // authored +2% Speed innates instead; explicitly mark balance review.
  const evadeBoot=t.template.id==='EQ2_RARE_T5_SHARDRUNNER_BOOTS'&&a.stat==='evasion_pp';
  if(evadeBoot)assert.equal(a.value,2);
  const stat=evadeBoot?'speed_pp':aliases[a.stat]??a.stat;
  assert(!retired.has(stat),'Unresolved retired innate '+t.template.id+':'+stat);
  assert(!seen.has(stat),'Multiple innates collapse to same stat: '+t.template.id+':'+stat);
  seen.add(stat);
  if(stat===a.stat)return a;
  // Resolve only the old split-channel slot blocker for these exact
  // reauthored items whose new representative explicitly allows the slot.
  // Never clear other blockers or add the old channels together.
  const allowedSlots=stat==='speed_pp'?['gloves','boots','cape','ring','weapon']:['weapon','gloves','amulet','ring'];
  const blockers=a.blockers.filter(b=>b!=='authored_innate_slot_policy_required'||!allowedSlots.includes(t.template.slot));
  converted.push({itemId:t.template.id,from:a.stat,to:stat,value:a.value,originalBlockers:a.blockers,blockers,...(evadeBoot?{balanceReview:'Speed also increases cadence; evasion contribution is now 0.5 pp'}:{})});
  return {...a,stat,blockers,simplifiedFrom:a.stat,...(evadeBoot?{simplifiedBalanceReview:true}:{})};
 });
 const next={...body,innate,previousTemplateDigest:oldDigest};
 return {...next,templateDigest:digest(next)};
});
const body={...source,version:'eq2-complete-template-candidates-v2',rollPolicy:'eq2-core-roll-candidate-v2',templates,previousTemplateCatalogueDigest:templateCatalogueDigest};
const next={...body,templateCatalogueDigest:digest(body)};
assert.equal(new Set(templates.map(t=>t.template.id)).size,469);
assert(templates.every((t,i)=>JSON.stringify(t.baseStats)===JSON.stringify(source.templates[i].baseStats)&&t.recipeTermsDigest===source.templates[i].recipeTermsDigest));
assert(templates.every(t=>!t.mayRegister&&!t.mayMint&&!t.mayEquip&&!t.combatReady));
writeFileSync(outputPath,JSON.stringify(next,null,2)+'\n');
writeFileSync(reportPath,JSON.stringify({policy:body.rollPolicy,releaseEnabled:false,templates:templates.length,byTier:Object.fromEntries([1,2,3,4,5].map(t=>[t,templates.filter(x=>x.template.tier===t).length])),dungeonExcluded:body.dungeonExclusiveIds.length,converted,retainedBlockers:templates.flatMap(t=>t.innate.filter(a=>a.blockers.length).map(a=>({itemId:t.template.id,stat:a.stat,blockers:a.blockers}))),note:'Set threshold effects retain authored event semantics; separate reconciliation required. No recipe, art identity, base budget or historical receipt changed.'},null,2)+'\n');
