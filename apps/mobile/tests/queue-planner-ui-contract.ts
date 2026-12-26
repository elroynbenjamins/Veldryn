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
for(const label of ['Choose queue skill','Choose queued activity','Resource quantity','Skill level','Duration','Enemies defeated'])ok(planner.includes(label),'Planner exposes '+label);
for(const label of ["id:'faith'","id:'exploration'","id:'alchemy'",'Practices to reserve','faithPracticeCount','Starts this brew until its materials'])ok(planner.includes(label),'Planner supports queued '+label);
ok(planner.includes('<GameModalSurface')&&planner.includes('<ScrollView'),'Queue planning uses a scrollable shared popup');
ok(planner.includes('queue_set_goal')&&planner.includes('queue_add'),'Planner can configure the current activity and add future activities');
ok(planner.includes('activityQueueCapacity(state)')&&planner.includes('queuedActivityReadiness'),'Planner respects capacity and activity availability');
ok(planner.includes('queueSkillReadiness({...state,currentRegionId:selectedRegion},skill.id)')&&planner.includes('disabled={disabled}')&&planner.includes('{gl(availability.blocker)}'),'Unavailable skills in selected queue region are disabled with a localized reason');
ok(planner.includes('activityQueueAvailableRegions(state)')&&planner.includes('activityQueueCrossRegionAllowed(state)')&&planner.includes('setRegionFilter(zone.id)'),'Skills planner supports unlocked premium regions');
ok(planner.includes('state.settings.autoTravelQueuedActivities')&&planner.includes('Auto-travel is off.'),'Skills planner explains manual-travel versus auto-travel handoff');
const homeComposer=read('src/components/HomeQueueComposer.tsx');
ok(homeComposer.includes('activityQueueAvailableRegions(state)')&&homeComposer.includes('setRegionId(zone.id)')&&homeComposer.includes('autoTravelQueuedActivities'),'Home composer provides eligible region choices and explains auto-travel');
const inline=read('src/components/QueueActivitySheet.tsx');
ok(homeComposer.includes('selectedId===row.id?<QueueActivitySheet')&&homeComposer.includes('onSubmit={submit}')&&homeComposer.includes('onBusyChange={setBusy}'),'Home expands the shared queue editor within its selected row and guards in-flight submissions');
ok(inline.includes("normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(count*3600)})")&&inline.includes('[2,4,8]')&&inline.includes('Custom duration (hours)')&&inline.includes('handoffPlan')&&inline.includes("value:4*3600")&&!inline.includes('When should the current activity end?'),'Three hour presets and the inline custom field replace the handoff picker; first open-ended activity gets a disclosed four-hour stop');
ok(inline.includes('gatheringBalanceProjection')&&inline.includes('combatSustainProjection')&&inline.includes('professionActionPace')&&inline.includes('runtimeItemsPerHour'),'Queue forecasts use current gameplay rates rather than authored placeholder speeds');
ok(planner.includes('Current activity handoff')&&planner.includes('handoffTargetId:state.activity.targetId')&&planner.includes('handoffGoal:currentGoal'),'Skills planner saves current stop and queue entry atomically');
const app=read('App.tsx');
ok(app.includes('handoffGoal:handoff.goal')&&app.includes('handoffTargetId:handoff.targetId'),'Home submits the combined queue command rather than separate mutations');
const settings=read('src/screens/SettingsScreen.tsx');
ok(settings.includes('Auto-travel between queued activities')&&settings.includes('disabled={!premiumRegionQueue||savingSettings}')&&settings.includes('autoTravelQueuedActivities:value'),'Paid queue travel has a guarded gameplay settings switch');
const popup=read('src/components/RewardPopup.tsx');
const queue=read('src/components/ActionQueuePanel.tsx');
ok(queue.includes('stackRows=width<480||fontScale>=1.25'),'Phone queue controls must stack below the activity details');
ok(queue.includes('accessibilityState={{expanded:managing}}')&&queue.includes('managing?<View style=')&&queue.includes('Confirm clear'),
 'Waiting queue stays compact until Manage is expanded, and destructive clear requires inline confirmation');
ok(queue.includes('onSetCurrentHandoff')&&queue.includes('Current activity handoff required')&&queue.includes('[4,6,8].map(hours=>')&&queue.includes("kind:'duration_seconds',value:hours*3600")&&queue.includes("accessibilityLabel={gt('Custom duration (hours)')}")&&queue.includes("normalizeActivityQueueGoal({kind:'duration_seconds',value:Math.round(hours*3600)})")&&queue.includes('currentActivityHandoffGoalIssue')&&queue.includes('onSetCurrentHandoff(selectedHandoff.targetId,selectedHandoff.goal)'),'Already-queued open-ended activities offer validated, explicit handoff choices');
ok(inline.includes('craftBatchCount:count')&&inline.includes('faithPracticeCount:allFaith')&&!inline.includes('<GameModalSurface')&&!inline.includes('<ScrollView'),'Shared editor retains exact craft and Faith reservations without nested modals or scroll views');
ok(queue.includes('onClear();')&&queue.includes('setConfirmClear(false'),
 'Clear queue still uses the existing queue_clear command without a new modal or gameplay path');
const quickInspect=read('src/components/ItemQuickInspect.tsx');
ok(quickInspect.includes('prioritizeItemSources(model.sources)')&&quickInspect.includes('prioritizeItemUses(model.usedIn)'),
 'Quick Inspect promotes accessible sources and crafting uses');
ok(quickInspect.includes('setUseLimits(previous=>')&&quickInspect.includes('Math.min(uses.length,useLimit+4)'),
 'Long crafting-use catalogues expand four rows at a time');
ok(quickInspect.includes('const model=useMemo(()=>itemId?itemInspectModel(state,itemId,instanceId,source):undefined,[state,itemId,instanceId,source])'),
 'Item inspection model is memoized across disclosure-only renders');

ok(queue.includes('<Text style={s.name}>{label}</Text>')&&queue.includes('<Text style={readiness.ready?s.readyMeta:s.blockedMeta}>'),'Queue activity names, goals and blocking reasons must wrap rather than truncate');
ok(!popup.includes('LOOT TYPES')&&!popup.includes('Effective pace')&&!popup.includes('actionsPerHour'),'Irrelevant summary metrics remain removed');
const footer=popup.indexOf('</ScrollView><View'),continueButton=popup.indexOf('title={gt("Continue")}');
ok(popup.includes('<WelcomeBackSummary collected={!welcomeBack}')&&footer>=0&&continueButton>footer,'Localized Continue remains outside the scrollable rewards');
console.log('PASS: central Skills queue planner, goal selection, safeguards and summary controls');
