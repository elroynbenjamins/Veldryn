import {skillAffinityModifiers} from '../src/core/class-skill-affinities';
import {EQUIPMENT_FORGE_GOLD_MULTIPLIER,EQUIPMENT_PRIMARY_MATERIAL_REDUCTION,T1_PRIMARY_MATERIAL_FACTOR,T2_T4_EQUIPMENT_CRAFT_XP_MULTIPLIER,T2_ADDITIONAL_EQUIPMENT_CRAFT_XP_MULTIPLIER,T3_T4_ADDITIONAL_EQUIPMENT_CRAFT_XP_MULTIPLIER,T3_T4_DUNEWOOD_REDUCTION_FACTOR,T3_SMITHING_DUNEWOOD_FINAL_FACTOR,T2_ALT_IRONWOOD_FANG_FACTOR,T2_ALT_TROLL_HIDE_FACTOR,EQUIPMENT_CRAFT_SKILL_BY_CLASS,TIER_CHARACTER_LEVEL_FLOOR,TIER_CRAFTING_LEVEL_FLOOR,V33_EQUIPMENT_RECIPES,v33EquipmentRecipeForItem} from '../src/content/equipment-recipes-v33';
import {GATHERING,RECIPES} from '../src/content/skills';
import {NOVICE_RECIPES,NOVICE_STAGE} from '../src/content/novice-sets';
import {recipeAvailability} from '../src/core/playability';
import {itemDef} from '../src/content/items';
import {equipmentCraftAvailability} from '../src/core/equipment-crafting-queue';
import {createCharacter,craftRecipe,newGame} from '../src/core/game';
import {equipmentCraftingPath} from '../src/core/equipment-crafting-path';
import {itemInspectModel} from '../src/core/item-inspect';
import {workingTowardItemSource} from '../src/core/working-toward';
import {MONSTERS} from '../src/content/monsters';
import {HERB_NODES} from '../src/content/herbalism';
import {combatBaselineProjection,dropExpectation,gatheringBalanceProjection} from '../src/core/balance-projection';
import {isV33EquipmentCraftingMaterial,v33EquipmentMaterialUse} from '../src/core/equipment-loot-v33';
import {ALCHEMY_EQUIPMENT_INFUSIONS} from '../src/content/alchemy';
import {increasedCraftingGoldCost,roundEquipmentCraftingGoldCost,reducedEquipmentCraftingGoldCost,balancedEquipmentCraftingGoldCost,EQUIPMENT_CRAFT_GOLD_REDUCTION} from '../src/content/crafting-gold-cost';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel,totalXpAtLevel} from '../src/core/progression';
import {EARLY_ACTION_FULL_PACE_LEVEL} from '../src/core/early-action-pacing';
import {nextEquipmentTierGoal} from '../src/core/equipment-tier-progression';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}

ok(V33_EQUIPMENT_RECIPES.length===1620,'All 1,620 V33 equipment pieces need a recipe');
ok(EQUIPMENT_FORGE_GOLD_MULTIPLIER===3,'The equipment forge gold multiplier must be exactly 3×');
ok(EQUIPMENT_PRIMARY_MATERIAL_REDUCTION===2,'Each equipment piece must cost two fewer primary resources');
ok(T2_T4_EQUIPMENT_CRAFT_XP_MULTIPLIER===1.25,'T2–T4 equipment forge XP must be increased by exactly 25%');
ok(T3_T4_DUNEWOOD_REDUCTION_FACTOR===0.8,'T3/T4 assembly Dunewood must be 20% below the recently tripled cost');
ok(roundEquipmentCraftingGoldCost(1286)===1300,'1286 Gold must round up to 1300');
ok(roundEquipmentCraftingGoldCost(1249)===1200,'1249 Gold must round down to 1200');
ok(roundEquipmentCraftingGoldCost(1250)===1300,'Halfway Gold amounts must round up');
ok(roundEquipmentCraftingGoldCost(49)===100,'Positive gear crafts must not become free');
ok(EQUIPMENT_CRAFT_GOLD_REDUCTION===400,'Each equipment craft must apply the cumulative 400-Gold adjustment');
ok(T1_PRIMARY_MATERIAL_FACTOR===0.9,'T1 primary materials must receive a further 10% reduction');
ok(reducedEquipmentCraftingGoldCost(1300)===900,'Equipment craft must be reduced by exactly 400 Gold');
ok(reducedEquipmentCraftingGoldCost(500)===100,'Equipment craft must preserve the 100-Gold minimum');
ok(reducedEquipmentCraftingGoldCost(200)===100,'Cheap equipment must never have negative Gold cost');
ok(reducedEquipmentCraftingGoldCost(0)===0,'Truly free crafts must stay free');
// Preserve T5's broader tier baseline (6000 Gold, 1200 XP) independently of the retired
// slot-specific affix surcharges; every other tier keeps its existing baseline.
const originalTierGold:Record<string,number>={T1:120,T2:420,T3:900,T4:1800,T5:6000,T6:10000,T7:18000,T8:30000,T9:50000};
const originalTierXp:Record<string,number>={T1:165,T2:290,T3:450,T4:700,T5:1200,T6:1600,T7:2200,T8:2900,T9:3800};
const originalSlotGold:Record<string,number>={helmet:.85,chest:1.2,gloves:.7,legs:1,boots:.75,weapon:1.35,offhand:1.15,cape:.85,amulet:.65,ring:.55};
// Independent exact price expectations for every early-tier slot, both professions and paths.
const earlyGoldBySlot:Record<string,number[]>={ring:[300,400,2400,4400],amulet:[300,500,2900,5200],gloves:[300,600,3100,5700],boots:[300,600,3400,6000],cape:[300,800,3800,6900],helmet:[300,800,3800,6900],legs:[500,1000,4600,8200],offhand:[500,1200,5300,9400],chest:[500,1300,5600,9900],weapon:[500,1400,6200,11100]};
ok(balancedEquipmentCraftingGoldCost(0,'T1','weapon')===0,'Free recipes remain free');
ok(balancedEquipmentCraftingGoldCost(200,'T1','ring')===300,'T1 small-piece floor');
ok(balancedEquipmentCraftingGoldCost(200,'T1','weapon')===500,'T1 large-piece floor');
ok(balancedEquipmentCraftingGoldCost(2000,'T1','weapon')===1600,'T1 floors must not cap higher prices');
ok(balancedEquipmentCraftingGoldCost(100,'T2','chest')===600,'T2 larger-piece floor');
// Verify the primary-material reduction across all 1,620 standard equipment recipes.
 // Path materials, other ingredients and alchemy binders must not receive the discount.
