import {assert} from './test-assert';
import {createCharacter,newGame} from '../src/core/game';
import {DUNGEON_UNLOCK_LEVEL,EARLY_FEATURE_DESTINATION_ORDER,EARLY_FEATURE_UNLOCKS,earlyFeatureLockReason,earlyFeatureUnlocked,earlyFeatureUnlockProgress,GUILD_UNLOCK_LEVEL,lockedRankingGroups,PARTY_UNLOCK_LEVEL,playerFacingGameplayError,RANKINGS_UNLOCK_LEVEL} from '../src/core/feature-unlocks';
import {RANKING_BOARDS,visibleRankingGroups} from '../src/core/rankings';
import {homeSessionSummary} from '../src/core/dashboard';
import {executeGameCommand} from '../src/core/game-commands';
import {eventDailyGift} from '../src/core/live-events';
import {guildJoinResult} from '../src/core/guild-access';
import {normalizeSave} from '../src/core/save-normalization';

function claimQuest(state:any,id:string,progress:number){return {...state,quests:state.quests.map((q:any)=>q.questId===id?{...q,status:'claimed',progress}:q)}}
function expectLocked(state:any,command:any,message:string){let actual='';try{executeGameCommand(state,command,1)}catch(error){actual=error instanceof Error?error.message:''}assert.equal(actual,message);}

assert.deepEqual([...EARLY_FEATURE_DESTINATION_ORDER],['DailySupplies','Events','AccountBonuses','Friends','Companions','Recruitment','MasteryHall','Guild','Rankings']);
let state=createCharacter(newGame(0),'IRONWARDEN','Onboarding Audit');
assert.ok(earlyFeatureLockReason(state,'Recruitment').length>0,'Recruitment should retain the original social quest unlock');
assert.equal(earlyFeatureLockReason(state,'Events'),'','festival calendar and gameplay should be accessible immediately');
assert.equal(earlyFeatureUnlocked(state,'events'),true,'Live events should be available from level 1 without an introductory quest');
assert.equal(earlyFeatureUnlockProgress(state,'events').unlocked,true,'Event unlock progress should be consistent with level-one access');
assert.equal(earlyFeatureUnlockProgress(state,'events').status,'claimed','Event unlock progress should not show a locked quest');
for(const id of Object.keys(EARLY_FEATURE_UNLOCKS) as Array<keyof typeof EARLY_FEATURE_UNLOCKS>){if(id!=='events')assert.equal(earlyFeatureUnlocked(state,id),false,id+' should begin locked');}
const fresh=homeSessionSummary(state,1);
assert.equal(fresh.dailyReady,false);
assert.equal(fresh.eventRewards,0);
assert.equal(fresh.weeklyTotal,0);
assert.equal(fresh.weeklyRewards,0);
assert.equal(fresh.companionAttention,0);
expectLocked(state,{type:'daily_supplies_claim',args:{characterId:state.character!.id}},'daily_supplies_locked');
expectLocked(state,{type:'goals_set',args:{goals:[]}},'goals_retired');
expectLocked(state,{type:'idle_rules_set',args:{rules:[]}},'contract_board_locked');
expectLocked(state,{type:'seasonal',args:{period:'weekly',id:'anything'}},'This contract has expired.');
assert.equal(playerFacingGameplayError('contract_board_locked'),'Complete Into Ironwood and claim its quest reward to unlock the Contract Board.');
const eventNow=Date.parse('2026-10-18T12:00:00.000Z'),eventId='EVT_ANNUAL_010_2026';
const levelOne=createCharacter(newGame(eventNow),'WAYFINDER','First Festival');
const liveLevelOne={...levelOne,account:{...levelOne.account,liveEvent:{enabled:true,eventId,startsAtMs:eventNow-86_400_000,endsAtMs:eventNow+86_400_000,graceEndsAtMs:eventNow+2*86_400_000}}};
const giftBefore=eventDailyGift(liveLevelOne,eventNow);
assert.ok(giftBefore&&!giftBefore.claimed,'A level-one character should be eligible for an active event gift before claiming QST_002');
const levelOneClaim=executeGameCommand(liveLevelOne,{type:'event_daily'},eventNow).state;
assert.equal(eventDailyGift(levelOneClaim,eventNow)?.claimed,true,'Level-one gift claims should be accepted and persisted');
assert.equal(levelOneClaim.account.eventProgressById?.[eventId],giftBefore!.gift.rewardCurrency,'Level-one claims should award the exact event currency amount');
const earnedMilestoneState={...levelOneClaim,account:{...levelOneClaim.account,eventProgressById:{...(levelOneClaim.account.eventProgressById??{}),[eventId]:50_000}}};
const milestoneClaim=executeGameCommand(earnedMilestoneState,{type:'event_reward',args:{id:'emote_lantern_watch'}},eventNow+1).state;
assert.ok(milestoneClaim.account.unlockedEmoteIds?.includes('emote_lantern_watch'),'Level-one players should be able to unlock earned festival cosmetics');
let duplicateGiftError='';try{executeGameCommand(levelOneClaim,{type:'event_daily'},eventNow);}catch(error){duplicateGiftError=error instanceof Error?error.message:'';}
assert.equal(duplicateGiftError,"Today's festival gift was already claimed.",'Daily gift must still be protected against duplicate claims');
assert.equal(playerFacingGameplayError('events_locked'),'Events are temporarily unavailable. Please try again.');
assert.equal(playerFacingGameplayError('pending_action'),'Your previous action is still waiting to be confirmed. Retry it before starting another action.');
assert.equal(playerFacingGameplayError('event_not_active'),'event_not_active','Unrelated errors must retain their original detail');

