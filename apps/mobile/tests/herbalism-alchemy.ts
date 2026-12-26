import {legacyCraftingReservation} from './legacy-crafting-fixture';
import {earlyActionTimeScale} from '../src/core/early-action-pacing';
import {HERB_NODES,HERB_ITEMS,HERBALISM_ESSENCE_BY_ZONE,herbalismNodeForActivity} from '../src/content/herbalism';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {ALCHEMY_EQUIPMENT_INFUSIONS,ALCHEMY_RECIPES,POTIONS,POTION_TIER_UNLOCK_LEVELS,MAX_ALCHEMY_BATCHES,alchemyRecipeDef} from '../src/content/alchemy';
import {EQ2_ALCHEMY_RECIPES,EQ2_HERB_NODES} from '../src/content/equipment-v2-materials';
import {RECIPES} from '../src/content/skills';
import {CLASSES} from '../src/content/classes';
import {ITEMS,itemDef} from '../src/content/items';
import {WORLD_ZONES} from '../src/content/world-map';
import {createCharacter,newGame,startGathering,claimActivity,previewActivityReward,stopActivity,craftRecipe,usePotion,selectHealingPotion,discardPreparation,effectiveStats,startCombat,startClassTraining} from '../src/core/game';
import {alchemyAvailability,startAlchemyBatch,storedQuantity,normalizeAlchemyBatch,normalizePreparation,preparationEffects} from '../src/core/alchemy';
import {gatheringPacing} from '../src/core/gathering-tools';
import {activityCycleSeconds,activityRate} from '../src/core/dashboard';
import {activeGatheringRuntimeProjection,gatheringBalanceProjection} from '../src/core/balance-projection';
import {gatheringTotalXpAtLevel,totalXpAtLevel,characterTotalXpAtLevel} from '../src/core/progression';
import {accountSkillLevel} from '../src/core/account-roster';
import {professionSkillView,alchemyRecipeView} from '../src/core/profession-view';
import {migrateSave} from '../src/core/save-migrations';
import {transitionActivity,rewardHasProgress} from '../src/core/playability';
import {executeGameCommand} from '../src/core/game-commands';
import {environmentEffect} from '../src/core/world-weather';
import {FROSTMARCH_CHAPTER_IDS} from '../src/content/world-chapters';
import type {GameState,SkillId} from '../src/core/types';
import {equal as exactEqual,ok,close,test,throws} from './account-test-helpers';
// Object key insertion order is not semantic; array order and all values still are.
function canonical(value:unknown):unknown {
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,entry])=>[key,canonical(entry)]));
  return value;
}
function equal(actual:unknown,expected:unknown,message:string){exactEqual(canonical(actual),canonical(expected),message);}
const T=Date.UTC(2026,8,10,12),R='BREW_DEWLEAF_DRAUGHT';
const fresh=()=>createCharacter(newGame(T),'IRONWARDEN','Herbalist');
function skilled(s:GameState,id:SkillId,level:number){return {...s,skills:s.skills.map(k=>k.skillId===id?{...k,level,xp:(id==='herbalism'?gatheringTotalXpAtLevel:totalXpAtLevel)(level)}:k)};}
const legacyAlchemyBatch=(state:GameState,id:string,count:number,now:number)=>legacyCraftingReservation(state,'alchemy',id,count,now);
test('T1 equipment across all nine classes uses Verdant Resin and doubled Asterfall essence drop rates',()=>{
 const tierOne=V33_EQUIPMENT_RECIPES.filter(recipe=>recipe.v33EquipmentTier==='T1');
 equal(new Set(tierOne.map(recipe=>recipe.classId)).size,CLASSES.length,'all class families have T1 recipes');
 ok(CLASSES.every(row=>tierOne.some(recipe=>recipe.classId===row.id)),'every class has the common rare binding requirement');
 ok(tierOne.every(recipe=>recipe.inputs.some(input=>input.itemId==='VERDANT_BINDING_RESIN'&&input.quantity===1)),'all T1 equipment requires one Verdant Binding Resin');
 const resin=ALCHEMY_RECIPES.find(recipe=>recipe.id==='BREW_VERDANT_BINDING_RESIN');
 ok(!!resin&&resin.inputs.some(input=>input.itemId==='ASTERFALL_BOTANICAL_ESSENCE'&&input.quantity===1),'rare Asterfall essence is a required resin ingredient');
 for(const zone of ['GREENFIELDS','SILVERBROOK','IRONWOOD','OLD_MINES'])
  equal(HERBALISM_ESSENCE_BY_ZONE[zone].baseChance,.02,zone+' base drop chance doubled to 2%');
 equal(HERBALISM_ESSENCE_BY_ZONE.KINGS_ROAD.baseChance,.025,'King\'s Road base chance doubled to 2.5%');
 // These previously read HERBALISM_ESSENCE_BY_ZONE.SUNSCAR and .FROSTMARCH, which have never been
 // keys of that map: it is keyed by zone id, so the Sunscar and Frostmarch chapters appear as their
 // individual zones. Reading the missing keys threw before any later assertion in this file ran.
 for(const [zone,rate] of [['THAWGATE',.0175],['WHITEPINE_REACH',.0175],['SHIVERLAKE',.0175],['WYRMSPINE',.0175],['ASHLANDS',.02]] as const)
  equal(HERBALISM_ESSENCE_BY_ZONE[zone].baseChance,rate,zone+' higher-tier essence rate unchanged');
 // The Sunscar zones carry no rare botanical find: SUNSCAR_BOTANICAL_ESSENCE had no consumer and
 // the drop was retired. The item stays registered for unsynced offline saves.
 for(const zone of ['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN'])
  ok(!HERBALISM_ESSENCE_BY_ZONE[zone],zone+' has no rare botanical essence');
 ok(HERB_ITEMS.some(item=>item.id==='SUNSCAR_BOTANICAL_ESSENCE'),'retired Sunscar essence stays a registered item');
 ok(!Object.values(HERBALISM_ESSENCE_BY_ZONE).some(source=>source.itemId==='SUNSCAR_BOTANICAL_ESSENCE'),'no zone still rolls it');
});