const primaryByTier:Record<string,{smithing:string;tailoring:string}>={
  T1:{smithing:'GREENWOOD_LOG',tailoring:'MOSS_FIBER'},
  T2:{smithing:'IRONWOOD_LOG',tailoring:'WOLF_PELT'},
  T3:{smithing:'DUNEWOOD',tailoring:'SUNSCALE'},
  T4:{smithing:'SUNSTONE_INGOT',tailoring:'SUNSCALE'},
  T5:{smithing:'SUNSTONE_INGOT',tailoring:'SUNSCALE'},
  T6:{smithing:'SUNSTONE_INGOT',tailoring:'SUNSCALE'},
  T7:{smithing:'FROSTIRON_INGOT',tailoring:'FROSTBLOOM'},
  T8:{smithing:'FROSTIRON_INGOT',tailoring:'FROSTBLOOM'},
  T9:{smithing:'BLACKGLASS_INGOT',tailoring:'ASHEN_MYRRH'},
};
const primaryBase:Record<string,{smithing:number;tailoring:number}>={
  T1:{smithing:28,tailoring:22},T2:{smithing:34,tailoring:22},T3:{smithing:22,tailoring:18},
  T4:{smithing:9,tailoring:19},T5:{smithing:10,tailoring:25},T6:{smithing:15,tailoring:30},
  T7:{smithing:16,tailoring:32},T8:{smithing:18,tailoring:36},T9:{smithing:20,tailoring:40},
};
const materialTierMultiplier:Record<string,number>={
  T1:3,T2:2.5,T3:1.35,T4:1.5,T5:1.2,T6:.8,T7:.8,T8:.75,T9:.75,
};
for(const recipe of V33_EQUIPMENT_RECIPES){
  const slot=itemDef(recipe.output.itemId).slot!;
  const tier=recipe.v33EquipmentTier,skill=recipe.skillId;
  const primaryId=primaryByTier[tier][skill];
  const scale=materialTierMultiplier[tier]*originalSlotGold[slot];
  const basicQuantity=Math.max(1,Math.round(primaryBase[tier][skill]*scale));
  const undiscountedQuantity=tier==='T3'&&skill==='smithing'
    ?Math.max(1,Math.round(basicQuantity*3*T3_SMITHING_DUNEWOOD_FINAL_FACTOR))
    :tier==='T9'&&skill==='tailoring'?Math.max(23,basicQuantity):basicQuantity;
  const priorQuantity=Math.max(1,undiscountedQuantity-EQUIPMENT_PRIMARY_MATERIAL_REDUCTION);
  const expectedQuantity=tier==='T1'?Math.max(1,Math.round(priorQuantity*0.9)):priorQuantity;
  ok(recipe.inputs.find(input=>input.itemId===primaryId)?.quantity===expectedQuantity,
    recipe.id+' must preserve its flat primary discount plus the T1-only 10% cut');
  ok(recipe.inputs.every(input=>input.quantity>=1),recipe.id+' ingredients must remain positive');
  if(tier==='T1'){
    const secondaryId=skill==='smithing'?(recipe.v33Path==='Alternate'?'BOAR_HIDE':'MOSS_FIBER'):(recipe.v33Path==='Alternate'?'WISP_DUST':'BOAR_HIDE');
    ok(recipe.inputs.find(input=>input.itemId===secondaryId)?.quantity===Math.max(1,Math.round((skill==='smithing'?8:7)*scale)),recipe.id+' T1 path material must remain unchanged');
    const component=skill==='smithing'?'CLOTH_BINDINGS':'METAL_CLASPS';
    ok(recipe.inputs.find(input=>input.itemId===component)?.quantity===1,recipe.id+' T1 assembly component must remain unchanged');
    ok(recipe.inputs.find(input=>input.itemId==='VERDANT_BINDING_RESIN')?.quantity===1,recipe.id+' T1 resin must remain unchanged');
  }
  if(tier==='T2'){
    const secondaryId=skill==='smithing'
      ?(recipe.v33Path==='Alternate'?'IRONWOOD_FANG':'WOLF_PELT')
      :(recipe.v33Path==='Alternate'?'TROLL_HIDE':'THORN_SAP');
    const secondaryBase=skill==='smithing'?10:9;
    const alternateFactor=recipe.v33Path==='Alternate'?(skill==='smithing'?T2_ALT_IRONWOOD_FANG_FACTOR:T2_ALT_TROLL_HIDE_FACTOR):1;
    const secondaryExpected=Math.max(1,Math.round(secondaryBase*scale*alternateFactor));
    ok(recipe.inputs.find(input=>input.itemId===secondaryId)?.quantity===secondaryExpected,
      recipe.id+' T2 secondary/path material must not be discounted');
  }
}

