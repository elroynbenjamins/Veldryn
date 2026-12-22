import {LIVE_EVENT_CATALOG,liveEventDef,eventCandy,eventCandies,eventPrestigeSupplyOffers,eventDailyFestivalBlessing as defineDailyFestivalBlessing,type EventActivitySource,type EventCandyKind,type EventMilestone,type EventObjectiveDef,type EventReward} from '../content/live-events';
import {random01} from './rng';
import {frostfallChristmasTime,frostfallChristmasTimedKind,frostfallChristmasOffer,FROSTFALL_CHRISTMAS_CANDY_STOCK,FROSTFALL_CHRISTMAS_CANDY_DISCOUNT} from '../content/frostfall-christmas-sale';
import type {GameState,LiveEventRuntime,RewardBundle} from './types';
import {unlockCombatCompanion} from './combat-companions';
import {awardCompanionCandyXp} from './companion-runtime';
import {eventCurrencyBaseBps,eventCurrencyPromotionBps} from '../content/event-currency-promotion';
import {EVENT_COMMUNITY_ENABLED} from './release-flags';
import {FROSTFALL_2026_EVENT_ID,frostfallRewardsDiscoverable} from './frostfall-reward-visibility';
import {equipmentShopTierUnlocked,equipmentShopTierLockReason,grantMainEquipmentShopResource} from './equipment-shop-tier-unlock';

export type EventPhase='upcoming'|'active'|'claiming';
/** Keep seasonal announcements out of the first few levels without gating event gameplay. */
export function canAnnounceLiveEventStart(characterLevel:number|undefined|null){return (characterLevel??0)>=5;}
export function eventLifecycle(state:GameState,nowMs=Date.now()){const runtime=state.account.liveEvent;if(!runtime?.enabled)return null;const definition=liveEventDef(runtime.eventId);if(!definition)return null;const claimEndsAtMs=runtime.graceEndsAtMs??runtime.endsAtMs+definition.claimGraceDays*86400_000;if(nowMs<runtime.startsAtMs)return {runtime,definition,phase:'upcoming' as const,claimEndsAtMs};if(nowMs<runtime.endsAtMs)return {runtime,definition,phase:'active' as const,claimEndsAtMs};if(nowMs<claimEndsAtMs)return {runtime,definition,phase:'claiming' as const,claimEndsAtMs};return null;}
export function activeLiveEvent(state:GameState,nowMs=Date.now()){const event=eventLifecycle(state,nowMs);return event?.phase==='active'?event:null;}
export function claimableLiveEvent(state:GameState,nowMs=Date.now()){const event=eventLifecycle(state,nowMs);return event?.phase==='active'||event?.phase==='claiming'?event:null;}
function eventBoardTime(state:GameState,nowMs:number){const event=eventLifecycle(state,nowMs);return event?.phase==='claiming'?event.runtime.endsAtMs-1:nowMs;}
export function eventProgress(state:GameState,eventId:string){return Math.max(0,Math.floor(state.account.eventProgressById?.[eventId]??0));}
export function eventCurrencyBalance(state:GameState,eventId:string){return Math.max(0,Math.floor(state.account.eventCurrencyBalanceById?.[eventId]??0));}
export function eventPrestigeBalance(state:GameState,eventId:string){return Math.max(0,Math.floor(state.account.eventPrestigeBalanceById?.[eventId]??0));}
export function eventCurrencyBonusBps(state:GameState,eventId:string,earnedAtMs=Date.now()){
 const runtime=state.account.liveEvent;
 return runtime?.enabled&&runtime.eventId===eventId&&earnedAtMs>=runtime.startsAtMs&&earnedAtMs<runtime.endsAtMs?eventCurrencyPromotionBps(eventId,earnedAtMs):0;
}
function promotedCommonReward(state:GameState,eventId:string,quantity:number,earnedAtMs:number){
 const runtime=state.account.liveEvent;
 const bps=runtime?.enabled&&runtime.eventId===eventId&&earnedAtMs>=runtime.startsAtMs&&earnedAtMs<runtime.endsAtMs?eventCurrencyBaseBps(eventId,earnedAtMs):0;
 return Math.floor(quantity*(10000+bps)/10000);
}
export const EVENT_COMMUNITY_MIN_CONTRIBUTION=100;
/** Prestige is reserved for optional/high-difficulty event work. */
export function eventPrestigeReward(source:EventActivitySource,reward:number){return source==='boss'?Math.max(0,Math.floor(reward)):0;}
/** The earned interval is retained after expiry so offline settlement can split it. */
export function eventCandyWindow(state:GameState,kind:EventCandyKind='skill'){
 const runtime=state.account.liveEvent;
 const raw=state.account.activeEventCandies?.[kind]??(state.account.activeEventCandies===undefined?(state.character?.activeEventCandies?.[kind]??(kind==='skill'?state.character?.activeEventCandy:undefined)):undefined);
 if(!raw||!Number.isSafeInteger(raw.lastUpdatedAtMs)||!Number.isFinite(raw.remainingSeconds)||raw.remainingSeconds<=0)return undefined;
 // Skill and Battle candy retain their earned interval after event rollover.
 // Pet Luck still uses the event fence.
 const carryover=frostfallChristmasTimedKind(kind)&&raw.itemId===raw.eventId+':candy:'+kind;
 const definition=carryover?liveEventDef(raw.eventId):runtime?.enabled?liveEventDef(runtime.eventId):undefined;
 const candy=definition?eventCandies(definition,raw.lastUpdatedAtMs).find(entry=>entry.kind===kind):undefined;
 if(!definition||!candy||raw.eventId!==definition.id||raw.itemId!==candy.id)return undefined;
 if(!carryover&&(!runtime||runtime.eventId!==definition.id))return undefined;
 const startsAtMs=carryover?raw.lastUpdatedAtMs:Math.max(runtime!.startsAtMs,raw.lastUpdatedAtMs);
 const finish=raw.lastUpdatedAtMs+Math.max(0,Math.min(candy.maxSeconds,raw.remainingSeconds))*1000;
 const endsAtMs=carryover?finish:Math.min(runtime!.endsAtMs,finish);
 return endsAtMs>startsAtMs?{startsAtMs,endsAtMs,candy}:undefined;
}
/** Migrate once across the full roster; choose the latest valid expiry for a kind
 * rather than duplicating legacy overlapping timers or their singular mirrors. */
