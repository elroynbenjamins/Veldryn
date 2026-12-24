// Behaviour behind the request savings in docs/operations/server-requests.md.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const root=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
function load(name,imports={},globals={}){
 const module={exports:{}},js=ts.transpileModule(read(name),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module,exports:module.exports,console,Date,Math,setTimeout,clearTimeout,setInterval,clearInterval,...globals,
  require:id=>{if(!(id in imports))throw Error('Unexpected import '+id+' in '+name);return imports[id];}});
 return module.exports;
}
/** Manual clock with one-shot timers and an app that can leave the foreground. */
function phone(start=1_000_000){
 let now=start,id=0;const timers=new Map(),listeners=new Set();
 const AppState={currentState:'active',addEventListener:(_,run)=>{listeners.add(run);return {remove:()=>listeners.delete(run)};}};
 const globals={Date:{now:()=>now},Math:{ceil:Math.ceil,max:Math.max,min:Math.min,random:()=>0.5},
  setTimeout:(run,ms)=>{timers.set(++id,{at:now+ms,run});return id;},clearTimeout:key=>timers.delete(key),setInterval:()=>{throw Error('unexpected interval');},clearInterval:()=>{}};
 return {AppState,globals,timers,listeners,now:()=>now,
  state(next){AppState.currentState=next;for(const run of [...listeners])run(next);},
  tick(ms){const end=now+ms;for(;;){const due=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;timers.delete(due[0]);now=Math.max(now,due[1].at);due[1].run();}now=end;}};
}

// 1. Every call to an Edge function names the region next to the database.
{
 const online=path.join(root,'src/online');
 const files=fs.readdirSync(online).filter(name=>/\.tsx?$/.test(name)&&read('src/online/'+name).includes('/functions/v1/'));
 assert.ok(files.length>=12,'the scan still finds the Edge function clients');
 const names=new Set();
 for(const name of files){
  const source=ts.createSourceFile(name,read('src/online/'+name),ts.ScriptTarget.ES2022,true,name.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  let calls=0;
  const visit=node=>{
   if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&['fetch','versionedFetch'].includes(node.expression.text)&&node.arguments.length>1){
    calls++;assert.ok(node.arguments[1].getText(source).includes('...edgeFunctionRegionHeaders'),name+': Edge function request without region header: '+node.arguments[0].getText(source));
   }
   ts.forEachChild(node,visit);
  };
  visit(source);if(calls)names.add(name);
 }
 for(const name of ['scouting-client.ts','guild-token-shop.ts','useRemembrance.ts','gameplay.ts','coop-client.ts'])assert.ok(names.has(name),name+' is covered');
 console.log('PASS region header on every Edge function request:',names.size,'files');
}

// 2. Event boundary: the next start, end or grace end, once per boundary and only in the foreground.
{
 const {nextEventBoundaryMs}=load('src/core/event-schedule-refresh-v2.ts');
 const event={eventId:'E',enabled:true,startsAtMs:100,endsAtMs:200,graceEndsAtMs:300};
 assert.equal(nextEventBoundaryMs(event,50),100);assert.equal(nextEventBoundaryMs(event,100),200);
 assert.equal(nextEventBoundaryMs(event,250),300);assert.equal(nextEventBoundaryMs(event,300),undefined);
 assert.equal(nextEventBoundaryMs({...event,graceEndsAtMs:null},250),undefined);assert.equal(nextEventBoundaryMs(undefined,0),undefined);
 const p=phone(),{runAtWhileForeground}=load('src/online/foreground-tasks.ts',{'react-native':{AppState:p.AppState}},p.globals);
 const live={startsAtMs:p.now()+60_000,endsAtMs:p.now()+3_000_000_000};let runs=0;
 const stop=runAtWhileForeground(isCurrent=>{assert.ok(isCurrent());runs++;},()=>nextEventBoundaryMs(live,p.now()),20_000);
 p.tick(69_000);assert.equal(runs,0,'players are spread out after the boundary');
 p.tick(1_000);assert.equal(runs,1);assert.equal(p.timers.size,1,'the end is scheduled next');
 p.state('background');assert.equal(p.timers.size,0,'no timer while the app is in the background');
 p.tick(1_000_000);assert.equal(runs,1);
 p.state('active');assert.equal(p.timers.size,1);p.state('active');assert.equal(p.timers.size,1,'a repeated active signal adds no second timer');
 p.tick(3_000_000_000);assert.equal(runs,2,'waits longer than one timer allows still end on time');assert.equal(p.timers.size,0);
 stop();assert.equal(p.listeners.size,0);
 console.log('PASS event boundary timer: spread, one run per boundary, paused in background');
}