for(const recipe of V33_EQUIPMENT_RECIPES){
  const slot=itemDef(recipe.output.itemId).slot!;
  const previousPrice=Math.max(1,Math.round(originalTierGold[recipe.v33EquipmentTier]*originalSlotGold[slot]));
  const highSunscar=recipe.v33EquipmentTier==='T3'||recipe.v33EquipmentTier==='T4';
  const tierNumber=Number(recipe.v33EquipmentTier.slice(1));
  const discounted=reducedEquipmentCraftingGoldCost(roundEquipmentCraftingGoldCost(increasedCraftingGoldCost(previousPrice*3)*(highSunscar?2:1)));
  const expectedGold=tierNumber<=4?earlyGoldBySlot[slot][tierNumber-1]:discounted;
  ok(recipe.gold===expectedGold,recipe.id+' must match the revised tier/slot Gold curve');
  if(tierNumber>=2&&tierNumber<=4)ok(recipe.gold<=discounted,recipe.id+' T2–T4 price must not increase versus the prior reduction');
  ok(recipe.gold>0&&recipe.gold%100===0,recipe.id+' must have a positive 100-Gold-multiple price');
  const baselineXp=Math.max(1,Math.round(originalTierXp[recipe.v33EquipmentTier]*originalSlotGold[slot]));
  const previousXp=baselineXp+(highSunscar?20:0);
  const boostedTier=['T2','T3','T4'].includes(recipe.v33EquipmentTier);
  const standardXp=boostedTier?Math.round(previousXp*T2_T4_EQUIPMENT_CRAFT_XP_MULTIPLIER):previousXp;
  const improvedXp=recipe.v33EquipmentTier==='T2'?Math.round(standardXp*T2_ADDITIONAL_EQUIPMENT_CRAFT_XP_MULTIPLIER)
    :highSunscar?Math.round(standardXp*T3_T4_ADDITIONAL_EQUIPMENT_CRAFT_XP_MULTIPLIER):standardXp;
  ok(recipe.xp===improvedXp,recipe.id+' must preserve standard tier XP without any T5 slot surcharge');
  ok(RECIPES.find(row=>row.id===recipe.id)?.xp===recipe.xp,recipe.id+' registered recipe XP must match the forge');
  ok(RECIPES.find(row=>row.id===recipe.id)?.gold===recipe.gold,recipe.id+' registered recipe price must match the forge');
}
for(const recipe of NOVICE_RECIPES){
  const slot=itemDef(recipe.output.itemId).slot!,stage=NOVICE_STAGE[slot]??4;
  const previousPrice=(slot==='weapon'||slot==='amulet'||slot==='ring'?20:stage===4?15:10)*2;
  ok(recipe.gold===reducedEquipmentCraftingGoldCost(roundEquipmentCraftingGoldCost(increasedCraftingGoldCost(previousPrice*3))),recipe.id+' novice equipment must respect the same reduction and 100-Gold floor');
  ok(recipe.gold>0&&recipe.gold%100===0,recipe.id+' novice craft must have a positive 100-Gold-multiple price');
  ok(!RECIPES.some(row=>row.id===recipe.id),recipe.id+' historical novice recipe must be absent from active catalog');
}
const firstNovice=NOVICE_RECIPES.find(row=>row.classId==='IRONWARDEN'&&row.output.itemId.endsWith('_CHEST'))!;
let noviceBudget=createCharacter(newGame(0),'IRONWARDEN','Novice Gold Budget','male');
noviceBudget={...noviceBudget,character:{...noviceBudget.character!,gold:firstNovice.gold-1},inventory:{...noviceBudget.inventory,capacity:60,stacks:firstNovice.inputs.map(input=>({...input}))}};
ok(!recipeAvailability(noviceBudget,firstNovice.id).ready,'Novice equipment availability must reject one gold short');
const exactNovice={...noviceBudget,character:{...noviceBudget.character!,gold:firstNovice.gold}};
ok(!recipeAvailability(exactNovice,firstNovice.id).ready,'Retired novice gear cannot be crafted at any price');
let retiredRejected=false;try{craftRecipe(exactNovice,firstNovice.id,1000)}catch{retiredRejected=true;}
ok(retiredRejected,'Retired novice crafting must reject even with full funding');
ok(new Set(V33_EQUIPMENT_RECIPES.map(row=>row.id)).size===1620,'V33 recipe IDs must be unique');
ok(new Set(V33_EQUIPMENT_RECIPES.map(row=>row.output.itemId)).size===1620,'Every V33 piece should have exactly one generated output recipe');
ok(V33_EQUIPMENT_RECIPES.every(row=>RECIPES.some(recipe=>recipe.id===row.id&&recipe.output.itemId===row.output.itemId)),'All generated V33 recipes must be registered in RECIPES');
ok(V33_EQUIPMENT_RECIPES.every(row=>row.inputs.length>=2&&row.inputs.every(input=>itemDef(input.itemId).type==='material')),'Every V33 recipe needs registered material inputs');
ok(V33_EQUIPMENT_RECIPES.every(row=>new Set(row.inputs.map(input=>input.itemId)).size===row.inputs.length),'V33 recipes must merge duplicate material rows');
ok(V33_EQUIPMENT_RECIPES.every(row=>row.skillId===EQUIPMENT_CRAFT_SKILL_BY_CLASS[row.classId]),'Every V33 recipe must use its class primary crafting profession');
ok(V33_EQUIPMENT_RECIPES.every(row=>row.characterLevel>=rebaseLevel(TIER_CHARACTER_LEVEL_FLOOR[row.v33EquipmentTier]??1)),'Every V33 recipe must respect its tier character floor');
ok(V33_EQUIPMENT_RECIPES.every(row=>row.level>=(TIER_CRAFTING_LEVEL_FLOOR[row.v33EquipmentTier]??1)),'Every V33 recipe must respect its tier profession floor');
// Keep the T2-to-T3 bridge moderately challenging: profession Level 22 rather
// than the old effective Level 23 or the earlier temporary Level 20 proposal.
ok(TIER_CRAFTING_LEVEL_FLOOR.T3===22,'T3 profession bridge must remain at Level 22');
for(const profession of ['smithing','tailoring'] as const){
  const t3Recipes=V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier==='T3'&&row.skillId===profession);
  ok(t3Recipes.length>0,profession+' must have T3 gear recipes');
  ok(t3Recipes.every(row=>row.level===22),profession+' T3 gear must unlock at profession Level 22');
  const expectedClasses=profession==='smithing'?4:5;
  ok(t3Recipes.length===expectedClasses*2*10,profession+' must have T3 recipes for every class, path, and slot');
  for(const classId of new Set(t3Recipes.map(row=>row.classId))){
    const classRecipes=t3Recipes.filter(row=>row.classId===classId);
    ok(classRecipes.length===20,profession+' '+classId+' T3 must have ten pieces in both paths');
    for(const path of ['Foundation','Alternate'])
      ok(classRecipes.filter(row=>row.v33Path===path).length===10,profession+' '+classId+' '+path+' T3 must have ten pieces');
  }
  for(const path of ['Foundation','Alternate']){
    const sample=t3Recipes.find(row=>row.v33Path===path)!;
    const base=createCharacter(newGame(0),sample.classId,'Skill Gate');
    const readyAt=(level:number)=>{
      const state={
        ...base,
        character:{...base.character!,level:sample.characterLevel,gold:sample.gold},
        skills:base.skills.map(row=>row.skillId===profession?{...row,level}:row),
        inventory:{...base.inventory,stacks:sample.inputs.map(input=>({...input}))},
      };
      return equipmentCraftAvailability(state,sample.id,1000);
    };
    const locked=readyAt(21),unlocked=readyAt(22);
    ok(!locked.ready&&locked.reason.includes('level 22'),profession+' '+path+' must reject Level 21 with a clear level requirement');
    ok(unlocked.ready,profession+' '+path+' must accept Level 22 with exact gold and inputs: '+unlocked.reason);
  }
}
// Both professions must show the exact same T3 goal and cumulative XP distance.
for(const profession of ['smithing','tailoring'] as const){
 const t3Goal=nextEquipmentTierGoal(profession,13,32886);
 ok(t3Goal?.tier==='T3'&&t3Goal.requiredLevel===22,profession+' next equipment tier must be T3 at Level 22');
 ok(t3Goal?.remainingXp===totalXpAtLevel(22)-32886,profession+' milestone must show remaining cumulative XP, not one-level XP');
 const t4Goal=nextEquipmentTierGoal(profession,22,totalXpAtLevel(22));
 ok(t4Goal?.tier==='T4'&&t4Goal.requiredLevel===37,profession+' milestone must advance to T4 after T3 unlock');
 ok(nextEquipmentTierGoal(profession,100,totalXpAtLevel(100))===undefined,profession+' milestone must hide when no released tier remains');
}
const t3Components=RECIPES.filter(row=>['FORGE_ARMOR_RIVETS','FORGE_RECLAIMED_ARMOR_RIVETS','STITCH_REINFORCED_STRAPS','STITCH_RECYCLED_REINFORCED_STRAPS'].includes(row.id));
ok(t3Components.length===4&&t3Components.every(row=>row.level===20),'T3 cross-profession components must unlock before T3 gear');

