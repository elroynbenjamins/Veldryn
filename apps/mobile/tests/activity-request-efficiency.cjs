const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../src/online',name),'utf8');
const party=read('PartySocialProvider.tsx'),game=read('useOnlineGame.ts'),events=read('party-social.ts');
assert.match(party,/if\(!accountId\|\|!supabase\)return/);
assert.match(party,/await refresh\(force\)/);
assert.match(party,/timer=setTimeout\(\(\)=>void poll\(\),partyRef.current\?PARTY_REFRESH_MS:IDLE_SOCIAL_REFRESH_MS\)/);
assert.match(party,/PARTY_REFRESH_MS=30_000,IDLE_SOCIAL_REFRESH_MS=120_000/);
assert.match(party,/if\(next!=='active'\)\{cycle\+\+;clearTimer\(\);lastSuccess.current=null;\}/);
assert.match(party,/if\(changed\)rearmPoll.current\?\.\(\)/);
assert.match(party,/current===generation.current&&activeAccount.current===accountId/);
assert.match(party,/if\(force\)inFlight.current.refreshAgain=true/);
const schedule=game.slice(game.indexOf('// Poll the lightweight public event window'),game.indexOf(' const execute='));
assert.ok(schedule.includes("refreshInFlight.current?.repo===repo"));
assert.ok(schedule.includes('if(age>=0&&age<30_000)return'));
assert.ok(schedule.includes("if(next==='active')start();else stop();"));
assert.ok(!schedule.includes('  void poll();'),'no duplicate event read on startup');
assert.ok(schedule.includes('120_000'));
assert.ok(game.includes('if(returned)void refresh()'),'authoritative foreground refresh retained');
const event=events.slice(events.indexOf('export async function activePartyEvent'));
assert.ok(event.indexOf('if(!instance)return null')<event.indexOf('await partySocialSnapshot()'));
console.log('PASS activity request efficiency: foreground polling, party cadence, event fetch ordering, authoritative refresh and forced actions');

const hall=fs.readFileSync(path.join(__dirname,'../src/components/OnlineGuildHallPanel.tsx'),'utf8');
assert.ok(hall.includes("const needsSupplies=section==='Overview'||section==='Construction'||section==='Bank'"));
assert.ok(hall.includes('if(previewMode||!needsSupplies)return Promise.resolve(false)'));
assert.ok(hall.includes('if(shopFlight.current)return shopFlight.current'));
assert.ok(hall.includes('if(needsSupplies&&!previewMode)void refreshShop()'));
assert.ok(hall.includes('onRefresh();if(needsSupplies)void refreshShop()'));
assert.ok(hall.includes("section==='Shop'?(previewMode?shopFallback():<OnlineGuildTokenShopPanel"));

const guildChat=fs.readFileSync(path.join(__dirname,'../src/components/GuildChat.tsx'),'utf8');
assert.ok(guildChat.includes('const wantsMention=chatMentionQueryAtEnd(body)!==null'));
assert.ok(guildChat.includes('if(!guildId||!accountId||!active||!wantsMention)return'));
assert.ok(guildChat.includes('Date.now()-cached.loadedAt<60_000'));
assert.ok(guildChat.includes('currentScope.current===scope&&mentionFlight.current===request'));
assert.ok(guildChat.includes('mentionRoster?.scope===scope?mentionRoster.names:[]'));
assert.ok(!guildChat.includes('setInterval(loadRoster'));

const dungeon=fs.readFileSync(path.join(__dirname,'../src/screens/CoopExpeditionScreen.tsx'),'utf8');
assert.ok(dungeon.includes('const browseVisible=!showLive&&!showLoadouts&&!selected&&!selectedEvent&&!run&&!eventRun&&!showShop'));
assert.ok(dungeon.includes('const showRecruitment=foreground&&browseVisible'));
assert.ok(dungeon.includes('if(!showRecruitment)return'));
assert.ok(dungeon.includes('if(!foreground||!browseVisible||entrySource.kind'));
assert.ok(dungeon.includes('if(!weeklyQuest||!foreground||!browseVisible'));
assert.ok(dungeon.includes("const liveChatVisible=run?.mode==='live'&&run.phase!=='completed'&&run.phase!=='failed'&&!eventRun"));
assert.ok(dungeon.includes('if(!foreground||!id||!liveChatVisible'));
assert.ok(dungeon.includes("enabled:foreground&&entrySource.kind==='real'"),'run watchdog remains authoritative');
assert.ok(dungeon.includes('const items=await coopClient.rewards(terminalRunId)'), 'terminal rewards retained');
assert.ok(dungeon.includes('weeklyQuestRequest.current===request'),'obsolete quest reads cannot publish');