// 3. Chat names: five minutes, 500 entries, one viewer, never across a clear.
{
 let now=1_000;const {ChatNameCache,CHAT_NAME_TTL_MS}=load('src/core/chat-name-cache.ts');
 const cache=new ChatNameCache(()=>now,CHAT_NAME_TTL_MS,3),list=map=>JSON.stringify([...map]);
 let seen=cache.lookup('me',['a','b']);assert.equal(JSON.stringify(seen.missing),'["a","b"]');
 cache.store('me',seen.revision,new Map([['a','Ann'],['b',null]]));
 seen=cache.lookup('me',['a','b','c']);assert.equal(list(seen.known),'[["a","Ann"],["b",null]]','an account without a name is remembered too');assert.equal(JSON.stringify(seen.missing),'["c"]');
 cache.store('me',seen.revision,new Map([['c','Cat'],['d','Dan']]));
 assert.equal(JSON.stringify(cache.lookup('me',['a']).missing),'["a"]','the oldest entry leaves first');
 now+=CHAT_NAME_TTL_MS-1;assert.equal(cache.lookup('me',['c']).missing.length,0);
 now+=1;assert.equal(cache.lookup('me',['c']).missing.length,1,'names expire after five minutes');
 seen=cache.lookup('me',['x']);cache.clear();cache.store('me',seen.revision,new Map([['x','Old']]));
 assert.equal(cache.lookup('me',['x']).missing.length,1,'an answer from before a block or rename is not kept');
 seen=cache.lookup('me',['x']);cache.store('me',seen.revision,new Map([['x','Xan']]));
 assert.equal(cache.lookup('other',['x']).missing.length,1,'another account never sees it');
 assert.equal(cache.lookup('me',['x']).missing.length,1,'and returning to the first account starts empty');
 seen=cache.lookup('',['x']);cache.store('',seen.revision,new Map([['x','Xan']]));assert.equal(cache.lookup('',['x']).missing.length,1,'nothing is kept without a signed-in account');
 now=5;seen=cache.lookup('me',['x']);cache.store('me',seen.revision,new Map([['x','Xan']]));now=1;assert.equal(cache.lookup('me',['x']).missing.length,1,'a clock that moved back does not extend an entry');
 console.log('PASS chat name cache: expiry, size, viewer and clear');
}

// 4. Badges: slow poll, so every way to buy or earn one asks for a read.
{
 const signal=load('src/online/badge-refresh-signal.ts'),seen=[];
 const stop=signal.subscribePlayerBadgeRefresh((id,age)=>seen.push([id,age]));
 signal.requestPlayerBadgeRefresh('me');signal.requestPlayerBadgeRefresh('me',60_000);signal.requestPlayerBadgeRefresh(undefined);stop();signal.requestPlayerBadgeRefresh('me');
 assert.deepEqual(seen,[['me',0],['me',60_000]]);
 const provider=read('src/online/PlayerBadgeProvider.tsx'),game=read('src/online/useOnlineGame.ts'),app=read('App.tsx');
 assert.match(provider,/BADGE_POLL_MS=5\*60_000/);assert.match(provider,/if\(changedId!==accountId\)return;/);
 const commerce=game.slice(game.indexOf('const refreshCommerce='),game.indexOf('useEffect(',game.indexOf('const refreshCommerce=')));
 assert.ok(commerce.includes('requestPlayerBadgeRefresh(expectedAccountId)')&&commerce.indexOf('requestPlayerBadgeRefresh(')<commerce.indexOf('repo.refresh()'),'badges refresh even if the game read fails');
 const google=read('src/components/GooglePlayCommercePanel.tsx');
 for(const step of ['await apply(result,owner);','await apply(restored,owner);','await apply(retried,owner);','await refreshGameplay(owner);'])assert.ok(google.includes(step),'Google purchase, restore and retry end in the commerce refresh: '+step);
 assert.ok(app.includes('onRefreshCommerce={serverGameplayEnabled?online.refreshCommerce:undefined}'));
 assert.ok(app.includes('void online.refreshCommerce(appleDelivery.accountId)'),'an Apple delivery ends in the same refresh');
 assert.ok(app.includes('await redeemCode(code);requestPlayerBadgeRefresh(auth.session?.user.id);'));
 assert.ok(app.includes("if(tab==='Profile'||tab==='ProfileCustomize')requestPlayerBadgeRefresh(auth.session?.user.id,60_000)"));
 console.log('PASS badge refresh after Google and Apple purchases, codes and on the profile');
}