const infusionByTier={T1:'VERDANT_BINDING_RESIN',T2:'IRONWOOD_BINDING_RESIN',T3:'SUNSCAR_DUNE_BINDER',T4:'GLASSBOUND_BINDER',T5:'SUNFUSED_FIXATIVE',T6:'SUNFUSED_FIXATIVE',T7:'RIMEWARD_DISTILLATE',T8:'RIMEWARD_DISTILLATE',T9:'CINDERHEART_ELIXIR'} as const;
ok(ALCHEMY_EQUIPMENT_INFUSIONS.every(infusion=>V33_EQUIPMENT_RECIPES.some(recipe=>recipe.inputs.some(input=>input.itemId===infusion.id))||RECIPES.some(refine=>refine.inputs.some(input=>input.itemId===infusion.id)&&V33_EQUIPMENT_RECIPES.some(gear=>gear.inputs.some(input=>input.itemId===refine.output.itemId)))),'Every crafted infusion must feed equipment directly or through a verified conversion');
for(const [tier,infusionId] of Object.entries(infusionByTier))ok(V33_EQUIPMENT_RECIPES.filter(recipe=>recipe.v33EquipmentTier===tier).every(recipe=>recipe.inputs.some(input=>input.itemId===infusionId)),tier+' equipment must require its regional Alchemy infusion');
function fullSetGold(tier:string,skillId:'smithing'|'tailoring'){
  return V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier===tier&&row.skillId===skillId&&row.v33Path==='Foundation').slice(0,10).reduce((sum,row)=>sum+row.gold,0);
}
for(const skillId of ['smithing','tailoring'] as const){
  for(let tier=1;tier<=3;tier++)ok(fullSetGold('T'+tier,skillId)<fullSetGold('T'+(tier+1),skillId),skillId+' full-set Gold must increase between early tiers');
  ok(fullSetGold('T4',skillId)<fullSetGold('T5',skillId),skillId+' full-set Gold must increase from T4 to T5');
  ok(fullSetGold('T5',skillId)<fullSetGold('T6',skillId),skillId+' full-set Gold must increase from T5 to T6');
}
for(const recipe of V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier==='T5')){
  const fixative=recipe.inputs.find(input=>input.itemId==='SUNFUSED_FIXATIVE');
  ok(fixative?.quantity===1,recipe.id+' must require only the ordinary T5 Sunfused Fixative, without a slot surcharge');
}

