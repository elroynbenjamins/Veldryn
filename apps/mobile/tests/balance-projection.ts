import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../src/core/progression';
import {createCharacter,newGame,startGathering} from '../src/core/game';
import {characterTotalXpAtLevel,totalXpAtLevel} from '../src/core/progression';
import {GATHERING,RECIPES} from '../src/content/skills';
import {HERB_NODES} from '../src/content/herbalism';
import {MONSTERS} from '../src/content/monsters';
import {itemDef} from '../src/content/items';
import {acquisitionEstimateLabel,acquisitionProjectionForDestination,activeActivityLevelPace,activityProgressFeedback,characterLevelPace,combatBaselineProjection,craftingPaceProjection,dropExpectation,dropPaceBand,formatBalanceDuration,gatheringBalanceProjection,skillTargetEta} from '../src/core/balance-projection';
import {activityCycleSeconds,activityRate} from '../src/core/dashboard';
import {EARLY_ACTION_FULL_PACE_LEVEL,EARLY_ACTION_MIN_TIME_SCALE,earlyActionTimeScale} from '../src/core/early-action-pacing';
import {explorationScoutingSpeedMultiplier} from '../src/content/exploration';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {materialAcquisitionChainLabel,materialAcquisitionPlanForDestination,materialAcquisitionPlanSummary,recipePreparationRoute,recipePreparationRouteLabel} from '../src/core/material-acquisition-plan';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function close(actual:number,expected:number,tolerance:number,message:string){if(Math.abs(actual-expected)>tolerance)throw new Error(message+': expected '+expected+', got '+actual)}

let state=createCharacter(newGame(1),'IRONWARDEN','Balance Tester');
const greenwood=GATHERING.find(row=>row.id==='GREENWOOD_TREE')!;
const gather=gatheringBalanceProjection(state,greenwood,24);
// A trained skill runs at its authored pace plus the global pacing/tool/weather modifiers.
const trainedWoodcutting={...state,skills:state.skills.map(row=>row.skillId==='woodcutting'?{...row,level:EARLY_ACTION_FULL_PACE_LEVEL,xp:totalXpAtLevel(EARLY_ACTION_FULL_PACE_LEVEL)}:row)};
const trainedGather=gatheringBalanceProjection(trainedWoodcutting,greenwood,24);
ok(trainedGather.cycleSeconds>greenwood.seconds,'Gathering projection must include global pacing/tool/weather modifiers');
// The first levels of a skill are deliberately quicker, easing into the authored pace.
close(earlyActionTimeScale(1),EARLY_ACTION_MIN_TIME_SCALE,1e-9,'A level-1 skill must use the minimum early time scale');
close(earlyActionTimeScale(EARLY_ACTION_FULL_PACE_LEVEL),1,1e-9,'The curve must reach the authored pace at the full-pace level');
close(earlyActionTimeScale(EARLY_ACTION_FULL_PACE_LEVEL+40),1,1e-9,'The curve must never slow an action past its authored pace');
ok(earlyActionTimeScale(5)>earlyActionTimeScale(4),'The early pacing curve must rise monotonically toward the authored pace');
close(gather.cycleSeconds,trainedGather.cycleSeconds*EARLY_ACTION_MIN_TIME_SCALE,.001,'A brand-new skill must gather at the minimum early time scale');
ok(gather.xpPerHour>trainedGather.xpPerHour,'Faster early actions must raise early XP/hour without changing XP per action');
close(gather.runtimeItemsPerHour/gather.actionsPerHour,trainedGather.runtimeItemsPerHour/trainedGather.actionsPerHour,.001,'Early pacing must change only the cycle time, never the yield per action');
ok(gather.xpPerHour>0&&gather.levelPace.etaSeconds!==undefined,'Gathering projection must expose XP/hour and next-level ETA');
close(gather.runtimeItemsPerHour,gather.authoredMeanItemsPerHour,.001,'Runtime gathering expectation must honor the authored min/max mean yield');
const herbNode=HERB_NODES.find(row=>row.id==='DEWLEAF_PATCH')!;
const herbBase={...state,currentRegionId:'GREENFIELDS',skills:state.skills.map(row=>row.skillId==='herbalism'?{...row,level:70,xp:totalXpAtLevel(70)}:row)};
const herbBalanced=gatheringBalanceProjection({...herbBase,character:{...herbBase.character!,herbalismMethodId:'balanced'}},herbNode,24);
const herbQuick=gatheringBalanceProjection({...herbBase,character:{...herbBase.character!,herbalismMethodId:'quick'}},herbNode,24);
const herbCareful=gatheringBalanceProjection({...herbBase,character:{...herbBase.character!,herbalismMethodId:'careful'}},herbNode,24);
const herbBountiful=gatheringBalanceProjection({...herbBase,character:{...herbBase.character!,herbalismMethodId:'bountiful'}},herbNode,24);
ok(herbQuick.cycleSeconds<herbBalanced.cycleSeconds,'Quick Harvest must reduce real Herbalism cycle time');
ok((herbCareful.rareItemsPerHour??0)>(herbBalanced.rareItemsPerHour??0),'Careful Harvest must improve rare botanical rate');
ok(herbBountiful.runtimeItemsPerHour>herbBalanced.runtimeItemsPerHour,'Bountiful Harvest must improve normal herb throughput');
const essenceDestination={kind:'skills' as const,skillId:'herbalism' as const,mode:'gathering' as const,actionId:herbNode.id,regionId:'GREENFIELDS',button:'Harvest',detail:''};
const essenceAcquisition=acquisitionProjectionForDestination({...herbBase,character:{...herbBase.character!,herbalismMethodId:'careful'}},'ASTERFALL_BOTANICAL_ESSENCE',2,essenceDestination);
ok(essenceAcquisition?.sourceKind==='gathering'&&(essenceAcquisition.quantityPerHour??0)>0,'Rare botanical essences must have a real current-pace Herbalism acquisition ETA');

