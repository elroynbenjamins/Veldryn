const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const model=require(path.resolve(__dirname,'../.core-build/apps/mobile/src/core/event-daily-limits.js'));
let status='active',subscriber,loads=[],rev=0,requestDay=Date.UTC(2026,11,25,18),fail=false,delay=false,resolvePending;
const preview={id:model.FROSTFALL_EXPEDITION_ID,eventName:'Frostfall Festival',name:'Aurora Hollow',description:'Hollow',routeHighlights:['Snowbell Pass','Frozen Giftworks','Aurora Belfry'],finalBoss:'Rimebell Colossus',status:'available',minLevel:10,rewardMarks:156,liveEventId:'EVT_ANNUAL_012_2026',endurance:{checkpointInterval:7,maxNormalRooms:42},rewardedClearsRemaining:1};
const getEntry=()=>({serverNow:requestDay,eventExpeditions:[preview]});
const load=async opts=>{loads.push(opts);if(fail)throw Error('offline');if(delay)return await new Promise(resolve=>{resolvePending=resolve});return getEntry();};
const deps={'react':React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{AppState:{get currentState(){return status},addEventListener:(_,fn)=>{subscriber=fn;return {remove(){subscriber=undefined}}}}},
 '../core/event-daily-limits':model,'../core/coop-dungeon-browse-cache':{coopEntryMutationRevision:()=>rev},'./coop-client':{coopOnlineConfigured:true},'./coop-entry-source':{realCoopEntrySource:{load}}};
const output={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/online/use-frostfall-expedition-limit.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(output,output.exports,id=>deps[id]??require(id));
const hook=output.exports.useFrostfallExpeditionLimit;
const s={account:{longTermAccountScopeId:'a'},character:{id:'c',level:20}};
const v={eventId:preview.liveEventId,day:model.utcEventDay(requestDay),expeditionEnabled:true};
let latest;
function Host(props){latest=hook(props.state,props.view,props.canOpen);return null;}
(async()=>{
 let r;await act(async()=>{r=create(React.createElement(Host,{state:s,view:v,canOpen:true}));});
 assert.equal(loads.length,1);assert.equal(loads[0].expectedAccountId,'a');assert.equal(loads[0].characterId,'c');assert.equal(latest.status.kind,'known');
 await act(async()=>r.update(React.createElement(Host,{state:{...s},view:{...v},canOpen:true})));
 assert.equal(loads.length,1,'ordinary renders do not poll');
 status='background';await act(async()=>subscriber(status));assert.equal(loads.length,1);assert.equal(latest.status.kind,'loading');
 status='active';await act(async()=>subscriber(status));assert.equal(loads.length,2);assert.equal(loads[1].force,true);
 rev++;await act(async()=>r.update(React.createElement(Host,{state:{...s},view:v,canOpen:true})));assert.equal(loads.length,3,'mutation invalidates once');
 fail=true;await act(async()=>latest.refresh());assert.equal(latest.status.kind,'unavailable');
 fail=false;await act(async()=>latest.refresh());assert.equal(latest.status.kind,'known');
 requestDay+=86400000;const next={...v,day:model.utcEventDay(requestDay)};await act(async()=>r.update(React.createElement(Host,{state:s,view:next,canOpen:true})));assert.equal(latest.status.kind,'known');assert.equal(loads.at(-1).force,true);
 delay=true;await act(async()=>latest.refresh());assert.equal(latest.status.kind,'loading');
 const oldResolve=resolvePending;delay=false;await act(async()=>r.update(React.createElement(Host,{state:{...s,account:{longTermAccountScopeId:'b'}},view:next,canOpen:true})));
 assert.equal(loads.at(-1).expectedAccountId,'b');assert.equal(latest.status.kind,'known');
 await act(async()=>oldResolve({serverNow:requestDay,eventExpeditions:[{...preview,rewardedClearsRemaining:0}]}));assert.equal(latest.status.remaining,1,'previous-account response never replaces fresh scope');
 const count=loads.length;await act(async()=>r.update(React.createElement(Host,{state:s,view:null,canOpen:true})));assert.equal(loads.length,count,'no claim or preview read');assert.equal(latest.status.kind,'unavailable');
 await act(async()=>r.update(React.createElement(Host,{state:s,view:{...next,expeditionEnabled:false},canOpen:true})));assert.equal(loads.length,count,'no read for disabled module');
 await act(async()=>r.unmount());
 console.log('PASS mounted scoped budget hook: no polling, resume/UTC/mutation/manual refresh, failure and account switch');
})().catch(err=>{console.error(err);process.exitCode=1;});
