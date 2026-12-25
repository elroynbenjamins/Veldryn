export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const gathering=read('src/components/GatheringActivityList.tsx');
ok(gathering.includes('gatheringBalanceProjection'),'Gathering UI must use the shared balance projection instead of duplicating rate math');
ok(gathering.includes("gt('Have: {count} {resource} · {seconds}s'")&&gathering.includes('count:formatGameNumber(stock(activity.itemId),state.settings.numberMode,language)')&&gathering.includes('seconds:cycleSeconds')&&gathering.includes('cycleSeconds:entry.readyHere&&!entry.active?Math.ceil(gatheringBalanceProjection(state,entry.activity,0).cycleSeconds):0')&&gathering.includes('[state,skillId,skillLevel,currentRegionOnly,region.id,preferredActionId]'),'Simple gathering rows must show resource count and current rounded action duration');
ok(gathering.includes('onPress={start}')&&gathering.includes('onGather(activity.id)'),'Gathering rows must start the selected resource directly');

const activity=read('src/components/ActivityCard.tsx');
ok(activity.includes('levelPace?:LevelPaceProjection'),'Active activity card must accept a progression pace projection');
ok(activity.includes("accessibilityLabel={t('{skill} level progress',{skill:gl(levelPace.label)})}"),'Active level-progress bar must be accessible');
ok(activity.includes('XP remaining · ')&&activity.includes('XP/hr'),'Active level feedback must include remaining XP and current XP/hour');

const home=read('src/screens/HomeScreen.tsx');
ok(home.includes('activeActivityLevelPace(state,rate.xpPerHour)'),'Home must derive level ETA from the same activity rate shown to the player');
ok(home.includes('levelPace={levelPace}'),'Home must pass live level pace into the active activity card');

const activeBar=read('src/components/ActiveActivityBar.tsx');
const liveHunt=read('src/components/useLiveHuntProjection.ts');
const huntTab=read('src/components/HuntingPreview.tsx');
ok(activeBar.includes('useLiveHuntProjection(props.state,')&&huntTab.includes('useLiveHuntProjection(state,active,paused)')&&liveHunt.includes('activeCombatHitProjection(state,clock,snapshot.fight?.cursor)'),'Active combat bar and combat tab must use the same incremental hit projection');
ok(activeBar.includes('activeGatheringRuntimeProjection(state)'),'Active gathering bar must use runtime-equivalent gathering pace');
const combatBar=activeBar.slice(activeBar.indexOf('function CombatActivityBar('),activeBar.indexOf('function RunningActivityBar('));
ok(combatBar.includes('fight.enemyHp/Math.max(1,fight.enemyMaxHp)')&&combatBar.includes('fight&&!fight.searching?')&&!combatBar.includes('cycleRemaining')&&!combatBar.includes('elapsed(')&&!activeBar.includes('Next kill {seconds}s'),'Combat feedback must show remaining HP, not a countdown, and clear the track while searching');
ok(activeBar.includes("gt(kills===1?'{count} kill':'{count} kills',{count:kills})")&&activeBar.includes('combatTrack'),'Active combat feedback must keep compact kill progress and an enemy HP bar');

const battleStage=read('src/components/BattleStage.tsx');
ok(battleStage.includes('slashBright')&&battleStage.includes('sparkTravel'),'Expanded combat preview must include slash and particle hit feedback');
ok(battleStage.includes('HP and damage shown here are estimates. Final rewards and health are set when you collect.'),'Combat preview must distinguish visual estimates from authoritative settlement');

const encounters=read('src/components/RegionEncounterList.tsx');
ok(encounters.includes('combatBaselineProjection(monster)'),'Encounter details must use the shared corrected combat baseline');
ok(encounters.includes('combatSustainProjection(state,monster.id,1,{tacticId})')&&encounters.includes('t(sustain?"ESTIMATED REWARDS":"BASELINE REWARDS")')&&encounters.includes('pace.killsPerHour'),'Combat details must show character-specific hunt pace with a labeled baseline fallback');
ok(encounters.includes('combatReadiness(state,monster'),'Combat details must derive readiness from the shared combat presentation');
ok(encounters.includes('t("DROP TABLE")')&&encounters.includes('(drop.chance*100).toFixed(1)'),'Drop rows must retain a compact per-item chance view without speculative find-time math');

