import {characterTotalXpAtLevel} from '../src/core/progression';
import {itemDef} from '../src/content/items';
import {tutorialFirstArmorPlan,tutorialFirstArmorRecipe,tutorialNextArmorRow} from '../src/core/first-session-tutorial-visual';
import {RECIPES} from '../src/content/skills';
import {createCharacter,newGame,refreshQuests,startGathering,claimActivity} from '../src/core/game';
import {dashboardRecommendation} from '../src/core/dashboard';
import {QUESTS} from '../src/content/quests';
import {questDestination} from '../src/core/quest-journal';
import {MONSTERS} from '../src/content/monsters';
function ok(value:boolean,message:string){if(!value)throw new Error(message)}

// The second guided objective is a short counting task, not a skill level.
const second=QUESTS.find(row=>row.id==='QST_002')!;
ok(second.kind==='gather'&&second.required===3,'QST_002 counts three gathering actions');

const fresh=createCharacter(newGame(1_000),'IRONWARDEN','Pacing Tester');
const withFirstClaimed={...fresh,quests:fresh.quests.map(row=>row.questId==='QST_001'?{...row,status:'claimed' as const}:row)};
const active=refreshQuests(withFirstClaimed);
const quest=(state:typeof active)=>state.quests.find(row=>row.questId==='QST_002')!;
ok(quest(active).status==='active'&&quest(active).progress===0,'QST_002 starts active at zero after QST_001 is claimed');

// Skill levels and combat kills alone never advance it.
const levelled={...active,skills:active.skills.map(row=>row.skillId==='mining'?{...row,level:5}:row)};
ok(quest(refreshQuests(levelled,'MOSS_RAT',9)).progress===0,'levels and kills do not count as gathering actions');

// Settled gathering actions accumulate and clamp at the requirement.
const two=refreshQuests(active,undefined,0,2);
ok(quest(two).progress===2&&quest(two).status==='active','two actions leave one remaining');
ok(quest(refreshQuests(two)).progress===2,'a refresh without new actions keeps stored progress');
const done=refreshQuests(two,undefined,0,5);
ok(quest(done).progress===3&&quest(done).status==='complete','progress clamps and completes at three actions');

// End to end: collecting a real gathering activity advances the objective.
const node='GREENFIELDS_COPPER_OUTCROP';
const gathering=startGathering(active,node,10_000);
ok(gathering.activity?.kind==='mining','starter mining node can be started at level 1');
const settled=claimActivity(gathering,10_000+30*60_000);
ok(settled.reward.kills>=3,'thirty minutes completes at least three actions');
ok(quest(settled.state).status==='complete','collecting gathering rewards completes QST_002');

// The Home recommendation never points a new character at a monster far above its level.
const noActiveQuest={...fresh,unlockedMonsterIds:MONSTERS.filter(row=>row.zone==='Greenfields').map(row=>row.id),
 quests:fresh.quests.map(row=>({...row,status:row.questId==='QST_001'?'complete' as const:'locked' as const}))};
const recommendation=dashboardRecommendation(noActiveQuest);
ok(!recommendation.detail.includes('Gloam Mite'),'a level 1 character is not sent to the level 20 Gloam Mite');
ok(recommendation.detail.includes('Moss Rat'),'the strongest startable Greenfields hunt at level 1 is the Moss Rat');
console.log('PASS: starter pacing — three-action gathering objective and level-appropriate hunt recommendation');