const target=skillTargetEta(state,'woodcutting',7,gather.xpPerHour);
ok((target.etaSeconds??0)>gather.levelPace.etaSeconds!,'Higher skill unlock ETA must include multiple levels of XP');
const starterToolState={...state,character:{...state.character!,equippedToolIds:{woodcutting:'GREENWOOD_HATCHET'}}};
const ironToolState={...state,character:{...state.character!,equippedToolIds:{woodcutting:'ASTER_IRON_HATCHET'}}};
const oathToolState={...state,character:{...state.character!,equippedToolIdsByTier:{woodcutting:{2:'ASTER_IRON_HATCHET',3:'OATHSTONE_HATCHET'}}}};
const ironwood=GATHERING.find(row=>row.id==='IRONWOOD_TREE')!,crownwood=GATHERING.find(row=>row.id==='CROWNWOOD_TREE')!;
const starterPace=gatheringBalanceProjection(starterToolState,greenwood,24),midPace=gatheringBalanceProjection(ironToolState,ironwood,24),crownTier2Pace=gatheringBalanceProjection(ironToolState,crownwood,24),highPace=gatheringBalanceProjection(oathToolState,crownwood,24);
ok(midPace.xpPerHour>starterPace.xpPerHour,'Recommended tier-2 gathering must improve XP/hour over starter gathering');
ok(crownTier2Pace.xpPerHour>=midPace.xpPerHour*.80,'Crownwood may trade some XP/hour for harder regional yield, but should not create a severe Tier-2 progression cliff');
ok(highPace.xpPerHour>crownTier2Pace.xpPerHour,'Unlocking Tier 3 at Woodcutting 20 must provide a real efficiency upgrade on existing Crownwood');
ok(crownwood.recommendedToolTier===2,'Level-15 Crownwood must recommend Tier 2 until the Tier-3 skill gate at 20');
// Strip the early-pacing discount back out: the authored first level is unchanged.
const authoredFirstLevelSeconds=(starterPace.levelPace.etaSeconds??Infinity)/EARLY_ACTION_MIN_TIME_SCALE;
ok(authoredFirstLevelSeconds>=8*60&&authoredFirstLevelSeconds<=25*60,'A properly equipped starter skill should gain its first level in roughly 8–25 minutes at the authored pace');
// A brand-new skill is deliberately quicker, so the first level-up lands inside the
// first session without making the level itself free.
ok((starterPace.levelPace.etaSeconds??Infinity)>=3*60&&(starterPace.levelPace.etaSeconds??Infinity)<=12*60,'A brand-new starter skill should gain its first level in roughly 3–12 minutes');
// skillTargetEta projects one flat rate, so feed it the authored pace for the long
// haul: the early-pacing discount has expired well before Woodcutting 7.
const firstUnlock=skillTargetEta(starterToolState,'woodcutting',7,starterPace.xpPerHour*EARLY_ACTION_MIN_TIME_SCALE);
ok((firstUnlock.etaSeconds??Infinity)>=4*3600&&(firstUnlock.etaSeconds??Infinity)<=12*3600,'The first major gathering tier should remain reachable within a long playday/offline session');
// The real climb to that tier re-prices every level at the rate it is actually
// gathered, so it must land inside the same window and be the quicker of the two.
let earlyClimbSeconds=0;
for(let level=1;level<7;level++){
  const atLevel={...starterToolState,skills:starterToolState.skills.map(row=>row.skillId==='woodcutting'?{...row,level,xp:totalXpAtLevel(level)}:row)};
  earlyClimbSeconds+=gatheringBalanceProjection(atLevel,greenwood,24).levelPace.etaSeconds??Infinity;
}
ok(earlyClimbSeconds>=2*3600&&earlyClimbSeconds<=12*3600,'Climbing a starter skill to its first major tier must stay a multi-hour goal, not a first-session formality');
ok(earlyClimbSeconds<(firstUnlock.etaSeconds??Infinity),'The early pacing curve must shorten the climb to the first gathering tier');
const level7Wood={...ironToolState,skills:ironToolState.skills.map(row=>row.skillId==='woodcutting'?{...row,level:7,xp:totalXpAtLevel(7)}:row)};
const level15Wood={...ironToolState,character:{...ironToolState.character!,equippedToolIdsByTier:{woodcutting:{1:'GREENWOOD_HATCHET',2:'ASTER_IRON_HATCHET'}}},skills:ironToolState.skills.map(row=>row.skillId==='woodcutting'?{...row,level:15,xp:totalXpAtLevel(15)}:row)};
const level7Pace=gatheringBalanceProjection(level7Wood,ironwood,24).levelPace,level15Pace=gatheringBalanceProjection(level15Wood,crownwood,24).levelPace;
ok((level7Pace.etaSeconds??Infinity)<=3*3600,'A recommended mid-tier gathering node should keep a level around 7 within a few hours');
ok((level15Pace.etaSeconds??Infinity)<=6*3600,'A recommended high Asterfall gathering node should keep level 15 progression within a long session');