state=claimQuest(state,'QST_002',2);
assert.equal(earlyFeatureUnlocked(state,'dailySupplies'),true,'Daily Supplies should still unlock at QST_002');
assert.equal(earlyFeatureUnlocked(state,'events'),true,'Live events should remain available after QST_002');
assert.equal(earlyFeatureUnlocked(state,'pets'),false);
assert.ok(earlyFeatureLockReason(state,'Friends').includes("A Hound's Trail"));

state=claimQuest(state,'QST_003',6);
for(const id of ['pets','accountBonuses','friends'] as const)assert.equal(earlyFeatureUnlocked(state,id),true,id+' should unlock at QST_003');
assert.equal(earlyFeatureUnlocked(state,'companions'),false);

// Guild unlocks at character level 7 directly, independent of QST_005.
const guildEarly={...state,character:{...state.character!,level:7}};
assert.equal(earlyFeatureUnlocked(guildEarly,'guild'),true,'Guild should unlock at character level 7');
assert.equal(earlyFeatureLockReason(guildEarly,'Guild'),'');
const guildLowLevel={...state,character:{...state.character!,level:6}};
assert.equal(earlyFeatureUnlocked(guildLowLevel,'guild'),false,'Guild should remain locked under character level 7');
assert.equal(guildJoinResult(guildLowLevel).allowed,false,'Guild join helper must agree with Level 7');
assert.equal(guildJoinResult(guildEarly).allowed,true,'Guild join helper must allow Level 7');
assert.equal(newGame(0).account.guildMinimumLevel,7,'New accounts start with the global Level 7 Guild minimum');
assert.equal(normalizeSave({...state,account:{...state.account,guildMinimumLevel:undefined}}).account.guildMinimumLevel,7,'Legacy accounts with no Guild minimum normalize to Level 7');
const higherGuildMinimum={...guildEarly,account:{...guildEarly.account,guildMinimumLevel:12}};
assert.equal(guildJoinResult(higherGuildMinimum).allowed,false,'An individual Guild may require a higher level');

state=claimQuest(state,'QST_005',10);
for(const id of ['companions','social','contracts','masteryHall','guild'] as const)assert.equal(earlyFeatureUnlocked(state,id),true,id+' should unlock at QST_005');
assert.equal(earlyFeatureLockReason(state,'Guild'),'');
assert.equal(earlyFeatureUnlocked(state,'rankings'),false,'Rankings should remain a later progression unlock');

// Party unlock comes from current Level 10, not the old QST_011 milestone.
assert.equal(PARTY_UNLOCK_LEVEL,10);
const levelNine={...state,character:{...state.character!,level:9}};
assert.equal(earlyFeatureUnlocked(levelNine,'party'),false,'Party remains locked at Level 9');
assert.equal(earlyFeatureUnlockProgress(levelNine,'party').status,'locked');
const levelTen={...state,character:{...state.character!,level:10}};
assert.equal(earlyFeatureUnlocked(levelTen,'party'),true,'Party opens at Level 10');
assert.equal(earlyFeatureUnlockProgress(levelTen,'party').status,'claimed');
assert.equal(earlyFeatureLockReason(levelNine,'Party'),'Reach Level 10.');
const freshAlt=createCharacter(newGame(0),'WAYFINDER','Fresh Alt');
const learnedAccount={...freshAlt,otherCharacters:[{character:levelTen.character!,inventory:state.inventory,overflow:state.overflow,activity:null,skills:state.skills,quests:state.quests,currentRegionId:state.currentRegionId}]};
for(const id of ['dailySupplies','events','pets','accountBonuses','friends','companions','social','contracts','masteryHall','guild'] as const)assert.equal(earlyFeatureUnlocked(learnedAccount,id),true,id+' should stay unlocked on a fresh alt once another character earned it');
assert.equal(earlyFeatureUnlocked(learnedAccount,'party'),true,'Party unlock persists across character switching');
assert.equal(earlyFeatureUnlocked(freshAlt,'rankings'),false,'Fresh alt should not invent an account milestone that no character has earned');
assert.equal(earlyFeatureUnlocked(learnedAccount,'rankings'),true,'A Level 10 sibling opens Leaderboards for the account');

