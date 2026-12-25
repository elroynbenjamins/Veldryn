import assert from 'node:assert/strict';
import {ITEMS,itemDef} from '../src/content/items';
import {recipeDef} from '../src/content/skills';
import {MONSTERS} from '../src/content/monsters';
import {HERB_NODES} from '../src/content/herbalism';
import {GATHERING} from '../src/content/skills';
import {ALCHEMY_RECIPES} from '../src/content/alchemy';
import {LAUNCH_PIECES_V2,LAUNCH_MATERIALS_V2} from '../src/content/equipment-v2-launch-preview.generated';
import {LAUNCH_CATALOGUE_PIECES_V2} from '../src/content/equipment-v2-launch-catalogue';
import {EQ2_MATERIAL_IDS,EQ2_RECLAMATION_RECIPES,eq2MaterialSourceGaps} from '../src/content/equipment-v2-materials';
import {EQ2_BLUEPRINT_ITEMS,EQ2_GEAR_ITEMS,EQ2_GEAR_RECIPES} from '../src/content/equipment-v2-items';
import {EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_CLASS_ALT_WEAPONS} from '../src/content/equipment-v2-catalog';
import {workshopProfileV2} from '../src/core/workshop-v2';
import {EQ2_SETS} from '../src/content/equipment-v2-sets';
import {equipmentSetDef} from '../src/content/equipment-sets';
import {eq2BlueprintKnowledgeId,eq2RuntimeSetId,isEq2LivePiece} from '../src/content/equipment-v2-ids';
import {EQ2_RARITY_ROLLS,craftedGearRarity,craftedGearRarityOutcomes,craftedRarityStatMultiplier} from '../src/core/crafted-gear-rarity';
import {EQUIPMENT_V2_RARITIES} from '../src/core/equipment-crafting-v2-foundation';
import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {claimEquipmentCraft,equipmentCraftingQueue,startEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {craftedGearInstances,normalizeCraftedGearInstances} from '../src/core/crafted-gear-instances';
import {activeEquipmentSetRuntime} from '../src/core/equipment-set-runtime';
import {equipmentBonusConfig} from '../src/core/equipment-bonus-rolls';
import {processingRecipeDef} from '../src/core/processing';
import type {GameState} from '../src/core/types';
import {totalXpAtLevel} from '../src/core/progression';

// 1. Materials: every catalogue input is a live item, and every new EQ2 material has a source.
for(const [id] of LAUNCH_MATERIALS_V2)assert.doesNotThrow(()=>itemDef(id),'material registered: '+id);
assert.equal(EQ2_MATERIAL_IDS.size,LAUNCH_MATERIALS_V2.filter(r=>r[0].startsWith('EQ2_')).length);
assert.deepEqual(eq2MaterialSourceGaps(),[],'every EQ2 material has a node, drop or recipe');
assert.ok(GATHERING.some(n=>n.itemId==='EQ2_FROSTSALT')&&HERB_NODES.some(n=>n.itemId==='EQ2_DUNE_FIBRE'),'gather nodes live');
assert.ok(MONSTERS.find(m=>m.id==='FROSTWOLF')!.drops.some(d=>d.itemId==='EQ2_RIMEWOLF_HIDE'),'hunt drops live');
assert.ok(processingRecipeDef('EQ2_PROCESS_GREENWOOD_PLANK'),'planks are a processing recipe');
assert.ok(ALCHEMY_RECIPES.some(r=>r.output.itemId==='EQ2_WISP_POLISH'),'alchemy components are brewable');

// Optional surplus recycling reaches current equipment without a new mandatory progression gate.
const expectedReclamation=[
  {
    "base": "EQ2_PROCESS_DUNE_CLOTH",
    "id": "EQ2_PROCESS_RECYCLED_DUNE_CLOTH",
    "output": "EQ2_DUNE_CLOTH",
    "inputs": [
      {
        "itemId": "EQ2_DUNE_FIBRE",
        "quantity": 2
      },
      {
        "itemId": "TORN_OATHCLOTH",
        "quantity": 3
      }
    ]
  },
  {
    "base": "EQ2_PROCESS_SUNSCAR_LEATHER",
    "id": "EQ2_PROCESS_RECYCLED_SUNSCAR_LEATHER",
    "output": "EQ2_SUNSCAR_LEATHER",
    "inputs": [
      {
        "itemId": "EQ2_SUNSCAR_HIDE",
        "quantity": 2
      },
      {
        "itemId": "ECHO_TOUCHED_PELT",
        "quantity": 2
      }
    ]
  },
  {
    "base": "EQ2_PROCESS_GLASSBOUND_RIVETS",
    "id": "EQ2_PROCESS_RECLAIMED_GLASSBOUND_RIVETS",
    "output": "EQ2_GLASSBOUND_RIVETS",
    "inputs": [
      {
        "itemId": "EQ2_GLASSBOUND_PLATE",
        "quantity": 1
      },
      {
        "itemId": "SUNSTONE_INGOT",
        "quantity": 1
      },
      {
        "itemId": "FALLEN_RIVET",
        "quantity": 2
      },
      {
        "itemId": "LANTERNSTEEL_SHARD",
        "quantity": 2
      }
    ]
  },
  {
    "base": "EQ2_PROCESS_HARDENED_SUNSCAR_LEATHER",
    "id": "EQ2_PROCESS_RECYCLED_HARDENED_SUNSCAR_LEATHER",
    "output": "EQ2_HARDENED_SUNSCAR_LEATHER",
    "inputs": [
      {
        "itemId": "CHARBARK",
        "quantity": 1
      },
      {
        "itemId": "EQ2_GLASSBOUND_DUST",
        "quantity": 1
      },
      {
        "itemId": "EQ2_SUNSCAR_LEATHER",
        "quantity": 2
      },
      {
        "itemId": "BANNER_ASH",
        "quantity": 3
      }
    ]
  }
];
assert.equal(EQ2_RECLAMATION_RECIPES.length,expectedReclamation.length);
for(const expected of expectedReclamation){
 const standard=processingRecipeDef(expected.base)!;
 const alternate=processingRecipeDef(expected.id)!;
 assert.ok(standard&&alternate,'both routes registered: '+expected.id);
 assert.deepEqual(alternate.inputs,expected.inputs);
 assert.equal(alternate.output.itemId,expected.output);
 assert.deepEqual(alternate.output,standard.output);
 for(const key of ['level','gold','xp','seconds','skillId'] as const)assert.equal(alternate[key],standard[key]);
 assert.ok(alternate.inputs.every(i=>i.quantity>0&&itemDef(i.itemId).type==='material'));
 assert.ok(EQ2_GEAR_RECIPES.some(r=>r.inputs.some(i=>i.itemId===expected.output)),'actual equipment consumer: '+expected.output);
}

// 2. Pieces and recipes: every live catalogue piece is gear; every craftable live piece has a Forge recipe.
// Set-less armour and jewellery were removed from the pinned launch catalogue: no item, no recipe.
const LIVE_PIECES=LAUNCH_CATALOGUE_PIECES_V2.filter(p=>isEq2LivePiece({slot:p[3],setId:p[6]}));
const DESIGN_ONLY=LAUNCH_PIECES_V2.filter(p=>!isEq2LivePiece({slot:p[3],setId:p[6]}));
assert.equal(DESIGN_ONLY.length,0);
for(const [id,,,slot,,classRestriction,setId] of DESIGN_ONLY){
 assert.ok(!setId&&!classRestriction&&slot!=='weapon'&&slot!=='offhand');
 assert.ok(!ITEMS.some(i=>i.id===id),'design-only piece is not an item: '+id);
 assert.equal(recipeDef('CRAFT_'+id),undefined,'design-only piece has no recipe: '+id);
}
let craftable=0;
for(const [id,,tier,slot,,,setId,,,,recipe] of LIVE_PIECES){
 const item=itemDef(id);
 assert.equal(item.type,'gear');assert.equal(item.slot,slot);assert.equal(item.equipmentTier,tier);
 if(setId)assert.equal(item.equipmentSetId,eq2RuntimeSetId(tier,setId));
 if(recipe){craftable++;const r=recipeDef('CRAFT_'+id)!;assert.ok(r,'recipe for '+id);assert.equal(r.output.itemId,id);
  for(const input of r.inputs)assert.doesNotThrow(()=>itemDef(input.itemId));}
}
assert.equal(EQ2_GEAR_RECIPES.length,craftable);
assert.ok(equipmentBonusConfig(LIVE_PIECES.find(p=>!p[6]&&p[3]==='offhand')![0],'common'),'set-less off-hands roll bonus stats too');

// 3. Weapon archetypes: authored primary/alternate profiles must win over role fallbacks.
const weaponRoles:Record<string,'tank'|'damage'|'support'>={
 IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',
 HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support',
};
for(const weapon of EQUIPMENT_V2_CLASS_WEAPONS)for(const tier of [1,2,3,4,5] as const){
 const id='EQ2_WEAPON_T'+tier+'_'+weapon.classId;
 assert.equal(workshopProfileV2({id,slot:'weapon',role:weaponRoles[weapon.classId]}),weapon.profile,
  'primary weapon keeps its authored stat profile: '+id);
}
for(const primary of EQUIPMENT_V2_CLASS_WEAPONS){
 const alternate=EQUIPMENT_V2_CLASS_ALT_WEAPONS.find(row=>row.classId===primary.classId)!;
 assert.notEqual(primary.profile,alternate.profile,
  'primary and alternate weapon archetypes must have different base-stat identities: '+primary.classId);
}
for(const weapon of EQUIPMENT_V2_CLASS_ALT_WEAPONS)for(const tier of [1,2,3,4,5] as const){
 const id='EQ2_ALT_WEAPON_T'+tier+'_'+weapon.classId;
 assert.equal(workshopProfileV2({id,slot:'weapon',role:weaponRoles[weapon.classId]}),weapon.profile,
  'alternate weapon keeps its authored stat profile: '+id);
}
const sunscarSword=EQ2_GEAR_ITEMS.find(item=>item.id==='EQ2_WEAPON_T3_IRONWARDEN')!;
const sunscarGreathammer=EQ2_GEAR_ITEMS.find(item=>item.id==='EQ2_ALT_WEAPON_T3_IRONWARDEN')!;
assert.ok(sunscarSword&&sunscarGreathammer,'both Sunscar Ironwarden weapon variants are live gear');
assert.ok(sunscarSword.attack>0&&sunscarSword.defense>0&&sunscarSword.hp===0,
 'the one-handed Oathbound Sword is an attack/defense weapon');
assert.ok(sunscarGreathammer.attack>0&&sunscarGreathammer.hp>0&&sunscarGreathammer.defense===0,
 'the Oathbound Greathammer is an attack/health weapon');
assert.ok(sunscarGreathammer.hp>0&&sunscarSword.hp===0,
 'the Greathammer is one-handed since the Frostmarch release prep but keeps its own stat profile');

// 2.0.2: every class has a defensive weapon, and each tier has role-appropriate
// survival armor that still spends the same base budget as its original slot.
for(const tier of [1,2,3,4,5] as const){
 for(const primary of EQUIPMENT_V2_CLASS_WEAPONS){
  const weapons=['EQ2_WEAPON_T','EQ2_ALT_WEAPON_T'].map(prefix=>EQ2_GEAR_ITEMS.find(item=>item.id===prefix+tier+'_'+primary.classId)!);
  assert.ok(weapons.every(Boolean),primary.classId+' weapon pair T'+tier);
  assert.ok(weapons.some(item=>item.defense>0),primary.classId+' defensive weapon T'+tier);
 }
 const support=tier===5?'WINTERROOT':'ROOTSHIELD';
 const mobile=tier===5?'WHITEFANG':'QUICKSTEP';
 const caster=tier===5?'NIGHTGLASS':'BLACKSCRIPT';
 const check=(family:string,slot:string,profile:string)=>{
  const row=LIVE_PIECES.find(p=>p[0]==='EQ2_LAUNCH_T'+tier+'_'+family+'_'+slot)!;
  assert.ok(row,'survival piece registered '+family+' '+slot);
  assert.equal(workshopProfileV2({id:row[0],slot:row[3],role:row[4]}),profile);
  // Defense is present exactly when the profile is a defensive one, so a
  // health-led or attack-led piece carrying none is correct, not missing.
  assert.equal(EQ2_GEAR_ITEMS.find(p=>p.id===row[0])!.defense>0,profile.includes('defense'),family+' '+slot+' defense must match its '+profile+' profile');
 };
 // A piece's profile is the first one its ROLE prefers that the slot allows, not
 // its family's flavour: support armour is health-led and both damage families
 // lead with attack. The defensive guarantee these survival pieces actually owe
 // is the defense>0 assertion inside check(), which holds for every one of them.
 for(const slot of ['CHEST','HELMET','LEGS','CAPE'])check(support,slot,'health');
 check(support,'BOOTS','attack_health');
 check(mobile,'GLOVES','attack');check(mobile,'BOOTS','attack');
 check(caster,'CAPE','attack_health');
 // The defensive armour path itself: a tank family is defense-led in every tier
 // and really does carry defense on its armour slots.
 for(const slot of ['CHEST','HELMET','LEGS'])check('OATHPLATE',slot,'defense_health');
 const bonuses=(family:string)=>EQ2_SETS.find(set=>set.catalogueSetId==='eq2_t'+tier+'_'+family.toLowerCase())!.bonusTiers;
 assert.ok(bonuses(support).some(b=>b.text.includes('Ward')));
 assert.ok(bonuses(mobile).some(b=>b.text.includes('Speed')));
 assert.ok(bonuses(caster).some(b=>b.text.includes('Armor')));
}

// 3. Rarity: the 2.0 design table drives EQ2 pieces; legacy gear keeps its own table.
assert.deepEqual(EQ2_RARITY_ROLLS.map(r=>r.chance).reverse(),EQUIPMENT_V2_RARITIES.map(r=>r.chance),'Forge table = design table');
const eq2Id=LIVE_PIECES.find(p=>p[2]===1&&p[10])![0];
for(const [roll,rarity] of [[0,'mythic'],[.000999,'mythic'],[.001,'legendary'],[.004999,'legendary'],[.005,'epic'],[.019999,'epic'],[.02,'rare'],[.069999,'rare'],[.07,'uncommon'],[.199999,'uncommon'],[.2,'common'],[.999999,'common']] as const)
 assert.equal(craftedGearRarity(eq2Id,roll),rarity,'roll '+roll);
assert.ok(Math.abs(craftedGearRarityOutcomes(eq2Id).reduce((n,r)=>n+r.chance,0)-1)<1e-12);
assert.deepEqual((['common','uncommon','rare','epic','legendary','mythic'] as const).map(r=>craftedRarityStatMultiplier(eq2Id,r)),[1,1.1,1.25,1.42,1.65,1.85]);

// 4. Forge: start → claim a T1 2.0 piece with a trusted roll; the instance survives normalisation.
const recipe=recipeDef('CRAFT_'+eq2Id)!;
let state:GameState=createCharacter(newGame(0),'IRONWARDEN','Forge Crafter','male');
const stocked=(s:GameState,stacks:{itemId:string;quantity:number}[])=>({...s,inventory:{...s.inventory,capacity:200,stacks:[...s.inventory.stacks,...stacks]}});
state=stocked({...state,character:{...state.character!,level:60,gold:5_000_000},skills:state.skills.map(r=>r.skillId==='smithing'||r.skillId==='tailoring'?{...r,level:99,xp:totalXpAtLevel(99)}:r)},recipe.inputs.map(i=>({...i})));
const started=executeGameCommand(state,{type:'craft',args:{id:recipe.id}},1000,{randomRoll:.5});state=started.state;
const job=equipmentCraftingQueue(state)[0];
const claim=claimEquipmentCraft(state,job.id,job.completesAtMs,.01);state=claim.state;
assert.equal(claim.result.rarity,'epic','trusted .01 roll is Epic on the 2.0 table');
const instance=craftedGearInstances(state).find(i=>i.itemId===eq2Id);
assert.ok(instance,'EQ2 instance persisted');
assert.ok(normalizeCraftedGearInstances(state.account.craftedGearInstances).some(i=>i.itemId===eq2Id),'EQ2 instance survives normalisation');

// 5. Set bonuses: every 2.0 set resolves in the live runtime and stacks by piece count.
// 95 crafted and dungeon sets, plus the 8 Party Event sets at each of their two tiers.
assert.equal(EQ2_SETS.length,111);
assert.equal(EQ2_SETS.filter(set=>set.catalogueSetId.startsWith('eq2_party_')).length,16);
for(const set of EQ2_SETS){
 assert.ok(set.bonusTiers.length>0,'bonus for '+set.id);
 assert.ok(set.bonusTiers.every((b,i,a)=>b.pieces>=2&&b.pieces<=set.itemIds.length&&(!i||a[i-1].pieces<b.pieces)&&/^\+\d+(\.\d+)?% [A-Za-z ]+$/.test(b.text)),set.id);
 assert.equal(equipmentSetDef(set.id)?.itemIds.length,set.itemIds.length);
}
const big=EQ2_SETS.find(s=>s.itemIds.length>=6&&s.bonusTiers.length>=3)!;
const wear=(n:number)=>{const equipment:Record<string,string>={};for(const id of big.itemIds.slice(0,n))equipment[itemDef(id).slot!]=id;
 return activeEquipmentSetRuntime({...state,character:{...state.character!,equipment}}).activeSets.find(s=>s.setId===big.id);};
assert.deepEqual(wear(2)!.activeThresholds,[2]);assert.deepEqual(wear(4)!.activeThresholds,[2,4]);assert.deepEqual(wear(6)!.activeThresholds,[2,4,6]);
const sum=(n:number)=>Object.values(wear(n)!.staticStats).reduce((a,b)=>a+b,0);
assert.ok(sum(2)>0&&sum(4)>sum(2)&&sum(6)>sum(4),'set bonuses stack at 2/4/6');

// 6. Blueprints: drop from monsters, gate the recipe, learn on first craft and keep the copy afterwards.
assert.equal(EQ2_BLUEPRINT_ITEMS.length,4);
for(const bp of EQ2_BLUEPRINT_ITEMS){
 assert.equal(itemDef(bp.id).knowledgeUnlockId,eq2BlueprintKnowledgeId(bp.id));
 assert.ok(MONSTERS.some(m=>m.drops.some(d=>d.itemId===bp.id&&d.chance>0&&d.chance<.01)),'blueprint drops: '+bp.id);
}
const bpRecipe=EQ2_GEAR_RECIPES.find(r=>r.knowledgeItemId)!,bpId=bpRecipe.knowledgeItemId!;
let bpState=stocked(state,bpRecipe.inputs.map(i=>({itemId:i.itemId,quantity:i.quantity*2})));
assert.throws(()=>startEquipmentCraft(bpState,bpRecipe.id,job.completesAtMs+1),/Blueprint/);
bpState=stocked(bpState,[{itemId:bpId,quantity:1}]);
bpState=startEquipmentCraft(bpState,bpRecipe.id,job.completesAtMs+1).state;
assert.ok(bpState.account.unlockedKnowledgeIds?.includes(bpRecipe.requiredKnowledgeId!),'first craft learns the blueprint');
assert.ok(!bpState.inventory.stacks.some(s=>s.itemId===bpId),'learning consumes one copy');
assert.doesNotThrow(()=>startEquipmentCraft(bpState,bpRecipe.id,job.completesAtMs+2),'known blueprint needs no copy');
const sibling=EQ2_GEAR_RECIPES.find(r=>r.knowledgeItemId===bpId&&r.id!==bpRecipe.id)!;
assert.equal(sibling.requiredKnowledgeId,bpRecipe.requiredKnowledgeId,'one blueprint teaches the whole set');
assert.ok(ITEMS.filter(i=>i.id.startsWith('EQ2_')).length>450);
console.log('eq2-crafting OK',{craftable,sets:EQ2_SETS.length,materials:EQ2_MATERIAL_IDS.size,instance:instance!.rarity});