state=startGathering(state,'GREENWOOD_TREE',1000);
const active=activeActivityLevelPace(state,gather.xpPerHour);
ok(active?.label==='Woodcutting'&&active.level===1,'Active gathering pace must resolve the trained skill');
ok((active?.etaSeconds??0)>0,'Active gathering pace must expose a next-level ETA');

const rat=MONSTERS.find(row=>row.id==='MOSS_RAT')!,combat=combatBaselineProjection(rat);
ok(combat.cycleSeconds>rat.secondsPerKill,'Combat baseline must include the global combat-time scale used by settlement');
ok(combat.killsPerHour>0&&combat.xpPerHour>0,'Combat baseline must expose kills/hour and XP/hour');
const combatState=createCharacter(newGame(1),'IRONWARDEN','Combat Pace Tester');
const firstCombatLevel=characterLevelPace(combatState,combat.xpPerHour),firstCombatEta=firstCombatLevel.etaSeconds??Infinity;
ok(firstCombatEta>0&&firstCombatEta<=35*60,'Baseline starter combat should gain the first character level within roughly 35 minutes; got '+firstCombatEta+'s from '+firstCombatLevel.need+' XP at '+Math.round(combat.xpPerHour)+' XP/hr');
const thornling=MONSTERS.find(row=>row.id==='THORNLING')!,revenantLevel=MONSTERS.find(row=>row.id==='OATHGLASS_REVENANT')!;
const level10State={...state,character:{...state.character!,level:rebaseLevel(10),xp:characterTotalXpAtLevel(rebaseLevel(10))}},level25State={...state,character:{...state.character!,level:rebaseLevel(25),xp:characterTotalXpAtLevel(rebaseLevel(25))}};
const level10Combat=characterLevelPace(level10State,combatBaselineProjection(thornling).xpPerHour),level25Combat=characterLevelPace(level25State,combatBaselineProjection(revenantLevel).xpPerHour);
ok((level10Combat.etaSeconds??Infinity)<=10*3600,'Rebased early-combat level estimates should reflect actual settled XP and remain below ten hours');
ok((level25Combat.etaSeconds??Infinity)<=24*3600,'Rebased Asterfall-end combat should report the true scaled level ETA within one day');
const glassbound=MONSTERS.find(row=>row.id==='GLASSBOUND_SENTINEL')!,ashen=MONSTERS.find(row=>row.id==='ASHEN_REVENANT')!;
const level40State={...state,character:{...state.character!,level:rebaseLevel(40),xp:characterTotalXpAtLevel(rebaseLevel(40))}},level88State={...state,character:{...state.character!,level:rebaseLevel(88),xp:characterTotalXpAtLevel(rebaseLevel(88))}};
const level40Combat=characterLevelPace(level40State,combatBaselineProjection(glassbound).xpPerHour),level88Combat=characterLevelPace(level88State,combatBaselineProjection(ashen).xpPerHour);
ok((level40Combat.etaSeconds??Infinity)<=36*3600,'Rebased Sunscar encounter ETAs must reflect real character XP and stay within thirty-six hours');
ok((level88Combat.etaSeconds??Infinity)<=64*3600,'Rebased late-region encounter ETA must be consistent with the actual XP modifier');
const echoBat=MONSTERS.find(row=>row.id==='ECHO_BAT')!,echoPace=combatBaselineProjection(echoBat),rareMaterial=echoBat.drops.find(drop=>drop.itemId==='OATHGLASS_SHARD')!;
const expected=dropExpectation(rareMaterial.chance,rareMaterial.min,rareMaterial.max,echoPace.killsPerHour);
close(expected.oneIn,1/rareMaterial.chance,.001,'Drop odds must be the reciprocal of per-kill chance');
ok(expected.averageFindSeconds>echoPace.cycleSeconds,'Rare material average find time must exceed one kill cycle');
const mossMaterial=rat.drops.find(drop=>drop.itemId==='MOSS_FIBER')!,mossExpected=dropExpectation(mossMaterial.chance,mossMaterial.min,mossMaterial.max,combat.killsPerHour);
close(mossMaterial.chance,.275*.95,.000001,'Ordinary monster material chance is halved and then reduced by 5%');
const blueprintMonster=MONSTERS.find(row=>row.id==='THORNLING')!,hatchetBlueprint=blueprintMonster.drops.find(drop=>drop.itemId==='BP_ASTER_IRON_HATCHET')!;
close(hatchetBlueprint.chance,.0055,.000001,'Tool blueprint odds include the additional 50% rarity cut after 25% scarcity, 5% general reduction and rounding');
ok(mossExpected.averageFindSeconds<5*60,'Starter required materials should arrive frequently rather than carrying the grind');
ok(MONSTERS.every(monster=>monster.drops.every(drop=>itemDef(drop.itemId).type!=='gear')),'Monster loot must not bypass Equipment 2.0 crafting with finished gear drops');
const oracle=MONSTERS.find(row=>row.id==='DUNE_ORACLE')!,oraclePace=combatBaselineProjection(oracle),sigil=oracle.drops.find(drop=>drop.itemId==='SWIFT_SIGIL')!,sigilExpected=dropExpectation(sigil.chance,sigil.min,sigil.max,oraclePace.killsPerHour);
ok(sigilExpected.averageFindSeconds>=3*3600&&sigilExpected.averageFindSeconds<=12*3600,'Rare build-defining sigils should remain multi-hour chase drops');
ok(dropPaceBand(sigilExpected.averageFindSeconds).band==='chase','Build-defining sigils should remain explicitly classified as chase rewards');
const boss=MONSTERS.find(row=>row.id==='FALLEN_KNIGHT')!;
ok(boss.drops.some(drop=>drop.itemId==='TORN_OATHCLOTH'&&drop.chance===1)&&boss.drops.every(drop=>itemDef(drop.itemId).type!=='gear'),'Boss loot must award crafting inputs/special rewards rather than legacy finished gear');
ok(!MONSTERS.filter(monster=>!monster.boss).some(monster=>monster.drops.some(drop=>drop.itemId==='TEMPERING_CORE')),'Tempering Cores must be a boss-focused improvement material, not a routine enemy drop');
ok(boss.drops.some(drop=>drop.itemId==='TEMPERING_CORE'&&drop.chance===1),'Boss loot must remain the reliable Tempering Core source');
ok(dropPaceBand(13*3600).band==='long_chase'&&dropPaceBand(5*60).band==='frequent','Drop pace labels must distinguish frequent and long-chase rewards');
ok(formatBalanceDuration(30)==='<1m'&&formatBalanceDuration(3600)==='1h'&&formatBalanceDuration(90000)==='1d 1h','Balance duration labels must stay compact and readable');
const gatherAcquisition=acquisitionProjectionForDestination(state,'GREENWOOD_LOG',10,{kind:'skills',skillId:'woodcutting',mode:'gathering',actionId:'GREENWOOD_TREE',regionId:'GREENFIELDS',button:'Gather',detail:''});
ok(gatherAcquisition?.sourceKind==='gathering'&&gatherAcquisition.basis==='current'&&(gatherAcquisition.etaSeconds??0)>0,'Material acquisition projection must use current player gathering pace');
const combatAcquisition=acquisitionProjectionForDestination(state,'MOSS_FIBER',10,{kind:'combat',monsterId:'MOSS_RAT',zoneName:'Greenfields',regionId:'GREENFIELDS',button:'Hunt',detail:''});
ok(combatAcquisition?.sourceKind==='combat'&&combatAcquisition.basis==='current'&&(combatAcquisition.chance??0)>0,'Monster material projection must use authored drop odds and current character hunt pace');
const dungeonAcquisition=acquisitionProjectionForDestination(state,'REGIONAL_CATALYST',1,{kind:'dungeon',dungeonId:'COP_004',button:'Open dungeon',detail:''});
close(dungeonAcquisition?.etaSeconds??0,2*3600,1,'Caravan of Glass catalyst estimate must combine its 18-minute authored run duration with the canonical 15% boss reward chance');
ok(acquisitionEstimateLabel(dungeonAcquisition!).includes('average clears'),'Dungeon source estimates must clearly identify their average-clear basis');

