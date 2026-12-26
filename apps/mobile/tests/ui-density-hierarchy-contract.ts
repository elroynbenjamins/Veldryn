export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string;existsSync:(path:string)=>boolean};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const home=read('src/screens/HomeScreen.tsx');
const activityTargetNames=read('src/core/activity-target-label.ts');
ok(home.includes('activityTargetLabel(state.activity)')&&activityTargetNames.includes('RECIPES.find')&&activityTargetNames.includes('EXPLORATION_ROUTES.find')&&activityTargetNames.includes('FAITH_TIERS.find'),'Home must resolve authored Alchemy, Exploration and Faith activity names through the shared resolver');
const runningActivityBar=read('src/components/ActiveActivityBar.tsx');
ok(runningActivityBar.includes('gl(activityTargetLabel(activity))')&&runningActivityBar.includes('faithTier?.seconds')&&runningActivityBar.includes('activity.faithPractice?.progressFraction'),'Activity bar must show authored names and accurate Faith practice timing');
ok(home.includes("kind={state.activity.kind}"),'Home must pass the real activity kind into the shared progress card');

ok(!home.includes('formatGameNumber'),'Home must not duplicate the Gold already visible in the top bar');
ok(!home.includes('title="Explore world"'),'Home must not duplicate the persistent World navigation action');
ok(!home.includes('title="Equipment & food"'),'Home must not duplicate the persistent Inventory navigation action');
ok(home.includes("title={completed>0?a('Claim {count}',{count:completed}):a(\"Journal\")}")&&home.includes("tone={completed>0?'primary':'secondary'} onPress={()=>onNavigate('Quests')}"),"Quest-ready state must stay integrated into the campaign strip");


const sessionOverview=read('src/components/HomeSessionOverview.tsx');
ok(home.includes('<HomeSessionOverview'),'Home must expose one compact session-priority surface');
ok(home.indexOf('s.guide,guide.priority')<home.indexOf('<HomeSessionOverview')&&home.indexOf('s.guide,guide.priority')>=0,"Next Step guidance must precede the session overview for new players");
ok(home.indexOf('<HomeSessionOverview')<home.indexOf('ASTERFALL CAMPAIGN'),'Session priorities must appear before broader campaign/planning detail');
ok(!home.includes('<ContractBoardSummary')&&!home.includes('<DailySuppliesSummary')&&!home.includes('<SkillDashboard')&&!home.includes('<NewUnlocksPanel'),'Home must not repeat weekly, daily, unlock or skill snapshots that the session overview and their own tabs already cover');
ok(!home.includes('showProgress')&&!home.includes('showLedger')&&!home.includes('utilityDisclosure'),'Home must not hide secondary sections behind collapsed disclosures');
ok(home.includes('{campaign.claimed<campaign.total||completed>0?<View style={s.campaignStrip}>'),'Home campaign strip must be a top-level row shown only while the campaign is unfinished or story rewards are ready');
ok(sessionOverview.includes('SESSION OVERVIEW')&&sessionOverview.includes('label={a("READY")}')&&sessionOverview.includes("label={a('WEEKLY')}")&&sessionOverview.includes("label={a('NEW')}"),"Home session overview must preserve compact ready, weekly and new action categories");
ok(sessionOverview.includes("earlyFeatureUnlocked(state,'contracts')")&&sessionOverview.includes('a("LOCKED")')&&sessionOverview.includes('onPress={weeklyUnlocked?onWeekly:undefined}'),"Locked Home WEEKLY cells must remain visible but non-actionable until their staged account unlock");
ok(sessionOverview.includes("cell:{position:'relative',flex:1,minWidth:0,minHeight:48"),'Home session cells must stay compact while retaining accessible touch height');
ok(sessionOverview.includes('useWindowDimensions')&&sessionOverview.includes("width<350||fontScale>=1.25")&&sessionOverview.includes("cellStack:{flex:0,flexBasis:'48%'"),'Home session overview must collapse to a clean 2×2 layout on narrow phones or larger text');
ok(sessionOverview.includes('goodSurface')&&sessionOverview.includes('infoSurface')&&sessionOverview.includes('specialSurface')&&sessionOverview.includes('accentSurface'),'Home session cells must use semantic theme surfaces for restrained color emphasis');
const dashboardCore=read('src/core/dashboard.ts');
ok(dashboardCore.includes('homeSessionSummary')&&dashboardCore.includes("kind:'quests'")&&dashboardCore.includes("kind:'daily'")&&dashboardCore.includes("kind:'events'")&&dashboardCore.includes("kind:'forge'")&&!dashboardCore.includes("kind:'weekly',title:")&&dashboardCore.includes("kind:'companions'"),'Home ready-now priority must include claimable systems without treating auto-settled Contract receipts as actions');
ok(dashboardCore.includes('equipmentCraftQueueModel')&&dashboardCore.includes('companionAttentionSummary')&&dashboardCore.includes('weeklyRewards=0'),'Home ready-now counts must derive from authoritative systems and keep auto-settled Contract receipts out of the ready total');

ok(!home.includes('<CharacterPortrait')&&!home.includes('<StatBar'),'Home must not repeat the character identity and XP already shown in the adventure header');
ok(home.includes('guideTop:')&&home.includes('a("NEXT STEP")')&&home.includes("borderLeftColor:C.info")&&home.includes('onPress={dismissGuide}')&&home.includes('onNavigate(guide.destination,guide.zoneId)'),'Home Next Step retains a clear recommendation, direct navigation and optional dismissal');

const account=read('src/screens/MoreScreen.tsx');
ok(account.includes('moduleRow:{minHeight:48')&&account.includes('moduleHeader:{minHeight:48')&&!account.includes('quickAccess.map'),'Account modules use compact single-column rows without duplicate shortcuts');
ok(account.includes('accessibilityHint={meta.description}')&&account.includes('<Text style={s.moduleRowTitle}>{meta.title}</Text>'),'Account module rows wrap titles and retain accessible descriptions');
ok(account.includes('header:{minHeight:44')&&account.includes('heading:{...typography.hero'),'Account hub must retain a compact header and clear title');
ok(account.includes('attentionPriority')&&account.includes("attentionDestinations.includes('Activity')")&&account.includes('account-character-slot-ready'),'Account shows the actual ready character action and retains other attention badges on the navigation destinations');
ok(account.includes('const pending=items.filter(id=>!!attentionLabel(id)).length')&&account.includes('{attention(id)}')&&account.includes('pending>0?<AttentionCount'),'Collapsed modules surface pending destinations and expanded rows retain notification badges');
ok(account.includes("const customAccountIcons:")&&account.includes("Activity:'roster'")&&account.includes("Profile:'identity'")&&account.includes("MasteryHall:'mastery'")&&account.includes("ResourceCodex:'codex'")&&account.includes("<MoreIcon id={id}")&&!account.includes("if(id==='Achievements')return 'Quests'"),'Account identity and prestige destinations must have distinct meaningful dedicated icons without exposing unfinished Achievements');
ok(!account.includes("items:['Home','Progression','Quests','Skills'"),'Account must not duplicate the persistent Skills bottom-navigation destination');
ok(account.includes("singleColumn=width<350||fontScale>=1.25")&&account.includes('accountLayoutPresentation')&&account.includes('utilityHalf'),'Account hub and shortcuts preserve narrow-phone / large-text responsiveness');

const craftingProfessionBrowser=read('src/components/CraftingRecipeBrowser.tsx');

const skills=read('src/screens/SkillsScreen.tsx');
ok(!skills.includes('this workshop has no trainable recipes available yet'),'Tailoring and Enchanting must not regress to placeholder-only skill screens');

ok(skills.includes("navigatorRow:{width:'48%',minWidth:138,minHeight:122")&&skills.includes("cardGrid:{flexDirection:'row',flexWrap:'wrap'"),'Skills hub must restore compact responsive two-column cards');
ok(skills.includes('navigatorTop:')&&skills.includes('navigatorLevelRow:')&&skills.includes('navigatorProgress:'),'Skills cards must keep icon, identity, level and progress visible together');
ok(!skills.includes('Tap to open'),'Skills cards must not waste a line on redundant tap instructions');
ok(!skills.includes('TRAINING FOCUS · RECOMMENDED')&&!skills.includes('skillTrainingFocus(state)'),'Skills navigator must not force a training recommendation');
ok(skills.includes("gt('NEXT LV {level} · {title}',{level:milestone.nextLevel,title:gl(milestone.next[0].title)})")&&skills.includes('skillMilestoneOverview(state,skillRow.skillId)'),"Skill cards must preview their next meaningful authored unlock instead of showing XP progress alone");
ok(skills.includes('navigatorToolbar:')&&!skills.includes('categoryPickerOpen')&&skills.includes('<SearchField style={hubStyles.navigatorSearch}'),'Skills navigator must use a single search row with no category picker');

ok(!skills.includes('<SkillMilestoneStrip'),'Skill detail screens must stay focused without milestone panels');

ok(!skills.includes('<ProfessionMasteryPanel')&&!skills.includes('masteryGoalForAction'),'Skill detail screens must stay focused without profession mastery panels');
ok(skills.includes('skillIdentity')&&skills.includes('identityColor'),'Skill headers must preserve distinct semantic identities without larger typography');

const masteryBrowser=read('src/core/mastery-browser.ts');
const masteryHall=read('src/screens/MasteryHallScreen.tsx');
ok(masteryHall.includes('masteryBrowserRows')&&masteryHall.includes('<SearchField'),'Mastery Hall must expose account-wide mastery discovery without making every skill detail screen taller');
ok(masteryHall.includes('"Closest to R50"')&&masteryHall.includes('"Highest Rank"')&&masteryHall.includes('"Mastered only"'),'Mastery discovery must support the requested R50/rank/mastered sorting and filtering');
ok(masteryHall.includes('All skills')&&masteryHall.includes('All regions'),'Mastery discovery must support compact skill and region filters');
ok(masteryHall.includes('Recommended mastery target · optional'),'Mastery recommendation must stay explicitly optional rather than becoming another progression requirement');
ok(masteryHall.includes('New bonuses unlock at ranks R10, R20, R30, R40 and R50.')&&masteryHall.includes('t("{count} bonuses left",{count:row.remainingBonusCount})')&&masteryBrowser.includes('remainingBonusCount:milestones.filter(row=>!row.earned).length'),'Mastery rows must make remaining authored bonuses visible, derived from the authored milestones rather than invented');
ok(masteryHall.includes('visible.slice(0,limit)')&&masteryHall.includes('const ROW_LIMIT=12')&&masteryHall.includes('useState(ROW_LIMIT)'),'Mastery discovery must cap its initial mobile render and offer expansion instead of creating an oversized Hall');
ok(masteryHall.includes('GameModalSurface')&&masteryHall.includes('touchTargetMin'),'Mastery filters must use the compact accessible dropdown/modal pattern rather than a long chip strip');
ok(read('App.tsx').includes('onNavigate={openWorkingTowardDestination}'),'Mastery discovery rows must route through the canonical exact Working Toward destination handler');