const finishedGearDrops=MONSTERS.flatMap(monster=>monster.drops.map(drop=>({monster,drop}))).filter(row=>itemDef(row.drop.itemId).type==='gear');
ok(finishedGearDrops.length===0,'Combat must not bypass V33 crafting with finished equipment drops');
const combatFedV33Materials=['MOSS_FIBER','BOAR_HIDE','WOLF_PELT','IRONWOOD_FANG','THORN_SAP','TROLL_HIDE','AMBERGLASS','ASTRAL_SCRIPT','RIMEGLASS','CHOIR_BLOOM'];
for(const itemId of combatFedV33Materials){
  ok(isV33EquipmentCraftingMaterial(itemId),itemId+' must feed at least one V33 equipment recipe');
  ok(MONSTERS.some(monster=>monster.drops.some(drop=>drop.itemId===itemId)),itemId+' must retain a combat source for Equipment 2.0');
}
for(const chain of [
  {raw:'SUNSTONE_ORE',processed:'SUNSTONE_INGOT',recipe:'SMELT_SUNSTONE_INGOT'},
  {raw:'FROSTIRON',processed:'FROSTIRON_INGOT',recipe:'SMELT_FROSTIRON_INGOT'},
] as const){
  ok(MONSTERS.some(monster=>monster.drops.some(drop=>drop.itemId===chain.raw)),chain.raw+' must retain its combat source');
  ok(isV33EquipmentCraftingMaterial(chain.processed),chain.processed+' must feed V33 equipment');
  const processing=RECIPES.find(recipe=>recipe.id===chain.recipe);
  ok(processing?.inputs.some(input=>input.itemId===chain.raw)&&processing.output.itemId===chain.processed,chain.raw+' must reach equipment through regional processing');
}
const mossUse=v33EquipmentMaterialUse('MOSS_FIBER')!;
ok(mossUse.tiers.includes('T1')&&mossUse.recipeCount>0,'Starter monster materials must identify their V33 equipment use');
const frostUse=v33EquipmentMaterialUse('FROSTIRON_INGOT')!;
ok(frostUse.tiers.some(tier=>['T7','T8','T9'].includes(tier)),'Processed Frostmarch metal must feed later V33 tiers');


const timerRanges:Record<string,[number,number]>={T1:[60,180],T2:[180,360],T3:[300,600],T4:[480,900],T5:[720,1200],T6:[900,1500],T7:[1200,1800],T8:[1500,2400],T9:[1800,2700]};
for(const recipe of V33_EQUIPMENT_RECIPES){
  const range=timerRanges[recipe.v33EquipmentTier];
  ok(!!range&&recipe.seconds>=range[0]&&recipe.seconds<=range[1],recipe.id+' craft timer is outside the V33 tier pacing band');
  for(const input of recipe.inputs){
    const state=createCharacter(newGame(0),recipe.classId,'Source Check','male');
    const source=workingTowardItemSource(state,input.itemId);
    ok(source.kind!=='inventory',recipe.id+' has an ingredient without a registered actionable source: '+input.itemId);
  }
}