export function migrateAccountEventCandies(state:GameState):GameState{
 const timers:NonNullable<GameState['account']['activeEventCandies']>={};
 const roster=[state.character,...(state.otherCharacters??[]).map(row=>row.character)];
 for(const kind of ['skill','combat','pet'] as const){
  const candidates=state.account.activeEventCandies!==undefined
   ?[state.account.activeEventCandies?.[kind]]
   :roster.flatMap(c=>c?[c.activeEventCandies?.[kind],kind==='skill'?c.activeEventCandy:undefined]:[]);
  let end=-Infinity;
  for(const raw of candidates){
   if(!raw)continue;
   const candidate={...state,account:{...state.account,activeEventCandies:{[kind]:raw}}};
   const window=eventCandyWindow(candidate,kind);
   if(window&&window.endsAtMs>end){timers[kind]=raw;end=window.endsAtMs;}
  }
 }
 const clear=(c:NonNullable<GameState['character']>)=>({...c,activeEventCandy:undefined,activeEventCandies:undefined});
 return {...state,account:{...state.account,activeEventCandies:timers},
  character:state.character?clear(state.character):null,
  otherCharacters:(state.otherCharacters??[]).map(row=>({...row,character:clear(row.character)}))};
}
export function eventCandyStatus(state:GameState,nowMs=Date.now(),kind:EventCandyKind='skill'){
 const window=eventCandyWindow(state,kind),remaining=window&&nowMs>=window.startsAtMs?Math.max(0,(window.endsAtMs-nowMs)/1000):0;
 const event=claimableLiveEvent(state,nowMs);
 const candy=remaining>0?window?.candy:event?eventCandies(event.definition,nowMs).find(row=>row.kind===kind):window?.candy;
 return {active:remaining>0,remainingSeconds:remaining,candy};
}
export function eventCandyCanActivate(state:GameState,kind:EventCandyKind,nowMs:number){
 const event=claimableLiveEvent(state,nowMs);
 if(!event||!state.character)return false;
 const christmas=frostfallChristmasTimedKind(kind)&&frostfallChristmasTime(event.definition.id,nowMs);
 if(event.phase!=='active'&&!christmas)return false;
 const current=eventCandyStatus(state,nowMs,kind);
 return !current.active||current.candy?.id===event.definition.id+':candy:'+kind;
}
/** Full two-hour units for timed Skill/Battle candy, avoiding wasted charges. */
export function frostfallCandyActivationMaximum(state:GameState,kind:EventCandyKind,nowMs:number){
 const event=claimableLiveEvent(state,nowMs);
 if(!event||!frostfallChristmasTimedKind(kind)||!eventCandyCanActivate(state,kind,nowMs))return 0;
 const candy=eventCandies(event.definition,nowMs).find(row=>row.kind===kind)!;
 const owned=state.account.eventCandyChargesById?.[candy.id]??0;
 if(!Number.isSafeInteger(owned)||owned<1)return 0;
 return Math.max(0,Math.min(owned,Math.floor((candy.maxSeconds-eventCandyStatus(state,nowMs,kind).remainingSeconds)/candy.secondsPerUse)));
}
export function eventCandyUtilityMultiplier(state:GameState,nowMs=Date.now(),kind:EventCandyKind='skill'){return eventCandyStatus(state,nowMs,kind).active?(kind==='pet'?2:1.1):1;}
/** Each owned companion can earn five event Bondbloom materials. Candy XP stays uncapped. */
export const EVENT_BOND_CANDY_MATERIAL_CAP=5;
export function eventBondCandyMaterialUses(state:GameState,eventId:string,companionId:string):number{
  const key=`${eventId}:candy:companion_material:${companionId}`;
  const count=state.account.eventShopPurchaseCounts?.[key]??0;
  return Number.isFinite(count)?Math.max(0,Math.min(EVENT_BOND_CANDY_MATERIAL_CAP,Math.floor(count))):0;
}
export function consumeEventCandy(state:GameState,nowMs=Date.now(),kind:EventCandyKind='skill',companionId?:string,quantity=1):GameState{
  state=migrateAccountEventCandies(state);
  const active=claimableLiveEvent(state,nowMs);if(!active||!state.character||(active.phase!=='active'&&!(frostfallChristmasTimedKind(kind)&&frostfallChristmasTime(active.definition.id,nowMs))))throw new Error('This event is not active.');
  if(!eventCandyCanActivate(state,kind,nowMs))throw new Error('Another seasonal boost is active.');
  const candy=eventCandies(active.definition,nowMs).find(entry=>entry.kind===kind);if(!candy)throw new Error('Unknown event candy.');
  const bulk=frostfallChristmasTimedKind(kind);
  if(!Number.isSafeInteger(quantity)||quantity<1||(!bulk&&quantity!==1))throw new Error('Invalid candy quantity.');
  const charges=state.account.eventCandyChargesById?.[candy.id]??0;if(charges<quantity)throw new Error('Earn candy from festival gifts or the event guild boss first.');
  if(bulk&&quantity>frostfallCandyActivationMaximum(state,kind,nowMs))throw new Error('Not enough room for the full candy duration.');
  if(kind==='pet'&&eventCandyStatus(state,nowMs,kind).remainingSeconds+candy.secondsPerUse>candy.maxSeconds)throw new Error('Not enough room for the full candy duration.');
  state={...state,account:{...state.account,eventCandyChargesById:{...(state.account.eventCandyChargesById??{}),[candy.id]:charges-quantity}}};
  if(!state.character)throw new Error('Character required.');
  if(kind==='companion'){
    const targetId=companionId??state.character.equippedCombatCompanionId;if(!targetId||(state.account.unlockedCombatCompanionIds??[]).includes(targetId)===false)throw new Error('Select a companion you own.');
    const materialKey=`${active.definition.id}:candy:companion_material:${targetId}`,materialUses=eventBondCandyMaterialUses(state,active.definition.id,targetId);
    // Legacy event-wide grants are retained, but were not attributed to a companion.
    // New claims use a per-companion event key. Once capped, the candy still grants XP.
    const awarded=awardCompanionCandyXp(state,targetId,75,nowMs);
    if(materialUses>=EVENT_BOND_CANDY_MATERIAL_CAP)return awarded;
    const materials={...(awarded.account.companionMaterials??{})};
    materials.EVENT_BONDBLOOM=(materials.EVENT_BONDBLOOM??0)+1;
    return {...awarded,account:{...awarded.account,companionMaterials:materials,eventShopPurchaseCounts:{...(awarded.account.eventShopPurchaseCounts??{}),[materialKey]:materialUses+1}}};
  }
  const current=eventCandyStatus(state,nowMs,kind);if(current.active&&current.remainingSeconds>=candy.maxSeconds)throw new Error('Event candy duration is already full.');
  const next=Math.min(candy.maxSeconds,current.remainingSeconds+candy.secondsPerUse*quantity);
  const timers={...(state.account.activeEventCandies??{}),[kind]:{eventId:active.definition.id,itemId:candy.id,remainingSeconds:next,lastUpdatedAtMs:nowMs}};
  return {...state,account:{...state.account,activeEventCandies:timers}};
}
/** Small one-time consolation after an event's claim window closes.
 * Called by the canonical command engine: the receipt, charge removal and Essence
 * reward commit atomically with the next successful gameplay action. */