const masteryPresentation=read('src/core/profession-mastery-presentation.ts');
ok(masteryPresentation.includes("mining:{label:'EXTRACTION'")&&masteryPresentation.includes("woodcutting:{label:'FORESTRY'")&&masteryPresentation.includes("fishing:{label:'ANGLING'")&&masteryPresentation.includes("smithing:{label:'FORGECRAFT'")&&masteryPresentation.includes("cooking:{label:'PROVISIONING'")&&masteryPresentation.includes("alchemy:{label:'BREWCRAFT'"),'Core profession skills must have distinct compact identity labels');
ok(masteryPresentation.includes('yieldRelevant')&&masteryPresentation.includes('speedRelevant'),'Mastery presentation must distinguish bonuses that are meaningful for each action type');
ok(masteryPresentation.includes('professionMasteryMasteredRecords'),'R50 completion records must derive from saved mastery state instead of a duplicate collection store');
ok(masteryPresentation.includes('professionMasteryDiscoveryRecords')&&masteryPresentation.includes('professionMasteryRecommendedTarget'),'Mastery discovery and recommendation must derive from existing profession mastery state');
ok(masteryPresentation.includes("sort='closest_r50'")&&masteryPresentation.includes("status==='bonus_left'"),'Mastery discovery must keep its core sort/filter semantics explicit and regression-testable');

const masteryCore=read('src/core/profession-mastery-v40.ts');
ok(masteryCore.includes("{rank:10,kind:'xp'")&&masteryCore.includes("{rank:20,kind:'yield'")&&masteryCore.includes("{rank:30,kind:'speed'")&&masteryCore.includes("{rank:40,kind:'yield'")&&masteryCore.includes("{rank:50,kind:'speed'"),'Profession Mastery bonus ranks must remain explicit and reviewable');

const gatheringSkills=read('src/components/GatheringActivityList.tsx');
ok(gatheringSkills.includes('Ready resources appear first. Travel to other unlocked regions for more.')&&gatheringSkills.includes('if(readyHere){onGather(activity.id);return;}'),'Gathering should describe location readiness and immediately start a tapped available resource');
ok(gatheringSkills.includes('accessibilityRole="button"')&&gatheringSkills.includes('onPress={start}'),'Each gathering resource must begin directly from its row');
ok(gatheringSkills.includes("gt('Have: {count} {resource} · {seconds}s'")&&gatheringSkills.includes('count:formatGameNumber(stock(activity.itemId),state.settings.numberMode,language)')&&gatheringSkills.includes('seconds:cycleSeconds')&&gatheringSkills.includes('cycleSeconds:entry.readyHere&&!entry.active?Math.ceil(gatheringBalanceProjection(state,entry.activity,0).cycleSeconds):0')&&gatheringSkills.includes('[state,skillId,skillLevel,currentRegionOnly,region.id,preferredActionId]'),'Gathering rows must show stored resource count and an easy-to-scan rounded action duration');
ok(gatheringSkills.includes('gatheringProgressionAction'),'Locked gathering rows must still route to the useful training destination');
ok(gatheringSkills.includes('gatheringBalanceProjection'),'Gathering duration must continue using the shared rate projection');
const balanceProjection=read('src/core/balance-projection.ts');
ok(balanceProjection.includes('professionMasteryMultipliers')&&balanceProjection.includes('mastery.speed')&&balanceProjection.includes('mastery.xp')&&balanceProjection.includes('mastery.yield'),'Shared gathering balance projection must apply action-specific mastery to speed, XP and yield');

const craftingBrowser=read('src/components/CraftingRecipeBrowser.tsx');
ok(craftingBrowser.includes("(!recipe.classId||!!recipe.v33SetId||recipe.classId===state.character?.classId)"),'Crafting lists must allow V33 cross-class forging while still hiding other restricted recipes');
ok(craftingBrowser.includes('label:gt("READY NOW"),tone:\'ready\'')&&craftingBrowser.includes('label:gt("NEEDS REQUIREMENTS"),tone:\'needs\'')&&craftingBrowser.includes('label:gt("LOCKED"),tone:\'locked\''),"Crafting recipes must remain grouped by actionable state");
ok(craftingBrowser.includes("filterToggle:{minHeight:44"),'Crafting filters must use a compact accessible dropdown control');
ok(craftingBrowser.includes('alchemyAvailability')&&craftingBrowser.includes('processingAvailability(state,recipe.id,undefined,true)'),'Timed skill recipes must remain startable while another activity is settled and replaced');
ok(craftingBrowser.includes('preferredRecipeId'),'Crafting lists must preserve exact deep-linked recipe selection');
ok(craftingBrowser.includes('const initialExpandedKey=variantGroups.find(group=>group.recipes.some(recipe=>recipe.id===preferredRecipeId))?.key??null')&&craftingBrowser.includes('controlledExpanded={openRecipeKey===recipeGroup.key}'),'Deep-linked crafting targets must arrive already expanded, including the selected route of a grouped material recipe');
ok(craftingBrowser.includes('processingAvailability')&&craftingBrowser.includes('onProcessingStart'),'Repeatable stackable recipes must route through reserved timed processing');
ok(craftingBrowser.includes('equipmentCraftAvailability')&&craftingBrowser.includes('timedEquipmentRecipe'),'Crafting groups must use real forge-start semantics for timed equipment');

const recipeCard=read('src/components/RecipeCard.tsx');
ok(recipeCard.includes("processing?gt('Process')+' '+f(quantity)")&&recipeCard.includes('CraftQuantitySelector')&&recipeCard.includes('outputPerHour'),'Processing cards must expose selected batch quantity, resource-aware controls and material throughput');
ok(recipeCard.includes("head:{minHeight:96"),'Recipe rows must remain compact');
ok(recipeCard.includes("matchingCraftFeedback?.phase==='error'")&&recipeCard.includes("starting?gt('Starting…')")&&recipeCard.includes("gt(\"Forge + backlog full\")")&&recipeCard.includes('craftText(effectiveStatus.reason)'),'Collapsed recipe cards must expose starting and blocking states');
ok(recipeCard.includes("alchemy?gt('Brew')+' '+f(quantity)")&&recipeCard.includes('onAlchemyStart(recipe.id,quantity)')&&recipeCard.includes('expandToggle'),'Alchemy recipe cards must first expose quantity controls and start the explicitly selected number of brews');
ok(skills.includes("type:'alchemy_start'"),'Skills must route Alchemy through the authoritative alchemy_start command');
ok(recipeCard.includes('recipeProgressionSources')&&recipeCard.includes('MISSING SOURCES'),'All recipe types must expose actionable material/prerequisite sources');
ok(recipeCard.includes('Other sources ·')&&recipeCard.includes('sourceTypeLabel')&&recipeCard.includes('accessibilityState={{expanded:!!openSources[row.key]}}'),'Recipe material sources must keep one primary route compact and disclose typed alternatives on demand');
ok(recipeCard.includes('initialExpanded=false')&&recipeCard.includes('useState(initialExpanded)'),'Recipe cards must support exact-target auto-expansion from progression navigation');
ok(recipeCard.includes('recipeSkillTrainingAction')&&recipeCard.includes('recipeCharacterTrainingAction'),'Recipe level blockers must expose skill and character training actions');
ok(recipeCard.includes("gt('Recipe Mastery')")&&recipeCard.includes('professionMasteryMultipliers(recipe.id,state.account.professionMasteryByAction?.[recipe.id])')&&recipeCard.includes('professionMasteryRankProgress(recipe.id,state.account.professionMasteryByAction?.[recipe.id])')&&recipeCard.includes('professionMasteryActiveBonusText(state,recipe.id')&&recipeCard.includes('professionActionPace(state,recipe,')&&recipeCard.includes('craftText(masteryBonus)')&&recipeCard.includes('masteryRank.pointsIntoRank'),'Recipe cards must show live per-recipe mastery and effective values');
ok(recipeCard.includes("output.type==='gear'&&detailTab==='materials'&&gearProgressOpen")&&recipeCard.includes('accessibilityState={{expanded:gearProgressOpen}}')&&recipeCard.includes("output.type!=='gear'&&detailTab==='progress'"),'Gear mastery stays behind an accessible optional disclosure; other recipe types retain their Progress tab');
ok(recipeCard.includes('TIMED PACE')&&recipeCard.includes('actions/hr')&&recipeCard.includes('outputPerHour')&&recipeCard.includes('XP/hr'),'Timed crafting must expose action rate, output/hour, XP/hour and level ETA');

