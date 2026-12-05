import assert from 'node:assert/strict';
import type {GameState} from '../src/core/types';
import {EQUIPMENT_V2_PROFILES,equipmentV2PreviewBaseStats} from '../src/core/equipment-crafting-v2-foundation';
import {
 workshopBonusStatsV2,workshopCodexV2,workshopOddsV2,workshopPieceV2,workshopPlayerV2,workshopQualityChanceV2,
 workshopRecipeV2,workshopSetV2,workshopStatsV2,workshopTiersV2,
} from '../src/core/workshop-v2';

const cls='IRONWARDEN' as const;
const player=(over:{smithing?:number;tailoring?:number;level?:number;gold?:number;stacks?:{itemId:string;quantity:number}[];equipment?:Record<string,string>}={})=>workshopPlayerV2({
 skills:[{skillId:'smithing',xp:0,level:over.smithing??1},{skillId:'tailoring',xp:0,level:over.tailoring??1}],
 inventory:{stacks:over.stacks??[],capacity:100},bank:{stacks:[],capacity:100},
 character:{level:over.level??1,gold:over.gold??0,classId:cls,equipment:over.equipment??{}},
} as unknown as GameState);

// Tiers: five, each named after its dominant region, with non-decreasing craft levels.
const tiers=workshopTiersV2(cls);
assert.deepEqual(tiers.map(t=>t.tier),[1,2,3,4,5]);
assert.equal(tiers[0].region,'Fieldborn');
assert.equal(tiers[4].region,'Frostmarch');
for(let i=1;i<tiers.length;i++)assert.ok(tiers[i].professionLevel>=tiers[i-1].professionLevel,'craft level rises with tier');

let authoredBonusSets=0,drops=0;
for(const {tier} of tiers){
 const codex=workshopCodexV2(tier,'all',cls);
 assert.strictEqual(workshopCodexV2(tier,'all',cls),codex,'codex is memoised');
 for(const set of [...codex.sets,...codex.rare]){
  assert.ok(set.pieces.length>0);
  assert.ok(set.pieces.every(p=>p.tier===tier&&p.setId===set.id&&p.recipe),'set pieces share tier and are craftable');
  assert.equal(set.rareBlueprint,set.pieces.some(p=>!!p.recipe?.blueprintId));
  assert.ok(!set.shortName.startsWith(tiers[tier-1].region+' '),'region prefix stripped');
  assert.equal(workshopSetV2(set.id,cls),set,'set lookup returns the codex entry');
  if(set.bonuses){authoredBonusSets++;assert.ok(set.bonuses.every((b,i,a)=>b.pieces>=2&&b.pieces<=set.pieces.length&&(!i||a[i-1].pieces<b.pieces)));}
  for(const p of set.pieces)assert.ok(EQUIPMENT_V2_PROFILES[p.slot].includes(p.profile),'profile allowed for '+p.id);
 }
 assert.ok(codex.weapons.every(p=>!p.setId&&p.recipe&&(p.slot==='weapon'||p.slot==='offhand')),'only weapons and off-hands are craftable without a set');
 assert.ok([...codex.sets,...codex.rare].flatMap(s=>s.pieces).every(p=>!!p.setId));
 for(const p of codex.drops){drops++;assert.equal(p.recipe,null);assert.equal(workshopRecipeV2(p,player()),null);assert.equal(workshopPieceV2(p.id,cls),p);}
 const smith=workshopCodexV2(tier,'smithing',cls);
 assert.ok([...smith.sets,...smith.rare,...smith.weapons].every(x=>('pieces' in x?x.pieces[0]:x).recipe?.profession==='smithing'));
 assert.equal(smith.drops.length,0,'drops are not filed under a profession');
}
assert.ok(authoredBonusSets>0,'historically authored set bonuses are surfaced');
assert.ok(drops>0,'dungeon drops are listed');
assert.ok(workshopCodexV2(5,'all',cls).rare.length>0,'T5 has blueprint sets');

// Stats: T1–T4 match the foundation model; T5 extends the same linear budget.
const t4=workshopCodexV2(4,'all',cls).sets[0].pieces[0];
assert.deepEqual(workshopStatsV2(t4,50),equipmentV2PreviewBaseStats(4,t4.slot,t4.profile,50,1));
const t5=workshopStatsV2({...t4,tier:5},50),base=equipmentV2PreviewBaseStats(4,t4.slot,t4.profile,50,1);
for(const k of ['attack','defense','hp'] as const)assert.ok(Math.abs(t5[k]-base[k]*5/4)<1e-9);
assert.ok(workshopStatsV2(t4,100).defense+workshopStatsV2(t4,100).attack>workshopStatsV2(t4,42).defense+workshopStatsV2(t4,42).attack);

// Quality distribution: median near Q42, bounds exact.
assert.equal(workshopQualityChanceV2(0),1);
assert.equal(workshopQualityChanceV2(101),0);
const median=workshopQualityChanceV2(42);assert.ok(median>.45&&median<.55,'Q42 is the median');
const odds=workshopOddsV2();
assert.ok(Math.abs(odds.rarities.reduce((n,r)=>n+r.chance,0)-1)<1e-9,'rarity odds sum to 1');

// Recipe readiness reflects levels, materials, gold and blueprint.
const piece=workshopCodexV2(1,'all',cls).sets.find(s=>!s.rareBlueprint)!.pieces[0];
const r0=workshopRecipeV2(piece,player())!;
assert.ok(r0.missing>0&&r0.blockers.some(b=>/^(Need \d+ more |Missing \d+ materials)/.test(b))&&r0.blockers.some(b=>/gold/i.test(b)));
const stacks=piece.recipe!.inputs.map(i=>({itemId:i.itemId,quantity:i.quantity}));
const ready=workshopRecipeV2(piece,player({smithing:99,tailoring:99,level:99,gold:1e9,stacks}))!;
assert.equal(ready.missing,0);assert.deepEqual(ready.blockers,[]);assert.equal(ready.wearNote,null);
const low=workshopRecipeV2(workshopCodexV2(5,'all',cls).sets[0].pieces[0],player({smithing:1,tailoring:1}))!;
assert.ok(low.blockers.some(b=>/Needs (Smithing|Tailoring) Lv/.test(b)));
const bp=workshopCodexV2(5,'all',cls).rare[0].pieces[0];
assert.ok(workshopRecipeV2(bp,player({smithing:99,tailoring:99}))!.blockers.some(b=>/blueprint/.test(b)));

// Ownership counts bag, bank and equipped gear.
assert.ok(player({equipment:{helmet:piece.id}}).owns(piece.id));
assert.ok(player({stacks:[{itemId:piece.id,quantity:1}]}).owns(piece.id));

// Bonus stats come from the piece's role pool with Common ranges.
for(const b of workshopBonusStatsV2(piece))assert.match(b.range,/^\+\d+(\.\d)?–\d+(\.\d)?%$/);
console.log('workshop-v2 OK',{tiers:tiers.map(t=>t.region).join('/'),authoredBonusSets,drops});