export const EXPIRED_EVENT_CANDY_ESSENCE=10;
export function settleExpiredEventCandies(state:GameState,nowMs:number):GameState{
 const runtime=state.account.liveEvent;
 if(!runtime?.enabled||nowMs<runtime.startsAtMs)return state;
 const charges=state.account.eventCandyChargesById??{},receipts=state.account.eventShopPurchaseCounts??{};
 const grouped=new Map<string,string[]>();
 for(const [key,amount] of Object.entries(charges)){
  if(!Number.isSafeInteger(amount)||amount<=0)continue;
  const boundary=key.lastIndexOf(':candy:');
  if(boundary<1)continue;
  const id=key.slice(0,boundary),kind=key.slice(boundary+7);
  if(!['skill','combat','companion','pet'].includes(kind)||!liveEventDef(id))continue;
  const ownEvent=id===runtime.eventId,definition=liveEventDef(id)!;
  const claimEnd=runtime.graceEndsAtMs??runtime.endsAtMs+definition.claimGraceDays*86400_000;
  // The single authoritative live-event row has advanced to a different event,
  // or the current event's entire reward-claim window has elapsed.
  if(ownEvent?nowMs<claimEnd:nowMs<runtime.startsAtMs)continue;
  const receiptKey=`${id}:candy:expired_to_essence_v1`;
  if(receipts[receiptKey])continue;
  grouped.set(id,[...(grouped.get(id)??[]),key]);
 }
 if(!grouped.size)return state;
 const nextCharges={...charges},nextReceipts={...receipts};let essence=0;
 for(const [id,keys] of grouped){
  const receiptKey=`${id}:candy:expired_to_essence_v1`;
  let quantity=0;
  for(const key of keys){quantity+=nextCharges[key];nextCharges[key]=0;}
  if(quantity<=0)continue;
  essence+=quantity*EXPIRED_EVENT_CANDY_ESSENCE;
  nextReceipts[receiptKey]=1;
 }
 if(!essence)return state;
 return {...state,account:{...state.account,eventCandyChargesById:nextCharges,eventShopPurchaseCounts:nextReceipts,companionEssence:(state.account.companionEssence??0)+essence}};
}
export function eventMilestones(state:GameState,nowMs=Date.now()):EventMilestone[]{const event=claimableLiveEvent(state,nowMs);return event&&state.character?event.definition.milestones(state.character.classId):[];}
export function eventRewardClaimed(state:GameState,eventId:string,rewardId:string){return (state.account.eventRewardClaimIds??[]).includes(`${eventId}:${rewardId}`);}

export function eventProjectChoice(state:GameState,eventId:string){const event=liveEventDef(eventId),choiceId=state.account.eventChoiceById?.[eventId];return event?.choices.find(choice=>choice.id===choiceId);}
export function eventDailyFestivalBlessing(state:GameState,nowMs=Date.now()){const event=activeLiveEvent(state,nowMs);if(!event)return undefined;const startDay=Date.parse(new Date(event.runtime.startsAtMs).toISOString().slice(0,10)+'T00:00:00.000Z'),today=Date.parse(utcDayKey(nowMs)+'T00:00:00.000Z'),eventDay=Math.max(1,Math.floor((today-startDay)/86400_000)+1);return defineDailyFestivalBlessing(event.definition,eventDay);}
/** Faith's event blessing applies only to common event currency from completed
 * activity units: not fixed gifts, weekly prizes, prestige or event shop costs. */
/** Scale Frostfall ordinary kills using the authoritative authored enemy level, not player level or client input. */
export function frostfallCombatReputationMultiplier(enemyLevel=1){
 const level=Number.isFinite(enemyLevel)?Math.max(1,Math.min(75,Math.floor(enemyLevel))):1;
 return 1+(level-1)/10;
}
export function eventEffectiveDropRate(state:GameState,eventId:string,source:EventActivitySource,nowMs=Date.now(),enemyLevel=1){
 const event=liveEventDef(eventId);if(!event)return 0;
 const blessing=eventDailyFestivalBlessing(state,nowMs),blessingMultiplier=blessing?.source===source?1+blessing.bonusBps/10000:1;
 const enemyMultiplier=eventId===FROSTFALL_2026_EVENT_ID&&source==='combat'?frostfallCombatReputationMultiplier(enemyLevel):1;
 return event.dropRates[source]*(eventProjectChoice(state,eventId)?.dropMultipliers?.[source]??1)*blessingMultiplier*(1+eventCurrencyBonusBps(state,eventId,nowMs)/10000)*enemyMultiplier;
}
export function eventContributionValue(state:GameState,eventId:string,spent:number){const multiplier=eventProjectChoice(state,eventId)?.contributionMultiplier??1;return Math.max(0,Math.floor(spent*multiplier));}
/** Account-wide Frostfall crafting allowance. All completed recipes still count toward contracts and normal crafting rewards. */
export const FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT=100;
export function frostfallCraftReputationUnitsRemaining(state:GameState,eventId:string,nowMs:number){
 const completed=state.account.eventPeriodActivityById?.[`${eventId}:day:${utcDayKey(nowMs)}`]?.crafting??0;
 return Math.max(0,FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT-Math.max(0,Math.floor(completed)));
}
function eventDropQuantity(state:GameState,source:EventActivitySource,units:number,nowMs:number,enemyLevel=1){
 const event=activeLiveEvent(state,nowMs);if(!event||units<=0)return 0;
 const credited=source==='crafting'&&event.definition.visualKey==='frostfall'?Math.min(units,frostfallCraftReputationUnitsRemaining(state,event.definition.id,nowMs)):units;
 const expected=credited*eventEffectiveDropRate(state,event.definition.id,source,nowMs,enemyLevel),whole=Math.floor(expected),fraction=expected-whole;
 return whole+(random01(`${state.character?.id}:${event.definition.id}:${source}:${nowMs}`,0)<fraction?1:0);
}
/** Credit completed units at their earned time, including when returning after an event ends.
 * Group by UTC day so blessings and daily/weekly meters use the earning period. */