if(fs.existsSync('src/screens/ProgressionPlannerScreen.tsx')){
const skillNavigation=read('src/core/skill-progression-navigation.ts');
ok(skillNavigation.includes('workingTowardItemSource'),'Skill progression navigation must reuse the canonical Working Toward item-source resolver');
ok(skillNavigation.includes('isTimedProcessingRecipe')&&skillNavigation.includes('processingAvailability'),'Training recommendations must use reserved timed-processing readiness for repeatable batch recipes');
ok(skillNavigation.includes('equipmentCraftAvailability')&&skillNavigation.includes('timedEquipmentRecipe'),'Training recommendations must use forge queue availability for timed equipment recipes');
ok(skillNavigation.includes('recipeProgressionAction')&&skillNavigation.includes('Preview the exact recipe'),'Locked recipe navigation must retain the exact unlock target');
ok(skillNavigation.includes('characterTrainingDestination'),'Character-level recipe locks must have a concrete combat training destination when available');

const workingToward=read('src/core/working-toward.ts');
ok(workingToward.includes('workingTowardItemSources')&&workingToward.includes('sourceStatusPriority'),'Material source navigation must rank every known source by live availability instead of fixed source type order');
ok(workingToward.includes("ready:0,travel:1,locked:2,info:3"),'Material source ranking must prefer usable local sources before travel and locked alternatives');
ok(workingToward.includes("typePriority:0")&&workingToward.includes("typePriority:1")&&workingToward.includes("typePriority:2"),'Material source ranking must retain deterministic gather/craft/combat tie-breaks after availability');
ok(workingToward.includes('workingTowardItemSourceEntries')&&workingToward.includes("typeLabel:'Gathering'")&&workingToward.includes("typeLabel:'Crafting'")&&workingToward.includes("typeLabel:'Monster Drop'")&&workingToward.includes("typeLabel:'Dungeon'"),'Material source presentation must carry explicit acquisition-method labels');
ok(workingToward.includes('dungeonMaterialSourcesForItem')&&workingToward.includes('typePriority:3'),'Authoritative dungeon material sources must join the shared ranked source resolver without outranking immediately useful local routes');
ok(workingToward.includes("kind:'dungeon';dungeonId?:string"),'Working Toward must support a real Dungeon destination');
ok(workingToward.includes("goal.kind==='dungeon_clears')return {kind:'dungeon'"),'Dungeon goals must navigate instead of rendering info-only dead ends');
ok(read('App.tsx').includes("destination.kind==='dungeon'){setGoalDungeonId(destination.dungeonId);setTab('Coop')"),'Dungeon progression actions must open the real co-op dungeon screen and preserve the exact dungeon target');

const planner=read('src/screens/ProgressionPlannerScreen.tsx');
ok(planner.includes('MASTERY_GOAL_RANKS')&&planner.includes('nextMasteryGoalRank'),'Working Toward Profession Mastery goals must target authored bonus ranks');
ok(planner.includes("R{rank}")&&planner.includes("rank===10?'+2% XP'"),'Mastery goal authoring must explain each bonus-rank target');
const workingTowardFocus=read('src/components/WorkingTowardFocusPanel.tsx');
const workingTowardExecution=read('src/core/working-toward-execution.ts');
ok(planner.includes('<WorkingTowardFocusPanel')&&planner.includes('workingTowardExecutionOverview(state)'),'Working Toward must elevate one deterministic execution focus above the full tracker list');
ok(workingTowardFocus.includes('FOCUS GOAL · RECOMMENDED')&&workingTowardFocus.includes('ACTIVE NOW')&&workingTowardFocus.includes('READY TO QUEUE')&&workingTowardFocus.includes('QUEUE FULL')&&workingTowardFocus.includes('TRAVEL'),'Focus Goal must distinguish active, queueable, capacity and travel states');
ok(workingTowardFocus.includes('label={t("RUNNING")} value={overview.active}')&&workingTowardFocus.includes('label={t("READY")} value={overview.queueable}'),"Focus Goal summary counts must describe literal running and ready-to-queue states");
ok(workingTowardFocus.includes("'stepLabel' in plan.view")&&workingTowardFocus.includes("% prepared"),'Tracked preparation focus must use explicit Step X/Y wording instead of an ambiguous generic fraction');
ok(workingTowardFocus.includes("!!plan.queueActivity&&!plan.activeNow"),'Already-active goal actions must not offer a duplicate queue button');
ok(workingTowardFocus.includes('Stop at goal')&&workingTowardFocus.includes('food/overflow safety')&&workingTowardFocus.includes('same-region only'),'Focus Goal must explain safe queue and stop-at-goal boundaries');
ok(planner.includes("type:'queue_add'")&&planner.includes('enqueueActivity(state,plan.queueActivity)'),'Working Toward queue actions must use trusted online commands and the shared offline queue helper');
ok(workingTowardExecution.includes('activityQueueCapacity')&&workingTowardExecution.includes('queuedActivityReadiness')&&workingTowardExecution.includes('workingTowardDestinationAvailability'),'Execution planning must reuse authoritative queue capacity/readiness and progression availability');
ok(workingTowardExecution.includes("row.executionState==='active'")&&workingTowardExecution.includes("row.executionState==='blocked'")&&workingTowardExecution.includes("row.executionState==='ready'"),'Execution overview counters must derive from literal execution states rather than broad goal lifecycle status');
ok(workingTowardExecution.includes("stopIfOutOfFood:true")&&workingTowardExecution.includes("stopIfRewardsWouldOverflow:true")&&workingTowardExecution.includes("finishCurrentCycle:true"),'Generated stop-at-goal rules must preserve all idle safety defaults');
ok(workingTowardExecution.includes('reconcileWorkingTowardGeneratedRules')&&workingTowardExecution.includes("rule.id.startsWith('goal-rule:')"),'Working Toward must clean orphaned generated stop rules when goals disappear');
ok(read('src/core/game-commands.ts').includes('reconcileWorkingTowardGeneratedRules'),'Trusted goals_set updates must reconcile generated stop rules server-side');
ok(!workingTowardExecution.includes('travelToRegion')&&!workingTowardExecution.includes("type:'travel'"),'Working Toward execution planning must never auto-travel');
ok(planner.includes('offlineCapBreakdown(state)')&&planner.includes('Current reserve: {hours}h · base {base}h · maximum {max}h.')&&planner.includes('{hours:afk.hours,base:afk.baseHours,max:afk.maxHours}'),"Working Toward must explain the live Offline Reserve model rather than stale fixed-hour copy");
const workingTowardSummary=read('src/components/WorkingTowardSummary.tsx');
const homeSession=read('src/components/HomeSessionOverview.tsx');
const dashboard=read('src/core/dashboard.ts');
ok(workingTowardSummary.includes('recipePreparationTrackingView')&&workingTowardSummary.includes("'Next · '+nextLabel"),'Home Working Toward must resolve a tracked preparation goal to its live next step');
ok(workingTowardSummary.includes('tracked.stepLabel')&&workingTowardSummary.includes('% prepared'),'Home Working Toward summary must show tracked recipe preparation as Step X/Y progress');
ok(planner.includes('recipePreparationTrackingView')&&planner.includes("'Next · '+tracked.nextLabel"),'Working Toward management must show the same live preparation next step');
ok(planner.includes('tracked.stepLabel')&&planner.includes('% prepared'),'Working Toward management must use the same Step X/Y tracked-preparation wording');
ok(dashboard.includes('firstTrackedRecipePreparation')&&dashboard.includes('goalNextStep')&&dashboard.includes('goalNextDestination'),'Compact Home session model must carry tracked preparation step text and exact destination');
ok(homeSession.includes('Continue preparation')&&homeSession.includes('Review preparation')&&homeSession.includes('onGoalNext(summary.goalNextDestination!)'),'Home session overview must directly continue or review the exact tracked preparation step');
ok(homeSession.includes('summary.primaryReady?<GameButton')&&homeSession.includes(':summary.goalNext&&summary.goalNextDestination?'),'Tracked preparation continuation must remain below higher-priority ready-now claims');
ok(read('src/screens/HomeScreen.tsx').includes('onGoalNext={onNavigateGoal}'),'Home must route tracked preparation continuation through canonical Working Toward navigation');
}

const appMastery=read('App.tsx');
const actionFeedback=read('src/components/ActionFeedback.tsx');
ok(actionFeedback.includes('actionLabel?:string')&&actionFeedback.includes('accessibilityRole="button"')&&actionFeedback.includes('onPress={onAction}'),'Shared ActionFeedback must support an accessible compact action without changing non-action feedback callers');
ok(appMastery.includes('masteryRankProgressionMoments')&&appMastery.includes('<ActionFeedback message={contentText(state.settings.language,masteryRankNoticeMessage(masteryNotices))}'),'Non-reward mastery rank-ups must use lightweight in-app feedback');
ok(appMastery.includes('recipePreparationTransitionNotices')&&appMastery.includes('queuePreparationNotices(before,result.state)'),'Tracked preparation feedback must be derived at the central online state transition instead of per-feature callbacks');
ok(appMastery.includes('queuePreparationNotices(current,next)')&&appMastery.includes('queuePreparationNotices(current,settled.state)'),'Local commits and return-from-background settlement must also advance tracked preparation feedback');
ok(appMastery.includes('preparationNotices[0].message')&&appMastery.includes('preparationNotices[0].tone'),'Tracked preparation transitions must render through the shared ActionFeedback surface');
ok(appMastery.includes('actionLabel={contentText(state.settings.language,preparationNotices[0].actionLabel)}')&&appMastery.includes('openPreparationNotice(preparationNotices[0])'),'Preparation feedback must provide a one-tap action for the exact current next step');
ok(appMastery.includes("notice.kind==='complete'||!notice.destination||notice.destination.kind==='info'")&&appMastery.includes('openWorkingTowardDestination(notice.destination)'),'Preparation notice actions must route completion to Working Toward and live steps through canonical deep-link navigation');
ok(appMastery.includes('preparationNotices.length||collected||forgeResults'),'Mastery feedback must wait behind preparation feedback and higher-priority reward/reveal surfaces');
// A pending reveal must block Mastery feedback. Current Forge UX reserves its
// large reveal for retained Legendary/Mythic gear; older branches used Epic+
// rarity-upgrade reveals until the claim-flow consolidation was merged.
const forgeResultSource=read('src/components/ForgeResultFeedback.tsx');
ok(appMastery.includes("forgeResults?.some(isExceptionalForgeResult)")&&(
 forgeResultSource.includes("result.autoSold!=='incoming'&&(result.rarity==='legendary'||result.rarity==='mythic')")||
 forgeResultSource.includes("result.qualityProc&&(result.rarity==='epic'||result.rarity==='legendary'||result.rarity==='mythic')")
),'Mastery feedback must defer behind the actual exceptional Forge reveal without reopening auto-sold results');

const snapshot=read('src/components/SkillDashboard.tsx');
ok(snapshot.includes('.slice(0,5)'),'Home skill snapshot must show only the five strongest non-combat skills');
ok(snapshot.includes('Skill snapshot'),'Home must label the condensed skill section clearly');
ok(snapshot.includes('useGameTheme'),'Home skill snapshot must use the active theme');

for(const path of [
 'src/components/ActivityCard.tsx',
 'src/components/ActionQueuePanel.tsx',
 'src/components/ContractBoardSummary.tsx',
 'src/components/DailySuppliesSummary.tsx',
 'src/components/NewUnlocksPanel.tsx',
 'src/components/EnvironmentBanner.tsx',
]){
 const source=read(path);
 ok(source.includes('useGameTheme'),path+' must use the active UI theme');
 ok(!source.includes("import {C,"),path+' must not regress to the static Veldryn palette');
}