const chainBase=createCharacter(newGame(2),'IRONWARDEN','Chain Planner');
const chainState={...chainBase,exploredRouteIds:['SCOUT_IRONWOOD'],character:{...chainBase.character!,level:20,gold:100000},skills:chainBase.skills.map(skill=>skill.skillId==='smithing'?{...skill,level:12,xp:totalXpAtLevel(12)}:skill.skillId==='mining'?{...skill,level:8,xp:totalXpAtLevel(8)}:skill.skillId==='woodcutting'?{...skill,level:7,xp:totalXpAtLevel(7)}:skill)};
const fittingDestination={kind:'skills' as const,skillId:'smithing' as const,mode:'crafting' as const,recipeId:'FORGE_REINFORCED_FITTING',button:'Craft Reinforced Fitting',detail:''};
const fittingPlan=materialAcquisitionPlanForDestination(chainState,'REINFORCED_FITTING',1,fittingDestination),fittingChain=materialAcquisitionChainLabel(fittingPlan),fittingSummary=materialAcquisitionPlanSummary(fittingPlan);
ok(fittingPlan.complete&&fittingPlan.craftSteps===2&&fittingPlan.depth===2&&(fittingPlan.etaSeconds??0)>0,'Recursive planner must resolve Reinforced Fitting through its crafted ingot dependency to direct raw sources');
ok(fittingChain?.includes('8× Aster-Iron Ore')&&fittingChain.includes('4× Ironwood Log'),'Recursive chain summary must expose the actual remaining raw requirements');
ok(fittingPlan.totalGold===120&&fittingSummary.estimate?.includes('total chain'),'Recursive plan must include both processing craft costs and only publish a total ETA when the full chain is modeled');
const stockedChain={...chainState,inventory:{...chainState.inventory,stacks:[...chainState.inventory.stacks,{itemId:'ASTER_IRON_INGOT',quantity:2},{itemId:'IRONWOOD_LOG',quantity:2}]}};
const stockedPlan=materialAcquisitionPlanForDestination(stockedChain,'REINFORCED_FITTING',1,fittingDestination);
ok(stockedPlan.complete&&stockedPlan.craftSteps===1&&stockedPlan.totalGold===60&&materialAcquisitionChainLabel(stockedPlan)?.includes('ingredients already owned'),'Recursive planner must consume owned intermediate/raw stock once before expanding deeper recipe steps');

