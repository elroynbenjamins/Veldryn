export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message);}
const read=(path:string)=>fs.readFileSync(path,'utf8');
const skills=read('src/screens/SkillsScreen.tsx');
const hubReturn=skills.split('\n').find(line=>line.includes("<SkillHub state={state}"))??'';
ok(hubReturn.includes('<SkillHub')&&hubReturn.includes('onCommand={onCommand}'),'Queue planning commands belong to the scrolling Skills hub');
ok(!skills.includes('<ActivityQueuePlanner')&&!skills.includes('<ActionQueuePanel'),'The removed Skills queue button and panel must stay absent');
const navigatorPosition=skills.indexOf('<View style={hubStyles.navigatorToolbar}>'),combatPosition=skills.indexOf('groups.map(group=>');
ok(navigatorPosition>=0&&combatPosition>navigatorPosition&&!skills.includes('TRAINING FOCUS · RECOMMENDED'),'Compact Skills filters must precede combat and skill entries without a recommendation or queue control');
const planner=read('src/components/ActivityQueuePlanner.tsx');
const composer=read('src/components/HomeQueueComposer.tsx');
const inline=read('src/components/QueueActivitySheet.tsx');
const helper=read('src/core/activity-queue-ui.ts');
const hours=read('src/components/QueueHoursInput.tsx');
const app=read('App.tsx');
const settings=read('src/screens/SettingsScreen.tsx');

const popup=read('src/components/RewardPopup.tsx');
const queue=read('src/components/ActionQueuePanel.tsx');
const toggle=read('src/components/QueueAutoTravelToggle.tsx');
ok(planner.includes('<HomeQueueComposer')&&!planner.includes('TextInput'),'Legacy planner routes to the same hours-only UI');
ok(composer.includes('hoursQueueGroups(state,category,skill)')&&composer.includes('HOURS_QUEUE_SKILLS.map')&&!composer.includes('TextInput')&&!composer.includes('Search gathering'),'Picker combines unlocked targets, filters by skill and has no search bar');
ok(helper.includes('activityQueueAvailableRegions(state)')&&helper.includes('state.unlockedMonsterIds.includes')&&helper.includes('>=n.unlockLevel'),'Unlocks and entitlement remain authoritative');
ok(composer.includes('<QueueActivitySheet key={entry.targetId}')&&composer.includes('onSubmit={submit}')&&composer.includes('sharedActionLock={actionLock}'),'Single scrollable picker has the selected duration editor and a shared write guard');
ok(helper.includes('QUEUE_HOUR_PRESETS=[2,4,6]')&&helper.includes("kind:'duration_seconds'")&&hours.includes('Custom duration (hours)'),'New jobs expose only hours and a validated custom duration');
ok(inline.includes('newHoursQueueJob(entry,amount)')&&!inline.includes('craftBatchCount')&&!inline.includes('faithPracticeCount')&&inline.includes('gatheringBalanceProjection')&&inline.includes('combatSustainProjection'),'Read-only forecasts use actual gameplay rates, with no count-based scheduling');
ok(inline.includes('hoursQueueHandoff(state,keep')&&inline.includes('handoffTargetId:handoffPlan.targetId')&&inline.includes('handoffGoal:handoffPlan.goal')&&inline.includes('keepCurrentRunning:true'),'First handoff and new job are submitted atomically, or keep running explicitly');
ok(app.includes('handoffGoal:handoff.goal')&&app.includes('handoffTargetId:handoff.targetId')&&app.includes("entry.goal?.kind!=='duration_seconds'"),'Home submits trusted duration-only combined commands');
ok(toggle.includes('state.settings.autoTravelQueuedActivities===true')&&toggle.includes('activityQueueCrossRegionAllowed(state)')&&app.includes('saveSettingsPatch({autoTravelQueuedActivities:value},current)'),'Auto-travel shows actual guarded setting and readback');
ok(settings.includes('Auto-travel between queued activities')&&settings.includes('disabled={!premiumRegionQueue||savingSettings}')&&settings.includes('autoTravelQueuedActivities:value'),'Existing paid queue travel switch retains entitlement and pending-save guards');
ok(queue.includes('stackRows=width<480||Math.max(fontScale,state.settings.textScale??1)>=1.25')&&queue.includes('Confirm clear')&&queue.includes('setConfirmClear(false)'),'Queue order and clear remain compact, with explicit confirmation');
ok(queue.includes('canSetHoursHandoff(state)')&&queue.includes('!handoff.armed')&&queue.includes('onSetCurrentHandoff(active.targetId,goal)'),'Existing saved goals cannot be edited by new handoff controls');
ok(queue.includes("queueUiText(language,'Saved job · unchanged')")&&queue.includes('activityQueueLabel(entry)'),'Legacy saved jobs still render and use existing order commands');
ok(queue.includes('!handoff.nextReady')&&queue.includes('Resume queued combat'),'Runtime blockers and recovery remain authoritative');
const quickInspect=read('src/components/ItemQuickInspect.tsx');
ok(quickInspect.includes('prioritizeItemSources(model.sources)')&&quickInspect.includes('prioritizeItemUses(model.usedIn)'),
 'Quick Inspect promotes accessible sources and crafting uses');
ok(quickInspect.includes('setUseLimits(previous=>')&&quickInspect.includes('Math.min(uses.length,useLimit+4)'),
 'Long crafting-use catalogues expand four rows at a time');
ok(quickInspect.includes('const model=useMemo(()=>itemId?itemInspectModel(state,itemId,instanceId,source):undefined,[state,itemId,instanceId,source])'),
 'Item inspection model is memoized across disclosure-only renders');

ok(queue.includes('{index+1} · {label}')&&queue.includes('<Text style={s.blocker}>{gl(problem)')&&!queue.includes('numberOfLines'),'Queue activity names, goals and blocking reasons wrap instead of truncating');
ok(!popup.includes('LOOT TYPES')&&!popup.includes('Effective pace')&&!popup.includes('actionsPerHour'),'Irrelevant summary metrics remain removed');
const footer=popup.indexOf('</ScrollView><View'),continueButton=popup.indexOf('title={gt("Continue")}');
ok(popup.includes('<WelcomeBackSummary collected={!welcomeBack}')&&footer>=0&&continueButton>footer,'Localized Continue remains outside the scrollable rewards');
console.log('PASS: central Skills queue planner, goal selection, safeguards and summary controls');