const activeActivityBar=read('src/components/ActiveActivityBar.tsx');
ok(activeActivityBar.includes('activityProgressFeedback')&&activeActivityBar.includes("gl(phase).replace('…','')")&&!activeActivityBar.includes('.toLocaleUpperCase(language)')&&activeActivityBar.includes('cycleRemaining'),"Timed-activity strip must show the localized sentence-case cycle phase and next-action countdown");
ok(!activeActivityBar.includes('{gl(labels[activity.kind])}')&&!activeActivityBar.includes('{gl(labels[activity.kind])} ·'),'Activity strip must not repeat skill categories visually');
const friendlyActivityFocus=read('src/components/HomeActivityFocus.tsx');
ok(friendlyActivityFocus.includes("{gl('Rewards since last collection')}")&&!friendlyActivityFocus.includes('kindNames[kind]'),'Home activity card must not repeat the activity category beside its target');
ok(activeActivityBar.includes("activity?.kind==='exploration'?explorationRoute(activity.targetId)")&&activeActivityBar.includes('route?.seconds??faithTier?.seconds')&&activityTargetNames.includes('EXPLORATION_ROUTES.find'),'Active Exploration must render its authored route name and cycle duration instead of a frozen one-second fallback');

const encounterLockCards=read('src/components/RegionEncounterList.tsx');
ok(encounterLockCards.includes('encounterLockRequirement(state,monster)')&&encounterLockCards.includes("lock?.kind==='exploration'?t(\"SCOUT\")+' '+lock.routeName"),'Locked encounter cards must show their actual scouting requirement after the level requirement is met');

const activity=read('src/components/ActivityCard.tsx');
ok(activity.includes('activityActions:{flexDirection:\'row\''),'Activity actions must remain on one compact row');
ok(activity.includes('backgroundColor:C.warningSurface'),'Activity warnings must use semantic theme surfaces');
ok(activity.includes('backgroundColor:C.infoSurface'),'Activity goal state must use semantic theme surfaces');
ok(activity.includes('activityProgressFeedback')&&activity.includes('phaseText'),'Active activities must show truthful phase text tied to real cycle progress');
ok(activity.includes('levelPace')&&activity.includes('XP remaining')&&activity.includes('XP/hr'),'Active activities must expose level progress, remaining XP and effective XP/hour');
ok(activity.includes("kind:ActivityKind")&&activity.includes("alchemy:'ALCHEMY'")&&activity.includes("faith:'FAITH'")&&activity.includes("exploration:'EXPLORATION'"),'Active activity card must preserve activity-specific headers rather than collapsing everything into Gathering');
ok(activity.includes("alchemy:'brews ready'")&&activity.includes("faith:'practices ready'")&&activity.includes("exploration:'routes ready'"),'Active activity reward counts must use activity-specific units');
ok(activity.includes("preview.craftingActions??0")&&activity.includes("preview.faithActions??0"),'Alchemy and Faith must count their real settled actions instead of showing zero ready rewards');

const queue=read('src/components/ActionQueuePanel.tsx');
ok(queue.includes('backgroundColor:C.warningSurface'),'Queue warnings must remain theme-safe');
ok(queue.includes('backgroundColor:C.goodSurface'),'Queue handoff success must remain theme-safe');
ok(queue.includes('activityQueueCapacity(state)')&&queue.includes('queue.length}/{capacity}'),'Action Queue panel must display and normalize against entitlement-aware capacity');
ok(!queue.includes('MAX_ACTIVITY_QUEUE'),'Action Queue UI must not regress to the old fixed three-slot display constant');
ok(queue.includes('useWindowDimensions')&&/stackRows=width<(?:360|480)\|\|Math\.max\(fontScale,state\.settings\.textScale\?\?1\)>=1\.25/.test(queue),"Action Queue must detect narrow or large-font layouts instead of forcing wide controls");
ok(queue.includes('rowStack')&&queue.includes('controlsStack')&&queue.includes('removeStack'),'Action Queue controls must stack without clipping on narrow layouts');
const idleRulesEditor=read('src/components/IdleRulesEditorV40.tsx');
ok(idleRulesEditor.includes('MAX_IDLE_RULE_SETS')&&idleRulesEditor.includes('upsertIdleRuleSet'),'Advanced Idle Rules UI must use the safe core rule-limit helper');
ok(idleRulesEditor.includes('GOAL RULE')&&idleRulesEditor.includes("id.startsWith('goal-rule:')"),'Goal-generated stop rules must be visibly distinguished from custom rules');
ok(idleRulesEditor.includes('backgroundColor:C.goodSurface')&&idleRulesEditor.includes('backgroundColor:C.selection'),'Idle Rules active and selected states must use semantic theme surfaces');
ok(!idleRulesEditor.includes('.slice(-5)'),'Idle Rule presets must never silently evict another saved rule');
ok(idleRulesEditor.includes('useWindowDimensions')&&idleRulesEditor.includes("stackActions=width<360||fontScale>=1.25"),'Advanced Idle Rules must adapt controls for narrow screens and larger text');
ok(idleRulesEditor.includes('ruleStack')&&idleRulesEditor.includes('actionsStack')&&idleRulesEditor.includes('footerStack'),'Idle Rule rows, presets and modal actions must stack instead of squeezing off-screen');

const itemQuickInspect=read('src/components/ItemQuickInspect.tsx');
ok(itemQuickInspect.includes('Other sources ·')&&itemQuickInspect.includes('gt("Monster Drop")')&&itemQuickInspect.includes('gt("Dungeon")'),"Item quick inspect must use the same compact typed source disclosure");
ok(!itemQuickInspect.includes('model.sources.slice(0,4)'),'Item quick inspect must not silently hide known sources behind a fixed four-row cap');

const inventory=read('src/screens/InventoryScreen.tsx');
const itemCard=read('src/components/ItemCard.tsx');
const inventoryBulk=read('src/core/inventory-bulk.ts');
ok(inventory.includes("root:{padding:16,gap:12,paddingBottom:100"),"Inventory should keep compact screen padding");
ok(inventory.includes("storageChip:{flex:1,minWidth:0,minHeight:52")&&inventory.includes('borderBottomWidth:3'),'Inventory storage selector is a compact underline tab row with capacity');
ok(/utilityChip:\{[^}]*minHeight:44/.test(inventory),"Inventory quick controls must retain accessible touch height");
ok(inventory.includes('visible={filterOpen}'),'Inventory categories must open in a compact filter sheet');
ok(inventory.includes('filterOption:{minHeight:44'),'Inventory filter rows must retain accessible touch height');
ok(!inventory.includes('contentContainerStyle={s.controlStrip}'),'Inventory must not regress to the long horizontal category strip');
ok(inventory.includes('workingTowardInventoryProtectionMap(state)')&&inventory.includes('goalProtected=goalProtection.has(item.id)'),'Inventory grid tiles must project Working Toward protection');
ok(itemCard.includes('goalProtected&&<View style={s.goalBadge}>')&&itemCard.includes('gt("Goal").toLocaleUpperCase(language)')&&itemCard.includes('protected from bulk selling and salvage'),"Tracked goal items must visibly explain their bulk-disposal protection");
ok(inventory.includes('Working Toward is using this item for')&&inventory.includes('goalProtectedCount'),'Manual disposal must warn while bulk management reports protected goal stacks');
ok(inventoryBulk.includes('workingTowardInventoryProtectionMap(state)')&&inventoryBulk.includes('goalProtectedIds.has(itemId)'),'Bulk sell and salvage must enforce Working Toward protection in core logic, not only presentation');

const dungeonDeepLinkApp=read('App.tsx');
const dungeonDeepLinkScreen=read('src/screens/CoopExpeditionScreen.tsx');
ok(dungeonDeepLinkApp.includes("setGoalDungeonId(destination.dungeonId)")&&dungeonDeepLinkApp.includes('initialDungeonId={goalDungeonId}'),'Dungeon progression sources must retain the exact authored dungeon id through app navigation');
ok(dungeonDeepLinkScreen.includes('dungeons.find(item=>item.id===initialDungeonId)')&&dungeonDeepLinkScreen.includes('setSelected(dungeon)'),'Dungeon screen must open the exact dungeon supplied by a material/progression deep link');
ok(dungeonDeepLinkScreen.includes('That dungeon source is not currently available in the dungeon catalog.'),'Invalid or stale dungeon deep links must fail visibly instead of silently dropping the player on a generic list');

const world=read('src/screens/WorldScreen.tsx');
const worldNavigator=read('src/components/WorldChapterNavigator.tsx');
ok(worldNavigator.includes('currentHero:{flexDirection')&&worldNavigator.includes('<ZoneSceneArtwork regionId={current.id}/>'),"World current-region card must use the dedicated region artwork");
ok(worldNavigator.includes('dest:{minHeight:92,flexDirection')&&worldNavigator.includes('zone:{flexDirection'),'World travel rows and the current-region zone drawer must remain compact');
ok(!world.includes('CURRENT REGION CONTENT')&&!world.includes('What can I do in {current.name}?'),'World must not show the redundant current-region action panel');
ok(world.includes('<WorldChapterNavigator')&&world.includes('extraContent?<View'),'Region-specific content must stay within the World navigator before chapter exploration');
ok(worldNavigator.includes('NEXT REGION UNLOCK')&&worldNavigator.includes('track:{height:4'),'World travel section must show compact next-region level progress');
ok(worldNavigator.includes('currentZones.map(zone=>')&&!worldNavigator.includes('zonesOpen'),'Current chapter zones must stay inline without a collapse toggle');
ok(worldNavigator.includes('OBJECTIVE ROUTE')&&worldNavigator.includes('goalChapter'),'World route guidance must remain truthful for Working Toward region deep links');
ok(worldNavigator.includes('destSub:{fontSize:11')&&worldNavigator.includes('zoneSubtitle:{fontSize:10'),'Travel locations must preview authored content without making rows excessively tall');
ok(!world.includes('Open Co-op Expeditions'),'World must not keep a duplicate standalone co-op panel after adding co-op to current-region quick actions');

