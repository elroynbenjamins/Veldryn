const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
function load(file,mocks,extra={}){
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{module,exports:module.exports,require:name=>{if(name in mocks)return mocks[name];throw new Error('Unexpected import '+name);},setTimeout,clearTimeout,AbortController,Headers,Request,process:{env:{EXPO_PUBLIC_SUPABASE_URL:'https://test.invalid',EXPO_PUBLIC_SUPABASE_ANON_KEY:'test',EXPO_PUBLIC_COOP_API_URL:'https://test.invalid',EXPO_PUBLIC_COOP_ROGUELITE_V1:'true'}},...extra},{filename:file});
 return module.exports;
}
async function main(){
 // The root shell must retain its time-based invalidation without running
 // account projections during a blocked startup or on unrelated UI updates.
 const appSource=fs.readFileSync(path.join(root,'App.tsx'),'utf8');
 assert.match(appSource,/const shellAttentionReady=versionGateChecked&&!versionGateOwnsScreen&&ready&&\(!serverGameplayEnabled\|\|\(!auth\.loading&&!online\.loading&&!!auth\.session&&!auth\.recovering&&!!online\.snapshot\)\);/);
 assert.match(appSource,/const shellAttention=useMemo\(\(\)=>\{\s*if\(!shellAttentionReady\|\|!state\?\.character\)return null;/);
 assert.match(appSource,/\},\[state,now,shellAttentionReady\]\);\s*const renderApp=/,'Quest, supply and forge clocks must continue to invalidate shell attention');
 assert.match(appSource,/retireGoalPlanner\(migrateRetiredStoryRewards\(snapshot\.state,Date\.now\(\)\)\)[\s\S]*?setState\(next\);setLoadError\(''\);\},\[online\.snapshot\]\);/,'Snapshot migration is driven by snapshot changes only');
 assert.match(appSource,/useEffect\(\(\)=>\{if\(serverGameplayEnabled\)\{setReady\(!online\.loading\);setLoadError\(''\);\}\},\[online\.loading\]\);/,'Loading state still controls readiness');
 const onlineCommit=appSource.slice(appSource.indexOf('async function commit('),appSource.indexOf('if(current?.character&&candidate.character&&current.character.selectedCosmeticPetId'));
 assert.equal((onlineCommit.match(/JSON\.stringify\(candidate\)/g)||[]).length,1,'Serialize the incoming full save once');
 for(const check of ['serializedCandidate===JSON.stringify(current)','serializedCandidate===JSON.stringify({...current,settings:candidate.settings})','serializedCandidate===JSON.stringify({...current,activity:null})','serializedCandidate===JSON.stringify({...current,character:{...current.character,...patch}})'])assert.ok(onlineCommit.includes(check),'Retain full JSON equality fence: '+check);
 const core=load('src/core/app-release-policy.ts',{});
 const store=new Map();let offline=false,reads=0;
 let row={latest_version:'1.0.0',minimum_version:'1.0.0',force_after:null,maintenance_mode:false};
 const mocks={
  'react-native':{Platform:{OS:'android'},Linking:{}},
  '@react-native-async-storage/async-storage':{getItem:async key=>store.get(key)??null,setItem:async(key,value)=>{store.set(key,value);}},
  './supabase':{supabasePublicEndpoint:'https://test.invalid',supabase:{from:()=>{const query={select:()=>query,eq:()=>query,abortSignal:()=>query,maybeSingle:async()=>{reads++;if(offline)throw new Error('offline');return {data:row};}};return query;}}},
  '../app-build':{APP_BUILD_INFO:{version:'0.9.5',releaseChannel:'production'}},
  '../core/app-release-policy':core,
  './release-policy-platform':{releasePolicyPlatform:'android'},
 };
 // Native store routing uses the owner-confirmed App Store Connect ID.
 async function storeLinks(os,failCount=0){
  const urls=[];
  const gate=load('src/online/app-version-gate.ts',{...mocks,'react-native':{Platform:{OS:os},Linking:{openURL:async url=>{urls.push(url);if(urls.length<=failCount)throw Error('unavailable');}}}});
  await gate.openStoreListing();
  return urls;
 }
 assert.deepEqual(await storeLinks('ios'),['itms-apps://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('ios',1),['itms-apps://apps.apple.com/app/id6841435363','https://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('ios',2),['itms-apps://apps.apple.com/app/id6841435363','https://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('android'),['market://details?id=com.elroybenjamins.veldryn']);
 assert.deepEqual(await storeLinks('android',1),['market://details?id=com.elroybenjamins.veldryn','https://play.google.com/store/apps/details?id=com.elroybenjamins.veldryn']);
 assert.deepEqual(await storeLinks('web'),[]);
 // Model both deployed table shapes without changing the existing platform lane.
 async function checkPolicySelection(responses,channel='staging'){
  const queries=[],isolatedStore=new Map();
  const gate=load('src/online/app-version-gate.ts',{...mocks,
   'react-native':{Platform:{OS:'ios'},Linking:{}},
   './release-policy-platform':{releasePolicyPlatform:'other'},
   '../app-build':{APP_BUILD_INFO:{version:'0.9.5',releaseChannel:channel}},
   '@react-native-async-storage/async-storage':{getItem:async key=>isolatedStore.get(key)??null,setItem:async(key,value)=>{isolatedStore.set(key,value);}},
   './supabase':{supabasePublicEndpoint:'https://test.invalid',supabase:{from:()=>{const filters=[];const q={select:()=>q,eq:(key,value)=>{filters.push([key,value]);return q;},abortSignal:()=>q,maybeSingle:async()=>{queries.push(filters);const response=responses.shift();if(!response)throw Error('Unexpected policy read');return response;}};return q;}}},
  });
  const result=await gate.fetchAppVersionGate();
  assert.equal(responses.length,0);
  return {result,queries:JSON.parse(JSON.stringify(queries)),cache:isolatedStore};
 }
 const otherPolicy={...row,platform:'other',channel:'staging',minimum_version:'0.1.0'};
 const duplicate={error:{code:'PGRST116'},data:null};
 let selected=await checkPolicySelection([duplicate,{data:otherPolicy}]);
 assert.deepEqual(selected.queries,[[['platform','other']],[['platform','other'],['channel','staging']]]);
 assert.equal(selected.result.updateRequired,false);
 assert.equal(selected.cache.size,1);
 selected=await checkPolicySelection([duplicate,{data:null}]);
 assert.equal(selected.result.verificationFailed,true,'Missing matching channel fails closed');
 assert.equal(selected.cache.size,0);
 selected=await checkPolicySelection([duplicate,duplicate]);
 assert.equal(selected.result.verificationFailed,true,'Persistent ambiguity fails closed');
 selected=await checkPolicySelection([{data:null}]);
 assert.equal(selected.queries.length,1,'Missing modern platform row never falls back to another lane');
 assert.equal(selected.result.verificationFailed,true);
 selected=await checkPolicySelection([{error:{code:'503'},data:null}]);
 assert.equal(selected.queries.length,1,'Network/service failure never changes selection');
 assert.equal(selected.result.verificationFailed,true);
 selected=await checkPolicySelection([{error:{code:'42703'},data:null},{data:row}]);
 assert.deepEqual(selected.queries,[[['platform','other']],[['channel','staging']]]);
 assert.equal(selected.result.updateRequired,true,'Legacy channel-only schema retains enforced minimum');
 selected=await checkPolicySelection([{data:row}],'production');
 assert.deepEqual(selected.queries,[[['platform','other']]]);
 assert.equal(selected.result.updateRequired,true,'Production platform-only schema retains enforced minimum');
 // Explicit iOS is staging-only and disabled by default.
 function platformSelector(os,channel,flag){
  return load('src/online/release-policy-platform.ts',{'react-native':{Platform:{OS:os}},'../app-build':{APP_BUILD_INFO:{releaseChannel:channel}}},{process:{env:{EXPO_PUBLIC_IOS_RELEASE_POLICY_V1:flag}}}).releasePolicyPlatform;
 }
 for(const [os,channel,flag,expected] of [
  ['ios','staging','true','ios'],['ios','staging',undefined,'other'],
  ['ios','production','true','other'],['ios','preview','true','other'],
  ['android','staging','true','android'],['web','staging','true','other'],
  ['ios','staging','false','other']
 ])assert.equal(platformSelector(os,channel,flag),expected);
 const iosStore=new Map();let iosRow={...row,platform:'ios'},iosError=null,iosReads=0;
 const iosMocks={...mocks,'react-native':{Platform:{OS:'ios'},Linking:{}},
  './release-policy-platform':{releasePolicyPlatform:'ios'},
  '../app-build':{APP_BUILD_INFO:{version:'0.9.5',releaseChannel:'staging'}},
  '@react-native-async-storage/async-storage':{getItem:async key=>iosStore.get(key)??null,setItem:async(key,value)=>{iosStore.set(key,value);}},
  './supabase':{supabasePublicEndpoint:'https://test.invalid',supabase:{from:()=>{const q={select:()=>q,eq:(key,value)=>{assert.deepEqual([key,value],['platform','ios']);return q;},abortSignal:()=>q,maybeSingle:async()=>{iosReads++;return {data:iosRow,error:iosError};}};return q;}}},
 };
 let iosGate=load('src/online/app-version-gate.ts',iosMocks);
 assert.equal((await iosGate.fetchAppVersionGate()).updateRequired,true);
 assert.match([...iosStore.keys()][0],/:ios:staging$/);
 await assert.rejects(iosGate.rememberAppPolicy({...row,platform:'android'}),/platform_mismatch/);
 await assert.rejects(iosGate.rememberAppPolicy(row),/platform_mismatch/);
 iosStore.clear();iosRow=null;iosError={code:'42703'};iosGate=load('src/online/app-version-gate.ts',iosMocks);
 let previousReads=iosReads;
 assert.equal((await iosGate.fetchAppVersionGate()).verificationFailed,true);
 assert.equal(iosReads,previousReads+1,'Explicit ios must not fall back to channel-only schema');
 iosError={code:'PGRST116'};iosRow=null;previousReads=iosReads;
 assert.equal((await iosGate.fetchAppVersionGate()).verificationFailed,true,'Duplicate explicit iOS lane fails closed');
 assert.equal(iosReads,previousReads+1,'Duplicate iOS must not fall back to a channel filter');
 assert.equal(iosStore.size,0);
 iosError=null;iosRow=null;previousReads=iosReads;
 assert.equal((await iosGate.fetchAppVersionGate()).verificationFailed,true,'Missing explicit iOS row fails closed');
 assert.equal(iosReads,previousReads+1);
 iosError=null;iosRow={...row,platform:'other'};
 assert.equal((await iosGate.fetchAppVersionGate()).verificationFailed,true);
 assert.equal(iosStore.size,0,'Wrong lane never cached');
 let iosHeaders,receiptPlatform='other',iosBlocks=0;
 const iosTransport=load('src/online/versioned-fetch.ts',{'../app-build':iosMocks['../app-build'],'./release-policy-platform':iosMocks['./release-policy-platform']},{fetch:async(input,init)=>{iosHeaders=init.headers;return new Response(JSON.stringify({error:'app_update_required',policy:{...row,platform:receiptPlatform}}),{status:426});}});
 iosTransport.onReleaseBlocked(()=>iosBlocks++);
 await iosTransport.versionedFetch('https://test.invalid');
 assert.equal(iosHeaders.get('x-app-platform'),'ios');
 assert.equal(iosBlocks,0,'Cross-platform rejection must not enter ios cache');
 receiptPlatform='ios';await iosTransport.versionedFetch('https://test.invalid');
 assert.equal(iosBlocks,1);
 let gate=load('src/online/app-version-gate.ts',mocks);
 assert.equal((await gate.fetchAppVersionGate()).updateRequired,true);
 assert.equal(store.size,1);
 offline=true;gate=load('src/online/app-version-gate.ts',mocks);
 let result=await gate.fetchAppVersionGate();assert.equal(result.updateRequired,true,'restart + failed network cannot bypass remembered minimum');assert.equal(result.verificationFailed,true);
 store.clear();gate=load('src/online/app-version-gate.ts',mocks);result=await gate.fetchAppVersionGate();assert.equal(result.policy,null);assert.equal(result.verificationFailed,true,'fresh install must show retry');
 offline=false;row={...row,minimum_version:'0.1.0'};result=await gate.fetchAppVersionGate();assert.equal(result.updateRequired,false,'verified rollback clears remembered block');
 const before=reads;await Promise.all([gate.fetchAppVersionGate(),gate.fetchAppVersionGate()]);assert.equal(reads,before+1,'overlapping checks share a request');
 await gate.rememberAppPolicy({...row,minimum_version:'1.0.0'});offline=true;assert.equal((await gate.fetchAppVersionGate()).updateRequired,true,'server rejection also persists');
 assert.throws(()=>core.appPolicyFromRow({...row,minimum_version:'bad'}));
 const policy=core.appPolicyFromRow({...row,force_after:new Date(1000).toISOString()});assert.equal(core.evaluateAppPolicy('0.9.5',policy,999).updateRequired,false);assert.equal(core.evaluateAppPolicy('0.9.5',policy,1000).updateRequired,true);assert.equal(core.requiredAppVersion(policy,1000),'1.0.0');
 let sent;const transport=load('src/online/versioned-fetch.ts',{'react-native':mocks['react-native'],'../app-build':mocks['../app-build'],'./release-policy-platform':mocks['./release-policy-platform']},{fetch:async(input,init)=>{sent=init.headers;return new Response(JSON.stringify({error:'app_update_required',policy:row}),{status:426});}});
 let blocks=0;const remove=transport.onReleaseBlocked(()=>blocks++);await transport.versionedFetch('https://test.invalid',{headers:{authorization:'Bearer valid'}});assert.equal(sent.get('x-app-version'),'0.9.5');assert.equal(sent.get('x-app-platform'),'android');assert.equal(sent.get('authorization'),'Bearer valid');assert.equal(blocks,1);remove();
 // HTTP 426 must retain durable command receipts for retry after updating.
 class CommandError extends Error{constructor(message,definitive){super(message);this.definitive=definitive;}}
 const session={user:{id:'account'},access_token:'valid'};
 const services={
  '../core/ultra-luxe-full-set-command':{ULTRA_LUXE_FULL_SET_COMMAND:'ultra_luxe_full_set'},
  './versioned-fetch':{versionedFetch:async()=>new Response(JSON.stringify({error:'app_update_required'}),{status:426})},
  './supabase':{supabase:{auth:{getSession:async()=>({data:{session}})}}},
  '@react-native-async-storage/async-storage':mocks['@react-native-async-storage/async-storage'],
  '../core/online-snapshot-cache':{peekOnlineSnapshot:()=>null},
  '../core/coop-dungeon-browse-cache':{noteCoopEntryMutation:()=>{}},
  // The release-gate harness isolates unrelated dungeon reward parsing.
  '../core/dungeon-reward-display':{parseDungeonCombatMarks:()=>undefined},
  // Real implementation: it is pure and has no imports of its own.
  '../core/stored-json':load('src/core/stored-json.ts',{}),
  '../core/session-pending-store':{SessionPendingStore:class{constructor(storage){this.storage=storage;}read(){return this.storage.read();}write(value){return this.storage.write(value);}}},
 };
 const gameplay=load('src/online/gameplay.ts',{...services,'../core/online-game-repository':{OnlineCommandError:CommandError,OnlineGameRepository:class{constructor(account,transport){this.transport=transport;}}}});
 await assert.rejects(gameplay.createOnlineGameRepository('account').transport.send({}),error=>error.definitive===false);
 const coop=load('src/online/coop-client.ts',{...services,'../core/coop-command-journal':{CoopRequestError:CommandError,CoopCommandJournal:class{}}});
 await assert.rejects(coop.coopClient.entry(),error=>error.definitive===false);
 const releaseCoop=load('src/online/coop-client.ts',{...services,'./supabase':{...services['./supabase'],supabasePublicEndpoint:'https://production.invalid'},'../core/coop-command-journal':{CoopRequestError:CommandError,CoopCommandJournal:class{}}},{__DEV__:false,process:{env:{}}});
 assert.equal(releaseCoop.coopOnlineConfigured,true,'release builds retain the deployed co-op endpoint when EAS variables are absent');
 assert.equal(releaseCoop.coopLiveReadyEnabled,true,'release builds retain deployed Live matchmaking when EAS variables are absent');
 // A delayed older policy read cannot undo a newer backend rejection.
 offline=false;row={...row,minimum_version:'0.1.0'};gate=load('src/online/app-version-gate.ts',mocks);
 await gate.fetchAppVersionGate();
 const previous=mocks['./supabase'].supabase.from;let release;
 mocks['./supabase'].supabase.from=()=>{const query={select:()=>query,eq:()=>query,abortSignal:()=>query,maybeSingle:()=>new Promise(resolve=>{release=resolve;})};return query;};
 const stale=gate.fetchAppVersionGate();await new Promise(setImmediate);
 await gate.rememberAppPolicy({...row,minimum_version:'1.0.0'});release({data:row});assert.equal((await stale).updateRequired,true);mocks['./supabase'].supabase.from=previous;
 const React=require('react'),{act,create}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
 const native={SafeAreaView:'SafeAreaView',View:'View',Text:'Text',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',useWindowDimensions:()=>({width:390,height:844,fontScale:1}),StyleSheet:{create:styles=>styles}};
 const uiMocks={'../i18n/german-ui-layout':load('src/i18n/german-ui-layout.ts',{}),'../storage/audio':{playSound(){}},react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'../theme/theme':{C:{},radii:{},spacing:{},typography:{}},'../theme/ThemeContext':{useGameTheme:()=>({})},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/shared':{sharedText:(_,text)=>text}};
 const button=load('src/components/GameButton.tsx',uiMocks);
 const {UpdateRequiredScreen}=load('src/components/UpdateRequiredScreen.tsx',{...uiMocks,'./GameButton':button});
 let tree,finish,calls=0;const retry=new Promise(resolve=>{finish=resolve;});
 await act(async()=>{tree=create(React.createElement(UpdateRequiredScreen,{verificationError:true,title:'Unable to check for updates',message:'Retry online',currentVersion:'0.9.5',onUpdate:()=>{throw Error('No store button on failed verification');},onRetry:()=>{calls++;return retry;}}));});
 assert.equal(tree.root.findAllByType('Pressable').length,1,'verification retry offers no continue/dismiss');
 await act(async()=>{tree.root.findByType('Pressable').props.onPress();});assert.equal(calls,1);assert.equal(tree.root.findByType('Pressable').props.accessibilityState.busy,true);assert.equal(tree.root.findAllByType('ActivityIndicator').length,1);
 await act(async()=>{finish();await retry;});assert.equal(tree.root.findByType('Pressable').props.disabled,false);await act(async()=>{tree.unmount();});
 console.log('app version gate: persisted enforcement, fresh-install retry, rollback, concurrency, forced date and transport passed');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
