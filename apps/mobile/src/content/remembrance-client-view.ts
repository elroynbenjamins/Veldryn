import {REMEMBRANCE_2026 as season,REMEMBRANCE_VOUCHERS,remembrancePhase} from './remembrance-policy';
import {remembranceOffer} from './remembrance-catalog';
import {CHRONICLE_DURATION_KEYS,CHRONICLE_SNAPSHOT_KEYS} from './remembrance-view';
import type {ChronicleView,RemembranceFestivalView} from './remembrance-view';

export type RemembranceReadMode='remembrance'|'remembrance-archive';
export type RemembranceReadPayload=RemembranceFestivalView|Extract<ChronicleView,{status:'ready'}>;
const metricKeys=new Set<string>(['monstersDefeated','foodEaten','oreMined','woodCollected','fishCaught','herbsGathered','itemsCrafted','professionActions','estimatedOnlineSeconds','activitySeconds','activeDays','recordedActiveDays','longestActiveStreak','charactersCreated','craftingActions','scoutingClaims','explorationRoutesCompleted','explorationSurveysCompleted','companionMissionsCompleted','companionTrainingCompleted','dungeonCompletions',...CHRONICLE_DURATION_KEYS,...CHRONICLE_SNAPSHOT_KEYS]);
const snapshotKeys=new Set<string>(CHRONICLE_SNAPSHOT_KEYS);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const invalid=(code:string):never=>{throw Error(code);};

function validateReady(v:Record<string,unknown>):void{
 if(v.status!=='ready'||v.year!==season.year||v.cutoffAtMs!==season.revealAtMs||!time(v.accountCreatedAtMs)||v.accountCreatedAtMs>=season.revealAtMs||!Array.isArray(v.metrics))invalid('chronicle_invalid_view');
 const start=Math.max(Date.UTC(season.year,0,1),v.accountCreatedAtMs as number),seen=new Set<string>();
 for(const m of v.metrics as unknown[]){
  if(!record(m)||typeof m.key!=='string'||!metricKeys.has(m.key)||seen.has(m.key)||!time(m.value)||!time(m.trackedSinceMs)||m.trackedSinceMs<start||m.trackedSinceMs>=season.revealAtMs||
   (m.coverage!=='complete'&&m.coverage!=='partial'&&m.coverage!=='snapshot')||(snapshotKeys.has(m.key)!==(m.coverage==='snapshot'))||(m.coverage==='complete'&&m.trackedSinceMs!==start))invalid('chronicle_invalid_metric');
  seen.add((m as Record<string,unknown>).key as string);
 }
}

/** Accept only the account-scoped, canonical server projection. This is a
 * defensive client parser, not reward or release authority. No device clock
 * participates in release, phase or Chronicle validation. */
export function parseRemembranceReadPayload(mode:RemembranceReadMode,accountId:string,payload:unknown):RemembranceReadPayload|null{
 if(!accountId||!record(payload)||payload.accountId!==accountId) return invalid('remembrance_read_failed');
 const v=payload.view;
 if(v===null)return null;
 if(!record(v))return invalid('remembrance_invalid_view');
 if(mode==='remembrance-archive'){
  validateReady(v);
  return v as unknown as Extract<ChronicleView,{status:'ready'}>;
 }
 if(v.accountId!==accountId||v.year!==season.year||!time(v.serverNowMs)||v.serverNowMs<season.startsAtMs||v.serverNowMs>=season.claimsEndAtMs||v.claimsEndAtMs!==season.claimsEndAtMs||
    v.phase!==remembrancePhase(season,v.serverNowMs)||!Array.isArray(v.offers)||!record(v.remaining)||!record(v.chronicle))return invalid('remembrance_invalid_view');
 const balances=v.remaining,seen=new Set<string>();
 for(const [kind,max] of Object.entries(REMEMBRANCE_VOUCHERS)){
  const n=balances[kind];
  if(!time(n)||n>max)return invalid('remembrance_invalid_balance');
 }
 for(const offer of v.offers){
  if(!record(offer)||typeof offer.rewardId!=='string'||seen.has(offer.rewardId)||typeof offer.status!=='string'||!['available','owned','spent','closed','ineligible'].includes(offer.status))return invalid('remembrance_invalid_offer');
  const canonical=remembranceOffer(season.year,offer.rewardId);
  if(!canonical||(offer.status==='available'&&balances[canonical.kind]===0))return invalid('remembrance_invalid_offer');
  seen.add(offer.rewardId);
 }
 const chronicle=v.chronicle;
 switch(chronicle.status){
  case 'ready':
   if(v.serverNowMs<season.revealAtMs)return invalid('chronicle_early_reveal');
   validateReady(chronicle);break;
  case 'sealed':
   if(chronicle.revealsAtMs!==season.revealAtMs||chronicle.serverNowMs!==v.serverNowMs||v.serverNowMs>=season.revealAtMs)return invalid('chronicle_invalid_view');
   break;
  case 'pending':
   if(chronicle.revealsAtMs!==season.revealAtMs||v.serverNowMs<season.revealAtMs)return invalid('chronicle_invalid_view');
   break;
  case 'not_applicable':
   if(v.serverNowMs<season.revealAtMs)return invalid('chronicle_invalid_view');
   break;
  default:return invalid('chronicle_invalid_view');
 }
 return v as unknown as RemembranceFestivalView;
}