const character=read('src/screens/CharacterScreen.tsx');
ok(character.includes('disclosure:{minHeight:54'),'Character secondary disclosures must remain compact');
ok(character.includes('identityKicker')&&character.includes('characterName')&&character.includes('classMeta'),'Character must use one consolidated identity hero instead of separate page and class headers');
ok(!character.includes('pageHeading')&&!character.includes('headingCopy'),'Character must not regress to the duplicate heading stack');
ok(!character.includes("profileT(language,'NEXT ACTION')")&&character.includes('s.itemFocus')&&character.includes('s.rarityLabel')&&character.includes('selected.item?localizedItemName'),"Character equipment must show the selected item directly without redundant next-action guidance");
ok(!character.includes('>Lv. {character.level}<')&&character.includes('selectedDecision.stats'),"Character preview must not repeat the character level beside readiness");
ok(character.includes("baseGrid:{flexDirection:'row',flexWrap:'wrap'")&&character.includes("baseCell:{flexDirection:'row',flexWrap:'wrap',alignItems:")&&character.includes("visibleBaseStats.map")&&character.includes("const headerStatsInline=false")&&character.includes("{baseStatSummary}")&&character.includes("<StatHelpContent entries={baseHelpEntries}/>"),'Character equipment stats wrap at full width beneath the identity and retain full-width stat help');
ok(character.includes('s.focusButtons')&&character.includes("tone={selectedDecision?'secondary':'primary'}")&&character.includes("onPress={()=>openEnhancement('upgrade')}"),'Character equipment must keep a clear primary action and secondary swap');
ok(!character.includes("title={showLoadouts?'Hide guides':'Build guides'}"),'Build Guides disclosure must not be duplicated by a second global button');
ok(character.includes('disclosureOpen:{borderColor:C.info,backgroundColor:C.infoSurface}'),'Character secondary disclosures must show a clean selected/open state');
ok(character.includes('<GameButton compact title={profileT(language,\'Equip set\')}')&&!character.includes('Craft missing gear')&&character.includes('onPress={()=>setConfirming(true)}'),"Legacy equip stays compact without retired crafting actions");

const empty=read('src/components/EmptyState.tsx');
ok(empty.includes('padding:spacing.lg'),'Empty states must avoid excessive vertical padding');

const topBar=read('src/components/GameTopBar.tsx');
ok(topBar.includes('attentionRows')&&topBar.includes('NEEDS ATTENTION')&&topBar.includes('menuBadge'),'Quick navigation must surface attention both on configured shortcuts and for important destinations outside the configured five');
ok(topBar.includes('attentionTotal')&&topBar.includes('needs attention'),'Quick navigation menu must announce its attention state accessibly');
ok(topBar.includes('hiddenAttentionCount')&&topBar.includes('attentionMore'),'Quick navigation must acknowledge additional attention destinations beyond the compact top three');
ok(sessionOverview.includes('visibleParts=parts.slice(0,4)')&&sessionOverview.includes("readyDisplay=homeReadyTotal>99?'99+'")&&sessionOverview.includes('homeReadyTotal=summary.readyTotal-summary.companionAttention')&&sessionOverview.includes('hiddenPartCount'),'High-attention Home sessions cap the visible count and readiness details without duplicating companion attention');
const primaryNavigation=read('src/components/PrimaryNavigation.tsx');
const appShell=read('App.tsx');
const packageJson=read('package.json');
ok(primaryNavigation.includes('useSafeAreaInsets'),'Bottom navigation must use real safe-area metrics');
ok(primaryNavigation.includes('active?:T'),'Bottom navigation must support a neutral selection state for the session Home dashboard');
ok(appShell.includes("const activePrimary:PrimaryTab=primaryNavForRoute(tab)")&&appShell.includes("const primaryTabs:PrimaryTab[]=['Home','Character','Skills','World','Inventory','More']"),'Home is a first-class first-position tab and highlights Home, not Account');
ok(primaryNavigation.includes("Math.max(bottom,Platform.OS==='android'?8:4)"),'Bottom navigation must own the native bottom inset on both Android and iOS without reducing touch safety');
ok(!primaryNavigation.includes("Dimensions.get('screen')")&&!primaryNavigation.includes('StatusBar.currentHeight'),'Bottom navigation must not regress to screen-height/status-bar heuristics');
ok(appShell.includes('<SafeAreaProvider>'),'App root must provide safe-area metrics');
ok(appShell.includes("import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';"),'App shell must use cross-platform safe-area handling instead of React Native core SafeAreaView');
ok(appShell.includes("edges={['top','left','right']}"),'Main app shell must leave the bottom inset to persistent navigation instead of double-padding it');
ok(appShell.includes('buildQuickNavigationBadges')&&appShell.includes("row.kind!=='reward_ready'&&row.kind!=='weekly_order_complete'"),'Primary nav must avoid misleading Home/Contract claim dots while quick navigation routes those notices exactly');
ok(packageJson.includes('"react-native-safe-area-context": "~5.11.1"'),'Expo 58 safe-area dependency must stay on the SDK-compatible line');
ok(!topBar.includes('StatusBar.currentHeight')&&!topBar.includes('NativeStatusBar'),'Edge-to-edge top bar must rely on the app-shell safe area instead of manually adding Android status-bar height');
const startupScreen=read('src/components/StartupScreen.tsx');
ok(startupScreen.includes("from 'react-native-safe-area-context'")&&!startupScreen.includes('StatusBar.currentHeight'),'Startup screen must use real safe-area insets under mandatory Android edge-to-edge');


const collections=read('src/screens/CollectionsScreen.tsx');
ok(collections.includes('columns=width<340||Math.max(fontScale,state.settings.textScale)>=1.2?1:width<620?2:3')&&collections.includes('<FlatList'),"Collector journal must virtualize compact cards and use one column for narrow screens or larger text");
ok(collections.includes('onOpen(row.id)')&&collections.includes('GameModalSurface visible presentation="sheet"')&&collections.includes("detail.selected?'Currently equipped'")&&collections.includes('disabled={!state.character||!detail.owned||detail.selected'),"Journal cards must open themed details and prevent equipping locked or already selected items");

const petBonusOverview=read('src/screens/PetBonusOverviewScreen.tsx');
ok(petBonusOverview.includes('expanded={showBonusHelp}')&&petBonusOverview.includes('How pet bonuses work'),'Pet Bonus explanation must use progressive disclosure so collection controls remain closer to the top');

const achievements=read('src/screens/AchievementsScreen.tsx');
ok(achievements.includes('<GameButton compact title={t("Save showcase")}'),"Achievements showcase action must not dominate the screen");
ok(achievements.includes('<GameButton compact title={t("Claim")}')&&achievements.includes('entryActions:{alignSelf:'),"Achievement claim and showcase row actions must remain compact");

const activityOverview=read('src/screens/ActivityOverviewScreen.tsx');
ok(activityOverview.includes('combatTone:{color:C.bad}'),'Character Activity combat emphasis must use the active theme');
ok(activityOverview.includes('faithTone:{color:C.special}'),'Character Activity Faith emphasis must use the active theme');

ok(activityOverview.includes('stackRows=width<390||fontScale>=1.25||state.settings.textScale>=1.25')&&activityOverview.includes('s.actionsStack')&&activityOverview.includes('s.activityRowStack'),'Character roster actions must remain accessible with larger text');
ok(activityOverview.includes('characterDeleteBlockReason(state,target.character.id)')&&activityOverview.includes('characterDeleteConfirmation(target.character.name)')&&activityOverview.includes('onDelete(target.character.id,confirmation)'),'Character management must preserve permanent deletion validation and server action');
const unlockHistory=read('src/screens/NewUnlocksScreen.tsx');
ok(unlockHistory.includes("filter==='title'?row.kind==='title'")&&unlockHistory.includes('entries.slice')===false&&unlockHistory.includes('filtered.slice(0,20)'),'Unlock categories must filter owned entries before bounded rendering');
ok(unlockHistory.includes('<UiIcon name={icons[row.kind]}')&&unlockHistory.includes('onCustomize'),'Unlock history must use semantic icons and retain customization navigation');
const milestoneFeed=read('src/screens/WorldMilestoneFeedScreen.tsx');
ok(milestoneFeed.includes('worldMilestoneFeedV43()')&&milestoneFeed.includes('request.current===version'),'World feed must preserve authoritative results and ignore stale requests');
ok(milestoneFeed.includes("row.display_name")&&milestoneFeed.includes("row.occurred_at")&&milestoneFeed.includes("row.feed_id"),'Milestone cards must be sourced from real visible feed entries');