/** Herbs one Dewleaf Draught takes; read from the recipe so a rebalance does not break the custody tests. */
const HERBS=alchemyRecipeDef(R)!.inputs[0].quantity;
function supplied(batches=10){let s=fresh();s.character!.gold=10000;s.inventory.stacks=[{itemId:'DEWLEAF',quantity:batches*HERBS},{itemId:'VERDANT_BINDING_RESIN',quantity:batches}];return s;}
const qty=(s:GameState,id:string)=>storedQuantity([...s.inventory.stacks,...s.bank.stacks,...s.overflow.stacks],id);

// Counts are derived from the Equipment 2.0 additions rather than hardcoded: HERB_NODES splices in
// EQ2_HERB_NODES and ALCHEMY_RECIPES splices in EQ2_ALCHEMY_RECIPES, so the previous literals (11
// nodes, 25 recipes) went stale the moment 2.0 content landed.
test('catalog has the authored regional herb nodes plus the 2.0 beds, twelve potions and eight equipment infusions',()=>{equal(HERB_NODES.length,14+EQ2_HERB_NODES.length,'nodes');equal(POTIONS.length,12,'potions');equal(ALCHEMY_EQUIPMENT_INFUSIONS.length,8,'equipment infusions');equal(ALCHEMY_RECIPES.length,28+EQ2_ALCHEMY_RECIPES.length,'recipes');equal(new Set(ITEMS.map(i=>i.id)).size,ITEMS.length,'item IDs unique');equal(new Set(ALCHEMY_RECIPES.map(r=>r.id)).size,ALCHEMY_RECIPES.length,'recipeIDs');});
test('healing potions have 20/35/50% HP recovery, fivefold crafting costs and triple XP',()=>{
 const expected=[
  {id:'DEWLEAF_DRAUGHT',healing:.20,materials:[{itemId:'DEWLEAF',quantity:15},{itemId:'VERDANT_BINDING_RESIN',quantity:1}],gold:30,xp:255},
  {id:'RIVERHEART_DRAUGHT',healing:.35,materials:[{itemId:'RIVER_MINT',quantity:35},{itemId:'IRONWOOD_BINDING_RESIN',quantity:1}],gold:145,xp:1320},
  {id:'OATHBLOOM_DRAUGHT',healing:.50,materials:[{itemId:'DEWLEAF',quantity:30},{itemId:'OATHBLOSSOM',quantity:15},{itemId:'SUNSCAR_DUNE_BINDER',quantity:1}],gold:480,xp:4500},
 ] as const;
 for(const entry of expected){
  const potion=POTIONS.find(p=>p.id===entry.id)!;
  ok(potion.effect.kind==='healing',entry.id+' is healing');
  if(potion.effect.kind==='healing')equal(potion.effect.maxHpFraction,entry.healing,entry.id+' HP fraction');
  const recipe=alchemyRecipeDef('BREW_'+entry.id)!;
  equal(recipe.inputs,entry.materials,entry.id+' ingredients');
  equal(recipe.gold,entry.gold,entry.id+' gold');
  equal(recipe.xp,entry.xp,entry.id+' 3× Alchemy XP');
  equal(recipe.output.quantity,1,entry.id+' single output');
 }
 equal(alchemyRecipeDef('BREW_VIGOR_TONIC')!.gold,70,'tonic Gold now uses ×5 premium combat cost');
 equal(alchemyRecipeDef('BREW_VIGOR_TONIC')!.xp,480,'tonic XP now uses ×3 combat reward');
 equal(alchemyRecipeDef('BREW_VIGOR_TONIC')!.inputs,[{itemId:'DEWLEAF',quantity:30},{itemId:'VERDANT_BINDING_RESIN',quantity:1},{itemId:'HOLY_WATER',quantity:3},{itemId:'TEMPERING_DUST',quantity:4}],'tonic costs ×5 herbs, one resin of its tier, exactly three Holy Water and four Tempering Dust');
 equal(alchemyRecipeDef('BREW_VERDANT_BINDING_RESIN')!.xp,95,'infusion XP is unchanged');
});
test('T2 healing uses 35 River Mint without Dewleaf and all T2 potions are Dewleaf-free',()=>{
 const riverheart=alchemyRecipeDef('BREW_RIVERHEART_DRAUGHT')!;
 equal(riverheart.inputs,[{itemId:'RIVER_MINT',quantity:35},{itemId:'IRONWOOD_BINDING_RESIN',quantity:1}],'new Riverheart ingredient requirement');
 for(const potion of POTIONS.filter(row=>row.tier===2)){
  for(const recipe of ALCHEMY_RECIPES.filter(row=>row.output.itemId===potion.id)){
   ok(recipe.inputs.every(input=>input.itemId!=='DEWLEAF'),recipe.id+' does not require a T1 herb');
  }
 }
 const state=skilled(fresh(),'alchemy',25);
 state.character!.gold=10000;
 state.inventory.stacks=[{itemId:'RIVER_MINT',quantity:35},{itemId:'IRONWOOD_BINDING_RESIN',quantity:1}];
 const availability=alchemyAvailability(state,riverheart.id);
 ok(availability.ready,'a T2 player can brew Riverheart with no Dewleaf');
 equal(availability.maxBatches,1,'available quantity matches the 35 Mint requirement');
 const started=startAlchemyBatch(state,riverheart.id,1,T);
 equal(started.activity?.brew?.inputsPerBatch,riverheart.inputs,'escrow contains River Mint and one resin');
 equal(qty(started,'RIVER_MINT'),0,'all 35 River Mint are reserved');
 const cancelled=stopActivity(started);
 equal(qty(cancelled,'RIVER_MINT'),35,'cancelling returns exactly 35 River Mint');
 equal(qty(cancelled,'IRONWOOD_BINDING_RESIN'),1,'cancelling returns the resin');
});
test('previous Riverheart draught ingredient reservations stay loadable and cannot be forged',()=>{
 const recipe=alchemyRecipeDef('BREW_RIVERHEART_DRAUGHT')!;
 for(const ingredients of [
  [{itemId:'DEWLEAF',quantity:15},{itemId:'RIVER_MINT',quantity:15}],
  [{itemId:'DEWLEAF',quantity:3},{itemId:'RIVER_MINT',quantity:3}],
 ]){
  const reserved={version:1 as const,recipeId:recipe.id,totalBatches:2,remainingBatches:1,
   inputsPerBatch:ingredients,goldPerBatch:110,outputPerBatch:{...recipe.output},cycleSeconds:recipe.seconds,xpPerBatch:recipe.xp};
  equal(normalizeAlchemyBatch(reserved,recipe.id).inputsPerBatch,ingredients,'previously paid Dewleaf and Mint are preserved');
  throws(()=>normalizeAlchemyBatch({...reserved,inputsPerBatch:[{itemId:'DEWLEAF',quantity:16},{itemId:'RIVER_MINT',quantity:15}]},recipe.id),'reject invented escrow amounts');
 }
});
test('potions and tonics cost one resin of their tier, and brews paid before the change still load',()=>{
 for(const potion of POTIONS){
  const recipe=alchemyRecipeDef(potion.id)!,seal={1:'VERDANT_BINDING_RESIN',2:'IRONWOOD_BINDING_RESIN',3:'SUNSCAR_DUNE_BINDER'}[potion.tier];
  equal(recipe.inputs.find(input=>input.itemId===seal)?.quantity,1,potion.id+' resin cost');
  const paid=recipe.inputs.filter(input=>input.itemId!==seal);
  const reserved={version:1 as const,recipeId:recipe.id,totalBatches:2,remainingBatches:1,inputsPerBatch:paid,goldPerBatch:recipe.gold,outputPerBatch:{...recipe.output},cycleSeconds:recipe.seconds,xpPerBatch:recipe.xp};
  equal(normalizeAlchemyBatch(reserved,recipe.id).inputsPerBatch,paid,'resin-free escrow is preserved');
 }
 const id='BREW_VERDANT_BINDING_RESIN',recipe=alchemyRecipeDef(id)!;
 const paid=[{itemId:'DEWLEAF',quantity:5},{itemId:'MOSS_FIBER',quantity:12},{itemId:'WISP_DUST',quantity:3},{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:1}];
 equal(normalizeAlchemyBatch({version:1,recipeId:id,totalBatches:1,remainingBatches:1,inputsPerBatch:paid,goldPerBatch:recipe.gold,outputPerBatch:{...recipe.output},cycleSeconds:90,xpPerBatch:95},id).inputsPerBatch,paid,'Moss Fiber escrow is preserved');
});
test('Ironwood Binding Resin resolves canonical and legacy item-ID aliases without unknown recipe errors',()=>{
 const id='BREW_IRONWOOD_BINDING_RESIN',recipe=alchemyRecipeDef(id)!;
 ok(!!recipe&&recipe.output.itemId==='IRONWOOD_BINDING_RESIN','Ironwood resin is an Alchemy recipe');
 equal(alchemyRecipeDef('IRONWOOD_BINDING_RESIN')?.id,id,'item-ID shortcut resolves canonical brew');
 equal(recipe.inputs,[{itemId:'IRONWOOD_LOG',quantity:6},{itemId:'THORN_SAP',quantity:6},{itemId:'IRONWOOD_FANG',quantity:2}],'T2 resin uses six logs, six sap and two Ironwood Wolf fangs');
 equal(recipe.output,{itemId:'IRONWOOD_BINDING_RESIN',quantity:1},'one resin per brew');
 equal(recipe.xp,200,'T2 resin grants 200 base Alchemy XP');
 let state=skilled(fresh(),'alchemy',8);
 state.character!.gold=1000;
 state.inventory.stacks=recipe.inputs.map(input=>({...input}));
 const status=alchemyAvailability(state,'IRONWOOD_BINDING_RESIN');
 ok(status.ready,'legacy item-ID shortcut is craftable when materials and level are met');
 const brewed=startAlchemyBatch(state,'IRONWOOD_BINDING_RESIN',1,T);
 equal(brewed.activity?.targetId,id,'save canonical recipe target even when shortcut used alias');
 equal(brewed.activity?.brew?.recipeId,id,'escrow retains canonical recipe ID');
 equal(normalizeAlchemyBatch(brewed.activity!.brew,id).recipeId,id,'reservation remains loadable');
 const viaCommand=executeGameCommand(state,{type:'alchemy_start',args:{id:'IRONWOOD_BINDING_RESIN'}},T).state;
 equal(viaCommand.activity?.targetId,id,'the Alchemy command accepts an item-ID shortcut and normalizes the target');
 const canonical=executeGameCommand(state,{type:'alchemy_start',args:{id}},T).state;
 equal(canonical.activity?.targetId,id,'the canonical Ironwood Resin brew no longer reports an unknown recipe');
});
/** One of these seals every potion of its tier. */
const SEALS=['VERDANT_BINDING_RESIN','IRONWOOD_BINDING_RESIN','SUNSCAR_DUNE_BINDER'];
test('combat tonic premium balance preserves base infusion economics and old paid reservations',()=>{
 for(const row of ALCHEMY_RECIPES){
  if(!POTIONS.some(p=>p.id===row.output.itemId))continue;
  const source=ALCHEMY_RECIPES.find(r=>r.id===row.id)!;
  ok(source.inputs.filter(i=>i.itemId!=='HOLY_WATER'&&i.itemId!=='TEMPERING_DUST'&&!SEALS.includes(i.itemId)).every(i=>i.quantity%5===0),'base combat ingredients retain ×5 scaling');
  if(POTIONS.find(p=>p.id===source.output.itemId)?.effect.kind==='preparation')equal(source.inputs.slice(-2),[{itemId:'HOLY_WATER',quantity:3},{itemId:'TEMPERING_DUST',quantity:4}],'each tonic uses exact fixed reagents');
  ok(source.xp>0&&source.gold>0,'all combat consumables award XP and cost Gold');
 }
 for(const id of ['BREW_VIGOR_TONIC','BREW_GREATER_VIGOR_TONIC','BREW_OATH_WARD_TONIC_ASHLANDS']){
  const current=alchemyRecipeDef(id)!;
  // Brews paid at the old base price never held a resin.
  const legacy={version:1 as const,recipeId:id,totalBatches:2,remainingBatches:2,
   inputsPerBatch:current.inputs.filter(row=>row.itemId!=='HOLY_WATER'&&row.itemId!=='TEMPERING_DUST'&&!SEALS.includes(row.itemId)).map(row=>({...row,quantity:row.quantity/5})), 
   goldPerBatch:Math.ceil(current.gold/5),outputPerBatch:{...current.output},cycleSeconds:current.seconds,xpPerBatch:current.xp/3};
  equal(normalizeAlchemyBatch(legacy,id).inputsPerBatch,legacy.inputsPerBatch,id+' old escrow is preserved');
 }
 equal(alchemyRecipeDef('BREW_IRONWOOD_BINDING_RESIN')!.xp,200,'Ironwood binding XP remains at its own 200 XP rate (not healing-potion tripled)');
});
test('T1/T2/T3 potions include Damage, Defense, Support and Healing with shared level unlocks',()=>{
 const tiers=[1,2,3] as const;
 for(const tier of tiers){
  const rows=POTIONS.filter(p=>p.tier===tier);
  equal(rows.length,4,'exactly four distinct potions in tier '+tier);
  const unlock=POTION_TIER_UNLOCK_LEVELS[tier];
  for(const potion of rows){
   const recipe=alchemyRecipeDef('BREW_'+potion.id)!;
   ok(!!recipe,potion.id+' has base recipe');
   equal(recipe.level,unlock,potion.id+' same-tier level gate');
   ok(recipe.inputs.length>0&&recipe.inputs.every(row=>HERB_NODES.some(node=>node.itemId===row.itemId)||['HOLY_WATER','TEMPERING_DUST','GLOAM_DUST',SEALS[tier-1]].includes(row.itemId)),potion.id+' uses valid reagents');
  }
  const draught=rows.find(p=>p.effect.kind==='healing')!;
  ok(draught.effect.kind==='healing','one healing draught');
  const values=rows.filter(p=>p.effect.kind==='preparation').map(p=>p.effect);
  ok(values.length===3,'three role tonics');
  const dmg=values.find(e=>e.kind==='preparation'&&e.damageDealtFraction===[.05,.10,.15][tier-1]);
  const ward=values.find(e=>e.kind==='preparation'&&e.damageReductionFraction===[.05,.10,.15][tier-1]);
  // The support tonic was reworked from separate healing- and shield-strength fractions onto a
  // single abilityPowerFraction, which scales class skill damage, healing and shielding together
  // (see each Harmony tonic's description). This assertion still described the superseded model and
  // was unreachable behind the HERBALISM_ESSENCE_BY_ZONE crash above.
  const harmony=values.find(e=>e.kind==='preparation'&&e.abilityPowerFraction===[.10,.20,.30][tier-1]);
  ok(!!dmg&&!!ward&&!!harmony,'damage defense and support variants');
  if(harmony?.kind==='preparation'){
   equal(harmony.damageDealtFraction,[.02,.04,.06][tier-1],'support damage');
   equal(harmony.healingStrengthFraction,0,'support healing folded into ability power');
   equal(harmony.shieldStrengthFraction,0,'support shielding folded into ability power');
  }
 }
});
test('Tonics are never drunk on their own: ordinary use cannot consume an item or grant old preparation buffs',()=>{
 const state=fresh();state.inventory.stacks.push({itemId:'VIGOR_TONIC',quantity:1},{itemId:'WARD_TONIC',quantity:1},{itemId:'HARMONY_TONIC',quantity:1});
 const before=JSON.stringify(state);
 for(const id of ['VIGOR_TONIC','WARD_TONIC','HARMONY_TONIC'])throws(()=>usePotion(state,id),'HP menu');
 equal(JSON.stringify(state),before,'no ordinary tonic use consumes resources');
 const old={itemId:'OATH_WARD_TONIC',remainingEncounters:30};
 const buff=preparationEffects(old);
 equal([buff.attack,buff.outgoing,buff.damage,buff.healing,buff.shielding],[1,1,1,1,1],'old saved combat preparations cannot buff hunts or bosses');
});
test('Older tonic brewing escrow remains loadable after recipe ingredient changes',()=>{
 const original=alchemyRecipeDef('BREW_VIGOR_TONIC')!;
 const saved={version:1 as const,recipeId:original.id,totalBatches:2,remainingBatches:1,
  inputsPerBatch:[{itemId:'DEWLEAF',quantity:2},{itemId:'RIVER_MINT',quantity:2}],
  goldPerBatch:10,outputPerBatch:{itemId:'VIGOR_TONIC',quantity:1},cycleSeconds:75,xpPerBatch:115};
 equal(normalizeAlchemyBatch(saved,original.id).inputsPerBatch,saved.inputsPerBatch,'preserve reserved ingredients without repricing');
 throws(()=>normalizeAlchemyBatch({...saved,inputsPerBatch:[{itemId:'DEWLEAF',quantity:9999},{itemId:'RIVER_MINT',quantity:2}]},original.id),'prevent forged ingredient refund');
});
// Every herb node's item must be consumed somewhere, but not necessarily by Alchemy: the
// Equipment 2.0 fibre beds (Thorn, Dune and Soul Fibre, Saffron Reed, Frostflax) are spliced into
// HERB_NODES and feed smithing/tailoring processing in the Forge instead. This assertion checked
// ALCHEMY_RECIPES alone and was unreachable behind the crash above.
for(const herb of HERB_NODES){test(`${herb.id}: reachable region, item and recipe uses; no missing-tool penalty`,()=>{ok(WORLD_ZONES.some(z=>z.id===herb.zoneId),'real zone');equal(itemDef(herb.itemId).type,'material','item');ok(RECIPES.some(r=>r.inputs.some(i=>i.itemId===herb.itemId)),'use');close(gatheringPacing(fresh(),herb).timeMultiplier,herb.difficultyMultiplier,'hand picking adds nothing to the node difficulty');});}
// The no-vendor-arbitrage rule holds for every brew. The remaining shape checks (a potion's
// reagents, a rare-plus infusion output, a >=60s single-item result) describe potions and regional
// equipment infusions only: ALCHEMY_RECIPES also carries the Equipment 2.0 alchemical components
// (EQ2_ALCHEMY_RECIPES), which are tier-banded processing jobs with their own 40-48s timings and
// may yield more than one unit. Those assertions ran against 2.0 components and were unreachable
// behind the HERBALISM_ESSENCE_BY_ZONE crash above.
const ESSENCE_SINK_IDS=new Set(['CONCENTRATE_BOTANICAL_ESSENCE','REFINE_MINERAL_ESSENCE','DISTILL_ASTERFALL_ESSENCES']);
for(const r of ALCHEMY_RECIPES){test(`${r.id}: craft and sell cannot create free Gold from the inputs`,()=>{const output=itemDef(r.output.itemId),potion=POTIONS.some(p=>p.id===r.output.itemId),infusion=ALCHEMY_EQUIPMENT_INFUSIONS.some(row=>row.id===r.output.itemId),eq2Component=EQ2_ALCHEMY_RECIPES.some(row=>row.id===r.id),essenceSink=ESSENCE_SINK_IDS.has(r.id);ok(potion||infusion||eq2Component||essenceSink,'registered output');const inputValue=r.inputs.reduce((sum,i)=>sum+itemDef(i.itemId).value*i.quantity,0);ok(output.value*r.output.quantity<inputValue+r.gold,'no vendor arbitrage');if(eq2Component){ok(output.type==='material','2.0 component is a material');ok(r.seconds>0&&r.output.quantity>=1,'2.0 component has a finite timed result');return;}if(essenceSink){ok(output.type==='material','essence sink produces a material');ok(r.seconds>=60&&r.output.quantity>=1,'essence sink has a finite timed result');return;}ok(potion?r.inputs.every(i=>HERB_NODES.some(node=>node.itemId===i.itemId)||['HOLY_WATER','TEMPERING_DUST','GLOAM_DUST',...SEALS].includes(i.itemId)):output.type==='material'&&output.rarity!=='common','regional infusion is a rare-plus material');// Bulk batches are allowed (BREW_VERDANT_BINDING_RESIN_BULK yields five), so the rule is that a
// brew is finitely timed and that a multi-unit batch is never a per-unit time shortcut.
ok(r.seconds>=60&&r.output.quantity>=1,'finite timed result');ok(r.seconds/r.output.quantity>=60,'bulk batch is not a time shortcut');});}
// The skill roster grows with new professions (the Forge skill took it from 11 to 12), so assert
// the invariant rather than the literals this test used to pin: every class starts with the same
// class-independent roster, and the account skill level is the roster plus one combined Combat skill.
for(const c of CLASSES)test(`${c.id}: two new professions are genuine, class-independent level-one skills`,()=>{const s=createCharacter(newGame(T),c.id,'Tester');equal(s.skills.length,createCharacter(newGame(T),CLASSES[0].id,'Tester').skills.length,'account skills are class-independent');equal(accountSkillLevel(s),s.skills.length+1,'account skill level is the roster plus combined Combat');ok(s.skills.every(k=>k.level===1),'every profession starts at level one');ok(s.skills.some(k=>k.skillId==='alchemy')&&s.skills.some(k=>k.skillId==='herbalism'),'both');});
test('first herb can be gathered immediately; a partial action has no XP or item payout',()=>{const s=startGathering(fresh(),'DEWLEAF_PATCH',T),cycle=activityCycleSeconds(s);const r=previewActivityReward(s,T+cycle*500);equal([r.xp,r.kills,r.items.length],[0,0,0],'no partial payout');equal(claimActivity(s,T+cycle*1000+1).reward.kills,1,'one harvest');});
test('Herbalism grants its own XP, not combat, class or Alchemy XP',()=>{const s=startGathering(fresh(),'DEWLEAF_PATCH',T),next=claimActivity(s,T+600000).state;ok(next.skills.find(k=>k.skillId==='herbalism')!.xp>0,'herbXP');equal(next.skills.find(k=>k.skillId==='alchemy')!.xp,0,'not alchemy');equal(next.character!.xp,0,'not combat');equal(next.character!.classSkills,s.character!.classSkills,'not class');});
test('skill and region gates both apply',()=>{throws(()=>startGathering(fresh(),'RIVER_MINT_BED',T),'skill');let s=skilled(fresh(),'herbalism',8);throws(()=>startGathering(s,'RIVER_MINT_BED',T),'location');s={...s,currentRegionId:'SILVERBROOK',character:{...s.character!,level:5}};equal(startGathering(s,'RIVER_MINT_BED',T).activity!.kind,'herbalism','right zone');});
test('Herbalism retains fractional yields and matches split claims',()=>{const s=startGathering(fresh(),'DEWLEAF_PATCH',T);const all=claimActivity(s,T+3600000).state;let parts=s;for(let t=10000;t<=3600000;t+=10000)parts=claimActivity(parts,T+t).state;equal(qty(parts,'DEWLEAF'),qty(all,'DEWLEAF'),'yield');equal(parts.skills,all.skills,'XP');close(parts.activity!.progressFraction!,all.activity!.progressFraction!,'partial');});
test('late Herbalism halves the cycle and XP per action, without changing node identity, yield or difficulty',()=>{
 const later=new Set(['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE','ASHLANDS']);
 for(const node of HERB_NODES){const old=herbalismNodeForActivity(node.id)!;ok(!!old,node.id+' retained legacy definition');
  equal(node,{...old,seconds:later.has(node.zoneId)?old.seconds/2:old.seconds,xp:later.has(node.zoneId)?Math.round(old.xp/2):old.xp},node.id+' pace-only change');
  ok(Math.abs(node.xp/node.seconds/(old.xp/old.seconds)-1)<=.004,node.id+' XP per second stable within .4%');
 }
 equal(HERB_NODES.find(node=>node.id==='SUNSCALE_BLOOM')!.seconds,92,'Sunscale authored cycle halved');
});
test('new and reserved old Sunscar sessions settle and display their respective pace, including save roundtrip and trusted credits',()=>{
 const ready=skilled(fresh(),'herbalism',40);
 const atSunscar={...ready,currentRegionId:'SAFFRON_GATE',character:{...ready.character!,level:45,xp:characterTotalXpAtLevel(45)},defeatedBossIds:['FALLEN_KNIGHT'],exploredRouteIds:['SCOUT_KINGS_ROAD']};
 const newer=startGathering(atSunscar,'SUNSCALE_BLOOM',T);
 equal(newer.activity!.herbalismPaceVersion,2,'new activity reserves V2');
 const old={...newer,activity:{...newer.activity!,herbalismPaceVersion:undefined}};
 const oldCycle=activityCycleSeconds(old,T),newCycle=activityCycleSeconds(newer,T);
 close(oldCycle,newCycle*2,'old saved activity still takes original time');
 const oldView=activeGatheringRuntimeProjection(old,T)!,newView=activeGatheringRuntimeProjection(newer,T)!;
 close(newView.itemsPerHour,oldView.itemsPerHour*2,'materials per hour doubles');
 ok(Math.abs(newView.xpPerHour/oldView.xpPerHour-1)<=.004,'same XP per hour');
 const preview=gatheringBalanceProjection(atSunscar,HERB_NODES.find(n=>n.id==='SUNSCALE_BLOOM')!,1,T);
 close(preview.cycleSeconds,newCycle,'next start forecast matches fresh activity');
 const end=T+Math.ceil(oldCycle*4000)+5;
 const before=previewActivityReward(old,end),after=previewActivityReward(newer,end);
 equal([before.kills,after.kills],[4,8],'same elapsed work yields four legacy/eight new actions');
 equal(after.items.find(row=>row.itemId==='SUNSCALE')?.quantity,before.items.find(row=>row.itemId==='SUNSCALE')!.quantity*2,'ordinary herb yield doubled');
 ok(Math.abs(after.xp-before.xp)<=8,'completed XP approximately equal');
 for(const [state,version] of [[old,undefined],[newer,2]] as const){
  const saved=migrateSave(JSON.parse(JSON.stringify(state)));
  equal(saved.activity?.herbalismPaceVersion,version,'save preserves actual rule');
  close(activityCycleSeconds(saved,T),activityCycleSeconds(state,T),'roundtrip pace');
  const credited=executeGameCommand(saved,{type:'claim'},end);
  const event=credited.contributions.find(row=>row.kind==='gathering')!;
  equal(event.herbalismPaceVersion,version,'trusted contribution retains same rule');
  equal(event.units,version===2?8:4,'trusted contribution action count');
  const target=herbalismNodeForActivity(event.contentId,event.herbalismPaceVersion)!;
  close(event.units*target.seconds,4*herbalismNodeForActivity('SUNSCALE_BLOOM')!.seconds,'weighted effort unchanged');
 }
});
test('Herbalism level cap does not prevent useful harvesting',()=>{const s=startGathering(skilled(fresh(),'herbalism',100),'DEWLEAF_PATCH',T),r=claimActivity(s,T+600000);equal(r.reward.xp,0,'cappedXP');ok(qty(r.state,'DEWLEAF')>0,'items continue');equal(professionSkillView(r.state,'herbalism').remainingXp,0,'mastered view');});
test('no recipe count accepts a negative, fractional, infinite or excessive batch order',()=>{for(const count of [0,-1,.5,NaN,Infinity,MAX_ALCHEMY_BATCHES+1])throws(()=>startAlchemyBatch(supplied(100),R,count,T),String(count));});
test('invalid recipe and invalid times fail atomically',()=>{const s=supplied(),raw=JSON.stringify(s);throws(()=>legacyAlchemyBatch(s,'UNKNOWN',1,T),'unknown');throws(()=>legacyAlchemyBatch(s,R,1,NaN),'time');throws(()=>legacyAlchemyBatch(s,R,1,-1),'negative');equal(JSON.stringify(s),raw,'pure');});
test('reservation uses Inventory then shared Bank, and charges character Gold exactly once',()=>{let s=supplied(1);s.bank.stacks=[{itemId:'DEWLEAF',quantity:4*HERBS},{itemId:'VERDANT_BINDING_RESIN',quantity:4}];const n=legacyAlchemyBatch(s,R,4,T);equal(qty(n,'DEWLEAF'),HERBS,'four brews reserved');equal(n.inventory.stacks,[],'inventory first');equal(n.bank.stacks,[{itemId:'DEWLEAF',quantity:HERBS},{itemId:'VERDANT_BINDING_RESIN',quantity:1}],'bank used after inventory');equal(n.character!.gold,10000-4*alchemyRecipeDef(R)!.gold,'paid once for four brews');equal(n.skills,s.skills,'no XP at start');equal(qty(n,'DEWLEAF_DRAUGHT'),0,'no free output');equal(n.activity!.brew!.remainingBatches,4,'reservation');});
test('duplicate material stacks are consumed correctly rather than over-counted',()=>{const s=supplied();s.inventory.stacks=[{itemId:'DEWLEAF',quantity:4},{itemId:'DEWLEAF',quantity:2*HERBS-4},{itemId:'VERDANT_BINDING_RESIN',quantity:1},{itemId:'VERDANT_BINDING_RESIN',quantity:1}];const n=legacyAlchemyBatch(s,R,2,T);equal(n.inventory.stacks,[],'both');});
test('insufficient ingredients or Gold leaves original save untouched',()=>{const s=supplied(1),raw=JSON.stringify(s);throws(()=>legacyAlchemyBatch(s,R,2,T),'missing');s.character!.gold=0;const after=JSON.stringify(s);throws(()=>legacyAlchemyBatch(s,R,1,T),'Gold');equal(JSON.stringify(s),after,'unchanged');ok(raw!==after,'fixture intentional change');});
test('Alchemy XP only appears for completed brews; completed finite order stops',()=>{const s=legacyAlchemyBatch(supplied(2),R,2,T),recipe=alchemyRecipeDef(R)!;const brewMs=Math.round(s.activity!.brew!.cycleSeconds*1000);equal(previewActivityReward(s,T+brewMs-1).xp,0,'not completed');let r=claimActivity(s,T+brewMs);equal(r.reward.craftingActions,1,'one');equal(r.reward.kills,0,'not kill');equal(r.reward.xp,recipe.xp,'XP');equal(qty(r.state,'DEWLEAF_DRAUGHT'),1,'one potion');r=claimActivity(r.state,T+brewMs*2);equal(r.state.activity,null,'finished');equal(qty(r.state,'DEWLEAF_DRAUGHT'),2,'two');equal(r.state.character!.gold,10000-2*alchemyRecipeDef(R)!.gold,'no second payment');equal(r.state.character!.xp,0,'no combatXP');ok(rewardHasProgress(r.reward),'summary');});
test('brewing preview is pure, including escrow and source stacks',()=>{const s=legacyAlchemyBatch(supplied(),R,10,T),before=JSON.stringify(s);previewActivityReward(s,T+180000);equal(JSON.stringify(s),before,'preview pure');});
test('identical and earlier settlement times never repeat brewing rewards',()=>{const s=claimActivity(legacyAlchemyBatch(supplied(),R,10,T),T+120000).state;equal(claimActivity(s,T+120000).state,s,'same');equal(claimActivity(s,T+119000).state,s,'earlier');});
test('cancelling before completion refunds every reserved herb and coin without XP',()=>{const original=supplied(3),started=legacyAlchemyBatch(original,R,3,T);const halfBrewMs=Math.floor(started.activity!.brew!.cycleSeconds*1000/2);const s=stopActivity(claimActivity(started,T+halfBrewMs).state);equal(qty(s,'DEWLEAF'),3*HERBS,'all herbs');equal(s.character!.gold,10000,'allGold');equal(s.skills,original.skills,'no XP');equal(qty(s,'DEWLEAF_DRAUGHT'),0,'no potions');});
test('brewing starts directly from another activity and reserves the available AFK run',()=>{const active=startCombat(supplied(),'MOSS_RAT',T),next=executeGameCommand(active,{type:'alchemy_start',args:{id:R,batches:1}},T+60_000).state;equal(next.activity?.kind,'alchemy','active hunt is replaced');equal(next.activity?.brew?.remainingBatches,10,'legacy batches:1 remains automatic for older app builds');});
test('explicit alchemy quantity reserves only selected brews and rejects over-budget orders',()=>{
 const ready=supplied(6),count=3;
 const result=executeGameCommand(ready,{type:'alchemy_start',args:{id:R,batches:count,batchMode:'selected'}},T).state;
 equal(result.activity?.brew?.totalBatches,3,'selected three brews are reserved');
 const legacy=executeGameCommand(ready,{type:'alchemy_start',args:{id:R,batches:1}},T).state;
 equal(legacy.activity?.brew?.totalBatches,6,'legacy single placeholder still reserves the entire AFK run');
 equal(qty(result,'DEWLEAF'),3*HERBS,'unselected herbs remain available');
 equal(result.character!.gold,10000-3*alchemyRecipeDef(R)!.gold,'Gold is charged for exactly three brews');
 throws(()=>executeGameCommand(ready,{type:'alchemy_start',args:{id:R,batches:7,batchMode:'selected'}},T),'cannot order more brews than affordable materials');
 for(const invalid of [0,-1,1.2,NaN,Infinity])throws(()=>executeGameCommand(ready,{type:'alchemy_start',args:{id:R,batches:invalid,batchMode:'selected'}},T),'invalid selected quantity is rejected');
});
test('cancelling after two and a half brews returns only unfinished batches',()=>{const brewing=legacyAlchemyBatch(supplied(5),R,5,T);const twoAndAHalfMs=Math.floor(brewing.activity!.brew!.cycleSeconds*2500);const r=transitionActivity(brewing,T+twoAndAHalfMs);equal(qty(r.state,'DEWLEAF_DRAUGHT'),2,'two made');equal(qty(r.state,'DEWLEAF'),3*HERBS,'three returned including partial');equal(r.state.character!.gold,10000-2*alchemyRecipeDef(R)!.gold,'two paid');equal(r.state.skills.find(k=>k.skillId==='alchemy')!.xp,alchemyRecipeDef(R)!.xp*2,'completed XP');equal(stopActivity(r.state),r.state,'no second refund');});
test('full Inventory and Bank safely route products and refunds to overflow',()=>{const original=supplied(2);const started=legacyAlchemyBatch(original,R,2,T);started.inventory.capacity=0;started.bank.capacity=0;const settled=claimActivity(started,T+Math.round(started.activity!.brew!.cycleSeconds*1000)).state;equal(settled.overflow.stacks,[{itemId:'DEWLEAF_DRAUGHT',quantity:1}],'product safe');const stopped=stopActivity(settled);equal(qty(stopped,'DEWLEAF'),HERBS,'refund safe');ok(stopped.overflow.expiresAtMs!>T,'existing overflow timer');});
test('brew is not an instant craft shortcut; another instant craft cannot run in its slot',()=>{throws(()=>craftRecipe(supplied(),R,T),'timed only');throws(()=>craftRecipe(legacyAlchemyBatch(supplied(),R,1,T),'SMELT_COPPER_INGOT',T),'workstation busy');});
test('partial brew survives a save round trip with the same refund and finish result',()=>{const s=claimActivity(legacyAlchemyBatch(supplied(4),R,4,T),T+85000).state;const copy=migrateSave(JSON.parse(JSON.stringify(s)));equal(copy.version,11,'schema');equal(copy.activity,migrateSave(s).activity,'reservation');equal(migrateSave(claimActivity(copy,T+240000).state),migrateSave(claimActivity(s,T+240000).state),'resume');});
test('malformed escrow fails safely instead of deleting paid materials',()=>{const s=legacyAlchemyBatch(supplied(),R,2,T);for(const mutation of [()=>delete (s.activity as any).brew,()=>s.activity!.brew!.remainingBatches=0,()=>s.activity!.brew!.inputsPerBatch=[]]){const clone=JSON.parse(JSON.stringify(s));mutation();throws(()=>migrateSave(s),'reject');Object.assign(s,clone);}const raw=JSON.parse(JSON.stringify(s));raw.activity.kind='mining';throws(()=>migrateSave(raw),'orphan');});
test('bad reserved timeline is rejected instead of awarding arbitrary partial work',()=>{const s=legacyAlchemyBatch(supplied(),R,2,T);for(const value of [NaN,-1,1,2]){const raw={...s,activity:{...s.activity,progressFraction:value}};throws(()=>migrateSave(raw),'badfraction');}throws(()=>migrateSave({...s,activity:{...s.activity,lastClaimAtMs:T-1}}),'clock');});
test('old saves get level-one Herbalism and Alchemy without backfilling invented XP',()=>{const old=JSON.parse(JSON.stringify(fresh()));old.version=8;old.skills=old.skills.filter((k:any)=>!['herbalism','alchemy'].includes(k.skillId));const s=migrateSave(old);equal(s.skills.filter(k=>['herbalism','alchemy'].includes(k.skillId)).map(k=>[k.level,k.xp]),[[1,0],[1,0]],'new skills');throws(()=>migrateSave({...s,version:12}),'future');});
test('Alchemy is sheltered in every season, with no gathering rewards',()=>{for(const seasonId of ['spring','summer','autumn','winter'] as const)for(const weatherId of ['rain','clear','frost','bloomwind'] as const){const e=environmentEffect('alchemy',{seasonId,weatherId});equal([e.actionTimeMultiplier,e.xpMultiplier,e.itemMultiplier],[1,1,1],'neutral');}});
test('skill screens give usable sources, gates, inventory counts and authentic rates',()=>{const s=fresh(),view=professionSkillView(s,'herbalism',T);equal(view.nodes[0].ready,true,'first ready');equal(view.nodes[1].ready,false,'second gated');// accountTotal sums every skill level; a fresh character has them all at 1, so derive it
// from the roster instead of restating a count that every newly added skill invalidates.
equal(view.accountTotal,s.skills.length+(s.character?1:0),'total');equal(view.nextUnlock!.level,8,'next');const recipe=alchemyRecipeView(s,R,5);equal(recipe.inputs[0].quantity,5*HERBS,'ingredients');equal(recipe.totalSeconds,Math.round(300*earlyActionTimeScale(1)),'time');equal(recipe.sources[0].nodes[0].id,'DEWLEAF_PATCH','source');});
test('later-region profession views use the normalized current region and expose source zones',()=>{let s=skilled(fresh(),'herbalism',46);s={...s,character:{...s.character!,level:50},currentRegionId:'FROSTMARCH',defeatedBossIds:['FALLEN_KNIGHT'],exploredRouteIds:['SCOUT_SUNSCAR']};const view=professionSkillView(s,'herbalism',T);ok(view.nodes.some(node=>node.id==='FROSTBELL_FLOWER'&&node.ready),'Frostmarch node ready');const recipe=alchemyRecipeView(s,'BREW_OATH_VIGOR_TONIC_FROSTMARCH');// Node zones are regions, never the chapter: FROSTMARCH names the chapter that
// THAWGATE and its siblings were promoted out of, so assert chapter membership.
ok(recipe.sources[0].nodes.some(node=>FROSTMARCH_CHAPTER_IDS.has(node.zoneId)),'regional source zone');});
test('mastery view shows no fictitious next level; brewing still works at cap',()=>{const s=legacyAlchemyBatch(skilled(supplied(),'alchemy',100),R,1,T),r=claimActivity(s,T+60000);equal(r.reward.xp,0,'cap');equal(qty(r.state,'DEWLEAF_DRAUGHT'),1,'product');equal(professionSkillView(r.state,'alchemy',T+60000).nextUnlock,undefined,'no unlock');});
test('displayed brewing cycle, XP and material requirements match reserved state',()=>{const s=legacyAlchemyBatch(supplied(),R,5,T),recipe=alchemyRecipeDef(R)!;const reserved=s.activity!.brew!.cycleSeconds;equal(activityCycleSeconds(s),reserved,'cycle');equal(reserved,recipe.seconds*earlyActionTimeScale(1),'reservation uses the early-pacing curve');equal(activityRate(s).xpPerHour,Math.floor(Math.floor(3600/reserved)*recipe.xp),'rate');equal(alchemyAvailability(s,R,1).maxBatches,5,'unreserved balance supports the remaining continuous run');});

test('healing potions cannot be drunk during ordinary hunts, and boss selection survives save normalization',()=>{
 const s=fresh();s.inventory.stacks.push({itemId:'DEWLEAF_DRAUGHT',quantity:2});
 throws(()=>usePotion(s,'DEWLEAF_DRAUGHT'),'boss-only healing');
 const selected=selectHealingPotion(s,'DEWLEAF_DRAUGHT');
 equal(selected.inventory.stacks,s.inventory.stacks,'selection must not consume any potion');
 equal(migrateSave(selected).character?.equippedHealingPotionId,'DEWLEAF_DRAUGHT','selection persists');
 equal(selectHealingPotion(selected,'none').character?.equippedHealingPotionId,undefined,'choice clears');
 throws(()=>selectHealingPotion(s,'WARD_TONIC'),'preparation tonic cannot be equipped as healing');
});