export function timedEventRewards(state:GameState,source:EventActivitySource,completedAtMs:readonly number[],enemyLevel=1):Pick<RewardBundle,'eventDrops'|'eventDiscoveries'>{
 const runtime=state.account.liveEvent;
 if(!runtime?.enabled||!liveEventDef(runtime.eventId))return {eventDrops:[],eventDiscoveries:[]};
 const days=new Map<string,{units:number;at:number}>();
 for(const at of completedAtMs){
  if(!Number.isFinite(at)||at<runtime.startsAtMs||at>=runtime.endsAtMs)continue;
  // A same-day offline claim can straddle the promotion start. Never boost earlier units.
  const key=`${utcDayKey(at)}:${eventCurrencyBonusBps(state,runtime.eventId,at)}`,prior=days.get(key);days.set(key,{units:(prior?.units??0)+1,at:Math.max(prior?.at??at,at)});
 }
 const definition=liveEventDef(runtime.eventId)!,eventDrops:NonNullable<RewardBundle['eventDrops']>=[],discoveries=new Map<string,NonNullable<RewardBundle['eventDiscoveries']>[number]>();
 for(const {units,at} of days.values()){
  eventDrops.push({eventId:definition.id,currencyId:definition.currencyId,name:definition.currencyName,quantity:eventDropQuantity(state,source,units,at,enemyLevel),source,units,recordedAtMs:at});
  for(const find of activityEventDiscoveries(state,source,units,at)){const prior=discoveries.get(find.discoveryId);discoveries.set(find.discoveryId,{...find,quantity:(prior?.quantity??0)+find.quantity});}
 }
 return {eventDrops,eventDiscoveries:[...discoveries.values()]};
}
export function gatheringEventRewards(state:GameState,elapsedSeconds:number):Pick<RewardBundle,'eventDrops'|'eventDiscoveries'>{
 const activity=state.activity,runtime=state.account.liveEvent;
 if(!activity||!runtime?.enabled)return {eventDrops:[],eventDiscoveries:[]};
 // Minute ticks are anchored to eligible activity start, so repeated short claims
 // preserve progress and time before the event starts cannot earn currency.
 const anchor=Math.max(activity.startedAtMs,runtime.startsAtMs),end=activity.lastClaimAtMs+elapsedSeconds*1000;
 const first=Math.max(1,Math.floor((activity.lastClaimAtMs-anchor)/60000)+1),last=Math.floor((Math.min(end,runtime.endsAtMs)-anchor)/60000);
 const times=Array.from({length:Math.max(0,last-first+1)},(_,index)=>anchor+(first+index)*60000-1);
 return timedEventRewards(state,'gathering',times);
}
export function activityEventDiscoveries(state:GameState,source:EventActivitySource,units:number,nowMs:number){const event=activeLiveEvent(state,nowMs);if(!event||units<=0)return [];return event.definition.discoveries.filter(discovery=>discovery.source===source).map(discovery=>{const expected=units*discovery.chance,whole=Math.floor(expected),fraction=expected-whole,quantity=whole+(random01(`${state.character?.id}:${event.definition.id}:discovery:${discovery.id}:${nowMs}`,0)<fraction?1:0);return {eventId:event.definition.id,discoveryId:discovery.id,name:discovery.name,quantity};}).filter(entry=>entry.quantity>0);}
export function applyEventDrops(state:GameState,drops:NonNullable<RewardBundle['eventDrops']>):GameState{
  if(!drops.length)return state;
  const progress={...(state.account.eventProgressById??{})},currency={...(state.account.eventCurrencyBalanceById??{})},activity={...(state.account.eventActivityById??{})},periods={...(state.account.eventPeriodActivityById??{})};
  for(const drop of drops){progress[drop.eventId]=(progress[drop.eventId]??0)+drop.quantity;currency[drop.eventId]=(currency[drop.eventId]??0)+drop.quantity;if(drop.source){const units=drop.units??1,prior={...(activity[drop.eventId]??{})};prior[drop.source]=(prior[drop.source]??0)+units;activity[drop.eventId]=prior;for(const key of [`${drop.eventId}:day:${utcDayKey(drop.recordedAtMs??Date.now())}`,`${drop.eventId}:week:${utcWeekKey(drop.recordedAtMs??Date.now())}`]){const bucket={...(periods[key]??{})};bucket[drop.source]=(bucket[drop.source]??0)+units;periods[key]=bucket;}}}
  return {...state,account:{...state.account,eventProgressById:Object.fromEntries(Object.entries(progress).slice(-12)),eventCurrencyBalanceById:Object.fromEntries(Object.entries(currency).slice(-12)),eventActivityById:Object.fromEntries(Object.entries(activity).slice(-12)),eventPeriodActivityById:Object.fromEntries(Object.entries(periods).slice(-90))}};
}
export function applyEventDiscoveries(state:GameState,finds:NonNullable<RewardBundle['eventDiscoveries']>){if(!finds.length)return state;const counts={...(state.account.eventDiscoveryCounts??{})};for(const find of finds){const discovery=liveEventDef(find.eventId)?.discoveries.find(entry=>entry.id===find.discoveryId),key=`${find.eventId}:${find.discoveryId}`;if(discovery)counts[key]=Math.min(discovery.required,(counts[key]??0)+Math.max(0,Math.floor(find.quantity)));}return {...state,account:{...state.account,eventDiscoveryCounts:Object.fromEntries(Object.entries(counts).slice(-120))}};}
export function eventDiscoveryBoard(state:GameState,nowMs=Date.now()){const event=claimableLiveEvent(state,nowMs);if(!event)return [];return event.definition.discoveries.map(discovery=>{const id=`${event.definition.id}:${discovery.id}`,count=Math.max(0,state.account.eventDiscoveryCounts?.[id]??0);return {id,discovery,count,ready:count>=discovery.required,claimed:(state.account.eventDiscoveryClaimIds??[]).includes(id)};});}
export function claimEventDiscovery(state:GameState,discoveryId:string,nowMs=Date.now()){const event=claimableLiveEvent(state,nowMs);if(!event)throw new Error('Event rewards are no longer available.');const entry=eventDiscoveryBoard(state,nowMs).find(item=>item.discovery.id===discoveryId);if(!entry)throw new Error('Unknown folklore discovery.');if(entry.claimed)throw new Error('This discovery reward was already claimed.');if(!entry.ready)throw new Error('Complete this discovery collection first.');const rewarded=addReward(state,entry.discovery.reward,nowMs);return {...rewarded,account:{...rewarded.account,eventDiscoveryClaimIds:[...(rewarded.account.eventDiscoveryClaimIds??[]),entry.id].slice(-120)}};}
export function grantEventActivity(state:GameState,source:'crafting'|'boss',nowMs=Date.now(),units=1){const event=activeLiveEvent(state,nowMs),count=Math.max(0,Math.floor(units));if(!event||count<=0)return state;const quantity=eventDropQuantity(state,source,count,nowMs),withDrops=applyEventDrops(state,[{eventId:event.definition.id,currencyId:event.definition.currencyId,name:event.definition.currencyName,quantity,source,units:count,recordedAtMs:nowMs}]);return applyEventDiscoveries(withDrops,activityEventDiscoveries(state,source,count,nowMs));}