const dailySupplies=read('src/screens/DailySuppliesScreen.tsx');
// Supply Journey 2.0 shows the 28 days as four seven-day chapters.
ok(dailySupplies.includes('Array.from({length:7}')&&dailySupplies.includes("days:{flexDirection:'row',gap:4}")&&dailySupplies.includes('day:{flex:1,minWidth:0,height:51')&&dailySupplies.includes('stackTrack&&s.dayWide')&&dailySupplies.includes('stackTrack&&s.trackWrap'),"Daily Supplies keeps seven days in the standard rail and wraps on narrow phones or enlarged text");
ok(dailySupplies.includes('<Panel style={s.progressPanel}>')&&dailySupplies.includes('<TabsV2 domain="quests" active={tab} onChange={setTab}')&&dailySupplies.includes('<Panel style={s.chapterPanel}>'),'Supply Journey combines progress, navigation and chapter selectors without changing claims');
ok(collections.includes('style={s.collectionHeader}')&&collections.includes('style={s.filterPanel}')&&collections.includes('equippedArt:{width:66,height:66')&&collections.includes('hero:{height:200'),'Collections consolidates controls without shrinking artwork');
ok(activityOverview.indexOf('style={s.rosterOverview}')<activityOverview.indexOf('style={s.rolesPanel}')&&activityOverview.indexOf('style={s.rolesPanel}')<activityOverview.indexOf('style={s.list}')&&activityOverview.includes('stackRows?undefined:1'),'Roster integrates role slots and supports wrapping character identity');
ok(/choice:\{[^\n]*minHeight:44/.test(dailySupplies),'Daily Supplies Blessing rows must remain compact');
ok(dailySupplies.includes('expanded={showRules}')&&dailySupplies.includes('How supply buffs work'),'Daily Supplies reference rules must stay collapsed until requested instead of lengthening the main claim/boost workflow');

const accountBonuses=read('src/screens/AccountBonusesScreen.tsx');
ok(accountBonuses.includes('row:{minHeight:48'),'Account bonus totals must remain dense and scannable');
ok(accountBonuses.includes('source:{minHeight:52'),'Account bonus sources must avoid oversized rows');

const rankings=read('src/screens/RankingsScreen.tsx');
ok(rankings.includes('<GameButton compact title={st("Refresh")} tone="secondary"'),"Rankings refresh must remain a secondary compact action");
ok(rankings.includes('splitRankingDisplay(activeSnapshot?.entries??[],page)'),"Ranking podium must cap at three highlights and retain all tied players in the main list");
ok(rankings.includes('visible={boardPickerOpen}')&&rankings.includes('onPress={()=>selectBoard(value.id)}')&&rankings.includes('if(next===board)return;'),"Rankings board picker changes pages safely without resetting an unchanged board");
ok(rankings.includes('function selectGroup(value:RankingGroup){')&&rankings.includes('if(value===group)return;'),"Selecting the active rankings group must preserve the loaded board");
ok(rankings.includes('RANKING_PAGE_SIZE+1')&&rankings.includes('rankingPageOffset(page)')&&rankings.includes('projectRankingPage(next.entries,page)'),"Rankings pagination must use an authoritative server page with a one-row lookahead");
ok(rankings.includes('const version=++request.current')&&rankings.includes('version===request.current')&&rankings.includes('request.current++'),"Rankings must guard against stale requests when changing boards or pages");
ok(rankings.includes('scrollRef.current?.scrollTo({y:0,animated:false})'),"Moving between pages must return the player to the top of the board");
ok(rankings.includes('activeSnapshot?.self')&&rankings.includes('<RankingStandingBar'),"Rankings must keep own standing visible independently of the top places");
// A group the account cannot reach yet states its requirement rather than
// opening an empty board that reads as a broken feature.
ok(rankings.includes('if(locked){setLockedNote(')&&rankings.includes('locked={!!lockedGroups[value]}'),'Locked rankings groups must explain themselves instead of loading nothing');
const journalPage=read('src/screens/AdventurersJournalScreen.tsx');
ok(journalPage.includes('style={s.journalHeader}')&&journalPage.includes('style={s.recordTiles}')&&journalPage.includes('stackTiles=width<355||Math.max(fontScale,state.settings.textScale??1)>=1.3')&&journalPage.includes('(currentLevels+reserveLevels).toLocaleString(language)'),'Journal consolidates real account progression and supports large text');
ok(journalPage.includes('journal?.unlockedAchievements')&&journalPage.includes('journal?.unlockedTitles')&&journalPage.includes('journal?.records'),"Journal summary must show earned counts, not full catalog counts");
ok(journalPage.includes('expanded={showMastery} onToggle={()=>setShowMastery(value=>!value)}><MasteryHallPanel')&&journalPage.includes('expanded={showRecords} onToggle={()=>setShowRecords(value=>!value)}><PersonalRecordsPanel'),"Journal heavy details must stay behind independently expandable surfaces");
ok(journalPage.includes("onNavigate('Bestiary')")&&journalPage.includes("onNavigate('Collections')")&&journalPage.includes("onNavigate('Profile')"),"Journal must preserve its three existing destinations");
ok(masteryHall.includes("showAllSkills?skills:skills.slice(0,6)")&&masteryHall.includes("records.slice(0,recordLimit)")&&masteryHall.includes("Math.min(records.length,limit+20)"),"Mastery lists must remain compact, progressively load older records and retain access to all records");
ok(journalPage.includes("journalMetrics(state)")&&journalPage.includes("nextAchievement.row.title")&&journalPage.includes('accessibilityRole="progressbar"'),"Journal achievement disclosure must display real trusted next-milestone progress");
ok(rankings.includes("podiumGrid:{flexDirection:'column'")&&rankings.includes("podiumRow:{flexDirection:'row'"),"Ranking podium must fit full player identities without narrow three-column compression");
ok(milestoneFeed.includes("stackToolbar=width<370||fontScale>=1.2")&&milestoneFeed.includes("s.filterButtonStack"),"Public milestone toolbar must wrap when device text or viewport is narrow");
ok(activityOverview.includes('showDeleteDetails')&&activityOverview.includes('Read full deletion details')&&activityOverview.includes('characterDeleteConfirmation'),"Character deletion must provide both concise and complete consequences before typed confirmation");
const mobileRouter=read('App.tsx');
ok(mobileRouter.includes("records={tab==='AdventurersJournal'?<AdventurersJournalScreen embedded")&&mobileRouter.includes("tab==='Bestiary'&&<BestiaryScreen")&&mobileRouter.includes("tab==='WorldMilestones'&&<WorldMilestoneFeedScreen"),"Read-only progression and World Milestones routes must remain available for a future re-enable");
ok(account.includes("items:['Dungeon','Home','AdventurersJournal','Quests'"),"Journal and Bestiary must stay discoverable in Account");
ok(account.includes("items:['Party','Recruitment','Friends','Guild','Rankings']")&&!account.includes("'Guild','Arena','Rankings'"),"Social module retains released social destinations without Arena or World Milestones");
ok(mobileRouter.includes("RANKINGS_RELEASED&&tab==='Rankings'")&&!mobileRouter.includes("tab==='Achievements'&&"),"Unfinished Achievements and Rankings must remain release-gated");
const rewardsScreen=read('src/screens/RewardsInboxScreen.tsx');
ok(rewardsScreen.includes('style={s.inboxHeader}')&&rewardsScreen.includes('stackHeader&&s.headerStack')&&rewardsScreen.includes("label={a('Claim all')}")&&rewardsScreen.includes('accessibilityRole="tablist" style={s.tabs}'),'Inbox header integrates claim and history tabs, with large-text reflow');
ok(rewardsScreen.includes("recentScreenText(language,text,params)")&&rewardsScreen.includes("label={a('Claim reward')}")&&rewardsScreen.includes("a('Claimed history')"),"Rewards Inbox must translate claims, tabs and feedback");



const arena=read('src/screens/ArenaScreen.tsx');
ok(arena.includes('<GameButton compact title={st("Clear slot")} tone="secondary"'),"Arena clear-slot controls must not compete with character selection");
ok(arena.includes("choices:{flexDirection:'row',flexWrap:'wrap'"),'Arena roster choices must wrap instead of forcing one tall row per character');

const event=read('src/screens/EventScreen.tsx');
const eventOverview=read('src/components/EventOverview.tsx');
ok(event.includes('backgroundColor:C.accentSurface')&&eventOverview.includes('accentSurface={C.goodSurface}'),'Event currency and daily-reward emphasis must use semantic theme surfaces');
const eventTrail=read('src/components/EventRewardTrail.tsx');
ok(event.includes('<EventRewardTrail')&&eventTrail.includes('<GameButton compact title={pending?')&&eventTrail.includes('{ready&&!frostfall?<GameButton')&&eventTrail.includes("trail.rows.filter(row=>row.status==='ready')")&&eventTrail.includes('readyRows.map(row=>'),"Event trail must show compact full-width claim actions only for earned, unclaimed rewards");
// The live hub is one scrolling page; only the shop stays a separate workload,
// reachable from the currency row and returned from by the same control.
ok(event.includes("const shopOpen=tab==='Shop'")&&event.includes('<EventOverview')&&event.includes('<EventActivityBoard')&&event.includes('<EventRewardTrail')&&event.includes('<EventShopCatalogue'),'The Event Hub must keep overview, activities and rewards on one page with the shop as its own workload');
ok(event.includes("changeTab(shopOpen?'Overview':'Shop')")&&event.includes("shopOpen?'Back to the festival':'Festival shop'"),'The event shop must be one tap away and offer a labelled way back');

const quests=read('src/screens/QuestRefinedScreen.tsx');
const questModes=read('src/components/QuestModeSwitch.tsx');
ok(read('App.tsx').includes('QuestRefinedScreen as QuestScreen'),'App Quests route must mount the approved compact quest screen');
ok(quests.includes("mode==='story'")&&quests.includes("mode==='contracts'")&&quests.includes("mode==='challenges'"),'Quest screen must preserve story, contracts and personal-quest projections');
ok(quests.includes("surface==='legacy'?<QuestModeSwitch")&&quests.includes("period==='weekly'?contractSection:null")&&quests.includes("journalSurface&&journalSection==='records'?records")&&questModes.includes('accessibilityRole="tablist"'),'Live quest routes must separate Journal and show contracts under the weekly filter, with legacy preview compatibility');
ok(questModes.includes('minHeight:50')&&questModes.includes('flex:1,minWidth:0'),'Quest mode tabs must retain compact 50-point height and safely share narrow mobile width');
ok(quests.includes("focusedWeeklyOrderId&&mode==='contracts'")&&quests.includes('Number(b.id===focusedWeeklyOrderId)-Number(a.id===focusedWeeklyOrderId)'),'Contract Board deep links must open and promote the focused job');
ok(quests.includes('Your focused weekly job expired. Showing the latest board.'),'Stale Contract Board deep links must fail visibly after weekly rollover');
ok(quests.includes("challengePeriod==='all'||challengePeriod===period")&&quests.includes("id:'daily'")&&quests.includes("id:'weekly'")&&quests.includes("id:'monthly'"),'Class Challenges must support compact daily/weekly/monthly filtering');
ok(quests.includes('Number(b.progress>=b.required)-Number(a.progress>=a.required)'),'Claimable Class Challenges must sort ahead of incomplete rows');
ok(quests.includes('weeklyOrderLockReason(state,chosenOrder)')&&quests.includes('onQueueWeeklyOrder(chosenOrder)')&&quests.includes('onStopWeeklyOrder(chosenOrder)'),'Contract Board action sheet must retain safe queue, stop and unlock behavior');
ok(quests.includes('GameModalSurface')&&quests.includes("if(pendingClaim.current)return")&&quests.includes("newlyConfirmedIds(prior.story,next.story)")&&quests.includes("newlyConfirmedIds(prior.challenges,next.challenges)")&&quests.includes("questRewardReceipt(moment,language)")&&quests.includes("setTimeout(()=>setMoment(null),4500)")&&!quests.includes("sheetStage==='confirm'")&&!quests.includes("sheetStage==='success'"),'Quest claims remain single-flight and celebrate confirmed state using a non-blocking receipt rather than duplicate modals');

const questApp=read('App.tsx');
ok(questApp.includes("const [questMode,setQuestMode]=useState<QuestMode>('story')")&&questApp.includes("openQuestMode('contracts'"),'App routing must preserve explicit Story/Contract destinations');
ok(questApp.includes("focusedWeeklyOrderId={questFocusOrderId}")&&questApp.includes("onOpenContracts={()=>openQuestMode('contracts')}")&&!world.includes('onOpenContracts='),'Contract Board remains reachable from Home without reinstating removed World shortcuts');
ok(questApp.includes("destination.tab==='World'&&destination.zoneId")&&questApp.includes('setGoalRegionId(destination.zoneId)'),'Story Journal destinations must preserve their authored World region instead of dropping zone context');
ok(quests.includes('onOpenWeeklyBoss')&&questApp.includes("monsterId:'FALLEN_KNIGHT'")&&questApp.includes("regionId:'KINGS_ROAD'"),'Weekly boss action must keep its exact destination');


const settings=read('src/screens/SettingsScreen.tsx');
ok(settings.includes("themeChoice:{flexGrow:1,flexBasis:'47%',minWidth:0,minHeight:60")&&read('src/components/SettingsDashboard.tsx').includes('minHeight:56'),'Theme previews and category cards use compact two-column layouts');
ok(settings.includes('<GameButton compact title={a("Restore gameplay defaults")} tone="secondary" onPress={()=>setConfirmDefaults(true)}')&&settings.includes('onConfirm={()=>{setConfirmDefaults(false);restoreDefaults();}}'),"Settings reset-defaults action must remain secondary and compact");


const friends=read('src/screens/FriendsScreen.tsx');
ok(friends.includes('<GameButton compact title={st("Refresh")} tone="secondary"'),"Friends refresh must remain a compact secondary header action");
ok(friends.includes('<GameButton compact title={st("Accept")}'),"Friend-request row actions must remain compact");
ok(friends.includes('<GameButton compact title={st("Decline")} tone="secondary"'),"Friend-request decline must remain compact");

const characterPolish=read('src/screens/CharacterScreen.tsx');
ok(characterPolish.includes('title={profileT(language,selectedDecision.upgrade.maxed?')&&characterPolish.includes('<GameButton compact colors={identityButton(craftAccent)}')&&characterPolish.includes('selectedDecision.upgrade.successChance')&&characterPolish.includes("openEnhancement('upgrade')")&&characterPolish.includes('stackItem&&s.stackedActions'),"Selected equipment actions must remain compact, with live chance and narrow-screen fallback");

const worldPolish=read('src/components/WorldChapterNavigator.tsx');
ok(worldPolish.includes('currentShade:{...StyleSheet.absoluteFill')&&worldPolish.includes('currentHero:{flexDirection')&&worldPolish.includes("C.dark?'rgba(0,0,0,.62)':'rgba(255,255,255,.86)'")&&worldPolish.includes('style={s.currentHeading}'),'World region panorama must integrate the page title with theme-safe text contrast');
ok(!world.includes('style={s.heading}'), 'World must not repeat the standalone page heading');
const compactSkillDetails=read('src/screens/SkillsScreen.tsx');
ok(compactSkillDetails.includes("region={mode==='gathering'?region:undefined}")&&compactSkillDetails.includes('style={s.skillRegionShade}')&&compactSkillDetails.includes('region&&s.skillHeroScenic'),'Individual gathering pages integrate the regional panorama into the XP hero');
const compactCharacterHero=read('src/components/CharacterIdentityHero.tsx');
ok(characterPolish.includes('compact combatPower={<Pressable')&&characterPolish.includes('accessibilityState={{expanded:showPower}}')&&compactCharacterHero.includes('&&s.identityStack'),'Combat Power remains an accessible disclosure with narrow-header reflow');
const compactHeaderBlock=compactCharacterHero.slice(compactCharacterHero.indexOf('if(compact)return'),compactCharacterHero.indexOf('return <View style={s.hero}><ZoneSceneArtwork'));
ok(compactHeaderBlock.includes('s.portraitFrame')&&compactHeaderBlock.includes('s.compactName')&&compactHeaderBlock.includes('s.compactEdit')&&!compactHeaderBlock.includes('ZoneSceneArtwork'),'Compact character identity uses actual profile artwork on a flat unified surface');
ok(compactHeaderBlock.includes('{summary?<View style={s.summary}>{summary}</View>:null}')&&characterPolish.includes('summary={<View style={[s.summaryStrip,stackSummary&&s.summaryStripStack]}')&&characterPolish.indexOf('summary={<View')<characterPolish.indexOf('{showPower&&<Panel'),'Primary stats live within the character hero before expanded details');
ok(characterPolish.includes("summaryCellBasis=effectiveTextScale>=1.2||width<350?'46%':'22%'")&&compactCharacterHero.includes('(width<380||effectiveTextScale>=1.2)&&s.identityStack')&&compactCharacterHero.includes('width<360||effectiveTextScale>=1.3?s.compactPortrait:s.portrait'),'Compact header reflows for narrow screens and enlarged text');
ok(characterPolish.includes('accessibilityState={{expanded:showStats}}')&&characterPolish.includes('showPower&&s.headerActionOpen')&&characterPolish.includes('showStats&&s.headerActionOpen')&&compactHeaderBlock.includes("accessibilityLabel={profileText(language,'Edit profile')}"),'Header actions preserve accessible labels, expanded states and visible feedback');
ok(characterPolish.includes('value.toLocaleString(language)')&&characterPolish.includes('powerRating.total.toLocaleString(language)')&&characterPolish.includes('displayStat(model.stats.maxHp)'),'Header preserves live display-stat scaling and localized values');

const compactInventory=read('src/screens/InventoryScreen.tsx');
ok(compactInventory.split('style={s.storageHeader}').length===5&&compactInventory.includes('storageHeadingRow:{flexDirection')&&compactInventory.includes('style={[s.storageRow,storageTabsWrap&&s.storageRowWrap]}')&&compactInventory.includes('wrap={storageTabsWrap}'),'All storage views integrate title, scope and capacity tabs in a compact header');
ok(worldPolish.includes('destGoal:{borderColor:C.info,borderWidth:2}')&&worldPolish.includes('destMetaLocked:{color:C.muted'),'World locked-region states must remain theme-safe');

const encounterList=read('src/components/RegionEncounterList.tsx');
ok(encounterList.includes('BASELINE REWARDS')&&encounterList.includes('s.rewardNumber')&&encounterList.includes('encounterDifficulty(readiness.percent)'),'Expanded encounters must expose compact reward and readiness context');
ok(encounterList.includes('DROP TABLE')&&encounterList.includes('(drop.chance*100).toFixed(1)'),'Combat drop rows must retain clear per-item drop chances');

const combatPolish=read('src/screens/CombatScreen.tsx');
ok(combatPolish.includes('<GameButton compact title={gt("Change")} tone="secondary" onPress={onChangeRegion}'),"Combat region change must stay a compact secondary action");
ok(combatPolish.includes('<ZoneSceneArtwork regionId={zone.id}/>')&&combatPolish.indexOf('style={s.combatHero}')<combatPolish.indexOf('style={s.xpRow}')&&combatPolish.indexOf('style={s.xpRow}')<combatPolish.indexOf('<HuntingPreview')&&!combatPolish.includes('style={s.areaPicker}'),'Combat region and XP share the scenic header above the hunting preview');
ok(compactSkillDetails.includes('compactRegion&&s.skillHeroTopWrap')&&compactCharacterHero.includes("identityStack:{flexDirection:'column',alignItems:'stretch'}"),'Gathering and character headers must reflow with enlarged text');
const compactGuild=read('src/screens/GuildScreen.tsx'),compactGuildHome=read('src/components/GuildHomeActions.tsx');
ok(compactGuild.includes('<GuildOnlineHome eventAction=')&&compactGuild.includes("setOnlineSection('Events')")&&compactGuildHome.includes('{eventAction}')&&compactGuildHome.includes("title={guildNavigationText(language,'Guild Events')}")&&compactGuildHome.includes("onPress={onEvents}")&&compactGuild.includes("onEvents={()=>{setEventParent('Activities');goTo('Events')}}"),'Guild seasonal event access remains prominent in Hub and accessible from Activities');
const compactCompanions=read('src/screens/CompanionsScreen.tsx'),companionHub=read('src/components/CompanionHubV2.tsx');
ok(compactCompanions.includes('<CompanionHubV2 state={state}')&&companionHub.includes('companionSectionGuideForScouting(guideSection,SCOUTING_2_UI_CUTOVER_RELEASED||!!onOpenScouting||!!accountExplorationProgress(state))')&&companionHub.includes('<SectionGuide scope={guideScope} area="companions" section={guideSection}')&&companionHub.includes("guideSection=page??'Collection'")&&companionHub.includes('sectionGuide(<Text accessibilityRole="header"'),'Mounted companion hub retains scoped guide access on roster and subpages');
ok(companionHub.includes("accessibilityLabel={tile.label+' · '+tile.text}")&&companionHub.includes("ready.items.map(item=>item.command)")&&companionHub.includes('accessibilityRole="tablist" style={s.filters}')&&companionHub.includes("onPress={()=>setPage('Sanctuary')}")&&companionHub.includes("onPress={()=>setPage('Codex')}")&&companionHub.includes('onPress={()=>setTrainId(equipped.def.id)}')&&companionHub.includes('challengesOnly={{onClose:()=>setChallenges(false)}}')&&companionHub.includes('onOpenScouting();'),'Mounted companion hub retains full reward labels, collect actions, roster filters and existing destinations');
const compactProfile=read('src/screens/ProfileScreen.tsx');
ok(compactProfile.includes('style={s.profilePresentation}')&&compactProfile.includes('style={s.visibilityRow}')&&compactProfile.includes("onPress={()=>onNavigate?.('Customize')}")&&compactProfile.includes('<PublicProfileScene profile={publicSelf} showGuild={false} active/>')&&compactProfile.includes('<ProfileScenePreview state={state} backgroundId={background} active/>'),'Profile controls attach to the existing public/local cosmetic presentation without replacing artwork or privacy state');
const compactDungeon=read('src/components/coop/CoopDungeonBrowser.tsx');
ok(!compactDungeon.includes('style={s.finderHeader}')&&compactDungeon.includes('style={s.partySelector}')&&compactDungeon.includes("onPress={()=>onMode('qmode')}")&&compactDungeon.includes("disabled={!liveAvailable} onPress={()=>onMode('live')}")&&compactDungeon.includes('weeklyQuestPanel??null'),'Dungeon party selection preserves mode gates, explanations and weekly quest while removing the repeated finder heading');

const coopPolish=read('src/screens/CoopExpeditionScreen.tsx');
ok(coopPolish.includes("import {useGameTheme} from '../theme/ThemeContext';"),'Co-op shell must use the active theme');
ok(coopPolish.includes('const C=useGameTheme();'),'Co-op shell must resolve semantic colors from the selected theme');
ok(!coopPolish.includes("import {C} from '../theme/theme';"),'Co-op shell must not regress to the static VELDRYN palette');


const polishInspector=read('src/components/ItemQuickInspect.tsx');
const polishFood=read('src/components/QuickFoodSheet.tsx');
const polishQuest=read('src/screens/QuestRefinedScreen.tsx');
const polishRecipe=read('src/components/RecipeCard.tsx');
const polishFaith=read('src/components/FaithPanel.tsx');
const polishDungeonHero=read('src/components/coop/DungeonPreparation.tsx');
ok(runningActivityBar.includes('compactRoot:{minHeight:44,')&&runningActivityBar.includes('compactAccessible:{minHeight:44,maxHeight:undefined')&&runningActivityBar.includes('largeText=Math.max(fontScale,state.settings.textScale??1)>=1.25'),'Normal activity rail stays compact while enlarged text has room to expand');
ok(runningActivityBar.includes('recoverButton:{minHeight:44')&&runningActivityBar.includes('numberOfLines={largeText?undefined:1}'),'Recovery control and enlarged activity labels remain readable');
ok(characterPolish.includes('effectiveTextScale=Math.max(fontScale,state.settings.textScale??1)')&&characterPolish.includes('stackItem=width<360||effectiveTextScale>=1.3'),'Character grid and action layout honor both text-scale settings');
ok(compactInventory.includes('effectiveTextScale=Math.max(fontScale,state.settings.textScale??1)')&&compactInventory.includes('stackStorageActions=width<380||effectiveTextScale>=1.25')&&compactInventory.includes('stackInspectorActions=width<345||effectiveTextScale>=1.25'),'Storage actions adapt to both text-scale settings');
ok(polishInspector.includes('effectiveTextScale=Math.max(fontScale,state.settings.textScale??1)')&&polishInspector.includes('compactNonGearScroll=width<345||height<650||effectiveTextScale>=1.25')&&polishInspector.includes('scrollWholeSheet=fullHeightGear?equipmentModalActionsNeedScroll('),'Equipment inspection scrolls all controls on short, narrow or enlarged displays');
ok(worldPolish.includes('stackZone=width<350||Math.max(fontScale,state.settings.textScale??1)>=1.25')&&worldPolish.includes('stackZone&&s.zoneHereActionsStack')&&worldPolish.includes("zoneStack:{flexDirection:'column'")&&worldPolish.includes('stackZone&&s.destBtnStack'),'World travel controls reflow without replacing the existing artwork');
ok(polishQuest.includes('style={[styles.rowSubtitle,{color:C.muted}]}')&&!polishQuest.includes('numberOfLines={1} style={[styles.rewardHint'),'Quest requirements and rewards can wrap');
ok(polishFood.includes('foodHead:{minHeight:44')&&polishFood.includes('safetyRow:{minHeight:44'),'Food selection and automatic-healing controls retain 44dp touch targets');
ok(polishFaith.includes('waterLabel:{fontSize:11,lineHeight:16')&&polishFaith.includes('Holy Water is reserved when a practice starts.'),'Compact Faith balance remains readable without losing reservation guidance');
ok(polishDungeonHero.includes('minHeight:compact?142:title?190:146')&&polishDungeonHero.includes('paddingTop:onBack?58:0')&&polishDungeonHero.includes('width:44,height:44'),'Dungeon scenic art retains baseline height while titles and Back controls can coexist');
ok(polishRecipe.includes("output.type==='gear'?(['materials','rarity','rolls'] as const):(['materials','stats','progress'] as const)")&&polishRecipe.includes('masteryDetailsToggle:{minHeight:44')&&polishRecipe.includes('masteryLabel:{fontSize:11,lineHeight:16'),'Keep the new equipment tabs and accessible optional recipe mastery');

// Scouting uses existing region panoramas; presentation must not replace the authority paths.
const scenicExploration=read('src/screens/ExplorationScreen.tsx');
const scenicScouting=read('src/components/ScoutingActionsReview.tsx');
const scenicMissions=read('src/components/ScoutingCampActionsReview.tsx');
const compactExploration=read('src/components/ExplorationScoutingOnlineReview.tsx');
ok(compactExploration.includes('style={s.refresh}')&&compactExploration.includes('accessibilityLabel={SCOUT_ACTION_COPY[language].refresh}')&&!scenicScouting.includes('button(copy.refresh'),'Exploration keeps one accessible refresh action on its summary instead of repeated report refresh buttons');
ok(scenicScouting.includes('expanded:showTeam')&&scenicScouting.includes('selectAdventure(')&&scenicScouting.includes('const minutes:ScoutingTrainingMinutes')&&scenicScouting.includes("modes.includes(trainingKind)")&&scenicScouting.includes('kind:mode,routeId:route.id')&&scenicScouting.includes("kind:'route',routeId:route.id"),'Scouting presents direct adventure choices and fixed durations with editable teams');
ok(scenicMissions.includes('setShowTeam(v=>!v)')&&scenicMissions.includes('setShowFood(v=>!v)')&&scenicMissions.includes('scoutingProvisionQuote(')&&scenicMissions.includes('quantitiesValid&&food.length<=16')&&scenicMissions.includes('accessibilityState={{disabled:!canSend}}'),'Mission setup keeps editable team and food controls with quoted provisions and a disabled dispatch gate');
ok(scenicExploration.includes('<ZoneSceneArtwork regionId={route.zoneId}')&&scenicExploration.includes('<ZoneSceneArtwork regionId={zoneId} muted={zoneMapped===0}/>')&&scenicExploration.includes("r.discovered?r.name:p('Undiscovered route')"),'Exploration route and collection artwork must retain legacy undiscovered name masking');
ok(scenicScouting.includes('<ZoneSceneArtwork regionId={route.zoneId}/>')&&scenicScouting.includes('chapterRoutes.slice(i*columnCount,i*columnCount+columnCount)')&&scenicScouting.includes("onPress={()=>openRoute(r.id)}")&&scenicScouting.includes('collectionZones.map(id=>')&&scenicScouting.includes('(a.kind===\'camp\'||owner)&&a.status===\'completed\'?button(copy.claim'),'Online scouting uses accessible scenic routes, grouped collections and camp reports any character can collect');
ok(scenicScouting.includes('snapshot.eliteDiscoveries?.some(d=>d.eliteId===e.id&&d.routeId===e.routeId)')&&scenicScouting.includes('snapshot.landmarks?.map'),'Only confirmed hidden encounters and landmarks are displayed');
ok(scenicMissions.includes('<ZoneSceneArtwork regionId={region}/>')&&scenicMissions.includes('region&&!embedded')&&scenicMissions.includes('accessibilityState={{selected:m.missionId===mission.missionId,disabled:busy}}')&&scenicMissions.includes("if(canSend)onSend({kind:'camp'"),'Mission art and selection preserve accessible selection and the original dispatch gate');

console.log('PASS: UI hierarchy stays compact, theme-aware, safe-area aware, and free of redundant Home navigation');

ok(scenicScouting.includes("(['Explore','Missions','Assignments'] as const)")&&scenicScouting.includes("page==='journal'")&&scenicScouting.includes("page==='detail'")&&scenicScouting.includes("routeId={route.id} missionId={selectedMission} embedded"),'Exploration uses Explore, Missions and Assignments tabs, zone-scoped details and a separate discovery journal');
ok(scenicScouting.includes("zoneCard:{flex:1,minWidth:0")&&scenicScouting.includes("columnCount===2&&row.length===1?<View style={{flex:1,minWidth:0}}")&&scenicScouting.includes('muted={status.locked}'),'Zone cards keep equal two-column widths, including odd final rows and locked zones');
ok(scenicMissions.includes('availableScoutingMissions(snapshot,routeId)')&&scenicMissions.includes('!routeId||m.routeId===routeId'),'Regional mission choices remain scoped to the selected zone');

ok(scenicScouting.includes('const columnCount=singleColumn?1:2')&&scenicScouting.includes('state.settings.textScale??1')&&scenicScouting.includes('zoneArt:{aspectRatio:16/9'),'Zone grid remains two columns on normal phones and reflows for accessibility');
ok(scenicScouting.includes("completed=a.status==='completed'")&&scenicScouting.includes('remaining(a.endsAt)')&&scenicScouting.includes('completed?<View accessibilityRole="progressbar"'),'Report readiness follows confirmed server status rather than client countdown');

ok(compactExploration.includes('snapshotFresh={!!confirmedSnapshot}')&&compactExploration.includes('confirmedSnapshot??displaySnapshot')&&scenicScouting.includes('if(!owns||!snapshotFresh)return null;'),'Exploration retains navigation on same-scope refresh without enabling actions on stale snapshots');
ok(scenicScouting.includes('onSnapshot(result.snapshot)')&&scenicScouting.includes('deadlineChecked.current.add(a.assignmentId)')&&compactExploration.includes('onReportsRefresh={reload}'),'Mutation responses replace redundant scouting GETs and deadline refreshes are bounded');

ok(scenicMissions.includes('recommendAdventureTeam(')&&scenicMissions.includes('automaticAdventureFood(')&&scenicMissions.includes('const effectiveXp=!!mission&&!mission.special&&!trainingBusy'),'Mission defaults respect team requirements, food inventory and the XP slot');
ok(scenicMissions.includes('rewardCell:{flex:1,minWidth:0')&&scenicMissions.includes('twoColumns&&row.length===1')&&scenicMissions.includes('state.settings.textScale??1'),'Expected rewards use balanced two-column cells and an accessible single-column fallback');

ok(scenicScouting.includes('const trainingSecondary=canPractice&&canSurvey&&available.length>0')&&scenicScouting.includes('expanded:showAdvanced')&&scenicScouting.includes('const showPractice=canPractice&&(!trainingSecondary||showAdvanced)')&&scenicScouting.includes("{canSurvey?activityCard('survey'")&&scenicScouting.includes("adventure('expedition')")&&scenicScouting.includes("adventure('unlockLocation')"),'Surveys and Expeditions are primary; short Training stays directly accessible without a survey team and under More otherwise');
ok(scenicScouting.includes("showSetup?setShowSetup(false):setPage('zones')")&&scenicScouting.includes('!showSetup?<View style={[s.panorama'),'Confirmation uses one contextual back action and removes redundant artwork');
// The account's Exploration level is derived from its XP everywhere now, so
// that the hint cannot disagree with the curve the same screen draws. The
// requirement it is compared against is unchanged.
ok(scenicScouting.includes("accountExplorationLevelFromXp(snapshot.account.xp)>=rare.explorationLevel")&&scenicScouting.includes("adventure('rareLevel')"),'Rare discovery hint respects the authoritative Exploration level requirement');