const poorChain={...chainState,character:{...chainState.character!,gold:0}},poorPlan=materialAcquisitionPlanForDestination(poorChain,'REINFORCED_FITTING',1,fittingDestination);
ok(!poorPlan.complete&&poorPlan.etaSeconds===undefined&&poorPlan.goldShortfall===120,'A known material chain must withhold its total ETA when the required crafting Gold is unavailable');

const fittingRecipe=RECIPES.find(row=>row.id==='FORGE_REINFORCED_FITTING')!,prepareRoute=recipePreparationRoute(chainState,fittingRecipe);
ok(prepareRoute.steps.length===5,'Prepare Materials must show fuel for ingot smelting and the final fitting separately');
ok(prepareRoute.steps.map(step=>step.label).join(' > ')==='Gather 8× Aster-Iron Ore > Gather 2× Ironwood Log > Smelt Aster-Iron Ingot ×1 > Gather 2× Ironwood Log > Forge Reinforced Fitting','Prepare Materials must keep leaf acquisition before dependent processing and the final craft');
ok(prepareRoute.steps[0].kind==='gathering'&&prepareRoute.steps[0].destination?.kind==='skills'&&prepareRoute.steps[2].kind==='crafting'&&prepareRoute.steps[2].state==='after'&&prepareRoute.steps[4].kind==='final_craft'&&prepareRoute.steps[4].stateLabel==='FINAL','Prepare Materials steps must carry exact navigation types and dependency-aware states');
ok(prepareRoute.complete&&prepareRoute.totalGold===120&&(prepareRoute.etaSeconds??0)>0&&recipePreparationRouteLabel(prepareRoute).includes('5 steps'),'Fully modeled preparation routes must expose total Gold, total ETA and compact step count');
ok(prepareRoute.chainLabel.includes('Aster-Iron Ore → Aster-Iron Ingot → Reinforced Fitting')&&prepareRoute.chainLabel.includes('+1 other input'),'Collapsed preparation summary must show the deepest crafted source chain without hiding parallel inputs');
ok((prepareRoute.preparationEtaSeconds??0)>0&&prepareRoute.knownPreparationEtaSeconds===prepareRoute.preparationEtaSeconds,'Preparation ETA must cover the prerequisite route before the final craft when every source is modeled');
ok(!!prepareRoute.bottleneck&&prepareRoute.bottleneck.stepId!==prepareRoute.steps[prepareRoute.steps.length-1].id&&(prepareRoute.bottleneck.etaSeconds??0)>0,'Preparation bottleneck must point at the slowest modeled prerequisite rather than the final equipment craft');
ok(recipePreparationRouteLabel(prepareRoute).includes('prep ~')&&recipePreparationRouteLabel(prepareRoute).includes('bottleneck'),'Collapsed route meta must surface preparation time and bottleneck without expanding the recipe card');