function addReward(state:GameState,reward:EventReward,nowMs=Date.now()):GameState{
  const account={...state.account};
  let character=state.character;
  if(reward.kind==='companion'){
    const alreadyOwned=(state.account.unlockedCombatCompanionIds??[]).includes(reward.id);
    if(alreadyOwned){
      const high=reward.rarity==='mythic'||reward.rarity==='legendary',essence=high?300:180,bondbloom=high?3:2;
      return {...state,account:{...state.account,companionEssence:(state.account.companionEssence??0)+essence,companionMaterials:{...(state.account.companionMaterials??{}),EVENT_BONDBLOOM:(state.account.companionMaterials?.EVENT_BONDBLOOM??0)+bondbloom},longTermMetrics:{...(state.account.longTermMetrics??{}),'companions.event_duplicates_converted':(state.account.longTermMetrics?.['companions.event_duplicates_converted']??0)+1,'companions.event_duplicate_essence':(state.account.longTermMetrics?.['companions.event_duplicate_essence']??0)+essence}}};
    }
    const unlocked=unlockCombatCompanion(state,reward.id,nowMs);
    const materials={...(unlocked.account.companionMaterials??{})};materials.EVENT_BONDBLOOM=(materials.EVENT_BONDBLOOM??0)+(reward.rarity==='mythic'||reward.rarity==='legendary'?8:6);
    return {...unlocked,account:{...unlocked.account,companionMaterials:materials}};
  }
  if(reward.kind==='crafting_material')return grantMainEquipmentShopResource(state,reward.id,reward.quantity??0);
  if(reward.kind==='candy'){
    account.eventCandyChargesById={...(account.eventCandyChargesById??{}),[reward.id]:(account.eventCandyChargesById?.[reward.id]??0)+Math.max(1,Math.floor(reward.quantity??1))};
  }
  else if(reward.kind==='gold'){
    if(!character)throw new Error('Character required.');
    character={...character,gold:character.gold+Math.max(1,Math.floor(reward.quantity??1))};
  }
  else if(reward.kind==='companion_essence')account.companionEssence=(account.companionEssence??0)+Math.max(1,Math.floor(reward.quantity??1));
  else if(reward.kind==='bondstones')account.bondstones=(account.bondstones??0)+Math.max(1,Math.floor(reward.quantity??1));
  else if(reward.kind==='guild_name_color'||reward.kind==='guild_frame'||reward.kind==='guild_banner'){
    account.unlockedGuildCosmeticIds=[...new Set([...(account.unlockedGuildCosmeticIds??[]),reward.id])];
  }
  else if(reward.kind==='profile_icon')account.unlockedProfileIconIds=[...new Set([...(account.unlockedProfileIconIds??[]),reward.id])];
  else if(reward.kind==='pet'){
    account.unlockedCosmeticPetIds=[...new Set([...(account.unlockedCosmeticPetIds??[]),reward.id])];
    if(character){
      character={...character,ownedPetIds:[...new Set([...(character.ownedPetIds??[]),reward.id])]};
    }
  }
  else if(reward.kind==='background')account.unlockedProfileBackgroundIds=[...new Set([...(account.unlockedProfileBackgroundIds??[]),reward.id])];
  else if(reward.kind==='border')account.unlockedProfileBorderIds=[...new Set([...(account.unlockedProfileBorderIds??[]),reward.id])];
  else if(reward.kind==='emote')account.unlockedEmoteIds=[...new Set([...(account.unlockedEmoteIds??[]),reward.id])];
  else account.unlockedTitleIds=[...new Set([...(account.unlockedTitleIds??[]),reward.id])];
  return character===state.character?{...state,account}:{...state,account,character};
}
function grantEventCurrencies(state:GameState,eventId:string,common:number,prestige:number){return {...state,account:{...state.account,eventProgressById:{...(state.account.eventProgressById??{}),[eventId]:eventProgress(state,eventId)+common},eventCurrencyBalanceById:{...(state.account.eventCurrencyBalanceById??{}),[eventId]:eventCurrencyBalance(state,eventId)+common},eventPrestigeBalanceById:{...(state.account.eventPrestigeBalanceById??{}),[eventId]:eventPrestigeBalance(state,eventId)+prestige}}};}
export function eventRewardOwned(state:GameState,reward:EventReward){if(reward.kind==='candy'||reward.kind==='gold'||reward.kind==='companion_essence'||reward.kind==='bondstones'||reward.kind==='crafting_material')return false;const ids=reward.kind==='companion'?state.account.unlockedCombatCompanionIds:reward.kind==='profile_icon'?state.account.unlockedProfileIconIds:reward.kind==='pet'?state.account.unlockedCosmeticPetIds:reward.kind==='background'?state.account.unlockedProfileBackgroundIds:reward.kind==='border'?state.account.unlockedProfileBorderIds:reward.kind==='emote'?state.account.unlockedEmoteIds:reward.kind==='guild_name_color'||reward.kind==='guild_frame'||reward.kind==='guild_banner'?state.account.unlockedGuildCosmeticIds:state.account.unlockedTitleIds;return ids?.includes(reward.id)??false;}
export function eventCollectionJournal(state:GameState,nowMs=Date.now()){const event=claimableLiveEvent(state,nowMs);if(!event||!state.character)return [];const community=EVENT_COMMUNITY_ENABLED&&event.definition.communityEnabled===true?event.definition.communityMilestones.filter(entry=>entry.reward).map(entry=>({source:`Community ${entry.percent}%`,reward:entry.reward!})):[];const entries=[...event.definition.milestones(state.character.classId).map(entry=>({source:`${entry.points.toLocaleString()} reputation`,reward:entry.reward})),...event.definition.shop.map(entry=>({source:entry.currency==='common'?'Event Shop':'Prestige Shop',reward:entry.reward})),...community,...event.definition.discoveries.map(entry=>({source:`${entry.name} discovery`,reward:entry.reward}))].filter(entry=>!['candy','gold','companion_essence','bondstones','crafting_material'].includes(entry.reward.kind));const unique=new Map<string,typeof entries[number]>();for(const entry of entries){const key=`${entry.reward.kind}:${entry.reward.id}`,previous=unique.get(key);unique.set(key,previous?{...previous,source:`${previous.source} / ${entry.source}`} : entry);}return [...unique.values()].map(entry=>({...entry,owned:eventRewardOwned(state,entry.reward)}));}
export function eventInboxRewards(state:GameState,nowMs=Date.now()){
 if(!state.character)return [];
 const classId=state.character.classId;
 return Object.keys(state.account.eventProgressById??{}).flatMap(eventId=>{
  if(eventId===FROSTFALL_2026_EVENT_ID&&!frostfallRewardsDiscoverable(state.account,nowMs))return [];
  const definition=liveEventDef(eventId);if(!definition)return [];
  return definition.milestones(classId).filter(m=>m.points<=eventProgress(state,eventId)).map(m=>({eventId,eventName:definition.name,reward:m.reward,claimed:eventRewardClaimed(state,eventId,m.reward.id)}));
 });
}
export function claimEventReward(state:GameState,rewardId:string,nowMs=Date.now()):GameState{const earned=eventInboxRewards(state,nowMs).find(row=>row.reward.id===rewardId);if(!earned)throw new Error('This milestone is not complete.');if(earned.claimed)throw new Error('This reward was already claimed.');const rewarded=addReward(state,earned.reward,nowMs),claimId=`${earned.eventId}:${rewardId}`;return {...rewarded,account:{...rewarded.account,eventRewardClaimIds:[...(rewarded.account.eventRewardClaimIds??[]),claimId]}};}
export function claimAllEventMilestones(state:GameState,nowMs=Date.now()):GameState{const event=claimableLiveEvent(state,nowMs);if(!event||!state.character)throw new Error('Event rewards are no longer available.');const available=event.definition.milestones(state.character.classId).filter(entry=>entry.points<=eventProgress(state,event.definition.id)&&!eventRewardClaimed(state,event.definition.id,entry.reward.id));if(!available.length)throw new Error('No milestone rewards are ready.');return available.reduce((next,entry)=>claimEventReward(next,entry.reward.id,nowMs),state);}