// Between the gathering objective and the Ironwood trail the player is guided to a first armor piece, then to level.
import {firstSessionTutorialStep} from '../src/core/first-session-tutorial';
import {encounterDifficulty} from '../src/core/combat-presentation';
const gap=refreshQuests({...fresh,quests:fresh.quests.map(row=>row.questId==='QST_001'||row.questId==='QST_002'?{...row,status:'claimed' as const}:row)});
ok(gap.quests.find(row=>row.questId==='QST_003')!.status==='locked','QST_003 stays level-locked for a new character');
ok(firstSessionTutorialStep(gap,[])?.id==='first_gear','a character with only the starting weapon is guided to craft armor');
const geared={...gap,character:{...gap.character!,equipment:{...gap.character!.equipment,chest:'NOVICE_IRONWARDEN_CHEST'}}};
ok(firstSessionTutorialStep(geared as typeof gap,[])?.id==='ironwood_prepare','with a second piece equipped the guide moves on to preparing and levelling');
ok(firstSessionTutorialStep(gap,['first_gear'])===undefined,'an acknowledged gear step does not reopen');
// Encounter cards: green easy, neutral normal, orange hard, red too strong.
ok(encounterDifficulty(200)==='easy'&&encounterDifficulty(100)==='normal'&&encounterDifficulty(70)==='hard'&&encounterDifficulty(40)==='deadly','difficulty bands');
console.log('PASS: starter gap guidance and encounter difficulty bands');

