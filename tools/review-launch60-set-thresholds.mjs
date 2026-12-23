/** Exact authored T5 threshold audit. Never author or activate runtime rules. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [templatesPath,expandedPath,inheritedPath,earlierPath]=process.argv.slice(2);
assert(templatesPath&&expandedPath&&inheritedPath);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const pin=(p,expected)=>{const b=readFileSync(p);assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),expected);return JSON.parse(b);};
const expanded=pin(expandedPath,'38defcd1b31b348e0a27d38b83b5421f1b4e5e52'),inherited=pin(inheritedPath,'d918a45319405903e9f9e74d2c0809dbaebf8a8f');
const templates=read(templatesPath);
assert.equal(templates.releaseEnabled,false);
const authored=[...expanded.standardSets,...expanded.twoPieceComboSets,...inherited.sets,...expanded.proposedRareSets,...expanded.dungeonExclusiveSets];
assert.equal(new Set(authored.map(s=>s.setId)).size,authored.length);
const map=new Map(templates.templates.map(t=>[t.template.id,t]));
const legacy=readFileSync(new URL('../backend/src/server/combat/v2/set-catalog.ts',import.meta.url),'utf8');
const families=new Map([...legacy.matchAll(/\{id:'([^']+)',role:'([^']+)',slots:\[([^\]]+)\],thresholds:\[([^\]]+)\]\}/g)].map(m=>['eq2_t5_'+m[1],{role:m[2],slots:[...m[3].matchAll(/'([^']+)'/g)].map(s=>s[1]),thresholds:m[4].split(',').map(Number)}]));
assert.equal(families.size,12);
const statRules={
 '+3% Defense':[{stat:'defense',mode:'relative',value:.03}],
 '+3% maximum HP':[{stat:'maxHp',mode:'relative',value:.03}],
 '+2% Attack and +2% Defense':[{stat:'attackPower',mode:'relative',value:.02},{stat:'defense',mode:'relative',value:.02}],
 '+3% Attack':[{stat:'attackPower',mode:'relative',value:.03}],
};
const staticMappings={max_hp_pct:'maxHp',defense_pct:'defense',attack_pct:'attackPower'};
const all=authored.map(s=>{
 const bs=Array.isArray(s.bonuses??s.setBonuses)?s.bonuses??s.setBonuses:[s.bonus],slots=s.members.map(m=>m.slot),known=families.get(s.setId);
 assert.equal(new Set(slots).size,slots.length,s.setId);
 const sameStructure=!!known&&known.role===s.role&&JSON.stringify([...known.slots].sort())===JSON.stringify([...slots].sort())&&JSON.stringify(known.thresholds)===JSON.stringify(bs.map(b=>b.pieces));
 const thresholds=bs.map(b=>{
  assert(Number.isSafeInteger(b.pieces)&&b.pieces>=2&&b.pieces<=slots.length,s.setId);
  let statCandidate=typeof b.effect==='string'?statRules[b.effect]:Array.isArray(b.effect)&&b.effect.every(v=>Object.hasOwn(staticMappings,v.stat)&&Number.isFinite(v.value)&&v.value>0)?b.effect.map(v=>({stat:staticMappings[v.stat],mode:'relative',value:v.value/100})):undefined;
  const reauthored=templates.setEffectReauthoring.find(r=>r.setId===s.setId&&r.effectId===b.id);
  let kind=statCandidate?'STATIC_STAT_CANDIDATE':(b.icdSeconds||b.internalCooldownSeconds||typeof b.effect==='string'&&/^(After|When|On |An effective|A direct)/.test(b.effect))?'REACTIVE_ENGINE_REQUIRED':'EXPLICIT_UNIT_OR_CHANNEL_REQUIRED';
  if(reauthored&&kind!=='REACTIVE_ENGINE_REQUIRED')kind='REAUTHORED_ADVANCED_CHANNEL_REQUIRED';
  return {pieces:b.pieces,original:b,kind,statCandidate:statCandidate??null,reauthored:reauthored??null,legacyStructureMatches:sameStructure,mayActivate:false};
 });
 const members=s.members.map(m=>{const id=m.itemId??m.id,t=map.get(id);const dungeon=templates.dungeonExclusiveIds.includes(id);
  assert(Boolean(t)!==dungeon,'identity '+id);
  if(t)assert.equal(t.template.setId,s.setId);
  return {id,slot:m.slot,dungeonExclusive:dungeon,innate:t?.innate??m.fixedInnatePercentageStats??(m.innate?[m.innate]:[]),mayEquip:false};
 });
 return {setId:s.setId,role:s.role,legacyStructureMatches:sameStructure,thresholds,members,mayActivate:false};
});
// Preserve the T5-only report when called by existing consumers. The
// saved comparison requests full launch coverage explicitly.
if(earlierPath){
 const earlier=pin(earlierPath,'561ee4af93935b6f9dac3b5a0243dbea678e4d6a');
 const grouped=new Map();
 for(const m of earlier.members){const group=grouped.get(m.setId)??[];group.push(m);grouped.set(m.setId,group);}
 assert.equal(grouped.size,48);assert.equal(earlier.members.length,204);
 const member=(id,slot,setId,tier,role)=>{
  const t=map.get(id);assert(t,'missing template '+id);assert.equal(t.template.setId,setId);assert.equal(t.template.slot,slot);assert.equal(t.template.tier,tier);assert.equal(t.template.role,role);
  return {id,slot,dungeonExclusive:false,innate:t.innate,mayEquip:false};
 };
 for(const [setId,group] of grouped){
  const first=group[0],known=families.get('eq2_t5_'+first.familyId);
  assert(known);assert.equal(known.role,first.role);assert.equal(setId,'eq2_t'+first.tier+'_'+first.familyId);
  assert.deepEqual(group.map(m=>m.slot).sort(),[...known.slots].sort());
  assert(group.every(m=>m.tier===first.tier&&m.role===first.role&&m.familyId===first.familyId));
  all.push({setId,role:first.role,legacyStructureMatches:true,thresholds:known.thresholds.map(pieces=>({pieces,original:{pieces,effect:'Effect not authored or approved'},kind:'STRUCTURAL_EFFECT_PENDING',statCandidate:null,reauthored:null,mayActivate:false})),members:group.map(m=>member(m.id,m.slot,setId,m.tier,m.role)),mayActivate:false});
 }
 // Historical set definitions remain a distinct namespace. Numeric UI
 // drafts are retained for review, NOT promoted to static combat rules.
 const historicalBytes=readFileSync(new URL('../apps/mobile/src/content/equipment-v2-catalog.ts',import.meta.url));
 // Re-pin after the approved affix merge (#2740): seven set bonuses moved from
 // potency/healingPower to abilityDamage and from tenacity to armor. Percentages,
 // piece counts and members of the 15 historical sets are unchanged.
 assert.equal(createHash('sha1').update('blob '+historicalBytes.length+'\0').update(historicalBytes).digest('hex'),'0bd497e67cb90e230b320914b7c0107915b2848e');
 const raw=historicalBytes.toString('utf8'),start=raw.indexOf('=[',raw.indexOf('export const EQUIPMENT_V2_SETS'))+1,end=raw.search(/;\r?\nexport const EQUIPMENT_V2_CLASS_WEAPONS/);assert(end>start,'historical set list end');
 const historical=JSON.parse(raw.slice(start,end));assert.equal(historical.length,15);
 for(const s of historical){
  const members=s.pieces.map(m=>member(m.id,m.slot,s.id,s.tier,s.role));
  all.push({setId:s.id,role:s.role,legacyStructureMatches:false,thresholds:s.bonuses.map(b=>({pieces:b.pieces,original:b,kind:'HISTORICAL_DRAFT_PENDING',statCandidate:null,reauthored:null,mayActivate:false})),members,mayActivate:false});
 }
 assert.equal(all.length,86);assert.equal(new Set(all.map(s=>s.setId)).size,all.length);
 const included=all.flatMap(s=>s.members.filter(m=>!m.dungeonExclusive).map(m=>m.id));
 assert.equal(new Set(included).size,included.length);
 assert.deepEqual([...included].sort(),templates.templates.filter(t=>t.template.setId).map(t=>t.template.id).sort());
}
// Inventory existing narrow private QA definitions by exact set/threshold
// identity, never by similar names. Presence is not behavior, scope, or
// production authority; other adapters may contain additional candidates.
const privateAdapter=readFileSync(new URL('../backend/src/server/combat/v2/equipment-private-hit-qa-v22.ts',import.meta.url),'utf8');
const privateIds=new Set([...privateAdapter.matchAll(/^\s*'([^']+:\d+)':\{/gm)].map(m=>m[1]));
const reactiveRows=all.flatMap(s=>s.thresholds.filter(t=>t.kind==='REACTIVE_ENGINE_REQUIRED').map(t=>{
 const key=s.setId+':'+t.pieces;
 const existingPrivateDefinition=privateIds.has(key);
 const dungeonExclusive=s.members.every(m=>m.dungeonExclusive);
 const disposition=t.reauthored?'REAUTHORED_POLICY_PENDING':dungeonExclusive?'DUNGEON_SOURCE_SEPARATE':existingPrivateDefinition?'EXACT_PRIVATE_QA_DEFINITION':'NO_EXACT_MATCH_IN_PRIVATE_ADAPTER';
 return {key,name:t.original.name,role:s.role,pieces:t.pieces,existingPrivateDefinition,dungeonExclusive,disposition,mayActivate:false};
}));
assert.equal(reactiveRows.length,28,'pinned T5 reactive scope changed');
assert.equal(new Set(reactiveRows.map(r=>r.key)).size,reactiveRows.length);
const reactiveReview={scope:'T5_PINNED_REACTIVE_THRESHOLDS_EXACT_PRIVATE_ADAPTER_LOOKUP',total:reactiveRows.length,
 counts:Object.fromEntries([...new Set(reactiveRows.map(r=>r.disposition))].map(k=>[k,reactiveRows.filter(r=>r.disposition===k).length])),
 rows:reactiveRows,mayActivate:false,
 limitations:'Exact private source definitions only, not verified behavioral equivalence, all-class support, persisted authority or live set activation. No match here does not prove no other implementation.'};
const thresholds=all.flatMap(s=>s.thresholds);
const counts=Object.fromEntries([...new Set(thresholds.map(t=>t.kind))].map(k=>[k,thresholds.filter(t=>t.kind===k).length]));
const innate=all.flatMap(s=>s.members.flatMap(m=>m.innate.map(i=>({itemId:m.id,dungeonExclusive:m.dungeonExclusive,...i}))));
console.log(JSON.stringify({releaseEnabled:false,recipeCatalogueDigest:templates.recipeCandidateDigest,templateCatalogueDigest:templates.templateCatalogueDigest,sets:all.length,thresholdCount:thresholds.length,legacyStructureMatches:all.filter(s=>s.legacyStructureMatches).map(s=>s.setId),counts,reactiveReview,innateCount:innate.length,innate,rows:all,limitations:'Static candidates are exact text/typed-source mappings only; no approval, activation or inferred event behavior. Authored haste, advanced channels and reactive effects require separate validation. Dungeon rewards excluded from crafting.'},null,2));
