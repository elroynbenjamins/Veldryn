import {createCharacter,newGame,refreshQuests,startGathering,claimActivity} from '../src/core/game';
import {dashboardRecommendation} from '../src/core/dashboard';
import {QUESTS} from '../src/content/quests';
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
const gearRows=tutorialVisual(armorHost([{itemId:'COPPER_ORE',quantity:40},{itemId:'GREENWOOD_LOG',quantity:5}],100),stepById('first_gear'))!.rows;
const gearRow=(id:string)=>gearRows.find(row=>row.id===id)!;
ok(new Set(gearRows.map(row=>row.id)).size===gearRows.length,'the first-armor checklist never repeats the same material objective');
ok(gearRow('GREENWOOD_LOG').icon.kind==='item'&&(gearRow('GREENWOOD_LOG').icon as {kind:'item';id:string}).id==='GREENWOOD_LOG','the wood objective uses the Greenwood Log item artwork, not the Woodcutting skill icon');
const emptyGearRows=tutorialVisual(armorHost([]),stepById('first_gear'))!.rows;
ok(emptyGearRows.filter(row=>row.id==='GREENWOOD_LOG').length===1&&emptyGearRows.find(row=>row.id==='GREENWOOD_LOG')?.need===5,'duplicate Greenwood Log requirements combine into one 0/5 objective');
ok(gearRow('COPPER_INGOT').openSkill==='smithing'&&gearRow('COPPER_INGOT').openRecipeId==='SMELT_COPPER_INGOT'&&gearRow('COPPER_INGOT').need===2,'with ore and logs owned the ingot row opens the smelting recipe');
ok(gearRow('EQ2_GREENWOOD_PLANK').openRecipeId==='EQ2_PROCESS_GREENWOOD_PLANK','the remaining logs cover the plank, so its row opens the saw recipe');
ok(gearRow('EQ2_STARTER_SOFT_LEATHER').openSkill==='combat'&&gearRow('EQ2_STARTER_SOFT_LEATHER').have===0&&gearRow('EQ2_STARTER_SOFT_LEATHER').need===2,'without pelts the leather row sends the player hunting');
ok(gearRow('gold').have===100&&gearRow('gold').need===276&&gearRow('gold').done===false,'the gold row totals the piece and its missing parts');
const fewLogs=tutorialVisual(armorHost([{itemId:'COPPER_ORE',quantity:40},{itemId:'GREENWOOD_LOG',quantity:3}]),stepById('first_gear'))!.rows;
ok(fewLogs.find(row=>row.id==='EQ2_GREENWOOD_PLANK')?.openSkill==='woodcutting'&&fewLogs.find(row=>row.id==='EQ2_GREENWOOD_PLANK')?.have===1,'logs reserved for smelting are not counted twice');
const readyRows=tutorialVisual(armorHost([{itemId:'COPPER_INGOT',quantity:2},{itemId:'EQ2_GREENWOOD_PLANK',quantity:1},{itemId:'EQ2_STARTER_SOFT_LEATHER',quantity:1}],200),stepById('first_gear'))!.rows;
ok(readyRows.filter(row=>row.id!=='craft').every(row=>row.done===true),'with every part and the gold owned only the craft row is left');
import {tutorialFirstArmorPlan,tutorialFirstArmorRecipe} from '../src/core/first-session-tutorial-visual';
import {CLASSES} from '../src/content/classes';
for(const cls of CLASSES){const first=tutorialFirstArmorRecipe(cls.id);ok(!!first&&first.gold<=200&&first.level===1,cls.id+' has an affordable level 1 Workshop piece');}
// Funded fixture isolates the real Forge reservation, claim and equip path from loot RNG.
import {RECIPES} from '../src/content/skills';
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
 const equipped= equipCraftedGearInstance(ready,claimed.instance.id);
 ok(Object.values(equipped.character!.equipment).includes(first.output.itemId),'First EQ2 armor equips: '+cls.id);
 ok(Object.values(equipped.character!.equipmentInstanceIds??{}).includes(claimed.instance.id),'Exact copy ID survives equip: '+cls.id);
 ok(auditCraftedGearOwnership(equipped).consistent,'Starter armor custody is consistent: '+cls.id);
 ok((equipped.character!.craftedNoviceItemIds??[]).length===0,'No legacy crafting history minted: '+cls.id);
}
ok(QUESTS.filter(row=>row.id==='QST_001'||row.id==='QST_002').reduce((sum,row)=>sum+(row.rewardGold??0),fresh.character!.gold)>=Math.max(...CLASSES.map(cls=>tutorialFirstArmorPlan({...armorHost([]),character:{...gap.character!,classId:cls.id,gold:0}} as typeof gap)!.gold.need)),'starting gold plus the first two objectives pays for the first armor piece and its parts for every class');
ok(gearRows.some(row=>row.id==='craft'&&row.icon.kind==='skill'&&row.icon.id==='smithing'),'the craft row uses the class crafting skill icon');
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