const batchRoute=recipePreparationRoute(chainState,fittingRecipe,2);
ok(batchRoute.steps[0].label.includes('8× Aster-Iron Ore')&&batchRoute.steps[1].label.includes('2× Ironwood Log')&&batchRoute.steps[2].label.includes('×1')&&batchRoute.steps[3].label.includes('4× Ironwood Log')&&batchRoute.steps[4].label.endsWith('×2'),'Prepare Materials must scale the shared dependency route with the selected batch size while respecting intermediate recipe batch output');

const poorRoute=recipePreparationRoute(poorChain,fittingRecipe);
ok(!poorRoute.complete&&poorRoute.etaSeconds===undefined&&(poorRoute.preparationEtaSeconds??0)>0&&poorRoute.goldShortfall===120,'A Gold shortfall may block the full route while trustworthy prerequisite preparation ETA remains visible');

const stockedRoute=recipePreparationRoute(stockedChain,fittingRecipe);
ok(stockedRoute.steps.length===1&&stockedRoute.steps[0].kind==='final_craft','Prepare Materials must hide redundant acquisition steps when all final-recipe ingredients are already owned');


ok(activityProgressFeedback('gathering',.1)==='Preparing tools…'&&activityProgressFeedback('gathering',.8)==='Finishing the action…','Gathering cycle feedback must describe real progress phases');
ok(activityProgressFeedback('combat',.1)==='Tracking the target…'&&activityProgressFeedback('combat',.8)==='Pressing the advantage…','Combat cycle feedback must describe real progress phases');
ok(activityProgressFeedback('crafting',.1)==='Preparing materials…'&&activityProgressFeedback('faith',.8)==='Deepening devotion…','Crafting and Faith must use activity-specific progress language');
ok(activityProgressFeedback('training',.8)==='Refining form…'&&activityProgressFeedback('exploration',.8)==='Following the trail…','Training and Exploration must use activity-specific progress language');