const chatOverlay=fs.readFileSync(path.join(__dirname,'../src/components/ChatOverlay.tsx'),'utf8');
assert.ok(chatOverlay.includes('if(!visible||!chatEnabled||partyOnly)return'),'party-only or disabled chat must not request guild membership');
assert.ok(chatOverlay.includes('if(active&&mounted.current)'),'retired guild membership reads cannot publish');

const inventoryCraft=fs.readFileSync(path.join(__dirname,'../src/components/InventoryCraftingPanel.tsx'),'utf8');
assert.ok(inventoryCraft.includes('const candidates=useMemo(()=>RECIPES.filter'));
assert.ok(inventoryCraft.includes('craftableOnly?candidates.map(recipe=>({recipe,status:recipeAvailability'));
assert.ok(inventoryCraft.includes('candidates.slice(0,limit).map(recipe=>({recipe,status:recipeAvailability'));
assert.ok(inventoryCraft.includes('const count=craftable?.length??candidates.length'));
const recipeBrowser=fs.readFileSync(path.join(__dirname,'../src/components/CraftingRecipeBrowser.tsx'),'utf8');
assert.ok(recipeBrowser.includes("state.character?.classId+':'+Number(winterHearthVisible)"),'event visibility is part of cache identity');
assert.ok(recipeBrowser.includes('},[skillId,state.character?.classId,winterHearthVisible])'));
assert.ok(recipeBrowser.includes('for(const group of matching)'));

const notifications=read('useSocialNotificationCounts.ts'),social=read('social.ts');
assert.ok(notifications.includes("const stillCurrent=()=>inFlight.current===request&&activeAccount.current===accountId&&(AppState.currentState==='active'||AppState.currentState===null);"));
assert.ok(notifications.includes('await socialNotificationSnapshot(stillCurrent)'));
assert.ok(!notifications.includes('incomingFriendRequestCount()'));
assert.ok(!notifications.includes('socialInvitations()'));
assert.ok(!notifications.includes('socialChatAttention()'));
async function notificationBatchRegression(){
 const ts=require('typescript'),vm=require('node:vm');
 const start=social.indexOf('const badgeCount='),end=social.indexOf('export async function markSocialChatRead(',start);
 assert.ok(start>=0&&end>start);
 const module={exports:{}};
 const invites={guild:[],party:[]},chat={guild:{unread:2},party:{unread:0}};
 // v2 answers with the guild badges as well; v1 stays the fallback until every server has v2.
 let result={data:{incoming:3,invites,chat}},v2={error:{code:'PGRST202'}},newest=0,batch=0,legacy=0,current=true,clock=1_000_000;
 vm.runInNewContext(ts.transpileModule(social.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  module,exports:module.exports,Date:{now:()=>clock},
  requireClient:()=>({rpc:async name=>{if(name==='social_notification_snapshot_v2'){newest++;return v2;}assert.equal(name,'social_notification_snapshot_v1');batch++;return result;}}),
  incomingFriendRequestCount:async()=>{legacy++;return 4;},
  socialInvitations:async()=>{legacy++;return invites;},
  socialChatAttention:async()=>{legacy++;return chat;},
 });
 const readBatch=()=>module.exports.socialNotificationSnapshot(()=>current);
 const first=await readBatch();assert.equal(first.partyEvent,null,'a server without the event flag is told apart');assert.equal(first.incoming,3);assert.equal(first.invites,invites);assert.equal(first.chat,chat);
 assert.equal(batch,1);assert.equal(legacy,0);assert.equal(newest,1);assert.equal('guild' in first,false,'without v2 the caller reads the guild badges separately');
 result={data:{incoming:null,invites,chat:null}};
 const partial=await readBatch();assert.equal(partial.incoming,undefined);assert.equal(partial.chat,null);assert.equal(partial.invites,invites);
 result={data:{incoming:3,invites,chat,partyEvent:{released:true,attention:true}}};{const open=await readBatch();assert.equal(open.partyEvent,true,'the event flag rides on the same request');assert.equal(open.partyEventReleased,true,'and says the feature is open');}
 result={data:{incoming:3,invites,chat,partyEvent:{released:false,attention:false}}};assert.equal((await readBatch()).partyEvent,false);
 result={data:{incoming:3,invites,chat,partyEvent:null}};assert.equal((await readBatch()).partyEvent,undefined,'a failed event read keeps the last answer');
 result={error:{code:'PGRST202'}};assert.equal((await readBatch()).incoming,4);assert.equal(legacy,3);
 result={error:{code:'57014'}};assert.equal((await readBatch()).incoming,undefined);assert.equal(legacy,3,'no fan-out on timeout');
 assert.equal(newest,1,'a server without v2 is not asked again on every poll');
 clock+=30*60_000;
 const guild={accountId:'me',guildId:'g',role:'leader',projectRewards:2,applications:1};
 v2={data:{incoming:1,invites,chat,guild}};const batchBefore=batch,whole=await readBatch();
 assert.deepEqual({...whole.guild},guild);assert.equal(whole.incoming,1);assert.equal(batch,batchBefore,'v2 replaces the other badge reads');
 v2={data:{incoming:1,invites,chat,guild:{...guild,projectRewards:null}}};assert.equal((await readBatch()).guild.projectRewards,null,'a failed part stays unknown');
 v2={data:{incoming:1,invites,chat,guild:null}};assert.equal((await readBatch()).guild,null,'failed membership is unknown, not "no guild"');
 v2={error:{code:'57014'}};const failed=await readBatch();assert.equal(failed.guild,null);assert.equal(batch,batchBefore,'no fan-out on a v2 timeout');
 current=false;const before=batch;assert.equal((await readBatch()).incoming,undefined);assert.equal(batch,before,'retired account does not start another read');
 console.log('PASS notification batch: one RPC, partial failure, missing endpoint fallback, no timeout fan-out, account fence');
}
notificationBatchRegression().catch(error=>{console.error(error);process.exitCode=1;});

