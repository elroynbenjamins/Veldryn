import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {REMEMBRANCE_2026 as season} from '../../../apps/mobile/src/content/remembrance-policy';
import {remembranceDisplayCatalog,remembranceDisplayRows} from '../../../apps/mobile/src/content/remembrance-display';
import {parseRemembranceReadPayload} from '../../../apps/mobile/src/content/remembrance-client-view';
import {buildRemembranceStory,storyMetricDate,storyMetricValue} from '../../../apps/mobile/src/content/remembrance-story';
import type {ChronicleMetric,ChronicleMetricKey} from '../../../apps/mobile/src/content/remembrance-view';
import {remembranceText} from '../../../apps/mobile/src/i18n/remembrance';
import {SUPPORTED_LANGUAGES} from '../../../apps/mobile/src/i18n/languages';
import {buildRemembranceFestivalView} from '../remembrance-view';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import type {ChronicleSnapshot} from '../remembrance-chronicle';
import {redeemRemembranceReward,type TrustedRemembranceContext} from '../remembrance-redemption';

function ok(value:unknown,label:string){if(!value)throw Error(label);}
function rejects(fn:()=>unknown,code:string){try{fn();}catch(e){if(e instanceof Error&&e.message===code)return;throw e;}throw Error('Expected '+code);}
function testStory(){
 const created=Date.UTC(2026,10,24),tracked=Date.UTC(2026,11,4),observed=season.revealAtMs-1;
 const m=(key:ChronicleMetricKey,value:number,coverage:ChronicleMetric['coverage']='partial',trackedSinceMs=tracked):ChronicleMetric=>({key,value,coverage,trackedSinceMs});
 const build=(metrics:ChronicleMetric[])=>buildRemembranceStory({status:'ready',year:2026,accountCreatedAtMs:created,cutoffAtMs:season.revealAtMs,metrics});
 const base=[m('activitySeconds',7201),m('duration_combat',3601),m('duration_mining',2400),m('duration_fishing',1200),m('monstersDefeated',143819),m('dungeonCompletions',1276),m('oreMined',23281),m('woodCollected',34972),m('craftingActions',5388),m('highestSkillLevel',100,'snapshot',observed),m('scoutingClaims',38),m('explorationRoutesCompleted',21),m('companionsOwned',14,'snapshot',observed),m('petsOwned',22,'snapshot',observed),m('activeDays',365)];
 const attendance=build([m('recordedActiveDays',24),m('longestActiveStreak',11)]);
 ok(attendance.map(c=>c.id).join(',')==='opening,attendance,closing','recorded-day chapter appears only with data');
 ok(attendance[1].featured?.value===24&&attendance[1].supporting[0]?.value===11,'unique active days and longest streak preserved');
 const chapters=build(base);
 ok(chapters.map(c=>c.id).join(',')==='opening,time,combat,gathering,craft,exploration,collection,closing','full recap narrative order');
 ok(chapters.length===8,'eight chapter full experience');
 ok(chapters[1].featured?.key==='activitySeconds'&&chapters[1].topActivity?.key==='duration_combat','time highlight from comparable actual activity');
 ok(chapters[1].ranked?.map(row=>row.key).join(',')==='duration_combat,duration_mining,duration_fishing','top three tracked activities stable');
 ok(chapters[2].supporting.some(row=>row.key==='dungeonCompletions'&&row.value===1276),'historic recorded dungeon counts intact');
 ok(chapters[4].supporting.some(row=>row.key==='highestSkillLevel'&&row.coverage==='snapshot'),'observed skill provenance preserved');
 ok(chapters[6].featured?.key==='companionsOwned','collection focus from recorded ownership');
 ok(chapters[7].supporting.map(m=>m.key).join(',')==='activitySeconds,monstersDefeated,oreMined,craftingActions','closing keepsake retains four distinct verified chapter highlights');
 ok(build([])[1].supporting.length===0,'no invented closing keepsake values');
 ok(!chapters.some(c=>[c.featured,...c.supporting,...(c.ranked??[])].some(row=>row?.key==='activeDays')),'active days not leaked into story');
 ok(build([]).map(c=>c.id).join(',')==='opening,closing','empty account receives genuine opening/closing only');
 ok(build([m('companionsOwned',0,'snapshot',observed)]).length===2,'observed zero never turned into a fake positive achievement');
 ok(build([m('scoutingClaims',1)]).map(c=>c.id).join(',')==='opening,exploration,closing','new sparse account skips irrelevant chapters');
 const tied=build([m('duration_combat',60),m('duration_mining',60)])[1];
 ok(tied.id==='time'&&!tied.topActivity&&tied.ranked?.length===2,'tie retains both without declaring a winner');
 const mixed=build([m('activitySeconds',180),m('duration_combat',120),m('duration_mining',60,'partial',tracked+1000)])[1];
 ok(mixed.id==='time'&&!mixed.topActivity&&!mixed.ranked?.length&&mixed.supporting.length===2,'mixed coverage uses unranked actual durations');
 const sparse=build([m('duration_combat',120),m('duration_mining',60,'partial',tracked+1000)])[1];
 ok(sparse.id==='time'&&!sparse.topActivity&&!sparse.ranked?.length&&!!sparse.featured,'duration-only mixed history still has a chapter');
 ok(storyMetricValue(m('duration_combat',59),'en')==='59s','sub-minute duration');
 ok(storyMetricValue(m('activitySeconds',3601),'en')==='1h 0m','hours and minutes not screen time');
 ok(storyMetricValue(m('dungeonCompletions',1276),'en')==='1,276','no compact abbreviation of exact count');
 ok(storyMetricDate(created,'en')===new Date(created).toLocaleDateString('en',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}),'UTC provenance labels stable');
 for(const language of SUPPORTED_LANGUAGES)for(const chapter of chapters){
  ok(remembranceText(language,chapter.title).trim().length>0,'chapter title localized '+language+'/'+chapter.id);
  ok(remembranceText(language,chapter.subtitle).trim().length>0,'chapter subtitle localized '+language+'/'+chapter.id);
 }
 for(const language of SUPPORTED_LANGUAGES)for(const key of ['storyReplay','storyDetails','storyNext','storyBack','storyClose','storyTopThree','storyPrivate','storyFinish','storyNoTotals','storyChapter','storyVerified','storyYearHighlights'] as const)ok(remembranceText(language,key).trim().length>0,'story navigation localized '+language+'/'+key);
 console.log('PASS: personalized story narrative, sparse accounts, historical counts, ties, mixed coverage, exact formatting and eight languages');
}