// 5. Party: the active character is read once, then reused by scheduled polls only.
async function party(){
 let profiles=0,rpcs=0;
 const supabase={auth:{getSession:async()=>({data:{session:{user:{id:'me'}}},error:null})},
  from:table=>{assert.equal(table,'player_profiles');profiles++;return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{active_character_id:'hero'},error:null})})})};},
  rpc:async()=>{rpcs++;return {data:{party:null,contracts:[],serverTime:'now'},error:null};}};
 const {partySocialProjection}=load('src/online/party-social.ts',{'./supabase':{supabase},'../core/party-social':{},'./chat-history':{},'./social':{}});
 const first=await partySocialProjection('me');assert.equal(first.identity.characterId,'hero');assert.equal(profiles,1);
 const next=await partySocialProjection('me','hero');assert.deepEqual({...next.identity},{accountId:'me',characterId:'hero'});assert.equal(profiles,1);assert.equal(rpcs,2);
 await assert.rejects(partySocialProjection('other','hero'),/Account session changed/);
 const provider=read('src/online/PartySocialProvider.tsx');
 assert.ok(provider.includes('const reuse=!force&&!request.refreshAgain&&knownCharacter.current?.accountId===accountId'),'actions, foreground returns and character switches read again');
 assert.ok(/previous\?\.accountId===accountId&&previous\.characterId!==characterId\)\{\s*void refreshPartySocial\(\);/.test(read('App.tsx')),'a character switch forces that read');
 console.log('PASS party poll reuses the known character');
}

// 6. Cold start and screens: no unused or repeated reads.
{
 const app=read('App.tsx');
 assert.doesNotMatch(app,/approvedChoiceRepository|probeAvailability/);
 const sync=app.slice(app.indexOf('const syncLiveEventRuntime='),app.indexOf("useEffect(()=>{if(tab!=='Events')return;setEventStartPopup(null)"));
 assert.ok(sync.includes('fresh?loaded?.state.account.liveEvent:await fetchActiveEventRuntime()'),'a fresh game load answers the first event check');
 assert.ok(sync.includes('},5*60_000);')&&sync.includes('runAtWhileForeground(isCurrent=>void syncLiveEventRuntime(isCurrent,true)'));
 const preview=read('src/screens/FeaturePreviewScreen.tsx');
 for(const name of ['Boss','Party'])assert.ok(preview.includes(`setInterval(()=>{if(AppState.currentState==='active')set${name}Retry(v=>v+1);},60000)`),name+' poll stops in the background');
 console.log('PASS cold start and background reads');
}
// 7. Guild badges from the combined snapshot: a failed part stays unknown, never zero.
{
 const source=read('src/online/useSocialNotificationCounts.ts'),start=source.indexOf('function snapshotGuildCounts('),end=source.indexOf('export function useSocialNotificationCounts(');
 assert.ok(start>0&&end>start);
 const module={exports:{}};vm.runInNewContext(ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+';module.exports=snapshotGuildCounts;',{module});
 const plain=value=>value&&{...value,mine:value.mine&&{...value.mine}},guild={accountId:'me',guildId:'g',role:'leader',projectRewards:2,applications:1};
 assert.deepEqual(plain(module.exports(guild,'me')),{mine:{guild_id:'g'},guildProjectRewards:2,guildApplicationsCount:1});
 assert.deepEqual(plain(module.exports({...guild,guildId:null,role:null,projectRewards:0,applications:0},'me')),{mine:null,guildProjectRewards:0,guildApplicationsCount:0});
 assert.deepEqual(plain(module.exports({...guild,projectRewards:null,applications:null},'me')),{mine:{guild_id:'g'},guildProjectRewards:undefined,guildApplicationsCount:undefined});
 assert.equal(module.exports(null,'me').mine,undefined);assert.equal(module.exports(guild,'other'),null,'an answer for another account is dropped');
 console.log('PASS guild badges from the combined snapshot');
}
party().catch(error=>{console.error(error);process.exitCode=1;});