const pollStart=notifications.indexOf('export function socialNotificationPollDelay('),pollEnd=notifications.indexOf('export function useSocialNotificationCounts(',pollStart);
assert.ok(pollStart>=0&&pollEnd>pollStart);
const pollModule={exports:{}};
require('node:vm').runInNewContext(require('typescript').transpileModule(notifications.slice(pollStart,pollEnd),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS,target:require('typescript').ScriptTarget.ES2022}}).outputText,{module:pollModule,exports:pollModule.exports});
const delay=pollModule.exports.socialNotificationPollDelay;
// Everyone polls once a minute since the 30 s rhythm of grouped players was dropped on purpose
// (about 25,000 requests a day); the separate solo rhythm had the same value and is gone.
assert.equal(delay(0,0),60000);
assert.equal(delay(0,1),65000);
assert.equal(delay(1,0),120000);
assert.equal(delay(2,1),120000);
assert.equal(delay(99,1),120000);
assert.ok(notifications.includes('else if(resumed)void poll(true)'),'Foreground refresh is immediate');
assert.ok(notifications.includes('claimableOnlineGuildProjectRewardCount(mine,forceGuildRead)'),'Manual refresh bypasses reward cache');
assert.ok(notifications.includes('if(force)inFlight.current.refreshAgain=true'),'Explicit actions retain trailing refresh');
console.log('PASS adaptive notifications: healthy cadence, jitter, bounded failure backoff, manual refresh');

assert.ok(notifications.includes('pendingGuildApplicationCount(mine.guild_id)'));
assert.ok(!notifications.includes('guildApplications(mine.guild_id)'));
const applicationStart=social.indexOf('export async function pendingGuildApplicationCount('),applicationEnd=social.indexOf('export async function guildApplications(',applicationStart);
assert.ok(applicationStart>=0&&applicationEnd>applicationStart);
const applicationModule={exports:{}};
let applicationCount=2,applicationError=null;
const applicationFilters=[];
const applicationQuery={select:(column,options)=>{assert.equal(column,'id');assert.equal(options.count,'exact');assert.equal(options.head,true);return applicationQuery;},eq:(key,value)=>{applicationFilters.push([key,value]);return applicationQuery;},then:resolve=>resolve({count:applicationCount,error:applicationError})};
require('node:vm').runInNewContext(require('typescript').transpileModule(social.slice(applicationStart,applicationEnd),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS,target:require('typescript').ScriptTarget.ES2022}}).outputText,{module:applicationModule,exports:applicationModule.exports,requireClient:()=>({from:name=>{assert.equal(name,'guild_applications');return applicationQuery;}})});
async function applicationCountRegression(){
 const count=applicationModule.exports.pendingGuildApplicationCount;
 assert.equal(await count('guild-one'),2);
 assert.deepEqual(applicationFilters,[['guild_id','guild-one'],['status','pending']]);
 applicationCount=0;assert.equal(await count('guild-one'),0);
 applicationCount=null;await assert.rejects(count('guild-one'),/Invalid guild application count/);
 applicationError={code:'57014'};await assert.rejects(count('guild-one'),e=>e.code==='57014');
 console.log('PASS guild application badge count-only query, zero and failure semantics');
}
applicationCountRegression().catch(error=>{console.error(error);process.exitCode=1;});