const oathbound=V33_EQUIPMENT_RECIPES.filter(row=>row.v33SetId==='T1_001');
const bySlot=(slot:string)=>oathbound.find(row=>itemDef(row.output.itemId).slot===slot as any)!;
ok(bySlot('ring').gold===300&&bySlot('chest').gold===500&&bySlot('weapon').gold===500,'T1 small and large slots must match the new floors');
ok(bySlot('ring').seconds<bySlot('chest').seconds&&bySlot('chest').seconds<=bySlot('weapon').seconds,'Slot timers should preserve meaningful size differences');

const t1=v33EquipmentRecipeForItem('T1P_001')!;
ok(t1.inputs.some(row=>row.itemId==='GREENWOOD_LOG'),'T1 must use early Asterfall gathering rather than late Oathstone');
ok(!t1.inputs.some(row=>row.itemId==='OATHSTONE_INGOT'),'T1 must not be accidentally routed through the old late-Asterfall generator');
const t3=V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier==='T3');
const t4=V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier==='T4');
const t3Materials=new Set(['DUNEWOOD','SUNSTONE_ORE','SUNSCALE','AMBERGLASS','ASTRAL_SCRIPT','SUNSCAR_DUNE_BINDER','REINFORCED_STRAPS','ARMOR_RIVETS']);
const t4Materials=new Set(['SUNSTONE_INGOT','SUNSCALE','DUNEWOOD','ASTRAL_SCRIPT','AMBERGLASS','GLASSBOUND_BINDER','REINFORCED_STRAPS','ARMOR_RIVETS']);
ok(t3.every(recipe=>recipe.inputs.every(input=>t3Materials.has(input.itemId))),'T3 gear must use early-Sunscar sources only, without Asterfall solvent');
ok(t3.length===180,'Nine classes × two paths × ten slots must retain all 180 T3 equipment recipes');
for(const recipe of t3){
  const slot=itemDef(recipe.output.itemId).slot!;
  const woodBase=recipe.skillId==='tailoring'?10:22;
  const previousWood=Math.max(1,Math.round(woodBase*1.35*originalSlotGold[slot]));
  const wood=recipe.inputs.find(row=>row.itemId==='DUNEWOOD');
  ok(wood?.quantity===Math.max(1,Math.round(previousWood*3*(recipe.skillId==='smithing'?T3_SMITHING_DUNEWOOD_FINAL_FACTOR:T3_T4_DUNEWOOD_REDUCTION_FACTOR)))-(recipe.skillId==='smithing'?EQUIPMENT_PRIMARY_MATERIAL_REDUCTION:0),recipe.id+' must preserve the T3 20% timber cut and additionally discount primary smithing timber by two');
  ok(recipe.inputs.find(row=>row.itemId==='SUNSCAR_DUNE_BINDER')?.quantity===1,recipe.id+' must preserve one Dune Binding Resin');
}
for(const classId of Object.keys(EQUIPMENT_CRAFT_SKILL_BY_CLASS)){
  for(const path of ['Foundation','Alternate']){
    const set=t3.filter(recipe=>recipe.classId===classId&&recipe.v33Path===path);
    const woodTotal=set.reduce((total,recipe)=>total+(recipe.inputs.find(input=>input.itemId==='DUNEWOOD')?.quantity??0),0);
    ok(set.length===10&&woodTotal===(EQUIPMENT_CRAFT_SKILL_BY_CLASS[classId as keyof typeof EQUIPMENT_CRAFT_SKILL_BY_CLASS]==='smithing'?570:290),classId+' / '+path+' T3 set must reflect the 20% cut, rounded for every piece');
    ok(set.reduce((total,recipe)=>total+(recipe.inputs.find(input=>input.itemId==='SUNSCAR_DUNE_BINDER')?.quantity??0),0)===10,classId+' / '+path+' complete T3 set must still require ten Dune Binders');
  }
}
ok(t4.every(recipe=>recipe.inputs.every(input=>t4Materials.has(input.itemId))),'T4 gear must not require Oathglass, King\'s Road drops, or Asterfall ingots');
ok(t4.length===180,'Nine classes × two paths × ten slots must retain all 180 T4 equipment recipes');
for(const recipe of t4){
  const slot=itemDef(recipe.output.itemId).slot!;
  const woodBase=recipe.skillId==='tailoring'?7:8;
  // T4's regional-material multiplier was lowered from 2 to 1.5 alongside the T5 repricing.
  const previousWood=Math.max(1,Math.round(woodBase*1.5*originalSlotGold[slot]));
  const wood=recipe.inputs.find(row=>row.itemId==='DUNEWOOD');
  ok(wood?.quantity===Math.max(1,Math.round(previousWood*3*T3_T4_DUNEWOOD_REDUCTION_FACTOR)),recipe.id+' must reduce recently tripled T4 Dunewood by 20% after slot rounding');
}
ok(t4.every(recipe=>recipe.inputs.some(input=>input.itemId==='DUNEWOOD')&&recipe.inputs.some(input=>input.itemId==='GLASSBOUND_BINDER'&&input.quantity===1)&&!recipe.inputs.some(input=>input.itemId==='GLASSBOUND_CORE')),'Each T4 piece must use one Glassbound Binder and ordinary regional timber, never duplicate the rare Core directly');
for(const classId of Object.keys(EQUIPMENT_CRAFT_SKILL_BY_CLASS)){
  for(const path of ['Foundation','Alternate']){
    const set=t4.filter(recipe=>recipe.classId===classId&&recipe.v33Path===path);
    ok(set.length===10&&set.reduce((total,recipe)=>total+(recipe.inputs.find(input=>input.itemId==='GLASSBOUND_BINDER')?.quantity??0),0)===10,classId+' / '+path+' complete T4 set must cost precisely ten Glassbound Binders');
    const woodTotal=set.reduce((total,recipe)=>total+(recipe.inputs.find(input=>input.itemId==='DUNEWOOD')?.quantity??0),0);
    // Lowering the T4 multiplier from 2 to 1.5 takes a full set from 349/308 to 260/231.
    ok(woodTotal===(EQUIPMENT_CRAFT_SKILL_BY_CLASS[classId as keyof typeof EQUIPMENT_CRAFT_SKILL_BY_CLASS]==='smithing'?260:231),classId+' / '+path+' T4 set must reflect the 20% cut, rounded for every piece');
  }
}
const binderRoutes=RECIPES.filter(recipe=>recipe.output.itemId==='GLASSBOUND_BINDER');
ok(binderRoutes.length>=2&&binderRoutes.every(recipe=>recipe.inputs.filter(input=>input.itemId==='GLASSBOUND_CORE').reduce((sum,input)=>sum+input.quantity,0)===1),'Every standard/legacy Glassbound Binder recipe must require exactly one late-Sunscar Core');
ok(!isV33EquipmentCraftingMaterial('GLASSBOUND_CORE'),'Glassbound Core must be consumed in Alchemy rather than mislabelled as a direct gear-assembly input');
ok(t3.every(recipe=>!recipe.inputs.some(input=>input.itemId==='GLASSBOUND_CORE')),'T3 gear must remain accessible before Glassbound Sentinel');
const t5=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5'&&row.skillId==='smithing')!;
ok(t5.inputs.some(row=>row.itemId==='SUNSTONE_INGOT')&&t5.inputs.some(row=>row.itemId==='AMBERGLASS'),'T5 must use processed Sunscar materials');
const t8=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T8'&&row.skillId==='smithing')!;
ok(t8.inputs.some(row=>row.itemId==='FROSTIRON_INGOT')&&t8.inputs.some(row=>row.itemId==='CHOIR_BLOOM'),'T8 must use processed Frostmarch materials');