const activityBase=createCharacter(newGame(1),'IRONWARDEN','Activity Pace Tester');
const exploreState={...activityBase,activity:{kind:'exploration',targetId:'SCOUT_GREENFIELDS',startedAtMs:1,lastClaimAtMs:1} as any};
// A new scout runs the route on the early-pacing curve; the authored duration is
// what the Home clock settles on once Exploration has grown into it.
close(activityCycleSeconds(exploreState),48*EARLY_ACTION_MIN_TIME_SCALE,.001,'Exploration Home cycle must apply the early-pacing curve to the authored route duration');
const trainedScout={...exploreState,skills:exploreState.skills.map((row:any)=>row.skillId==='exploration'?{...row,level:EARLY_ACTION_FULL_PACE_LEVEL,xp:totalXpAtLevel(EARLY_ACTION_FULL_PACE_LEVEL)}:row)};
close(activityCycleSeconds(trainedScout),48/explorationScoutingSpeedMultiplier(EARLY_ACTION_FULL_PACE_LEVEL),.001,'A trained scout must fall back to the authored route duration and its own scouting speed bonus');
const exploreRate=activityRate(exploreState),exploreLevel=activeActivityLevelPace(exploreState,exploreRate.xpPerHour);
close(exploreRate.xpPerHour,Math.floor(3600/activityCycleSeconds(exploreState))*24,.001,'Starter Exploration Home rate must match settlement XP/hour');
ok(exploreRate.xpPerHour>Math.floor(3600/48)*24,'A starter scout must out-earn the authored route pace while the early-pacing curve applies');
ok(exploreLevel?.label==='Exploration','Active Exploration must resolve the Exploration skill level bar');

const faithState={...activityBase,activity:{kind:'faith',targetId:'FAITH_QUIET',startedAtMs:1,lastClaimAtMs:1} as any};
close(activityCycleSeconds(faithState),30,.001,'Faith Home cycle must use the authored practice duration');
const faithRate=activityRate(faithState),faithLevel=activeActivityLevelPace(faithState,faithRate.xpPerHour);
close(faithRate.xpPerHour,10800,.001,'Quiet Prayer Home rate must match 90 XP per 30-second practice');
ok(faithLevel?.label==='Faith','Active Faith must resolve the Faith skill level bar');

