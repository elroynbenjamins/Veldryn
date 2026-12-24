const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

const screen=fs.readFileSync(path.join(__dirname,'../src/screens/QuestRefinedScreen.tsx'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'../App.tsx'),'utf8');
const tabs=fs.readFileSync(path.join(__dirname,'../src/components/QuestModeSwitch.tsx'),'utf8');
const syntax=ts.transpileModule(screen,{fileName:'QuestRefinedScreen.tsx',reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).diagnostics??[];
assert.equal(syntax.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,
  'refined quest layout must parse as TypeScript/JSX');

assert.ok(app.includes("QuestRefinedScreen as QuestScreen"),'App must mount the redesigned quests screen');
assert.ok(screen.includes("journalEntries(state,filter,'').filter(({def})=>questMatchesLocalizedSearch(language,def,query))"),'story filtering must use real journal state and preserve English/localized search');
assert.ok(screen.includes('seasonalQuestBoard(state'),'challenge cards must preserve class/period projections');
assert.ok(screen.includes('weeklyOrderBoardForState(state,nowMs)'),'contracts must use the real weekly board of the current server time');
assert.ok(!screen.includes('weeklyOrderPendingRewards')&&!screen.includes('contractAttention={boardPending.length}')&&!screen.includes('rewards pending processing'),
  'automatic Contract reward receipts must not create sticky attention badges or misleading pending copy');
const legacy=fs.readFileSync(path.join(__dirname,'../src/screens/QuestScreen.tsx'),'utf8');
assert.ok(!legacy.includes('pendingBoardRewards')&&!legacy.includes('contractAttention={pendingBoardRewards.length}'),
  'legacy Quest layout must not count settled Contract rewards as notifications');
assert.ok(screen.includes('storyAttention={storyReady} challengeAttention={challengeReady.length}')&&
  legacy.includes('storyAttention={ready} challengeAttention={challengeReadyCount}'),
  'Journal and Challenge claimable badges must remain while Contracts have no passive-reward alert');

assert.ok((screen.match(/<ZoneSceneArtwork regionId=\{scenicRegion\}/g)||[]).length===3&&screen.includes("const modeTabs=surface==='legacy'?<QuestModeSwitch")&&(screen.match(/\{modeTabs\}/g)||[]).length===3,'All quest modes retain their navigation and share scenic title/progress headers');
assert.ok(screen.includes('function StoryArt({quest}:{quest:QuestDef}){return <QuestObjectiveArtwork quest={quest} size={42}/>;}')&&screen.includes('detailArt:{width:54,height:54')&&!screen.includes('detailArtSize'),'Quest and contract icons retain their original sizes; only scenic backgrounds use the dedicated panorama');
assert.ok(screen.includes('GameModalSurface')&&screen.includes('GameModalHeader'),
  'ordinary quest detail and reward selection still use the shared themed native sheet');
assert.ok(screen.includes('accessibilityRole="button"')&&screen.includes('minHeight:touchTargetMin'),
  'list rows and tabs must have clear accessible touch targets');
assert.ok(screen.includes('newlyConfirmedIds(prior.story,next.story)')&&screen.includes('newlyConfirmedIds(prior.challenges,next.challenges)'),
  'reward success must be gated on confirmed authoritative state transitions');
assert.ok(screen.includes("setClaimingKey(kind+':'+id)")&&screen.includes("if(pendingClaim.current)return")&&screen.includes("selectedStatus!=='ready'"),
  'direct claim must remain single-flight and reject non-ready rewards');
assert.ok(!screen.includes("sheetStage==='confirm'")&&!screen.includes("setSheetStage('confirm')")&&!screen.includes('Collect quest rewards?'),
  'one-tap Journal claims must not open an intermediate confirmation');
assert.ok(screen.includes("submitClaimFor('story',nextChapter.id)")&&screen.includes("quest.status==='complete'?submitClaimFor('story',def.id)")&&
  screen.includes("nextReward.rewardOptions.length>1?open('challenge',nextReward.id):submitClaimFor('challenge',nextReward.id)")&&
  screen.includes("q.rewardOptions.length===1?submitClaimFor('challenge',q.id):open('challenge',q.id)"),
  'ready story and single-option class claims are direct, multi-option rewards only open selection');
assert.ok(screen.includes("questRewardReceipt(moment,language)")&&screen.includes("moment?.source===mode||(unifiedQuest&&moment?.source==='challenges')")&&
  screen.includes("setTimeout(()=>setMoment(null),4500)")&&!screen.includes("setSheetStage('success')")&&!screen.includes("setSheetStage('claiming')"),
  'verified rewards appear in a timed, non-blocking notification without a claiming or success popup');
assert.ok(screen.includes("pendingClaim.current")&&screen.includes("if(confirmed===false)"),
  'single-flight claims must recover safely on rejection');
assert.ok(screen.includes('storyRewardTitle(quest:QuestDef)')&&screen.includes('if(moment.titleName)rewards.push')&&screen.includes("'titleName' in selectedRewards"),
  'Act III permanent title must appear in detail previews and confirmed receipt text');
assert.ok(screen.includes('onClaimContract(chosenChallenge.period,chosenChallenge.id,rewardChoiceByQuest[id]??chosenChallenge.rewardOptions[0].id)'),
  'challenge claims must send their actual period, id and selected reward choice');
assert.ok(screen.includes("p('Choose one reward')")&&screen.includes('accessibilityRole="radio"')&&screen.includes('seasonalContractRewardChoices'),
  'ready challenge selection must be accessible and confirmed receipts must reflect the server-selected reward');
assert.ok(screen.includes('onQueueWeeklyOrder(chosenOrder)')&&screen.includes('onStopWeeklyOrder(chosenOrder)'),
  'weekly orders must retain Queue and Stop at done actions');
assert.ok(screen.includes('weeklyOrderLockReason(state,chosenOrder)'),
  'weekly contract actions must honour progression locks');
assert.ok(screen.includes('seasonalChallengeDestination(chosenChallenge)')&&screen.includes('onNavigate(challengeDestination)'),
 'Active Class Challenges must deep-link to the relevant skill or activity without settling rewards');
assert.ok(app.includes('destination.mode??')&&app.includes('setSelectedSkill(destination.skillId)'),
 'Quest skill buttons must select the correct skill screen and clear stale deep-link targets');
assert.ok(app.includes('questClaims.challenges')&&app.includes('questClaims.milestones'),
 'Account quest alerts include class challenges and milestone rewards');
assert.ok(screen.includes('onOpenWeeklyBoss'),'Fallen Knight weekly bounty flow must remain reachable');
assert.ok(screen.includes('onOpenWeeklyOrder(chosenOrder)'),'contract routes must open the canonical destination');
assert.ok(screen.includes('Rewards process automatically')&&screen.includes('chosenOrder&&selectedStatus'),
  'contract rewards remain automatic without a manual claim action');
assert.ok(screen.includes('onClose={closeSheet}')&&screen.includes("sheetScroll:{flexShrink:1,minHeight:0}"),
  'native detail sheet must close and scroll on smaller devices');
assert.ok(screen.includes('recoveredStoryDiscoveries(state,language)')&&screen.includes('storyActProgress(state)'),
  'Story hero and recovered archive derive from current claimed quest state');
assert.ok(screen.includes("campaignFinished?p('The Asterfall chronicle is complete')"),
  'Completed Asterfall campaigns show a real ending rather than a perpetual next chapter');
assert.ok(screen.includes("selectedStatus==='claimed'&&storyDiscoveryText(language,chosenStory.id)"),
  'New lore remains available only after a story chapter is claimed');
assert.ok(screen.includes("selectedStatus==='locked'?<Text")&&screen.includes('Complete earlier chapters to read this story page.'),
  'Locked chapter story pages cannot disclose future plot');
assert.ok(screen.includes("campaignFinished?<View")&&screen.includes("zoneId:'SAFFRON_GATE'")&&screen.includes("p('Open Sunscar')"),
  'Claiming all Asterfall chapters offers a clear, region-safe Sunscar story handoff');
assert.ok(screen.includes('accessibilityState={{expanded:chronicleExpanded}}')&&screen.includes('chronicleToggle:{minHeight:touchTargetMin'),
  'Chronicle archive is accessible and touch-friendly');
assert.ok(tabs.includes('minHeight:50'),'mode tabs should be compact');
const lessonPanel=fs.readFileSync(path.join(__dirname,'../src/components/JournalSkillPathsPanel.tsx'),'utf8');
const lessonModel=fs.readFileSync(path.join(__dirname,'../src/core/journal-skill-lessons.ts'),'utf8');
const lessonSyntax=ts.transpileModule(lessonPanel,{fileName:'JournalSkillPathsPanel.tsx',reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).diagnostics??[];
assert.equal(lessonSyntax.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,'Training panel must parse on mobile');
assert.ok(screen.includes('<JournalSkillPathsPanel state={state} onNavigate={onNavigate}/>'),'Training lives alongside the canonical story journal');
assert.ok(lessonPanel.includes('accessibilityRole="button"')&&lessonPanel.includes('minHeight:44'),'Training cards and browse control have accessible touch targets');
assert.ok(lessonPanel.includes('journalSkillLessonProgress(lessonState)')&&lessonModel.includes('status:practiceComplete?'),'Milestones follow the live skill state');
for(const skill of ['mining','woodcutting','fishing','herbalism','exploration','smithing','cooking','tailoring','alchemy','faith','enchanting'])assert.ok(lessonPanel.includes(skill+':{first:'),'Illustrated training path: '+skill);
assert.ok(lessonPanel.includes('<ItemArtwork itemId={art.id}')&&lessonPanel.includes('companionArtSource(companionId)')&&lessonPanel.includes('art.links.map'),'Journal uses canonical item, companion and connection artwork');
assert.ok(lessonModel.includes('assign an idle companion and send them exploring')&&lessonModel.includes('Reach Exploration level 5 through companion missions.'),'Exploration describes companion-led missions');
assert.ok(screen.includes('<QuestReward gold={nextChapter.rewardGold} itemId={nextChapter.rewardItemId}'),'Featured story quest previews actual reward artwork');
assert.ok(app.includes("destination.skillId==='faith'?'faith'")&&app.includes("?'gathering':'crafting'"),'Quest deep links route to the correct skill mode');

assert.ok(screen.includes("state.character?.personalSeasonal?.claimIds??state.account.seasonalContractClaimIds??[]"),
  'quest receipt reconciliation must observe per-character challenge claims');
assert.ok(screen.includes("setSelected(null);setStoryExpanded(false);setMoment(null);setMilestoneReceipt(null);setNotice('')"),
  'claiming closes any selection sheet immediately without a second screen');
assert.ok(screen.includes("onClaimed={({characterName,skillId,xp})=>")&&screen.includes("milestoneReceipt?<View"),
  'monthly milestones still require their skill selection but show the applied XP as a notification');
assert.ok(screen.includes("(pending.kind==='story'?newStory:newChallenge).includes(pending.id)")&&screen.includes("pendingClaim.current===attempt")&&screen.includes("pendingClaim.current!==acknowledgedClaim")&&screen.includes("},10000)"),'batched confirmations, stale callbacks and missing confirmation renders must not permanently lock another claim');
const milestonePanel=fs.readFileSync(path.join(__dirname,'../src/components/MonthlyQuestMilestonesPanel.tsx'),'utf8');
assert.ok(milestonePanel.includes('claimInFlight.current')&&milestonePanel.includes('claimed[pending.threshold]')&&milestonePanel.includes('receipt.characterId!==pending.characterId')&&milestonePanel.includes('receipt.skillId!==pending.skillId')&&milestonePanel.includes('xp:receipt.xpGranted')&&!milestonePanel.includes('xp:actualXp}'),'milestone success receipt must use the authoritative ledger award, never a pre-claim XP estimate');
assert.ok(app.includes("surface={tab==='AdventurersJournal'?'journal':'quests'}")&&app.includes("setTab(mode==='story'?'AdventurersJournal':'Quests')"),'Story and repeatable tasks must route independently');
assert.ok(screen.includes("journalSurface&&journalSection==='records'?records")&&screen.includes("period==='weekly'?contractSection:null")&&screen.includes("unifiedQuest&&contractsUnlocked"),'Journal records and the weekly unified list preserve the original models and unlocks');
const personalHeader=screen.indexOf('<View style={styles.questListHead}>');
const monthlyPanel=screen.indexOf('<MonthlyQuestMilestonesPanel state=');
assert.ok(monthlyPanel>=0&&monthlyPanel<personalHeader&&personalHeader<screen.indexOf("(['daily','weekly','monthly'] as const).filter"),'milestones stay above the period-filtered personal quest list');
assert.ok(!screen.includes("(!unifiedQuest||challengePeriod==='all'||challengePeriod==='monthly')?<MonthlyQuestMilestonesPanel")&&!screen.includes('selected={challengePeriod}'),'milestones remain visible in every period and the standalone period rail is removed');
assert.ok(screen.includes('questPeriodFilters:{flexDirection:')&&screen.includes("questListHead:{gap:spacing.sm")&&screen.includes('<FilterChipV2 key={item.id} domain="quests"')&&screen.includes('selected={item.id===challengePeriod}'),'inline period tabs wrap on narrow layouts and retain accessible targets and selection');
const milestoneSyntax=ts.transpileModule(milestonePanel,{fileName:'MonthlyQuestMilestonesPanel.tsx',reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).diagnostics??[];
assert.equal(milestoneSyntax.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,'compact milestone panel must parse as TypeScript/JSX');
assert.ok(milestonePanel.includes('milestoneInfo:{flex:1,minWidth:0,flexDirection:')&&milestonePanel.includes('minHeight:44,paddingVertical:5')&&milestonePanel.includes("t('Daily +1 · Weekly +3 · Monthly +5 Quest Points · Account-wide.')")&&!milestonePanel.includes('styles.pointsBadge'),'milestone rewards use compact wrapping rows, retain touch targets and explain point earning once');
console.log('PASS: Quest direct claims, selected rewards, confirmed toast receipts and weekly controls');

const checklist=fs.readFileSync(path.join(__dirname,'../src/components/JournalObjectiveChecklist.tsx'),'utf8');
const records=fs.readFileSync(path.join(__dirname,'../src/screens/AdventurersJournalScreen.tsx'),'utf8');
const journalCopy=fs.readFileSync(path.join(__dirname,'../src/i18n/quest-journal-ui.ts'),'utf8');
for(const [file,source] of [['JournalObjectiveChecklist.tsx',checklist],['AdventurersJournalScreen.tsx',records]]){
 const diagnostics=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).diagnostics??[];
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+' must parse');
}
assert.ok(screen.includes("useState<'chronicle'|'skills'|'records'>('chronicle')")&&screen.includes("journalSection==='skills'?<ScrollView")&&screen.includes('onNavigate={onNavigate} dedicated'),'Separate Skill Paths tab without duplicating lessons on Chronicle');
assert.ok(screen.includes("!journalSurface?<JournalSkillPathsPanel")&&screen.includes("journalSurface&&journalSection==='records'?records"),'Preserve legacy and records surfaces');
assert.ok(screen.includes('quest={nextChapter} onNavigate={onNavigate}')&&screen.includes('quest={chosenStory} onNavigate={destination=>{closeSheet();onNavigate(destination)}}'),'Checklist accessible from current chapter and detail sheet');
assert.ok(checklist.includes("progress?.status!=='active'")&&checklist.includes('tutorialArmorChecklist(state)')&&checklist.includes('tutorialNextArmorRow(armor)'),'Never fabricate progress or offer requirements on a locked or claimed quest');
assert.ok(checklist.includes('recipeId:row.openRecipeId')&&checklist.includes('actionId:gathering?.id')&&checklist.includes("tab:'Home'")&&checklist.includes("tab:'Inventory'"),'Rows open the relevant recipe, gathering action, collection or equipment');
assert.ok(checklist.includes('tutorialCompanionScoutingEnabled(state)')&&checklist.includes('state.account.unlockedCombatCompanionIds')&&checklist.includes('destination:recruited?destination:undefined'),'Companion recruitment precedes route collection and follows account mode');
assert.ok(checklist.includes("row.done?C.goodSurface")&&checklist.includes("p('Next step')")&&checklist.includes('ProgressLineV2'),'Checklist presents non-color completion and progress cues');
assert.ok(lessonPanel.includes('projectExplorationSkillRows(state)')&&lessonPanel.includes('groupDomain[lesson.group]')&&lessonPanel.includes('setGroup(id);setExpanded(null)'),'Skill lessons follow account-wide Exploration and category selection');
assert.ok(records.includes('JOURNAL_ACHIEVEMENTS_V42.length')&&records.includes('PERSONAL_RECORDS_V43.length')&&records.includes('s.recordTiles'),'Records show real achievement, title and personal record counters');
assert.ok(screen.includes("setJournalSection('chronicle');setFilter('current');setQuery('')")&&screen.includes("q.status==='complete'||q.status==='active'"),'Character changes reset selection and current chapter is prioritized over locks');
assert.ok(journalCopy.includes('"Skill Paths":')&&journalCopy.includes('"Recruit your first companion":')&&journalCopy.includes('"Next step":'),'New labels have authored translations');
console.log('PASS: Journal 2.0.2 navigation, live objective guidance, skill paths, colors and Records contracts');