// Tutorials are icon rows, not paragraphs; the first-armor step tracks owned materials.
import {firstSessionTutorialSteps} from '../src/core/first-session-tutorial';
import {tutorialVisual} from '../src/core/first-session-tutorial-visual';
import {earlyLevelBaseStatScale} from '../src/core/early-level-scaling';
import {effectiveStats} from '../src/core/game';
import {combatReadiness} from '../src/core/combat-presentation';
const stepById=(id:string)=>firstSessionTutorialSteps().find(row=>row.id===id)!;
for(const id of ['first_hunt','first_hunt_collect','first_skill','first_skill_collect','first_gear','ironwood_travel','ironwood_scout','gear_check','level_ten','claim_qst001'])ok((tutorialVisual(gap,stepById(id))?.rows.length??0)>0,id+' has icon rows');
const armorHost=(stacks:{itemId:string;quantity:number}[],gold=0)=>({...gap,character:{...gap.character!,gold},inventory:{...gap.inventory,stacks}}) as typeof gap;
// Use authored recipe amounts, not old hard-coded prices or component counts.
const firstIron=tutorialFirstArmorRecipe('IRONWARDEN')!;
const partRecipes=firstIron.inputs.map(input=>({input,recipe:RECIPES.find(row=>row.output.itemId===input.itemId&&row.repeatableTraining)!}));
const rawNeeds=new Map<string,number>();
let totalGold=firstIron.gold;
for(const {input,recipe} of partRecipes){
 const batches=Math.ceil(input.quantity/recipe.output.quantity);
 totalGold+=recipe.gold*batches;
 for(const raw of recipe.inputs)rawNeeds.set(raw.itemId,(rawNeeds.get(raw.itemId)??0)+raw.quantity*batches);
}
const rawStock=[...rawNeeds].map(([itemId,quantity])=>({itemId,quantity}));
const gearRows=tutorialVisual(armorHost(rawStock,100),stepById('first_gear'))!.rows;
ok(new Set(gearRows.map(row=>row.id)).size===gearRows.length,'the first-armor checklist never repeats the same material objective');
for(const {input,recipe} of partRecipes){
 const row=gearRows.find(row=>row.id===input.itemId);
 ok(row?.openRecipeId===recipe.id&&row.need===input.quantity,'funded raw ingredients open the correct processing recipe: '+input.itemId);
}
const emptyGearRows=tutorialVisual(armorHost([]),stepById('first_gear'))!.rows;
ok(new Set(emptyGearRows.map(row=>row.id)).size===emptyGearRows.length,'missing raw objectives are grouped by raw material ID');
const woodMissing=rawStock.filter(row=>row.itemId!=='GREENWOOD_LOG');
const woodRows=tutorialVisual(armorHost(woodMissing),stepById('first_gear'))!.rows;
const wood=woodRows.find(row=>row.id==='GREENWOOD_LOG');
ok(wood?.icon.kind==='item'&&wood.icon.id==='GREENWOOD_LOG'&&wood.openSkill==='woodcutting','wood objective uses raw log artwork and navigation');
ok(wood?.need===rawNeeds.get('GREENWOOD_LOG'),'combined wood requirement counts both processing routes');
const shortWood=rawStock.map(row=>row.itemId==='GREENWOOD_LOG'?{...row,quantity:Math.max(0,row.quantity-1)}:row);
const shortRows=tutorialVisual(armorHost(shortWood),stepById('first_gear'))!.rows;
ok(shortRows.some(row=>row.id==='GREENWOOD_LOG'&&row.have!<row.need!),'shared raw wood cannot be counted twice');
const gold=gearRows.find(row=>row.id==='gold');
ok(gold?.need===totalGold&&gold.have===100&&!gold.done,'gold row includes authored processing and armor fees');
const readyRows=tutorialVisual(armorHost(firstIron.inputs.map(input=>({...input})),firstIron.gold),stepById('first_gear'))!.rows;
ok(readyRows.filter(row=>row.id!=='craft'&&row.id!=='equip').every(row=>row.done===true),'owning every part and exact fee leaves only crafting');
import {CLASSES} from '../src/content/classes';
for(const cls of CLASSES){const first=tutorialFirstArmorRecipe(cls.id);ok(!!first&&first.gold<=200&&first.level===1,cls.id+' has an affordable level 1 Workshop piece');}
// Funded fixture isolates the real Forge reservation, claim and equip path from loot RNG.
import {equipmentCraftAvailability,startEquipmentCraft,claimEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {equipCraftedGearInstance,auditCraftedGearOwnership,moveCraftedGearInstance} from '../src/core/crafted-gear-ownership';
for(const cls of CLASSES){
 const first=tutorialFirstArmorRecipe(cls.id)!;
 const initial=createCharacter(newGame(10_000),cls.id,'Starter Forge');
 const funded={...initial,character:{...initial.character!,gold:first.gold},inventory:{...initial.inventory,stacks:first.inputs.map(input=>({...input}))}};
 ok(RECIPES.some(row=>row.id===first.id),'Starter recipe is in live catalogue: '+cls.id);
 ok(equipmentCraftAvailability(funded,first.id,10_000).ready,'Starter recipe can actually reserve: '+cls.id);
 const queued=startEquipmentCraft(funded,first.id,10_000);
 const claimed=claimEquipmentCraft(queued.state,queued.job.id,queued.job.completesAtMs+1,.5);
 let ready=claimed.state;
 if(ready.bank.stacks.some(row=>row.instanceId===claimed.instance.id))ready=moveCraftedGearInstance(ready,claimed.instance.id,'inventory');
 // Crafting is available at level 1; wearing the authored piece may require level 2.
 const wearLevel=itemDef(first.output.itemId).requiredLevel??1;
 if(ready.character!.level<wearLevel){
  let rejected=false;
  try{equipCraftedGearInstance(ready,claimed.instance.id);}catch(error){rejected=String(error).includes('Requires level '+wearLevel);}
  ok(rejected,'The exact copy respects its authored wear level: '+cls.id);
  ready={...ready,character:{...ready.character!,level:wearLevel,xp:characterTotalXpAtLevel(wearLevel)}};
 }
 const equipped=equipCraftedGearInstance(ready,claimed.instance.id);
 ok(Object.values(equipped.character!.equipment).includes(first.output.itemId),'First EQ2 armor equips: '+cls.id);
 ok(Object.values(equipped.character!.equipmentInstanceIds??{}).includes(claimed.instance.id),'Exact copy ID survives equip: '+cls.id);
 ok(auditCraftedGearOwnership(equipped).consistent,'Starter armor custody is consistent: '+cls.id);
 ok((equipped.character!.craftedNoviceItemIds??[]).length===0,'No legacy crafting history minted: '+cls.id);
}
ok(QUESTS.filter(row=>row.id==='QST_001'||row.id==='QST_002').reduce((sum,row)=>sum+(row.rewardGold??0),fresh.character!.gold)>=Math.max(...CLASSES.map(cls=>tutorialFirstArmorPlan({...armorHost([]),character:{...gap.character!,classId:cls.id,gold:0}} as typeof gap)!.gold.need)),'starting gold plus the first two objectives pays for the first armor piece and its parts for every class');
ok(gearRows.some(row=>row.id==='craft'&&row.icon.kind==='skill'&&row.icon.id==='forge'),'the craft row shows the Forge, where armor is crafted');
// New characters start well below their class baseline and reach it by level 12.
ok(earlyLevelBaseStatScale(1)===.4&&earlyLevelBaseStatScale(12)===1&&earlyLevelBaseStatScale(60)===1&&earlyLevelBaseStatScale(6)>earlyLevelBaseStatScale(5),'early level scale');
ok(effectiveStats(fresh).hp<100,'a level 1 Ironwarden no longer starts with the full class HP');
const pct=(id:string)=>combatReadiness(fresh,MONSTERS.find(row=>row.id===id)!).percent;
ok(encounterDifficulty(pct('MOSS_RAT'))==='easy','Moss Rat stays easy at level 1');
ok(['hard','deadly'].includes(encounterDifficulty(pct('IRONWOOD_WOLF'))),'Ironwood Wolf is not easy at level 1');
ok(encounterDifficulty(pct('GLOAM_MITE'))==='deadly','Gloam Mite is too strong at level 1');
console.log('PASS: visual tutorial rows and early-level strength');
// A finished objective shows its reward in the popup so it can be claimed in place.
const claimRows=tutorialVisual(gap,stepById('claim_qst001'))!.rows;
ok(claimRows.find(row=>row.id==='gold')?.reward===40&&claimRows.find(row=>row.id==='item')?.itemId==='MOSS_FIBER'&&claimRows.find(row=>row.id==='item')?.reward===5,'claim popup lists the quest gold and item reward');
console.log('PASS: claim popup reward rows');

// One first-hunt counter everywhere: collected progress plus defeats waiting to be collected.
{
  const {firstHuntObjectiveCount}=require('../src/core/first-session-tutorial') as typeof import('../src/core/first-session-tutorial');
  const quests=[{questId:'QST_001',status:'active' as const,progress:1}];
  const hunting={quests,activity:{kind:'combat',targetId:'MOSS_RAT'}};
  ok(firstHuntObjectiveCount(hunting,5,2)?.current===3,'waiting defeats count toward the shown objective');
  ok(firstHuntObjectiveCount(hunting,5,9)?.current===5,'the shown objective never exceeds its target');
  ok(firstHuntObjectiveCount(hunting,5,2)?.collected===1,'collected progress stays available separately');
  ok(firstHuntObjectiveCount({quests,activity:{kind:'combat',targetId:'FIELD_WISP'}},5,4)?.current===1,'defeats of another enemy do not count');
  ok(firstHuntObjectiveCount({quests:[{questId:'QST_001',status:'claimed' as const,progress:5}],activity:null},5,0)===undefined,'no counter once the first objective is done');
  console.log('PASS: first-hunt objective counter');
}

// Regression: returning QST_004 characters get the same live armor path as first-session players.
{
 const hex=createCharacter(newGame(10_000),'HEXWEAVER','Elyr regression');
 const first=tutorialFirstArmorRecipe('HEXWEAVER')!;
 ok(first.id==='CRAFT_EQ2_FIELDBORN_TRAIL_GLOVES','Hexweaver uses affordable Fieldborn gloves, not retired novice gear');
 ok(first.inputs.find(row=>row.itemId==='EQ2_STARTER_SOFT_LEATHER')?.quantity===1,'starter cloth gloves need only one leather');
 ok(tutorialFirstArmorRecipe('IRONWARDEN')!.inputs.find(row=>row.itemId==='COPPER_INGOT')?.quantity===1,'starter metal gloves need only one ingot');
 const host={...hex,character:{...hex.character!,level:6,gold:1000},inventory:{...hex.inventory,stacks:first.inputs.map(input=>({...input}))}};
 const rows=tutorialVisual(host,stepById('gear_check'))!.rows;
 ok(rows.some(row=>row.id==='craft'&&row.openSkill==='forge'&&row.openRecipeId===first.id),'QST_004 opens the exact live tailoring recipe in the Forge');
 ok(rows.filter(row=>row.need!==undefined&&row.id!=='equip').every(row=>row.done===true),'funded QST_004 ingredients are marked ready');
 const owned={...host,bank:{...host.bank,stacks:[{itemId:first.output.itemId,quantity:1}]}};
 ok(tutorialVisual(owned,stepById('gear_check'))!.rows.every(row=>row.id!=='craft'),'a banked armor piece leads to equip, not another craft');
 const empty={...host,inventory:{...host.inventory,stacks:[]}};
 ok(tutorialVisual(empty,stepById('gear_check'))!.rows.some(row=>row.id==='MOSS_FIBER'&&row.openSkill==='combat'),'missing moss opens its live Moss Rat source');
 const emptyRows=tutorialVisual(empty,stepById('gear_check'))!.rows;
 const leather=emptyRows.find(row=>row.id==='EQ2_STARTER_SOFT_LEATHER');
 const pelt=emptyRows.find(row=>row.id==='EQ2_MOSS_RAT_PELT');
 ok(!!leather&&!!pelt&&leather.label==='Craft Soft Leather'&&!leather.openSkill&&emptyRows.indexOf(pelt)<emptyRows.indexOf(leather),'raw pelt requirement precedes visible blocked leather crafting');
 ok(emptyRows.find(row=>row.id==='gold')?.label==='Own Gold','gold objective is explicitly named');
 ok(emptyRows[emptyRows.length-1]?.id==='equip','equip is the final step');
 ok(tutorialNextArmorRow(emptyRows)?.id!=='craft','missing resources never lead directly to armor crafting');
 ok(tutorialNextArmorRow(rows)?.id==='craft','funded plan leads to crafting');
 const broke={...host,character:{...host.character,gold:0}};
 ok(tutorialNextArmorRow(tutorialVisual(broke,stepById('gear_check'))!.rows)?.id==='gold','insufficient Gold points to earning Gold before crafting');
 const pending=startEquipmentCraft(host,first.id,10_000).state;
 ok(tutorialNextArmorRow(tutorialVisual(pending,stepById('gear_check'))!.rows)?.label==='Collect your crafted armor','reserved Forge job points to claim instead of duplicating its ingredients');
 ok(tutorialNextArmorRow(tutorialVisual(owned,stepById('first_gear'))!.rows)?.openSkill==='inventory','already owned armor routes to inventory from the earlier gear tutorial');
 for(const id of ['GREENWOOD_LOG','MOSS_FIBER','EQ2_MOSS_RAT_PELT'])ok(emptyRows.some(row=>row.id===id&&row.have===0),'all missing raw materials shown: '+id);
 const gearQuest=QUESTS.find(q=>q.id==='QST_004')!;
 ok(questDestination(gearQuest,true,empty).label===tutorialNextArmorRow(emptyRows)?.label,'journal and tutorial choose the same missing material');
 ok(questDestination(gearQuest,true,host).recipeId===first.id,'funded journal opens the exact recipe');
 ok(questDestination(gearQuest,true,owned).tab==='Inventory','journal sends an owner to equipment');
 const pouch={...host,character:{...host.character,equipmentPouch:{capacity:20,stacks:[{itemId:first.output.itemId,quantity:1}]}}};
 ok(questDestination(gearQuest,true,pouch).tab==='Inventory','gear pouch ownership prevents unnecessary duplicate crafting');
 ok(tutorialVisual(pouch,stepById('gear_check'))!.rows.every(row=>row.id!=='craft'),'gear pouch ownership is recognized by tutorial');

}