const alchemyState={...activityBase,activity:{kind:'alchemy',targetId:'TEST_BREW',startedAtMs:1,lastClaimAtMs:1,brew:{version:1,recipeId:'TEST_BREW',totalBatches:5,remainingBatches:5,inputsPerBatch:[],goldPerBatch:0,outputPerBatch:{itemId:'COPPER_INGOT',quantity:1},cycleSeconds:45,xpPerBatch:150}} as any};
close(activityCycleSeconds(alchemyState),45,.001,'Alchemy Home cycle must use the reserved mastery-adjusted brew snapshot');
const alchemyRate=activityRate(alchemyState),alchemyLevel=activeActivityLevelPace(alchemyState,alchemyRate.xpPerHour);
close(alchemyRate.xpPerHour,12000,.001,'Alchemy Home rate must use reserved XP per batch and cycle duration');
ok(alchemyLevel?.label==='Alchemy','Active Alchemy must resolve the Alchemy skill level bar');
const t1Gear=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T1')!,t4Gear=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T4')!;
ok(t1Gear.seconds>=60&&t1Gear.seconds<=180,'T1 Equipment 2.0 craft time must stay inside its calibrated band');
ok(t4Gear.seconds>=480&&t4Gear.seconds<=900,'T4 Equipment 2.0 craft time must stay inside its calibrated band');
ok(t1Gear.inputs.every(input=>itemDef(input.itemId).type==='material')&&t4Gear.inputs.every(input=>itemDef(input.itemId).type==='material'),'Equipment 2.0 pacing fixtures must use real material inputs');

const alchemy1=RECIPES.find(row=>row.id==='BREW_DEWLEAF_DRAUGHT')!,alchemy8=RECIPES.find(row=>row.id==='BREW_VIGOR_TONIC')!,alchemy16=RECIPES.find(row=>row.id==='BREW_WARD_TONIC')!,alchemy85=RECIPES.find(row=>row.id==='BREW_OATH_WARD_TONIC')!;
const smith1=RECIPES.find(row=>row.id==='SMELT_COPPER_INGOT')!,cook1=RECIPES.find(row=>row.id==='COOK_SILVERFIN')!;
const hourly=(recipe:typeof alchemy1)=>recipe.xp*3600/recipe.seconds;
ok(hourly(alchemy1)>=3600,'Starter Alchemy should provide at least 3,600 XP/hour before bonuses');
ok(hourly(alchemy8)>=5500&&hourly(alchemy16)>=7500,'Mid Asterfall Alchemy must remain session-scale');
ok(hourly(alchemy1)>=hourly(smith1)*.32&&hourly(alchemy1)>=hourly(cook1)*.35,'After the early Smithing XP catch-up, starter Alchemy must still earn at least 32% of Smithing and 35% of Cooking XP/hour');
ok(hourly(alchemy85)>=30000,'Late Alchemy should remain fast enough that herbs, not the XP curve, carry the grind');
const level16Alchemy={...state,skills:state.skills.map(row=>row.skillId==='alchemy'?{...row,level:16,xp:totalXpAtLevel(16)}:row)};
const alchemy16Pace=craftingPaceProjection(level16Alchemy,alchemy16,alchemy16.seconds,alchemy16.xp).levelPace;
ok((alchemy16Pace.etaSeconds??Infinity)<=90*60,'Level-16 Alchemy should stay around an hour per level before material acquisition');

const mockRecipe={id:'TEST_RECIPE',name:'Test',skillId:'smithing' as const,level:1,xp:100,gold:0,seconds:60,inputs:[],output:{itemId:'COPPER_INGOT',quantity:1}};
const craftPace=craftingPaceProjection(state,mockRecipe,60,100);
close(craftPace.craftsPerHour,60,.001,'One-minute timed crafting must project 60 crafts/hour');
close(craftPace.xpPerHour,6000,.001,'Timed crafting XP/hour must derive from duration and XP/craft');

console.log('PASS: progression pace, gathering runtime yield and combat/drop expectations share authoritative balance math');