const materialSourceMonster:Record<string,string>={
  // Sunscar now has distinct specialists. These source choices are reachable before the V33 T5/T6 wear floors.
  // Retain the existing grind bands; do not pretend Sentinel is still the primary Amberglass/Script hunt.
  SUNSTONE_ORE:'GLASS_DUNE_STRIDER',AMBERGLASS:'DUNE_ORACLE',ASTRAL_SCRIPT:'OBSERVATORY_KEEPER',
  FROSTIRON:'CHOIR_HUNTER',RIMEGLASS:'CHOIR_HUNTER',CHOIR_BLOOM:'CHOIR_HUNTER',
};
function materialFarmHours(state:ReturnType<typeof createCharacter>,itemId:string,quantity:number,depth=0):number{
  if(depth>4)return 0;
  const gather=[...GATHERING,...HERB_NODES].find(row=>row.itemId===itemId);
  if(gather){
    const pace=gatheringBalanceProjection(state,gather,24),affinity=skillAffinityModifiers(state.character?.classId,gather.skillId);
    // This test guards authored material quantities at baseline, not specialist completion times.
    // Affinity runtime speed and unchanged per-action yields are tested separately across all classes.
    const baselineItemsPerHour=pace.runtimeItemsPerHour/affinity.speedMultiplier;
    return quantity/Math.max(.0001,baselineItemsPerHour);
  }
  const monsterId=materialSourceMonster[itemId];
  if(monsterId){const monster=MONSTERS.find(row=>row.id===monsterId)!;const drop=monster.drops.find(row=>row.itemId===itemId)!;const pace=combatBaselineProjection(monster),expectation=dropExpectation(drop.chance,drop.min,drop.max,pace.killsPerHour);return quantity/Math.max(.0001,expectation.expectedQuantityPerHour);}
  const processing=RECIPES.find(row=>row.repeatableTraining&&row.output.itemId===itemId);
  if(!processing)return 0;
  const batches=quantity/Math.max(1,processing.output.quantity);
  return processing.inputs.reduce((sum,input)=>sum+materialFarmHours(state,input.itemId,input.quantity*batches,depth+1),0);
}
function projectedFarmHours(recipe:typeof t8){
  const fresh=createCharacter(newGame(0),recipe.classId,'Farm Pace','male');
  // Baseline the grind against a trained gatherer. A level-one skill runs on the
  // early-pacing curve, but nobody reaches a regional tier while still on it.
  const state={...fresh,skills:fresh.skills.map(row=>({...row,level:Math.max(row.level,EARLY_ACTION_FULL_PACE_LEVEL),xp:totalXpAtLevel(Math.max(row.level,EARLY_ACTION_FULL_PACE_LEVEL))}))};
  return recipe.inputs.reduce((hours,input)=>hours+materialFarmHours(state,input.itemId,input.quantity),0);
}
const highTierBands:Record<string,[number,number]>={
  // Regional ore -> ingot processing now includes its local wood fuel. T7 is the first Frostmarch tier,
  // so its ceiling includes the new Frostiron + Whitepine processing chain while staying below T8.
  // T9 keeps a 54-minute baseline floor for smaller Ring/Amulet pieces after the primary-material reduction; they may land near ~1.0h,
  // while large-slot pieces still scale much higher. This floor guards against near-free recipes without flattening slot identity.
  T5:[.75,5.4],T6:[1.0,6.6],T7:[1.2,7.9],T8:[1.5,9.6],T9:[.9,10.8],
};
// Release 1.2.0 exposes T1–T5 only. T6–T9 numerical farming-time targets are retained
// for the 2.0 balance pass; catalog/reference/cost and other structural checks remain active.
const RELEASE_MAX_BALANCE_TIER=5;
for(const tier of Object.keys(highTierBands).filter(tier=>Number(tier.slice(1))<=RELEASE_MAX_BALANCE_TIER)){
  const rows=V33_EQUIPMENT_RECIPES.filter(row=>row.v33EquipmentTier===tier);
  const [minHours,maxHours]=highTierBands[tier];
  for(const recipe of rows){
    const hours=projectedFarmHours(recipe);
    ok(hours>=minHours,recipe.id+' regional materials are below the grind floor for '+tier+': '+hours.toFixed(2)+'h baseline');
    ok(hours<=maxHours,recipe.id+' regional materials exceed the grind ceiling for '+tier+': '+hours.toFixed(2)+'h baseline');
  }
}
const t5HeavyChest=V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId==='T5P_758')!;
ok(itemDef(t5HeavyChest.output.itemId).slot==='chest','T5P_758 must remain a heavy chest piece');
ok(projectedFarmHours(t5HeavyChest)<=highTierBands.T5[1],'Heavy T5 chest must respect the unchanged 5.4h ceiling without slot exemptions');
const t5SmithingWeapon=V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId==='T5P_762')!;
ok(projectedFarmHours(t5SmithingWeapon)<=highTierBands.T5[1],'T5 smithing weapon must respect the unchanged 5.4h ceiling with the preserved 1.20 tier material multiplier');
const t5Ring=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5'&&itemDef(row.output.itemId).slot==='ring')!;
ok(projectedFarmHours(t5Ring)>=.75,'Even the cheapest T5 ring must require at least ~45 minutes of baseline regional farming');
const tailoringT5=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5'&&row.skillId==='tailoring')!;
ok(tailoringT5.inputs.some(row=>row.itemId==='SUNSCALE')&&tailoringT5.inputs.some(row=>row.itemId==='AMBERGLASS'),'T5 Tailoring must use Sunscar Herbalism fiber plus regional magical material');
const tailoringT8=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T8'&&row.skillId==='tailoring')!;
ok(tailoringT8.inputs.some(row=>row.itemId==='FROSTBLOOM')&&tailoringT8.inputs.some(row=>row.itemId==='RIMEGLASS'),'T8 Tailoring must use Frostmarch Herbalism fiber plus regional magical material');
const tailoringT9=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T9'&&row.skillId==='tailoring')!;
ok(tailoringT9.inputs.some(row=>row.itemId==='ASHEN_MYRRH'),'T9 Tailoring must use Ashlands Herbalism fiber');


