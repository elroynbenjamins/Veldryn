/** Exact authored T5 threshold audit. Never author or activate runtime rules. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [templatesPath,expandedPath,inheritedPath]=process.argv.slice(2);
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
const thresholds=all.flatMap(s=>s.thresholds);
const counts=Object.fromEntries([...new Set(thresholds.map(t=>t.kind))].map(k=>[k,thresholds.filter(t=>t.kind===k).length]));
const innate=all.flatMap(s=>s.members.flatMap(m=>m.innate.map(i=>({itemId:m.id,dungeonExclusive:m.dungeonExclusive,...i}))));
console.log(JSON.stringify({releaseEnabled:false,recipeCatalogueDigest:templates.recipeCandidateDigest,templateCatalogueDigest:templates.templateCatalogueDigest,sets:all.length,thresholdCount:thresholds.length,legacyStructureMatches:all.filter(s=>s.legacyStructureMatches).map(s=>s.setId),counts,innateCount:innate.length,innate,rows:all,limitations:'Static candidates are exact text/typed-source mappings only; no approval, activation or inferred event behavior. Authored haste, advanced channels and reactive effects require separate validation. Dungeon rewards excluded from crafting.'},null,2));
