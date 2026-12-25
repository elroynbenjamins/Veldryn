const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),Module=require('node:module');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
const esbuild=require('../../../backend/node_modules/esbuild');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const root=path.resolve(__dirname,'..');
// Bundle the actual shared runtime and authored content. The native renderer is mocked only for layout/events.
const names=['activity-queue','activity-queue-ui','activity-target-label','activity-queue-estimates','game','game-commands','progression','balance-projection','processing','number-format','dashboard','combat-presentation-recovery'];
const content=['monsters','skills','herbalism','world-map','alchemy','items'];
const imports=[...names.map(n=>[`../core/${n}`,`./src/core/${n}`]),...content.map(n=>[`../content/${n}`,`./src/content/${n}`]),['../i18n/activity-queue-ui','./src/i18n/activity-queue-ui']];
const source=imports.map(([k,v],i)=>`import * as m${i} from ${JSON.stringify(v)};`).join('\n')+'\nexport const deps={'+imports.map(([k],i)=>`${JSON.stringify(k)}:m${i}`).join(',')+'};';
const bundled=esbuild.buildSync({stdin:{contents:source,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
const mod=new Module(path.join(root,'.queue-interaction-runtime.cjs'),module);mod.filename=path.join(root,'.queue-interaction-runtime.cjs');mod.paths=module.paths;mod._compile(bundled,mod.filename);const deps=mod.exports.deps;
const {createCharacter,newGame,startGathering}=deps['../core/game'];const {characterTotalXpAtLevel}=deps['../core/progression'];const {executeGameCommand}=deps['../core/game-commands'];
const time=Date.UTC(2026,11,25,12);
const base=()=>{const s=createCharacter(newGame(time),'WAYFINDER','Native queue');return {...s,character:{...s.character,level:8,xp:characterTotalXpAtLevel(8)}};};
const premium=(state,on=false)=>({...state,account:{...state.account,entitlements:{vip_plus:true}},settings:{...state.settings,autoTravelQueuedActivities:on}});
const theme={text:'#fff',muted:'#aaa',accent:'#acf',line:'#333',lineStrong:'#444',good:'#8fa',goodSurface:'#143',warning:'#fb8',warningSurface:'#430',panel:'#123',panel2:'#234',selection:'#254',selectionLine:'#8fa',bg:'#000'};
const ScrollView=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({scrollToEnd(){}}));return React.createElement('ScrollView',props,props.children)});
let viewport={width:320,height:640,fontScale:1.35};
const native={Pressable:'Pressable',Text:'Text',View:'View',TextInput:'TextInput',ScrollView,StyleSheet:{create:x=>x},Keyboard:{dismiss(){}},useWindowDimensions:()=>viewport};
const translate=(value,params={})=>String(value??'').replace(/\{(\w+)\}/g,(_,k)=>String(params[k]??''));
const dummy=()=>null;
const common={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'../theme/ThemeContext':{useGameTheme:()=>theme},'../theme/theme':{radii:{sm:8},typography:{caption:{fontSize:11},bodyStrong:{fontSize:14}},spacing:{}},'../i18n/gameplay':{useGameplayText:()=>({language:'en',gt:translate,gl:translate})},'../i18n/account':{accountText:(_,x)=>x},'../i18n/duration-format':{timeUnits:(_,x)=>x},'../i18n/starter-item-names':{localizedItemName:(_,x)=>x},'../i18n/unit-labels':{unitLabel:(_,x)=>x},'../i18n/game-error-text':{gameErrorText:(_,e)=>String(e.message??e)},'../core/game-alerts':{gameAlert:{alert(){}}},'./GameModalSurface':{GameModalSurface:({visible,children})=>visible?React.createElement('View',null,children):null,GameModalHeader:({title})=>React.createElement('Text',null,title)},'./GameButton':{GameButton:({title,onPress,disabled,...props})=>React.createElement('Pressable',{...props,onPress,disabled},React.createElement('Text',null,title))},'./ResourceArtwork':{ResourceArtwork:dummy},'./MonsterPortraitFrame':{MonsterPortraitFrame:dummy},'./EquipmentActionGlyph':{EquipmentActionGlyph:dummy},'./useCombatProjectionBuffKey':{useCombatProjectionBuffKey:()=>''},...deps};
function load(name,extra={},directory='components'){const file=path.join(root,'src',directory,name+'.tsx');const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;const sandbox={exports:{},require:n=>{const found=extra[n]??common[n];if(!found)throw Error('Missing test dependency '+n);return found;},console,Promise,Error};vm.runInNewContext(code,sandbox);return sandbox.exports;}
common['../i18n/recent-screens']={recentScreenText:(_,value,params)=>translate(value,params)};
const hours=load('QueueHoursInput'),toggle=load('QueueAutoTravelToggle'),sheet=load('QueueActivitySheet',{'./QueueHoursInput':hours}),composer=load('HomeQueueComposer',{'./QueueActivitySheet':sheet,'./QueueAutoTravelToggle':toggle}),panel=load('ActionQueuePanel',{'./QueueHoursInput':hours,'./QueueAutoTravelToggle':toggle});
const summary=load('HomeQueueSummary');
const passthrough=({children})=>React.createElement('View',null,children);
const Home=load('HomeScreen',{'../components/HomeQueueSummary':summary,'../components/ActionQueuePanel':panel,'../components/HomeQueueComposer':composer,'../components/GameModalSurface':common['./GameModalSurface'],'../components/GameButton':common['./GameButton'],'../components/Panel':{Panel:passthrough},'../components/TutorialBeacon':{TutorialBeacon:passthrough},'../components/GameUiV2':{SectionHeadingV2:passthrough},'../components/HomeAdventureHeader':{HomeAdventureHeader:dummy},'../components/HomeActivityFocus':{HomeActivityFocus:dummy},'../components/HomeSessionOverview':{HomeSessionOverview:dummy},'../components/HomeCommandDeck':{HomeCommandDeck:dummy},'../components/GuildDashboardCard':{GuildDashboardCard:dummy},'@react-native-async-storage/async-storage':{getItem:async()=>null,setItem:async()=>{}},'../i18n/content-text':{contentText:(_,x)=>x},'../i18n/creation':{creationText:(_,x)=>x},'../i18n/screen-copy-b':{textB:(_,x)=>x}},'screens');
function text(node){return node.findAllByType('Text').map(t=>t.children.filter(c=>typeof c==='string'||typeof c==='number').join('')).join(' ');}
function press(root,label){const n=root.findAllByType('Pressable').find(p=>text(p).includes(label)&&!p.props.disabled);assert.ok(n,`Missing enabled control ${label}`);return n.props.onPress;}
function deferred(){let resolve,reject,promise=new Promise((a,b)=>{resolve=a;reject=b});return {resolve,reject,promise};}
const flush=()=>new Promise(r=>setImmediate(r));
async function main(){
 let state=base(),renderer,added=[],travel=[],closed=0,pending=deferred();
 const props={visible:true,state,onClose:()=>closed++,onOpenSkills:()=>{},onAdd:async(entry,handoff)=>{added.push({entry,handoff});return pending.promise;},onAutoTravelChange:async value=>{travel.push(value);return true;},onStartAfterAdd:async()=>false};
 await act(async()=>{renderer=create(React.createElement(composer.HomeQueueComposer,props));});
 assert.match(text(renderer.root),/Copper Outcrop.*Greenwood Tree.*Meadow Perch Pool.*Dewleaf Patch/);
 assert.doesNotMatch(text(renderer.root),/Silverbrook Shoal|Ironwood Tree|Search gathering spots/);
 assert.equal(renderer.root.findAllByType('TextInput').length,0,'No search field before selecting');
 await act(async()=>press(renderer.root,'fishing')());assert.match(text(renderer.root),/Meadow Perch Pool/);assert.doesNotMatch(text(renderer.root),/Copper Outcrop/);
 await act(async()=>press(renderer.root,'All')());
 state=premium(startGathering(base(),'GREENWOOD_TREE',time));await act(async()=>renderer.update(React.createElement(composer.HomeQueueComposer,{...props,state})));
 assert.match(text(renderer.root),/Auto-travel.*Off.*Silverbrook Shoal/);assert.doesNotMatch(text(renderer.root),/River Eel Pool/);
 const sw=renderer.root.findAllByType('Pressable').find(p=>p.props.accessibilityRole==='switch');assert.equal(sw.props.accessibilityState.checked,false);
 await act(async()=>{await sw.props.onPress();});assert.deepEqual(travel,[true]);assert.equal(renderer.root.findAllByType('Pressable').find(p=>p.props.accessibilityRole==='switch').props.accessibilityState.checked,false,'Do not optimistically enable travel before readback');
 state={...state,settings:{...state.settings,autoTravelQueuedActivities:true}};await act(async()=>renderer.update(React.createElement(composer.HomeQueueComposer,{...props,state})));assert.equal(renderer.root.findAllByType('Pressable').find(p=>p.props.accessibilityRole==='switch').props.accessibilityState.checked,true);
 await act(async()=>press(renderer.root,'Silverbrook Shoal')());assert.match(text(renderer.root),/Duration.*2h.*4h.*6h.*Current activity handoff/);assert.equal(renderer.root.findAllByType('TextInput').length,2,'Only job and first-handoff custom hour fields exist');
 await act(async()=>press(renderer.root,'Keep running · queued activities will wait')());
 await act(async()=>{const button=press(renderer.root,'Add to queue');button();button();await flush();});assert.equal(added.length,1,'Duplicate presses share synchronous lock');assert.equal(added[0].entry.kind,'gathering');assert.equal(added[0].entry.targetId,'SILVERBROOK_SHOAL');assert.equal(added[0].entry.goal.kind,'duration_seconds');assert.equal(added[0].entry.goal.value,14400);assert.equal(added[0].handoff.keepCurrentRunning,true);
 await act(async()=>{pending.resolve(true);await flush();});assert.equal(closed,1,'Close only once after confirmed add');
 await act(async()=>renderer.unmount());
 // Existing stop is read-only. Direct start is unavailable while current activity is running.
 state=executeGameCommand(startGathering(base(),'GREENWOOD_TREE',time),{type:'queue_set_goal',args:{id:'GREENWOOD_TREE',goal:{kind:'skill_level',value:10}}},time).state;added=[];closed=0;pending=deferred();
 await act(async()=>{renderer=create(React.createElement(composer.HomeQueueComposer,{...props,state}));});await act(async()=>press(renderer.root,'Meadow Perch Pool')());assert.match(text(renderer.root),/Saved stop unchanged/);assert.doesNotMatch(text(renderer.root),/Keep running · queued activities will wait|Start now/);
 await act(async()=>renderer.unmount());
 // Legacy jobs remain visible and management is an explicit mode.
 let managed=executeGameCommand(base(),{type:'queue_add',args:{kind:'processing',id:'SMELT_COPPER_INGOT',count:25}},time).state;let removals=0,clears=0;
 await act(async()=>{renderer=create(React.createElement(panel.ActionQueuePanel,{state:managed,onRemove:()=>{removals++},onMove:()=>{},onClear:()=>{clears++},onStartNext:()=>{},onAdd:()=>{}}));});
 assert.match(text(renderer.root),/Smelt Copper Ingot.*25 batches.*Saved job · unchanged/);assert.doesNotMatch(text(renderer.root),/Remove|Confirm clear/);
 await act(async()=>press(renderer.root,'Manage')());assert.match(text(renderer.root),/Remove.*Clear queue/);await act(async()=>press(renderer.root,'Clear queue')());assert.equal(clears,0);await act(async()=>press(renderer.root,'Confirm clear')());assert.equal(clears,1);assert.equal(removals,0);
 await act(async()=>renderer.unmount());
 // Reorder boundaries and pending commands remain visibly and accessibly disabled;
 // large in-game text scale uses full-width removal even at a normal system font.
 viewport={width:500,height:844,fontScale:1};
 let reorderState=executeGameCommand(base(),{type:'queue_add',args:{kind:'gathering',id:'GREENWOOD_TREE',goal:{kind:'duration_seconds',value:7200}}},time).state;
 reorderState=executeGameCommand(reorderState,{type:'queue_add',args:{kind:'gathering',id:'GREENFIELDS_COPPER_OUTCROP',goal:{kind:'duration_seconds',value:14400}}},time).state;
 reorderState={...reorderState,settings:{...reorderState.settings,textScale:1.35}};
 const movePending=deferred();let moves=0;
 await act(async()=>{renderer=create(React.createElement(panel.ActionQueuePanel,{state:reorderState,onRemove:()=>{},onMove:()=>{moves++;return movePending.promise;},onClear:()=>{},onStartNext:()=>{}}));});
 await act(async()=>press(renderer.root,'Manage')());
 const arrows=()=>renderer.root.findAllByType('Pressable').filter(p=>p.props.accessibilityLabel?.startsWith('Move '));
 assert.deepEqual(arrows().map(a=>[a.props.disabled,a.props.accessibilityState.disabled]),[[true,true],[false,false],[false,false],[true,true]]);
 const remove=renderer.root.findAllByType('Pressable').find(p=>text(p)==='Remove');
 assert.ok(remove.props.style.some(s=>s&&s.flexBasis==='100%'),'Large in-game text scale gives removal its own line');
 await act(async()=>{arrows()[1].props.onPress();await flush();});
 assert.equal(moves,1);assert.ok(arrows().every(a=>a.props.disabled&&a.props.accessibilityState.disabled&&a.props.style.some(s=>s&&s.opacity===.4)));
 await act(async()=>{movePending.resolve(true);await flush();});assert.equal(arrows()[1].props.disabled,false);
 await act(async()=>renderer.unmount());
 const completed=startGathering(base(),'GREENWOOD_TREE',time);
 completed.activity={...completed.activity,queueGoal:{kind:'duration_seconds',value:7200},queueGoalCompletedAtMs:time+7200000};
 await act(async()=>{renderer=create(React.createElement(panel.ActionQueuePanel,{state:completed,onRemove:()=>{},onMove:()=>{},onClear:()=>{},onStartNext:()=>{}}));});
 assert.match(text(renderer.root),/Goal reached/);
 assert.ok(renderer.root.findAllByType('View').some(v=>Array.isArray(v.props.style)&&v.props.style.some(s=>s&&s.backgroundColor===theme.goodSurface)),'Completed handoff uses the active theme semantic success surface');
 await act(async()=>renderer.unmount());
 // In-game text scale also disables the split scroller in the picker.
 await act(async()=>{renderer=create(React.createElement(composer.HomeQueueComposer,{...props,state:reorderState}));});
 await act(async()=>press(renderer.root,'Meadow Perch Pool')());
 assert.equal(renderer.root.findAllByType('ScrollView').length,1,'Large in-game text uses one scroll surface');
 await act(async()=>renderer.unmount());
 // Mount the production Home route and follow its real summary → timeline → picker → confirmed add → timeline.
 viewport={width:390,height:844,fontScale:1};let appState=base(),appAdds=0;
 function Harness(){const [st,setState]=React.useState(appState);return React.createElement(Home.HomeScreen,{state:st,preview:{},forgeReadyCount:0,nowMs:time,onClaim(){},onStop(){},onNavigate(){},onOpenCombat(){},onOpenSkill(){},onOpenContracts(){},onNavigateGoal(){},onQueueRemove(){},onQueueMove(){},onQueueClear(){},onQueueStart(){},onSetCurrentHandoff:async()=>true,onQueueAdd:async(entry,handoff)=>{appAdds++;appState=executeGameCommand(st,{type:'queue_add',args:{kind:entry.kind,id:entry.targetId,goal:entry.goal,...(handoff?.goal?{handoffGoal:handoff.goal,handoffTargetId:handoff.targetId}: {})}},time).state;setState(appState);return true;},onQueueStartAfterAdd:async()=>false});}
 await act(async()=>{renderer=create(React.createElement(Harness));});
 const summaryPress=renderer.root.findAllByType('Pressable').find(p=>p.props.accessibilityLabel==='Manage activity queue');assert.ok(summaryPress);await act(async()=>summaryPress.props.onPress());
 await act(async()=>press(renderer.root,'Add activity')());assert.match(text(renderer.root),/Add to activity queue.*Greenwood Tree/);await act(async()=>press(renderer.root,'Greenwood Tree')());
 assert.ok(renderer.root.findAllByType('ScrollView').length>=2,'Normal-size screen anchors selection editor outside the candidate list');await act(async()=>{press(renderer.root,'Add to queue')();await flush();});assert.equal(appAdds,1);assert.equal(appState.character.activityQueue[0].goal.value,14400);assert.match(text(renderer.root),/Activity timeline.*Greenwood Tree/);await act(async()=>renderer.unmount());
 // The expanded Home summary is still a single read-only control. Exercise actual Home
 // entry for empty, one, three, waiting, due, blocked recovery, and saved legacy jobs.
 const queueEntry=(targetId,hours)=>({kind:'gathering',targetId,goal:{kind:'duration_seconds',value:hours*3600}});
 const queueState=(st,rows)=>({...st,character:{...st.character,activityQueue:rows}});
 const noMutations=[];const track=name=>()=>{noMutations.push(name);};
 const showHome=async(st,clock=time)=>{const props={state:st,preview:{},forgeReadyCount:0,nowMs:clock,onClaim:track('claim'),onStop:track('stop'),onNavigate:track('navigate'),onOpenCombat:track('combat'),onOpenSkill:track('skill'),onOpenContracts:track('contracts'),onNavigateGoal:track('goal'),onQueueRemove:track('remove'),onQueueMove:track('move'),onQueueClear:track('clear'),onQueueStart:track('start'),onSetCurrentHandoff:track('handoff'),onQueueAdd:track('add'),onQueueStartAfterAdd:track('start after add')};await act(async()=>{renderer=create(React.createElement(Home.HomeScreen,props));});return renderer.root.findAllByType('Pressable').find(p=>p.props.testID==='home-queue-summary');};
 const teardown=async()=>act(async()=>renderer.unmount());
 let card=await showHome(base());assert.match(text(card),/Activity queue.*0 \/ 2 queued.*Plan your next hunt/);assert.equal(card.props.accessibilityRole,'button');assert.equal(card.findAllByType('Pressable').length,1);await teardown();
 card=await showHome(queueState(base(),[queueEntry('GREENFIELDS_COPPER_OUTCROP',2)]));assert.match(text(card),/1 \/ 2 queued.*Ready to start.*Copper Outcrop.*2h.*Ready/);assert.match(card.props.accessibilityHint,/Copper Outcrop.*2h/);await teardown();
 const all=[queueEntry('GREENFIELDS_COPPER_OUTCROP',2),queueEntry('GREENWOOD_TREE',4),queueEntry('ROOTSTREAM_TROUT_POOL',2)];
 let active=queueState(premium(startGathering(base(),'GREENWOOD_TREE',time)),all);card=await showHome(active);assert.match(text(card),/3 \/ 3 queued.*The queue waits until the current activity stops.*Copper Outcrop.*Greenwood Tree.*Rootstream Trout Pool.*Blocked/);assert.doesNotMatch(text(card),/Ready to start|Handoff armed/);assert.match(card.props.accessibilityHint,/Rootstream Trout Pool.*Blocked/);await teardown();
 active={...active,activity:{...active.activity,queueGoal:{kind:'duration_seconds',value:7200},queueGoalStartedAtMs:time}};viewport={width:500,height:844,fontScale:1};active={...active,settings:{...active.settings,textScale:1.35}};card=await showHome(active,time+1800000);assert.match(text(card),/~90 min remaining.*Handoff armed/);assert.ok(card.findAllByType('View').some(v=>Array.isArray(v.props.style)&&v.props.style.some(s=>s?.flexDirection==='column')),'Large in-game text stacks job duration');assert.ok(card.findAllByType('Text').every(t=>t.props.numberOfLines===undefined),'No clipping queue names or blockers');await teardown();
 viewport={width:320,height:640,fontScale:1.4};card=await showHome(active,time+7200000);assert.match(text(card),/Goal due · awaiting settlement/);await teardown();
 const combat={kind:'combat',targetId:'MOSS_RAT',goal:{kind:'duration_seconds',value:7200}};
 const recovered=queueState(base(),[combat]);const injured={...recovered,character:{...recovered.character,currentHp:1,activityQueueCombatRecovery:{needsHealing:true,minimumFood:2},activityQueuePausedReason:'Heal before resuming queued combat.'}};
 card=await showHome(injured);assert.match(text(card),/Needs attention.*Moss Rat.*Blocked.*Heal before resuming queued combat/);assert.doesNotMatch(text(card),/Ready to start/);await act(async()=>card.props.onPress());assert.match(text(renderer.root),/Activity timeline.*Next action unavailable/);await teardown();
 const blockedActive=queueState({...active,character:{...active.character,currentHp:1,activityQueueCombatRecovery:{needsHealing:true,minimumFood:2}}},[combat]);card=await showHome(blockedActive,time+1800000);assert.match(text(card),/~90 min remaining.*Handoff armed · next job blocked.*Moss Rat.*Blocked/);assert.doesNotMatch(text(card),/starts after the current goal/);await teardown();
 card=await showHome(managed);assert.match(text(card),/Smelt Copper Ingot.*25 batches.*Saved job · unchanged/);await teardown();
 assert.deepEqual(noMutations,[],'Rendering, updating clocks and opening the queue modal must not settle, start, travel or mutate anything');
 console.log('PASS: mounted native Home entry, queue composer, grouped picker, actual travel readback, inline hours, single-flight add, legacy management and confirmation');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
