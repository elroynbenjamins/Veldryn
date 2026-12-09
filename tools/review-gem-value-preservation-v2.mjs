// Read-only audit of authored gem values and source pools. No state mutation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const root='backend/src/server/equipment/gems/';
const v1=read(root+'gem-catalog-v1.ts'),v2=read(root+'gem-catalog-v2.ts');
const acquisition=read(root+'gem-acquisition-v1.ts');
const array=(s,name)=>s.split('export const '+name+':')[1].split('] as const;')[0];
const rows=(s)=>[...s.matchAll(/\{familyId:'([^']+)'[\s\S]*?(?=\n\s*\{familyId:|$)/g)].map(m=>({id:m[1],values:[...m[0].matchAll(/values:vals\(([^)]+)\)/g)].map(x=>x[1].split(',').map(Number))}));
const old=rows(array(v1,'STAT_GEMS_V1')).concat(rows(array(v1,'EFFECT_GEMS_V1')));
const modern=rows(array(v2,'STAT_GEMS_V2')).concat(rows(array(v2,'EFFECT_GEMS_V2')));
const mapping=Object.fromEntries([...v2.split('export const V1_TO_V2_GEM_CONVERSION:')[1].split('};')[0].matchAll(/((?:stat|effect)_[a-z_]+):'([^']+)'/g)].map(m=>[m[1],m[2]]));
assert.equal(old.length,32);assert.equal(modern.length,21);assert.equal(Object.keys(mapping).length,32);
const secondary=new Set(['stat_ward','stat_savage','stat_piercing','stat_resolute']);
const changed=new Set(['stat_elusive','effect_critical_surge','effect_opening_strike','effect_unyielding','effect_renewal','effect_shared_resolve','effect_flow','effect_battle_rhythm']);
const audit=old.map(({id,values})=>{
 const target=mapping[id],def=modern.find(row=>row.id===target);assert.ok(def,id);
 const before=values[0],after=def.values[secondary.has(id)?1:0];
 assert.equal(before.length,5);assert.equal(after.length,5);
 assert.ok([...before,...after].every(Number.isFinite));
 const comparison=changed.has(id)?'different mechanic; manual review':before.some((n,i)=>n>after[i])?'lower original coefficient':'no lower nominal coefficient';
 return {id,target,comparison,grades:before.map((n,i)=>({grade:i+1,old:n,new:after[i],delta:changed.has(id)?null:after[i]-n})),automaticConversionAllowed:false};
});
const sourcePools=[...acquisition.matchAll(/\{id:'([^']+)',kind:'[^']+'[^\n]*?families:\[([^\]]+)\][^\n]*?grade:(\d),chance:([.\d]+)(?:,pityAt:(\d+))?/g)].map(m=>{
 const oldFamilies=[...m[2].matchAll(/'([^']+)'/g)].map(x=>x[1]);assert.ok(oldFamilies.length);
 const targetFamilies=[...new Set(oldFamilies.map(id=>{assert.ok(mapping[id],id);return mapping[id]}))];
 return {source:m[1],grade:Number(m[3]),sourceHitChance:Number(m[4]),pityAt:m[5]?Number(m[5]):null,oldFamilies,targetFamilies,releaseEnabled:false};
});
assert.equal(sourcePools.length,13);
const counts=Object.fromEntries([...new Set(audit.map(x=>x.comparison))].map(k=>[k,audit.filter(x=>x.comparison===k).length]));
console.log(JSON.stringify({releaseEnabled:false,automaticConversionAllowed:false,counts,audit,sourcePools,limitations:['Nominal catalogue values are not combat parity. New combat stat units, trigger semantics, resonance and socket caps require separate validation.','Candidate pools deduplicate target families; distribution and actual SQL/Edge reward paths are not activated by this report.','No grade or item balance changes, no player state access, no migration.']},null,2));