async function main(){
 testStory();
 const catalog=remembranceDisplayCatalog(2026);
 ok(catalog.length===20&&new Set(catalog.map(row=>row.reward.id)).size===20,'all twenty offers have canonical display metadata');
 ok(remembranceDisplayCatalog(2027).length===0,'no future catalog');
 const accountId='account-a';
 const initial=createCharacter(newGame(season.startsAtMs),'IRONWARDEN','Chronicle Test');
 const state={...initial,account:{...initial.account,longTermAccountScopeId:accountId}};
 const context:TrustedRemembranceContext={serverNowMs:season.startsAtMs,accountCreatedAtMs:season.startsAtMs-86400000,
  liveEvent:{eventId:'EVT_ANNUAL_001_2026',enabled:true,startsAtMs:season.startsAtMs,endsAtMs:season.endsAtMs,graceEndsAtMs:season.claimsEndAtMs},
  releasedSourceEventIds:season.sourceEventIds};
 let reads=0;
 const input={accountId,state,context,chronicleRepository:{readFrozen:async()=>{reads++;return null;}}};
 const first=await buildRemembranceFestivalView(input);
 ok(first&&first.offers.length===20&&first.remaining.pet===1&&first.remaining.companion===1&&first.remaining.emote===2,'server issues shop and account balances');
 if(!first)throw Error('missing view');
 ok(first.chronicle.status==='sealed'&&reads===0,'no prereveal read');
 ok(remembranceDisplayRows(first).length===20,'all released offers display');
 // Exercise the same strict client parser used by the native hook with real
 // server-built projections and deliberately corrupted transport responses.
 const envelope={accountId,view:first};
 ok(parseRemembranceReadPayload('remembrance',accountId,envelope)===first,'valid initial private projection accepted');
 ok(parseRemembranceReadPayload('remembrance',accountId,{accountId,view:null})===null,'unreleased event remains absent');
 rejects(()=>parseRemembranceReadPayload('remembrance','account-b',envelope),'remembrance_read_failed');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId}),'remembrance_invalid_view');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,phase:'claiming'}}),'remembrance_invalid_view');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,claimsEndAtMs:Date.UTC(2027,0,12)}}),'remembrance_invalid_view');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,remaining:{...first.remaining,pet:2}}}),'remembrance_invalid_balance');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,remaining:{...first.remaining,pet:0}}}),'remembrance_invalid_offer');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,offers:[...first.offers,first.offers[0]]}}),'remembrance_invalid_offer');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,offers:[{rewardId:'UNKNOWN',status:'available'}]}}),'remembrance_invalid_offer');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,chronicle:{status:'ready'}}}),'chronicle_early_reveal');
 rejects(()=>parseRemembranceReadPayload('remembrance',accountId,{accountId,view:{...first,chronicle:{status:'bogus'}}}),'chronicle_invalid_view');

 const restricted=await buildRemembranceFestivalView({...input,context:{...context,releasedSourceEventIds:['EVT_ANNUAL_010_2026']}});
 ok(restricted&&remembranceDisplayRows(restricted).length===10,'unreleased source hidden');
 const redeemed=redeemRemembranceReward(state,'EVT_PET_013',context);
 const next=await buildRemembranceFestivalView({...input,state:redeemed});
 ok(next?.remaining.pet===0&&next.offers.find(row=>row.rewardId==='EVT_PET_013')?.status==='owned','owned item locked after grant');
 ok(next?.offers.find(row=>row.rewardId==='EVT_PET_014')?.status==='spent','second pet locked');
 ok(await buildRemembranceFestivalView({...input,accountId:'account-b'})===null,'account mismatch');
 ok(await buildRemembranceFestivalView({...input,context:{...context,liveEvent:undefined}})===null,'server disabled');
 ok(await buildRemembranceFestivalView({...input,context:{...context,serverNowMs:season.claimsEndAtMs}})===null,'expired shop closed');
 for(const language of SUPPORTED_LANGUAGES)for(const key of ['title','year','shop','sealed','confirm','owned','spent','partial','monstersDefeated'] as const)ok(remembranceText(language,key).length>0,'missing '+language+'/'+key);
 let clock=season.startsAtMs,activeRuntime=context.liveEvent,attested=true,repoReads=0;
 const snapshot:ChronicleSnapshot={accountId,year:2026,cutoffAtMs:season.revealAtMs,capturedAtMs:season.revealAtMs,accountCreatedAtMs:context.accountCreatedAtMs,metrics:[]};
 const services:GameplayServices={
  authenticate:async token=>token==='test-token'?accountId:null,randomId:()=>accountId,randomRoll:()=>0.5,
  remembranceAuthority:async id=>{ok(id===accountId,'authority derives account from bearer');return {accountCreatedAtMs:context.accountCreatedAtMs,releasedSourceEventIds:context.releasedSourceEventIds,festivalReleased:attested}},
  remembranceChronicleRepository:{readFrozen:async(id,year)=>{ok(id===accountId&&year===2026,'snapshot scoped to verified account');repoReads++;return snapshot}},
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   ok(name==='load_online_game_server_v1'&&args.p_account_id===accountId,'private read uses account scoped game loader');
   return {state,version:1,serverNow:clock,liveEvent:activeRuntime} as T;
  }
 };
 const request=(handler:ReturnType<typeof gameplayHandler>,mode:string,token='test-token')=>handler(new Request('https://example.invalid/gameplay?view='+mode+'&accountId=account-b',{headers:{Authorization:'Bearer '+token}}));
 const handle=gameplayHandler(services);
 ok((await request(handle,'remembrance','wrong-token')).status===401,'private view requires bearer');
 ok((await (await request(gameplayHandler({...services,remembranceAuthority:undefined}),'remembrance')).json()).view===null,'default off');
 attested=false;ok((await (await request(handle,'remembrance')).json()).view===null,'unattested event hidden');
 attested=true;
 const sealed=await (await request(handle,'remembrance')).json();
 ok(sealed.accountId===accountId&&sealed.view.chronicle.status==='sealed'&&repoReads===0,'sealed HTTP read no snapshot lookup');
 ok((await (await request(handle,'remembrance-archive')).json()).view===null&&repoReads===0,'archive sealed too');
 clock=season.revealAtMs;const revealed=await (await request(handle,'remembrance')).json();
 ok(revealed.view.chronicle.status==='ready'&&repoReads===1,'midnight HTTP reveal');
 clock=season.claimsEndAtMs;activeRuntime=undefined;
 ok((await (await request(handle,'remembrance')).json()).view===null,'shop expires independently of archive');
 const archive=await (await request(handle,'remembrance-archive')).json();
 ok(archive.view.status==='ready'&&archive.view.cutoffAtMs===season.revealAtMs,'private archive remains after expiry');
 ok(!!parseRemembranceReadPayload('remembrance',accountId,revealed),'ready server response accepted by client');
 ok(!!parseRemembranceReadPayload('remembrance-archive',accountId,archive),'permanent archive accepted by client');
 const observed={key:'highestSkillLevel',value:55,coverage:'snapshot',trackedSinceMs:season.revealAtMs-1};
 const historic={key:'dungeonCompletions',value:1276,coverage:'partial',trackedSinceMs:context.accountCreatedAtMs};
 const ready={...archive.view,metrics:[observed,historic]};
 ok(!!parseRemembranceReadPayload('remembrance-archive',accountId,{accountId,view:ready}),'recorded high dungeon totals and point-in-time skill metrics preserved');
 for(const metrics of [[observed,observed],[{...observed,coverage:'partial'}],[{...historic,value:-1}],[{...historic,value:1.5}],[{...historic,trackedSinceMs:season.revealAtMs}],[{...historic,key:'unsupported'}]]){
  rejects(()=>parseRemembranceReadPayload('remembrance-archive',accountId,{accountId,view:{...ready,metrics}}),'chronicle_invalid_metric');
 }
 console.log('PASS: strict client projection parser, scope, phase, balances, offer uniqueness and immutable archive metrics');
 console.log('PASS: authenticated Remembrance view, released canonical metadata, voucher locks, private HTTP route and localized copy');
}
void main().catch(error=>{console.error(error);throw error;});