export function availableEventRepeatCaches(state:GameState,eventId:string){const event=liveEventDef(eventId);if(!event)return 0;const earned=Math.floor(Math.max(0,eventProgress(state,eventId)-event.maxProgress)/1000),claimed=state.account.eventRepeatCacheClaimsById?.[eventId]??0;return Math.max(0,earned-claimed);}
export function claimEventRepeatCache(state:GameState,nowMs=Date.now()):GameState{const event=claimableLiveEvent(state,nowMs);if(!event)throw new Error('Event rewards are no longer available.');const id=event.definition.id,available=availableEventRepeatCaches(state,id);if(!available)throw new Error('Earn 1,000 reputation beyond the final milestone first.');return {...state,account:{...state.account,eventPrestigeBalanceById:{...(state.account.eventPrestigeBalanceById??{}),[id]:eventPrestigeBalance(state,id)+available},eventRepeatCacheClaimsById:{...(state.account.eventRepeatCacheClaimsById??{}),[id]:(state.account.eventRepeatCacheClaimsById?.[id]??0)+available}}};}

function utcDayKey(nowMs:number){return new Date(nowMs).toISOString().slice(0,10);}
function utcWeekKey(nowMs:number){const date=new Date(nowMs),daysSinceMonday=(date.getUTCDay()+6)%7;date.setUTCDate(date.getUTCDate()-daysSinceMonday);return date.toISOString().slice(0,10);}
function nextUtcDayMs(nowMs:number){const date=new Date(nowMs);return Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()+1);}
export function eventDailyGift(state:GameState,nowMs=Date.now()){const event=activeLiveEvent(state,nowMs);if(!event)return null;const startDay=Date.parse(new Date(event.runtime.startsAtMs).toISOString().slice(0,10)+'T00:00:00.000Z'),today=Date.parse(utcDayKey(nowMs)+'T00:00:00.000Z'),eventDay=Math.max(1,Math.floor((today-startDay)/86400_000)+1),giftDay=(eventDay-1)%event.definition.dailyGifts.length+1,baseGift=event.definition.dailyGifts.find(entry=>entry.day===giftDay)!,gift={...baseGift,rewardCurrency:promotedCommonReward(state,event.definition.id,baseGift.rewardCurrency,nowMs)};const id=`${event.definition.id}:${utcDayKey(nowMs)}`;return {id,eventDay,giftDay,gift,claimed:(state.account.eventDailyGiftClaimIds??[]).includes(id),nextAtMs:nextUtcDayMs(nowMs)};}
export function claimEventDailyGift(state:GameState,nowMs=Date.now()){const event=activeLiveEvent(state,nowMs),status=eventDailyGift(state,nowMs);if(!event||!status)throw new Error('This event is not active.');if(status.claimed)throw new Error("Today's festival gift was already claimed.");const rewarded=grantEventCurrencies(state,event.definition.id,status.gift.rewardCurrency,status.gift.rewardPrestige);return {...rewarded,account:{...rewarded.account,eventCandyChargesById:{...(rewarded.account.eventCandyChargesById??{}),...Object.fromEntries(eventCandies(event.definition).map(candy=>[candy.id,(rewarded.account.eventCandyChargesById?.[candy.id]??0)+1]))},eventDailyGiftClaimIds:[...(rewarded.account.eventDailyGiftClaimIds??[]),status.id].slice(-180)}};}
function contractId(eventId:string,objectiveId:string,nowMs:number){return `${eventId}:${utcWeekKey(nowMs)}:${objectiveId}`;}
export function eventContractBoard(state:GameState,nowMs=Date.now()){
  const event=claimableLiveEvent(state,nowMs);if(!event)return [];const boardTime=eventBoardTime(state,nowMs);
  const week=utcWeekKey(boardTime),bucket=state.account.eventPeriodActivityById?.[`${event.definition.id}:week:${week}`]??{};
  // All three weekly activities are active immediately. Collection progress credits them automatically.
  return event.definition.weeklyObjectives.map(objective=>{const id=contractId(event.definition.id,objective.id,boardTime),claimed=(state.account.eventWeeklyClaimIds??[]).includes(id),progress=Math.max(0,Math.floor(bucket[objective.source]??0));return {id,objective:{...objective,rewardCurrency:promotedCommonReward(state,event.definition.id,objective.rewardCurrency,boardTime),rewardPrestige:eventPrestigeReward(objective.source,objective.rewardPrestige)},accepted:true,claimed,progress};});
}
export function acceptEventContract(state:GameState,objectiveId:string,nowMs=Date.now()):GameState{
  const event=activeLiveEvent(state,nowMs);if(!event)throw new Error('This event is not active.');if(!eventContractBoard(state,nowMs).some(entry=>entry.objective.id===objectiveId))throw new Error('This weekly activity is not available.');return state;
}
export function eventObjectiveProgress(state:GameState,eventId:string,objectiveId:string,nowMs=Date.now()){if(claimableLiveEvent(state,nowMs)?.definition.id!==eventId)return 0;return eventContractBoard(state,nowMs).find(entry=>entry.objective.id===objectiveId)?.progress??0;}
export function eventObjectiveClaimed(state:GameState,eventId:string,objectiveId:string,nowMs=Date.now()){if(claimableLiveEvent(state,nowMs)?.definition.id!==eventId)return false;return eventContractBoard(state,nowMs).find(entry=>entry.objective.id===objectiveId)?.claimed??false;}
export function claimEventObjective(state:GameState,objectiveId:string,nowMs=Date.now()):GameState{
  return claimEventWeeklyObjective(state,objectiveId,nowMs);
}