// Leaderboards open on account level, not on the old Place Among Guilds claim.
assert.equal(RANKINGS_UNLOCK_LEVEL,10);
const rankingsBelow={...state,character:{...state.character!,level:RANKINGS_UNLOCK_LEVEL-1}};
assert.equal(earlyFeatureUnlocked(rankingsBelow,'rankings'),false,'Leaderboards stay locked one level short');
assert.equal(earlyFeatureLockReason(rankingsBelow,'Rankings'),'Reach Level 10.');
assert.equal(earlyFeatureUnlockProgress(rankingsBelow,'rankings').status,'locked','An unclaimed QST_011 must not leave a level-gated feature mid-quest');
const rankingsAt={...state,character:{...state.character!,level:RANKINGS_UNLOCK_LEVEL}};
assert.equal(earlyFeatureUnlocked(rankingsAt,'rankings'),true,'Leaderboards open at Level 10 with no quest claimed');
assert.equal(earlyFeatureLockReason(rankingsAt,'Rankings'),'');
assert.equal(earlyFeatureUnlockProgress(rankingsAt,'rankings').status,'claimed');
// Sticky across characters: a fresh alt must not hide boards the account earned.
const altAfterRankings={...freshAlt,otherCharacters:[{character:rankingsAt.character!,inventory:state.inventory,overflow:state.overflow,activity:null,skills:state.skills,quests:[],currentRegionId:state.currentRegionId}]};
assert.equal(earlyFeatureUnlocked(altAfterRankings,'rankings'),true,'A Level 1 alt keeps Leaderboards the account already earned');
// Legacy accounts keep an unlock the old quest already granted, below the level.
const legacyClaim=claimQuest({...state,character:{...state.character!,level:3}},'QST_011',20);
assert.equal(earlyFeatureUnlocked(legacyClaim,'rankings'),true,'Place Among Guilds keeps its unlock below Level 10');

// Group locking is presentation only and states each feature's own requirement.
const atUnlock=lockedRankingGroups(rankingsAt);
for(const open of ['Account','Professions'] as const)assert.equal(atUnlock[open],undefined,open+' boards must never be locked');
assert.equal(atUnlock.Dungeons,`Reach Level ${DUNGEON_UNLOCK_LEVEL}.`,'Dungeon boards wait for the Dungeon unlock');
assert.equal(atUnlock.Guilds,undefined,'An account at the Leaderboards level has already passed the Guild unlock');
assert.equal(lockedRankingGroups(freshAlt).Guilds,`Reach Level ${GUILD_UNLOCK_LEVEL}.`,'An account with no Guild unlock sees the Guild requirement, not an empty board');
assert.equal(lockedRankingGroups({...state,character:{...state.character!,level:DUNGEON_UNLOCK_LEVEL}}).Dungeons,undefined,'Dungeon boards open at the Dungeon level');
// Arena is unreleased, so it is hidden rather than locked: no tab, no mention.
assert.equal(atUnlock.Competitive,undefined,'An unreleased Arena must not appear as a locked group');
assert.ok(!visibleRankingGroups(false).includes('Competitive'),'An unreleased Arena must not be offered as a group');
assert.ok(visibleRankingGroups(true).includes('Competitive'),'A released Arena takes its place among the groups');
assert.deepEqual([...visibleRankingGroups(false)],['Account','Professions','Dungeons','Guilds']);
assert.ok(RANKING_BOARDS.some(row=>row.group==='Competitive'),'Arena boards stay in the catalogue so the scorer keeps its coverage');

state=claimQuest(state,'QST_011',20);
assert.equal(earlyFeatureUnlocked(state,'rankings'),true,'Rankings should unlock at QST_011');
assert.equal(earlyFeatureLockReason(state,'Rankings'),'');
console.log('PASS staged first-session feature exposure ladder and level-one event gift claiming');
