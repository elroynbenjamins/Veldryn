import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function auditStats(d,b){
 const errors=[];const check=(x,m)=>{if(!x)errors.push(m);};
 const items=new Map(b.items.map(x=>[x.id,x])),sets=new Map(b.sets.map(x=>[x.id,x]));
 check(d.policy.releaseActivation===false&&d.policy.engineCurrentlyRejectsT6===true&&d.policy.normalizedIndicesNotRawStats===true,'authority');
 check(d.items.length===125&&new Set(d.items.map(x=>x.id)).size===125&&d.sets.length===26&&new Set(d.sets.map(x=>x.id)).size===26,'counts');
 const allowed=new Set(['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste']);
 for(const x of d.items){
  const i=items.get(x.id);check(i&&i.slot===x.slot&&i.role===x.role&&i.classRestriction===x.classRestriction&&i.sourceT5Id===x.t5ReferenceId,'identity '+x.id);
  check(x.releaseApproved===false&&x.baseValues===null&&x.randomAffixCount===null&&[1,2].includes(x.baseProfile.length)&&new Set(x.baseProfile).size===x.baseProfile.length&&x.baseProfile.every(s=>allowed.has(s)),'base '+x.id);
  check(x.baseBudgetIndex===(i?.acquisition==='craft_candidate'?118:115)&&!!x.innate===(i?.acquisition!=='craft_candidate'),'budget '+x.id);
  if(x.innate)check(Number.isSafeInteger(x.innate.bps)&&x.innate.bps>0&&!/tenacity|resolute/i.test(x.innate.stat),'innate '+x.id);
  if(x.slot==='weapon')check(x.physicalProfile&&x.physicalProfile.spellDamageUnchanged&&(x.physicalProfile.weights===null?x.classRestriction==='HEXWEAVER':Object.values(x.physicalProfile.weights).reduce((a,v)=>a+v,0)===100),'weapon '+x.id);
  else check(x.physicalProfile===null,'nonweapon '+x.id);
 }
 for(const s of d.sets){
  const f=sets.get(s.id);check(f&&JSON.stringify(f.thresholds.map(t=>t.pieces))===JSON.stringify(s.thresholds.map(t=>t.pieces)),'thresholds '+s.id);
  for(const t of s.thresholds){const e=t.effect;check(e.bps>0&&!/tenacity|resolute/i.test(e.stat),'effect '+s.id);if(e.kind==='conditional_review')check(e.implementationApproved===false&&e.internalCooldownSeconds>e.durationSeconds&&e.cooldownScope==='wearer_per_effect'&&e.excluded.includes('proc_generated_event')&&(e.stat!=='max_hp_shield_pct'||e.unit==='recipient_max_hp_percent'),'conditional '+s.id);}
 }
 return errors;
}
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const data=load('docs/equipment-2-0/t6-ashlands-stat-review-v1.json');
assert.deepEqual(auditStats(data,load(data.source.path)),[]);
console.log('PASS Ashlands normalized equipment stat and set review');
