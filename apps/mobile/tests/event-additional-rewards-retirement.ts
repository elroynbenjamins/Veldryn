import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../src/core/game';
import {eventAdditionalRewardsEnabled,eventDefinitionForRun,liveEventDef,type LiveEventDef} from '../src/content/live-events';
import {FROSTFALL_EVENT} from '../src/content/annual-events-v2';
import {VEILBREAK_EVENT} from '../src/content/veilbreak-event';
import {TURNING_OF_THE_AGE_EVENT,HEARTBOND_EVENT,BLOOMWAKE_EVENT} from '../src/content/annual-events-v3';
import {SUNCREST_GAMES_EVENT,STARFALL_NIGHTS_EVENT,MERCHANT_GUILD_FESTIVAL_EVENT} from '../src/content/annual-events-v4';
import {annualEventCalendar} from '../src/content/annual-event-calendar';
import {activityEventDiscoveries,applyEventDiscoveries,applyEventDrops,availableEventRepeatCaches,claimAllEventMilestones,claimEventDiscovery,claimEventRepeatCache,claimEventDailyGift,eventDailyGift,eventDiscoveryBoard,eventCollectionJournal,eventPrestigeBalance,eventRewardTabReadyClaimCount,eventMilestoneReadyClaimCount,eventWeeklyBoard,eventLifecycle,eventRewardOwned,timedEventRewards,purchaseEventOffer,eventShopOffers} from '../src/core/live-events';
import {eventOverview} from '../src/core/event-overview';
import {gatheringDropPreview} from '../src/core/gathering-drop-preview';
import {GATHERING} from '../src/content/skills';
import type {GameState} from '../src/core/types';
const DAY=86400000;
function fixture(id:string,now:number,def:LiveEventDef):GameState{const state=createCharacter(newGame(now),'IRONWARDEN','Retirement');return {...state,account:{...state.account,liveEvent:{eventId:id,enabled:true,startsAtMs:now-DAY,endsAtMs:now+DAY,graceEndsAtMs:now+4*DAY},eventProgressById:{[id]:def.maxProgress+2500},eventCurrencyBalanceById:{[id]:100000},eventPrestigeBalanceById:{[id]:7},eventRepeatCacheClaimsById:{[id]:1}}};}
for(const def of [VEILBREAK_EVENT,FROSTFALL_EVENT]){
 const T=Date.UTC(2026,def===FROSTFALL_EVENT?11:9,20),id=def.id;
 assert.equal(eventAdditionalRewardsEnabled(id),true);assert.equal(liveEventDef(id),def);
 let state=fixture(id,T,def);const discovery=def.discoveries[0];
 const finds=activityEventDiscoveries(state,discovery.source,100000,T);assert.ok(finds.some(x=>x.discoveryId===discovery.id));
 state=applyEventDiscoveries(state,finds);
 assert.ok(eventDiscoveryBoard(state,T).find(x=>x.discovery.id===discovery.id)?.ready);
 const grace=T+DAY+1;assert.equal(eventLifecycle(state,grace)?.phase,'claiming');
 assert.equal(activityEventDiscoveries(state,discovery.source,100000,grace).length,0);
 const historical=timedEventRewards(state,discovery.source,Array.from({length:10000},()=>T));assert.ok(historical.eventDiscoveries!.length>0);
 assert.ok(eventRewardTabReadyClaimCount(state,grace)>eventMilestoneReadyClaimCount(state,grace));
 state=claimEventDiscovery(state,discovery.id,grace);assert.ok(eventRewardOwned(state,discovery.reward));assert.ok(state.account.eventDiscoveryClaimIds!.includes(`${id}:${discovery.id}`));
 assert.throws(()=>claimEventDiscovery(state,discovery.id,grace),/already claimed/);
 assert.equal(availableEventRepeatCaches(state,id),1);state=claimEventRepeatCache(state,grace);assert.equal(eventPrestigeBalance(state,id),8);assert.equal(state.account.eventRepeatCacheClaimsById![id],2);
 assert.throws(()=>claimEventRepeatCache(state,grace),/1,000 reputation/);assert.throws(()=>claimEventDiscovery(state,def.discoveries[1].id,T+4*DAY),/no longer/);
 for(const year of ['2027','2030']){
  const futureId=id.replace('2026',year),now=Date.UTC(Number(year),def===FROSTFALL_EVENT?11:9,20),projected=liveEventDef(futureId)!;
  assert.equal(eventAdditionalRewardsEnabled(futureId),false);assert.equal(projected.id,futureId);assert.deepEqual(projected.discoveries,[]);
  for(const key of ['dropRates','shop','dailyGifts','weeklyObjectives','choices','milestones','maxProgress','communityMilestones'] as const){assert.equal(projected[key],def[key],key);}
  assert.ok(!projected.signature.highlights.includes('Gloam-touched discovery chase'));
  let future=fixture(futureId,now,projected);const past=`${id}:${discovery.id}`,fake=`${futureId}:${discovery.id}`;
  future.account.eventDiscoveryCounts={[past]:discovery.required,[fake]:discovery.required};future.account.eventDiscoveryClaimIds=[past];
  const snapshot=structuredClone(future);
  assert.deepEqual(activityEventDiscoveries(future,discovery.source,100000,now),[]);assert.deepEqual(eventDiscoveryBoard(future,now),[]);
  const earnings=timedEventRewards(future,'gathering',Array.from({length:10000},()=>now));assert.deepEqual(earnings.eventDiscoveries,[]);assert.ok(earnings.eventDrops!.some(x=>x.quantity>0));
  const credited=applyEventDrops(future,earnings.eventDrops!);assert.ok(credited.account.eventProgressById![futureId]>future.account.eventProgressById![futureId]);
  assert.equal(applyEventDiscoveries(future,[{eventId:futureId,discoveryId:discovery.id,name:discovery.name,quantity:999}]),future);
  assert.deepEqual(future,snapshot);assert.equal(availableEventRepeatCaches(future,futureId),0);
  assert.throws(()=>claimEventRepeatCache(future,now),/unavailable for this event/);assert.throws(()=>claimEventDiscovery(future,discovery.id,now),/Unknown folklore/);
  assert.equal(eventRewardTabReadyClaimCount(future,now),eventMilestoneReadyClaimCount(future,now));
  assert.deepEqual(eventOverview(future,now)!.discoveries,[]);const preview=gatheringDropPreview(GATHERING.find(x=>x.id==='COPPER_VEIN')!,future,now);assert.ok(preview.some(x=>x.kind==='event_currency'));assert.ok(preview.some(x=>x.kind==='yield'));assert.ok(preview.every(x=>x.kind!=='event_discovery'));assert.ok(eventCollectionJournal(future,now).every(x=>!x.source.includes('discovery')));
  assert.ok(eventWeeklyBoard(future,now).length>0);assert.ok(eventDailyGift(future,now));
  future=claimEventDailyGift(future,now);assert.ok(eventDailyGift(future,now)!.claimed);const offer=eventShopOffers(future,now).find(x=>x.currency==='common'&&!x.minLevel&&x.reward.kind==='emote')!;assert.ok(offer);const balance=future.account.eventCurrencyBalanceById![futureId];future=purchaseEventOffer(future,offer.id,now);assert.equal(future.account.eventCurrencyBalanceById![futureId],balance-offer.cost);
  future=claimAllEventMilestones(future,now);assert.equal(eventRewardTabReadyClaimCount(future,now),0);assert.equal(claimAllEventMilestones(future,now),future);
  assert.deepEqual(future.account.eventDiscoveryCounts,snapshot.account.eventDiscoveryCounts);assert.deepEqual(future.account.eventDiscoveryClaimIds,snapshot.account.eventDiscoveryClaimIds);assert.deepEqual(future.account.eventRepeatCacheClaimsById,snapshot.account.eventRepeatCacheClaimsById);
 }
}
for(const def of [TURNING_OF_THE_AGE_EVENT,HEARTBOND_EVENT,BLOOMWAKE_EVENT,SUNCREST_GAMES_EVENT,STARFALL_NIGHTS_EVENT,MERCHANT_GUILD_FESTIVAL_EVENT]){
 assert.equal(eventAdditionalRewardsEnabled(def.id),false);assert.ok(def.discoveries.length>0);assert.deepEqual(eventDefinitionForRun(def).discoveries,[]);assert.equal(liveEventDef(def.id),undefined);assert.equal(eventDefinitionForRun(def).shop,def.shop);
}
const calendar=annualEventCalendar(createCharacter(newGame(0),'IRONWARDEN','Calendar'));
assert.equal(calendar.length,7);assert.ok(calendar.every(x=>x.collectionTotal>0));assert.ok(calendar.every(x=>eventAdditionalRewardsEnabled(x.eventId)?x.definition.discoveries.length>0:x.definition.discoveries.length===0));
console.log('PASS future event reward retirement: exact legacy claims/grace, future aliases and planned templates, stale earned data, reputation/gifts/milestones/calendar preserved');