let state=createCharacter(newGame(0),'IRONWARDEN','Crafter','male');
const path=equipmentCraftingPath(state,'T1P_001')!;
ok(path.recipe.id===t1.id&&path.tier==='T1'&&path.region==='Asterfall','Crafting path must resolve exact V33 recipe metadata');
ok(path.blockers.some(row=>row.kind==='character_level'),'Low-level character should see the exact character-level blocker');
ok(path.ingredients.every(row=>row.source.kind!=='inventory'),'Crafting path must expose direct material sources');

const inspect=itemInspectModel(state,'T1P_001');
const craftSource=inspect.sources.find(row=>row.kind==='crafting');
ok(craftSource?.navigation?.kind==='skills'&&craftSource.navigation.recipeId===t1.id,'Quick Inspect HOW TO GET must open the exact V33 recipe');

state={...state,character:{...state.character!,level:t1.characterLevel,gold:100000},skills:state.skills.map(row=>row.skillId==='smithing'?{...row,level:t1.level}:row),inventory:{...state.inventory,stacks:t1.inputs.map(input=>({...input}))}};
const readyPath=equipmentCraftingPath(state,'T1P_001')!;
ok(readyPath.canCraftNow&&readyPath.blockers.length===0,'Recipe planner should become READY when all authoritative requirements are met');
const crafted=craftRecipe(state,t1.id,1000);
ok(crafted.inventory.stacks.some(row=>row.itemId==='T1P_001'&&row.quantity===1),'Authoritative craft path must actually create the V33 equipment piece');

console.log('PASS: V33 equipment tier/slot Gold curve, T1 primary material discounts, tier XP, and unchanged secondary materials');
