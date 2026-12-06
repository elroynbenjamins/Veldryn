// Disabled economy model only: no RNG, item mint, or grant authorization.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const m=JSON.parse(readFileSync(new URL('../docs/2-0/weekly-zone-boss-loot-review-v2.json',import.meta.url),'utf8'));
assert.equal(m.releaseEnabled,false);assert.equal(m.mayGrant,false);
assert.equal(m.weeklyCapPerCharacterPerBoss,3);
assert.equal(m.blueprintSourceAuthorized,false);assert.equal(m.petIdentityBound,false);
assert.equal(m.goldAndXpAmounts,null);
assert.deepEqual(m.rows.map(r=>[r.bossId,r.tier]),[['FALLEN_KNIGHT',2],['BOSS_002',4],['BOSS_003',5]]);
for(const r of m.rows){
 assert.equal(r.gearIds.length,3);assert.equal(new Set(r.gearIds).size,3);
 assert(r.gearIds.every(x=>x.startsWith('EQ2_')&&!x.includes('DUNGEON')&&!x.includes('RARE')));
 assert.equal(new Set([...r.materialIds,...r.rareMaterialIds]).size,r.materialIds.length+r.rareMaterialIds.length);
}
for(const v of Object.values(m.rateBps))assert(Number.isInteger(v)&&v>=0&&v<=10000);
function distribution(n,bps,pity=null){
 const p=bps/10000;let states=[1],expected=0;
 for(let i=0;i<n;i++){
  const next=[];for(let j=0;j<states.length;j++){
   const mass=states[j]??0,hit=pity!==null&&j+1>=pity?1:p;
   expected+=mass*hit;next[0]=(next[0]??0)+mass*hit;
   if(hit<1)next[j+1]=(next[j+1]??0)+mass*(1-hit);
  }
  states=next;
 }
 assert(Math.abs(states.reduce((a,b)=>a+b,0)-1)<1e-10);
 return {expected,atLeastOne:pity!==null&&n>=pity?1:1-(1-p)**n};
}
assert.equal(distribution(12,1200,12).atLeastOne,1);
assert.equal(distribution(15,800,15).atLeastOne,1);
assert(Math.abs(distribution(9,2500).expected-2.25)<1e-10);
assert(Math.abs(distribution(9,1200,12).expected-1.08)<1e-10);
const results=[];
for(const characters of [1,2,3])for(const weeks of [1,4,12]){
 const n=characters*weeks*m.weeklyCapPerCharacterPerBoss;
 results.push({characters,weeks,perBossWins:n,allLaunchBossWins:n*3,guaranteedMaterialUnits:n*m.guaranteedMaterialQuantity,
 rareMaterial:distribution(n,m.rateBps.rareMaterial),gem:distribution(n,m.rateBps.gem,m.gemPityAt),
 gear:distribution(n,m.rateBps.equipment,m.equipmentPityAt),
 hypotheticalBlueprint:distribution(n,m.rateBps.blueprint),hypotheticalPet:distribution(n,m.rateBps.pet)});
}
console.log(JSON.stringify({releaseEnabled:false,mayGrant:false,results},null,2));
