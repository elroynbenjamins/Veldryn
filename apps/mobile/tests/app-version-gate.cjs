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
 assert.match(appSource,/const shellStaticAttention=useMemo\(\(\)=>\{\s*if\(!shellAttentionReady\|\|!state\?\.character\)return null;/);
 assert.match(appSource,/\},\[state,shellAttentionReady\]\);\s*const shellAttention=/,'Static unlock and storage selectors depend on a state change, not the clock');
 assert.match(appSource,/\},\[state,now,questNow,shellStaticAttention\]\);\s*const renderApp=/,'Quest, supply and forge clocks must continue to invalidate shell attention');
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
  './release-policy-platform':{releasePolicyPlatform:'android',selectReleasePolicyPlatform:(os)=>os==='android'?'android':'other'},
  './supabase':{supabasePublicEndpoint:'https://test.invalid',supabase:{from:()=>{const query={select:()=>query,eq:()=>query,abortSignal:()=>query,maybeSingle:async()=>{reads++;if(offline)throw new Error('offline');return {data:row};}};return query;}}},
  '../app-build':{APP_BUILD_INFO:{version:'0.9.5',releaseChannel:'production'}},
  '../core/app-release-policy':core,
 };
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
 let sent;const transport=load('src/online/versioned-fetch.ts',{'react-native':mocks['react-native'],'../app-build':mocks['../app-build'],'./release-policy-platform':mocks['./release-policy-platform'],'../core/network-request-metrics':{networkRequestMetricsEnabled:()=>false}},{fetch:async(input,init)=>{sent=init.headers;return new Response(JSON.stringify({error:'app_update_required',policy:row}),{status:426});}});
 let blocks=0;const remove=transport.onReleaseBlocked(()=>blocks++);await transport.versionedFetch('https://test.invalid',{headers:{authorization:'Bearer valid'}});assert.equal(sent.get('x-app-version'),'0.9.5');assert.equal(sent.get('x-app-platform'),'android');assert.equal(sent.get('authorization'),'Bearer valid');assert.equal(blocks,1);remove();
 // The request header follows the shared policy lane: production iOS stays on the legacy lane until the opt-in is set.
 for(const [lane,policyPlatform,expected] of [['other','other',1],['ios','ios',1],['ios','other',0],['ios',undefined,0]]){
  let laneSent,laneBlocks=0;const laneTransport=load('src/online/versioned-fetch.ts',{'react-native':{Platform:{OS:'ios'},Linking:{}},'../app-build':mocks['../app-build'],'./release-policy-platform':{releasePolicyPlatform:lane},'../core/network-request-metrics':{networkRequestMetricsEnabled:()=>false}},{fetch:async(input,init)=>{laneSent=init.headers;return new Response(JSON.stringify({error:'app_update_required',policy:{...row,platform:policyPlatform}}),{status:426});}});
  const laneRemove=laneTransport.onReleaseBlocked(()=>laneBlocks++);await laneTransport.versionedFetch('https://test.invalid',{});assert.equal(laneSent.get('x-app-platform'),lane,'x-app-platform follows the selected policy lane');assert.equal(laneBlocks,expected,'explicit iOS lane ignores non-iOS rejection rows');laneRemove();
 }
 // Native store routing uses the owner-confirmed App Store Connect ID.
 async function storeLinks(os,failCount=0){
  const urls=[];
  const storeGate=load('src/online/app-version-gate.ts',{...mocks,'react-native':{Platform:{OS:os},Linking:{openURL:async url=>{urls.push(url);if(urls.length<=failCount)throw Error('unavailable');}}}});
  await storeGate.openStoreListing();
  return urls;
 }
 assert.deepEqual(await storeLinks('ios'),['itms-apps://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('ios',1),['itms-apps://apps.apple.com/app/id6841435363','https://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('ios',2),['itms-apps://apps.apple.com/app/id6841435363','https://apps.apple.com/app/id6841435363']);
 assert.deepEqual(await storeLinks('android'),['market://details?id=com.elroybenjamins.veldryn']);
 assert.deepEqual(await storeLinks('android',1),['market://details?id=com.elroybenjamins.veldryn','https://play.google.com/store/apps/details?id=com.elroybenjamins.veldryn']);
 assert.deepEqual(await storeLinks('web'),[]);
 // HTTP 426 must retain durable command receipts for retry after updating.
 class CommandError extends Error{constructor(message,definitive){super(message);this.definitive=definitive;}}
 const session={user:{id:'account'},access_token:'valid'};
 const services={
  '../core/live-modes':{rememberLiveModes(){}},
  '../core/ultra-luxe-full-set-command':{ULTRA_LUXE_FULL_SET_COMMAND:'ultra_luxe_full_set',isLuxeCommand:type=>type==='ultra_luxe_full_set'},
  './versioned-fetch':{versionedFetch:async()=>new Response(JSON.stringify({error:'app_update_required'}),{status:426})},
  './supabase':{supabase:{auth:{getSession:async()=>({data:{session}})}}},
  '@react-native-async-storage/async-storage':mocks['@react-native-async-storage/async-storage'],
  './coop-error-message':load('src/online/coop-error-message.ts',{}),
  '../core/online-snapshot-cache':{peekOnlineSnapshot:()=>null},
  '../core/coop-dungeon-browse-cache':{noteCoopEntryMutation:()=>{}},
  // The release-gate harness isolates unrelated dungeon reward parsing.
  '../core/dungeon-reward-display':{parseDungeonCombatMarks:()=>undefined},
  '../core/compact-gameplay-wire-v1':{COMPACT_WIRE_MODE_V1:'compact-v1',COMPACT_WIRE_HEADER_V1:'x-compact-wire',COMPACT_WIRE_TOKEN_HEADER_V1:'x-compact-token',decodeWireSnapshotV1:()=>null},
  // Real implementation: it is pure and has no imports of its own.
  '../core/stored-json':load('src/core/stored-json.ts',{}),
  // Use the real pure Party formation transport; the release gate must test the actual co-op client import graph.
  '../core/party-formation-transport-v1':load('src/core/party-formation-transport-v1.ts',{}),
  '../core/session-pending-store':{SessionPendingStore:class{constructor(storage){this.storage=storage;}read(){return this.storage.read();}write(value){return this.storage.write(value);}}},
 };
 const gameplay=load('src/online/gameplay.ts',{...services,'../core/online-game-repository':{OnlineCommandError:CommandError,OnlineGameRepository:class{constructor(account,transport){this.transport=transport;}}}});
 await assert.rejects(gameplay.createOnlineGameRepository('account').transport.send({}),error=>error.definitive===false);
 // Worker CPU exhaustion must preserve the original receipt and throttle repeated writes.
 let resourceNow=100000,resourceCalls=0;
 const sentBodies=[];
 const resourceClient=load('src/online/gameplay.ts',{...services,
  './versioned-fetch':{versionedFetch:async(_url,init)=>{
   resourceCalls++;sentBodies.push(init.body);
   if(resourceCalls===1)return new Response('worker terminated',{status:546});
   return new Response(JSON.stringify({accountId:'account',version:8,serverNow:resourceNow}),{status:200});
  }},
  '../core/ultra-luxe-full-set-command':{isLuxeCommand:()=>false},
  '../core/online-game-repository':{OnlineCommandError:CommandError,OnlineGameRepository:class{constructor(account,transport){this.transport=transport;}}},
 },{Date:{now:()=>resourceNow}});
 const resourceTransport=resourceClient.createOnlineGameRepository('account').transport;
 const pendingCommand={requestId:'same-receipt',expectedVersion:7,command:{type:'claim'}};
 await assert.rejects(resourceTransport.send(pendingCommand),error=>error.definitive===false&&error.message==='Server temporarily unavailable. Retry the pending action.');
 await assert.rejects(resourceTransport.send(pendingCommand),error=>error.definitive===false);
 assert.equal(resourceCalls,1,'immediate retry must not call a resource-limited worker');
 resourceNow+=15000;
 await resourceTransport.send(pendingCommand);
 assert.equal(resourceCalls,2);
 assert.equal(sentBodies[0],sentBodies[1],'retry must preserve the exact request ID, revision and command');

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
 const discordUrls=[];
 const native={Linking:{openURL:async url=>{discordUrls.push(url);}},ScrollView:'ScrollView',SafeAreaView:'SafeAreaView',View:'View',Text:'Text',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',useWindowDimensions:()=>({width:390,height:844,fontScale:1}),StyleSheet:{create:styles=>styles}};
 const uiMocks={'../i18n/german-ui-layout':load('src/i18n/german-ui-layout.ts',{}),'../storage/audio':{playSound(){}},react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'../theme/theme':{C:{},radii:{},spacing:{},typography:{}},'../theme/ThemeContext':{useGameTheme:()=>({})},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/shared':{sharedText:(_,text)=>text}};
 const button=load('src/components/GameButton.tsx',uiMocks);
 const {UpdateRequiredScreen}=load('src/components/UpdateRequiredScreen.tsx',{...uiMocks,'./GameButton':button,'./DiscordButton':{DiscordButton:({label,onPress})=>React.createElement('Pressable',{accessibilityRole:'link',accessibilityLabel:label,onPress})}});
 let tree,finish,calls=0;const retry=new Promise(resolve=>{finish=resolve;});
 await act(async()=>{tree=create(React.createElement(UpdateRequiredScreen,{verificationError:true,title:'Unable to check for updates',message:'Retry online',currentVersion:'0.9.5',onUpdate:()=>{throw Error('No store button on failed verification');},onRetry:()=>{calls++;return retry;}}));});
 assert.equal(tree.root.findAllByType('Pressable').length,1,'verification retry offers no continue/dismiss');
 await act(async()=>{tree.root.findByType('Pressable').props.onPress();});assert.equal(calls,1);assert.equal(tree.root.findByType('Pressable').props.accessibilityState.busy,true);assert.equal(tree.root.findAllByType('ActivityIndicator').length,1);
 await act(async()=>{finish();await retry;});assert.equal(tree.root.findByType('Pressable').props.disabled,false);await act(async()=>{tree.unmount();});
 let updateCalls=0,policyRetries=0;
 await act(async()=>{tree=create(React.createElement(UpdateRequiredScreen,{title:'Update required',message:'Update to continue',currentVersion:'0.9.5',minimumVersion:'1.0.0',onUpdate:()=>{updateCalls++},onRetry:async()=>{policyRetries++}}));});
 const action=label=>tree.root.findAllByType('Pressable').find(node=>node.props.accessibilityLabel===label);
 assert.equal(tree.root.findAllByType('Pressable').length,3,'required update offers store, retry and Discord only');
 assert.ok(tree.root.findAllByType('Text').some(node=>node.props.children==='Update not showing yet?'));
 await act(async()=>{action('Update VELDRYN').props.onPress();action('Retry').props.onPress();action('Join Discord').props.onPress();});
 assert.equal(updateCalls,1);assert.equal(policyRetries,1);assert.deepEqual(discordUrls,['https://discord.gg/cnUDHhQ7Qb']);
 await act(async()=>{tree.unmount();});
 await act(async()=>{tree=create(React.createElement(UpdateRequiredScreen,{maintenance:true,title:'Maintenance',message:'Try later',currentVersion:'0.9.5',onUpdate:()=>{throw Error('No update during maintenance')}}));});
 assert.equal(tree.root.findAllByType('Pressable').length,0,'maintenance does not show update actions');
 await act(async()=>{tree.unmount();});
 assert.match(appSource,/minimumVersion=\{requiredAppVersion\(versionGate\.policy\)\} onUpdate=\{openStoreListing\} onRetry=/);
 console.log('app version gate: persisted enforcement, fresh-install retry, rollback, concurrency, forced date and transport passed');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