export function eventWeeklyBoard(state:GameState,nowMs=Date.now()){return eventContractBoard(state,nowMs);}
export function claimEventWeeklyObjective(state:GameState,objectiveId:string,nowMs=Date.now()):GameState{const event=claimableLiveEvent(state,nowMs);if(!event)throw new Error('Event rewards are no longer available.');const challenge=eventWeeklyBoard(state,nowMs).find(entry=>entry.objective.id===objectiveId);if(!challenge)throw new Error('Unknown weekly challenge.');if(challenge.claimed)throw new Error('This weekly challenge was already claimed.');if(challenge.progress<challenge.objective.required)throw new Error('Complete the weekly challenge first.');const id=event.definition.id,progress={...(state.account.eventProgressById??{})},currency={...(state.account.eventCurrencyBalanceById??{})},prestige={...(state.account.eventPrestigeBalanceById??{})};progress[id]=(progress[id]??0)+challenge.objective.rewardCurrency;currency[id]=(currency[id]??0)+challenge.objective.rewardCurrency;prestige[id]=(prestige[id]??0)+challenge.objective.rewardPrestige;return {...state,account:{...state.account,eventProgressById:progress,eventCurrencyBalanceById:currency,eventPrestigeBalanceById:prestige,eventWeeklyClaimIds:[...(state.account.eventWeeklyClaimIds??[]),challenge.id].slice(-160)}};}

function eventOfferOwnPurchaseCount(state:GameState,eventId:string,offerId:string){return Math.max(0,Math.floor(state.account.eventShopPurchaseCounts?.[`${eventId}:${offerId}`]??0));}
/** Five purchases per candy and per currency type; both currencies have independent stock. */
export function eventOfferPurchaseCount(state:GameState,eventId:string,offerId:string,nowMs=Date.now()){
 const definition=liveEventDef(eventId),offers=definition?[...definition.shop,...eventPrestigeSupplyOffers(definition)]:[];
 const offer=offers.find(row=>row.id===offerId);
 // Frostfall emotes can also be earned via milestones/discoveries. Never charge twice for the same permanent unlock.
 if(offer?.reward.kind==='emote'&&definition?.visualKey==='frostfall'&&eventRewardOwned(state,offer.reward))return offer.limit;
 if(offer?.perUtcWeek)return Math.max(0,Math.floor(state.account.eventShopPurchaseCounts?.[`${eventId}:${offerId}:week:${utcWeekKey(nowMs)}`]??0));
 if(offer?.reward.kind==='candy')return offers.filter(row=>row.currency===offer.currency&&row.reward.kind==='candy'&&row.reward.id===offer.reward.id).reduce((total,row)=>total+eventOfferOwnPurchaseCount(state,eventId,row.id),0);
 return eventOfferOwnPurchaseCount(state,eventId,offerId);
}
export function eventShopOffers(state:GameState,nowMs=Date.now()){
 const event=claimableLiveEvent(state,nowMs);if(!event)return [];
 const offers=[...event.definition.shop,...eventPrestigeSupplyOffers(event.definition)].map(offer=>
  offer.currency==='common'&&frostfallChristmasOffer(event.definition.id,offer.id,nowMs)
   ?{...offer,cost:offer.cost-FROSTFALL_CHRISTMAS_CANDY_DISCOUNT,limit:FROSTFALL_CHRISTMAS_CANDY_STOCK}:offer);
 // Only the two Christmas common-currency candies remain purchasable in grace.
 return event.phase==='active'?offers:offers.filter(offer=>offer.reward.kind!=='candy'||(offer.currency==='common'&&frostfallChristmasOffer(event.definition.id,offer.id,nowMs)));
}
/** @deprecated Compatibility alias for older tests/callers. Player-facing UI uses Event Shop; this is not the retired player Market. */
export const eventMarketOffers=eventShopOffers;
export function purchaseEventOffer(state:GameState,offerId:string,nowMs=Date.now(),quantity=1):GameState{
  const event=claimableLiveEvent(state,nowMs);if(!event)throw new Error('The event shop is closed.');const baseOffer=[...event.definition.shop,...eventPrestigeSupplyOffers(event.definition)].find(entry=>entry.id===offerId);if(!baseOffer)throw new Error('Unknown event-shop offer.');const offer=eventShopOffers(state,nowMs).find(entry=>entry.id===offerId);if(!offer)throw new Error('Event candy purchases close when the event ends.');const christmas=offer.currency==='common'&&frostfallChristmasOffer(event.definition.id,offer.id,nowMs);if(!Number.isSafeInteger(quantity)||quantity<1||quantity>(christmas?FROSTFALL_CHRISTMAS_CANDY_STOCK:1))throw new Error('Invalid purchase quantity.');if((state.character?.level??0)<(offer.minLevel??1))throw new Error(`Reach level ${offer.minLevel} to purchase this offer.`);if(offer.reward.kind==='crafting_material'&&(!offer.reward.tier||!equipmentShopTierUnlocked(state,offer.reward.tier)))throw new Error(equipmentShopTierLockReason(offer.reward.tier??1));const count=eventOfferPurchaseCount(state,event.definition.id,offerId,nowMs);if(count+quantity>(offer.perUtcWeek??offer.limit))throw new Error(offer.perUtcWeek?'Weekly resource purchase limit reached.':'Purchase limit reached.');
  const common={...(state.account.eventCurrencyBalanceById??{})},prestige={...(state.account.eventPrestigeBalanceById??{})},balance=offer.currency==='common'?(common[event.definition.id]??0):(prestige[event.definition.id]??0);const cost=offer.cost*quantity;if(balance<cost)throw new Error(`Requires ${cost} ${offer.currency==='common'?event.definition.currencyName:event.definition.prestigeCurrencyName}.`);if(offer.currency==='common')common[event.definition.id]=balance-cost;else prestige[event.definition.id]=balance-cost;
  const rewarded=addReward(state,christmas?{...offer.reward,quantity:(offer.reward.quantity??1)*quantity}:offer.reward,nowMs),key=`${event.definition.id}:${offer.id}`;return {...rewarded,account:{...rewarded.account,eventCurrencyBalanceById:common,eventPrestigeBalanceById:prestige,eventShopPurchaseCounts:{...(rewarded.account.eventShopPurchaseCounts??{}),[key]:eventOfferOwnPurchaseCount(state,event.definition.id,offerId)+quantity,...(offer.perUtcWeek?{[`${key}:week:${utcWeekKey(nowMs)}`]:count+1}:{})}}};
}