const recipe=read('src/components/RecipeCard.tsx');
const skillNavigation=read('src/core/skill-progression-navigation.ts');
const quickInspect=read('src/components/ItemQuickInspect.tsx');
ok(recipe.includes('row.estimateLabel')&&recipe.includes('sourceEstimate')&&recipe.includes('BOTTLENECK'),'Missing recipe materials must show compact acquisition estimates and the longest modeled bottleneck');
ok(recipe.includes('source.estimateLabel'),'Expanded Other sources must expose their own acquisition pace when modeled');
ok(skillNavigation.includes('acquisitionProjectionForDestination')&&skillNavigation.includes('b.estimatedSeconds'),'Recipe source estimates must reuse shared projection math and keep the longest modeled material visible first');
ok(quickInspect.includes('source.estimateLabel')&&quickInspect.includes('sourceEstimate'),'Item Quick Inspect must show per-item acquisition pace for modeled primary and alternate sources');

const acquisitionPlan=read('src/core/material-acquisition-plan.ts');
ok(acquisitionPlan.includes('visitedRecipes')&&acquisitionPlan.includes('consumeOwned')&&acquisitionPlan.includes('addOwned'),'Recursive material planning must guard recipe loops and account for owned stock plus batch overproduction');
ok(acquisitionPlan.includes('materialAcquisitionChainLabel')&&acquisitionPlan.includes('total chain'),'Recursive material planning must expose a compact raw-needs chain and only a completed total-chain ETA');
ok(recipe.includes('row.chainLabel')&&recipe.includes('row.chainBlockedReason'),'Recipe source rows must show recursive crafting chains and explain why a total estimate is withheld');
ok(recipe.includes('source.chainLabel')&&recipe.includes('source.chainBlockedReason'),'Expanded Other sources must preserve recursive chain context for crafting alternatives');
ok(quickInspect.includes('source.chainLabel')&&quickInspect.includes('source.chainBlockedReason'),'Item Quick Inspect must expose the same recursive chain context as crafting requirements');
ok(acquisitionPlan.includes('recipePreparationRoute')&&acquisitionPlan.includes('preparationEtaSeconds')&&acquisitionPlan.includes('preparationBottleneck'),'Recursive material planning must expose one recipe-wide shared-ledger route with prep ETA and bottleneck metadata');
ok(!skillNavigation.includes('prepareSteps?:MaterialPreparationStep[]')&&!skillNavigation.includes('materialPreparationSteps(plan)'),'Source rows must not carry a second per-source preparation implementation after reconciliation');
ok(recipe.includes('recipePreparationRoute(state,recipe,multiplier)')&&recipe.includes('preparationRoute.steps.length>1'),'Recipe cards must build one batch-aware Prepare Materials route and hide it when no preparation work remains');
ok(recipe.includes('Prepare materials')&&recipe.includes('route.chainLabel')&&recipe.includes('recipePreparationRouteLabel(route,')&&recipe.includes('numberOfLines={1}'),'Collapsed Prepare Materials must show a compact source chain plus bounded prep metadata');
ok(recipe.includes('route.steps.map')&&recipe.includes('onNavigate(step.destination!)')&&recipe.includes("step.kind!=='final_craft'"),'Expanded preparation must render one ordered actionable dependency sequence while keeping the final craft in place');
ok(recipe.includes('BOTTLENECK')&&recipe.includes('gt("FINAL · HERE")'),'Expanded route rows must surface the authoritative bottleneck and mark the current recipe as FINAL / HERE');
ok(recipe.includes('NEXT STEP')&&recipe.includes('next=prepSteps[0]')&&recipe.includes('nextStepCard'),'Prepare Materials must keep one prominent next-step recommendation from the ordered route');
ok(recipe.includes('route.totalGold.toLocaleString()')&&recipe.includes('route.goldShortfall'),'Expanded route must preserve full-chain Gold accounting and shortfall visibility');
ok(!recipe.includes('row.prepareSteps')&&!recipe.includes('openPlans'),'Recipe UI must not keep the superseded nested per-source Prepare Materials disclosure');


console.log('PASS: player-facing progression bars, ETAs and drop expectations use shared balance projections');
