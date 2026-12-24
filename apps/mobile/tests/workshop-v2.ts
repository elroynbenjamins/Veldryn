import assert from 'node:assert/strict';
import type {GameState} from '../src/core/types';
import {EQUIPMENT_V2_PROFILES,equipmentV2PreviewBaseStats} from '../src/core/equipment-crafting-v2-foundation';
import {
 workshopBonusStatsV2,workshopCodexV2,workshopOddsV2,workshopPieceV2,workshopPlayerV2,workshopQualityChanceV2,
 workshopRecipeV2,workshopSetV2,workshopStatsV2,workshopTiersV2,workshopWearBlockV2,workshopSlotCodexV2,workshopSlotPiecesV2,
} from '../src/core/workshop-v2';
import {defaultLaunchPreviewFiltersV2,launchPreviewItemsV2} from '../src/core/equipment-launch-preview-v2';
import {EQ2_RARE_SET_MATERIAL} from '../src/content/equipment-v2-ids';
import {itemDef} from '../src/content/items';
import {recipeDef} from '../src/content/skills';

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
const t4=workshopCodexV2(4,'all',cls).sets.find(s=>!s.rare)!.pieces[0];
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

// Wear blocks: set gear is open to every class and gated by level only; other classes' weapons are class-locked.
for(const {tier} of tiers){
 const all=workshopCodexV2(tier,'all',cls,true);
 for(const set of [...all.sets,...all.rare])assert.ok(set.pieces.every(p=>p.wearLevel===set.wearLevel&&workshopWearBlockV2(p,player({level:99}))===null),'set '+set.id+' shares one wear level and no class lock');
 assert.ok(all.weapons.some(p=>workshopWearBlockV2(p,player({level:99}))==='class'),'other classes\' weapons are flagged');
}
assert.equal(workshopWearBlockV2(piece,player({level:1})),'level');

// Slot filter: only sets holding the slot, and only loose gear of it.
const t1=workshopCodexV2(1,'all',cls),rings=workshopSlotCodexV2(t1,'ring');
assert.ok(rings.sets.length>0&&rings.sets.length<t1.sets.length&&rings.sets.every(s=>s.pieces.some(p=>p.slot==='ring')));
assert.equal(rings.weapons.length,0);
const blades=workshopSlotCodexV2(t1,'weapon');
assert.ok(blades.sets.length===0&&blades.weapons.length>0&&blades.weapons.every(p=>p.slot==='weapon'));
assert.strictEqual(workshopSlotCodexV2(t1,undefined),t1);

const ringPieces=workshopSlotPiecesV2(rings,'ring');
assert.ok(ringPieces.length===rings.sets.length+rings.rare.length&&ringPieces.every(p=>p.slot==='ring'&&p.recipe),'one ring to craft per set that has one');
assert.equal(workshopSlotPiecesV2(blades,'weapon').length,blades.weapons.length);

// Dungeon drops of the slot close the list, after everything that can be crafted.
const t2=workshopCodexV2(2,'all','IRONWARDEN'),helms=workshopSlotPiecesV2(t2,'helmet'),dropped=t2.drops.filter(p=>p.slot==='helmet');
assert.ok(dropped.length>0&&helms.length>dropped.length);
assert.deepEqual(helms.slice(-dropped.length),dropped);
assert.ok(helms.slice(0,-dropped.length).every(p=>p.recipe)&&dropped.every(p=>!p.recipe));

// Bonus stats come from the piece's role pool with Common ranges.
for(const b of workshopBonusStatsV2(piece))assert.match(b.range,/^\+\d+(\.\d)?–\d+(\.\d)?%$/);
console.log('workshop-v2 OK',{tiers:tiers.map(t=>t.region).join('/'),authoredBonusSets,drops});

// Rare sets: one six-piece set per role in T1-T4, stronger and costlier than an ordinary set.
const rawPieces=launchPreviewItemsV2({...defaultLaunchPreviewFiltersV2,classScope:"compatible",acquisition:"craft"},cls);
for(const tier of [1,2,3,4]){
 const codex=workshopCodexV2(tier,'all',cls),rare=codex.sets.filter(s=>s.rare),plain=codex.sets.filter(s=>!s.rare);
 assert.deepEqual(rare.map(s=>s.role).sort(),['damage','support','tank'],'T'+tier+' has one rare set per role');
 assert.ok(rare.every(s=>s.pieces.length===6&&!s.rareBlueprint&&s.pieces.every(p=>p.rare)));
 assert.ok(plain.length>0&&plain.every(s=>s.pieces.every(p=>!p.rare)));
 const material=EQ2_RARE_SET_MATERIAL[tier];
 assert.doesNotThrow(()=>itemDef(material.itemId));
 for(const set of rare){
  for(const p of set.pieces){
   const raw=rawPieces.find(x=>x.id===p.id)!.recipe!,r=p.recipe!;
   assert.equal(r.gold,Math.round(raw.gold*1.5));
   assert.equal(r.inputs.length,raw.inputs.length+1);
   assert.ok(raw.inputs.every(i=>i.itemId!==material.itemId),'the rare drop is not an ordinary input of '+p.id);
   // The Workshop shows what the craft charges: Wisp Polish costs double everywhere.
   assert.ok(raw.inputs.every((i,n)=>r.inputs[n].itemId===i.itemId&&r.inputs[n].quantity===Math.ceil(i.quantity*1.5)*(i.itemId==='EQ2_WISP_POLISH'?2:1)));
   assert.deepEqual(r.inputs[r.inputs.length-1],material);
   const mine=workshopStatsV2(p,50),ordinary=workshopStatsV2({...p,rare:false},50);
   for(const k of ['attack','defense','hp'] as const)assert.ok(Math.abs(mine[k]-ordinary[k]*1.06)<1e-9);
   const live=itemDef(p.id),recipe=recipeDef('CRAFT_'+p.id)!;
   assert.equal(live.attack,Math.round(mine.attack));assert.equal(live.defense,Math.round(mine.defense));assert.equal(live.hp,Math.round(mine.hp));
   assert.deepEqual(recipe.inputs,r.inputs.map(i=>({itemId:i.itemId,quantity:i.quantity})),'Forge recipe matches the Workshop for '+p.id);
   assert.equal(recipe.gold,r.gold);
   assert.equal(workshopRecipeV2(p,player())!.inputs.find(i=>i.itemId===material.itemId)!.source,'Rare hunt drop');
  }
  const peer=plain.find(s=>s.role===set.role&&s.id.startsWith("eq2_t")&&s.pieces.length>=2)!;
  const pctOf=(label:string)=>Number(/\+([\d.]+)%/.exec(label)![1]);
  assert.ok(pctOf(set.bonuses![0].label)>pctOf(peer.bonuses![0].label),'rare set bonus beats an ordinary '+set.role+' set at T'+tier);
 }
}
assert.equal(workshopCodexV2(5,'all',cls).sets.filter(s=>s.rare).length,0,'T5 rare sets stay blueprint sets');
console.log('workshop-v2 rare sets OK');