export function chooseEventProject(state:GameState,choiceId:string,nowMs=Date.now()):GameState{const event=activeLiveEvent(state,nowMs);if(!event)throw new Error('This event is not active.');if(!event.definition.choices.some(choice=>choice.id===choiceId))throw new Error('Unknown event project.');const existing=state.account.eventChoiceById?.[event.definition.id];if(existing&&existing!==choiceId)throw new Error('Your event project is already locked for this event.');return {...state,account:{...state.account,eventChoiceById:{...(state.account.eventChoiceById??{}),[event.definition.id]:choiceId}}};}
export function contributeEventCurrency(state:GameState,quantity:number,nowMs=Date.now()):GameState{if(!EVENT_COMMUNITY_ENABLED)throw new Error('Community event contributions are temporarily unavailable.');const event=activeLiveEvent(state,nowMs);if(!event)throw new Error('This event is not active.');if(event.definition.communityEnabled!==true)throw new Error('Community event contributions are not enabled.');if(!state.account.eventChoiceById?.[event.definition.id])throw new Error('Choose an event project first.');const amount=Math.max(0,Math.floor(quantity)),credited=eventContributionValue(state,event.definition.id,amount),balance=eventCurrencyBalance(state,event.definition.id);if(!amount||balance<amount)throw new Error('Not enough event currency.');return {...state,account:{...state.account,eventCurrencyBalanceById:{...(state.account.eventCurrencyBalanceById??{}),[event.definition.id]:balance-amount},eventContributionById:{...(state.account.eventContributionById??{}),[event.definition.id]:(state.account.eventContributionById?.[event.definition.id]??0)+credited}}};}
export function eventCommunityStage(state:GameState,nowMs=Date.now()){if(!EVENT_COMMUNITY_ENABLED)return 0;const event=claimableLiveEvent(state,nowMs);if(!event||event.definition.communityEnabled!==true)return 0;if(state.account.eventCommunityProgressById)return Math.min(100,Math.max(0,state.account.eventCommunityProgressById[event.definition.id]??0));const contribution=Math.max(0,state.account.eventContributionById?.[event.definition.id]??0);return Math.min(100,Math.floor(contribution*100/Math.max(1,event.definition.communityGoal)));}
export function eventCommunityMilestones(state:GameState,nowMs=Date.now()){if(!EVENT_COMMUNITY_ENABLED)return [];const event=claimableLiveEvent(state,nowMs);if(!event||event.definition.communityEnabled!==true)return [];const stage=eventCommunityStage(state,nowMs),contribution=Math.max(0,state.account.eventContributionById?.[event.definition.id]??0),eligible=contribution>=EVENT_COMMUNITY_MIN_CONTRIBUTION;return event.definition.communityMilestones.map(milestone=>({milestone:{...milestone,rewardCurrency:promotedCommonReward(state,event.definition.id,milestone.rewardCurrency,eventBoardTime(state,nowMs))},ready:stage>=milestone.percent,eligible,claimed:(state.account.eventCommunityClaimIds??[]).includes(`${event.definition.id}:${milestone.percent}`)}));}
export function claimEventCommunityMilestone(state:GameState,percent:number,nowMs=Date.now()){if(!EVENT_COMMUNITY_ENABLED)throw new Error('Community event rewards are temporarily unavailable.');const event=claimableLiveEvent(state,nowMs);if(!event||event.definition.communityEnabled!==true)throw new Error('Community event rewards are not enabled.');const status=eventCommunityMilestones(state,nowMs).find(entry=>entry.milestone.percent===percent);if(!status)throw new Error('Unknown community milestone.');if(status.claimed)throw new Error('This community reward was already claimed.');if(!status.eligible)throw new Error(`Contribute at least ${EVENT_COMMUNITY_MIN_CONTRIBUTION} event currency to qualify for community rewards.`);if(!status.ready)throw new Error('The community has not reached this milestone.');let rewarded:GameState=grantEventCurrencies(state,event.definition.id,status.milestone.rewardCurrency,status.milestone.rewardPrestige);if(status.milestone.reward)rewarded=addReward(rewarded,status.milestone.reward,nowMs);return {...rewarded,account:{...rewarded.account,eventCommunityClaimIds:[...(rewarded.account.eventCommunityClaimIds??[]),`${event.definition.id}:${percent}`].slice(-80)}};}

/** Development-only local runtime switch. Production uses the Supabase event row. */
export function setLocalEventEnabled(state:GameState,enabled:boolean,nowMs=Date.now(),eventId=LIVE_EVENT_CATALOG[0].id):GameState{
 const runtime:LiveEventRuntime|undefined=enabled?{eventId,enabled:true,startsAtMs:nowMs-60_000,endsAtMs:nowMs+21*86400_000}:undefined;
 return {...state,account:{...state.account,liveEvent:runtime}};
}

export function eventReadyClaimCount(state:GameState,nowMs=Date.now()){
 const event=claimableLiveEvent(state,nowMs);if(!event)return 0;const id=event.definition.id;
 const daily=eventDailyGift(state,nowMs),readyDaily=daily&&!daily.claimed?1:0;
 // Contracts and weeklies are now the same auto-tracked activity board. Count each reward once.
 const readyActivities=eventWeeklyBoard(state,nowMs).filter(row=>!row.claimed&&row.progress>=row.objective.required).length;
 const readyDiscoveries=eventDiscoveryBoard(state,nowMs).filter(row=>row.ready&&!row.claimed).length;
 const readyMilestones=eventMilestones(state,nowMs).filter(row=>row.points<=eventProgress(state,id)&&!eventRewardClaimed(state,id,row.reward.id)).length;
 const readyCommunity=EVENT_COMMUNITY_ENABLED&&event.definition.communityEnabled===true?eventCommunityMilestones(state,nowMs).filter(row=>row.ready&&row.eligible&&!row.claimed).length:0;
 return readyDaily+readyActivities+readyDiscoveries+readyMilestones+readyCommunity+availableEventRepeatCaches(state,id);
}

/** Claims shown on the Rewards tab; daily gifts and activity claims live elsewhere. */
export function eventMilestoneReadyClaimCount(state:GameState,nowMs=Date.now()){
 const event=claimableLiveEvent(state,nowMs);if(!event||!state.character)return 0;const id=event.definition.id;
 return event.definition.milestones(state.character.classId).filter(entry=>entry.points<=eventProgress(state,id)&&!eventRewardClaimed(state,id,entry.reward.id)).length;
}
export function eventRewardTabReadyClaimCount(state:GameState,nowMs=Date.now()){
 const event=claimableLiveEvent(state,nowMs);if(!event)return 0;const id=event.definition.id;
 return eventDiscoveryBoard(state,nowMs).filter(row=>row.ready&&!row.claimed).length
  +eventMilestones(state,nowMs).filter(row=>row.points<=eventProgress(state,id)&&!eventRewardClaimed(state,id,row.reward.id)).length
  +(EVENT_COMMUNITY_ENABLED&&event.definition.communityEnabled===true?eventCommunityMilestones(state,nowMs).filter(row=>row.ready&&row.eligible&&!row.claimed).length:0)
  +availableEventRepeatCaches(state,id);
}
