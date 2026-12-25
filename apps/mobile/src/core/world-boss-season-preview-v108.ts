/**
 * Hidden developer preview of one whole World Boss event (V108).
 *
 * The preview runs the REAL season, shop and rankings rules. Only its inputs
 * are recorded: the fights are real shared-engine World Boss fights of on-band
 * saved characters (generated fixture), the other players are sample accounts and
 * the chest loot was rolled by the server-side chest engine when the fixture
 * was generated. Nothing is saved, granted or sent anywhere.
 */
import {applyWorldBossCommunityDamageV108,createWorldBossEventV108,donateWorldBossSuppliesV108,markWorldBossChestOpenedV108,
 newWorldBossAccountEventV108,settleWorldBossAttemptV108,syncWorldBossAccountV108,worldBossAttemptsLeftV108,worldBossCreditedTotalV108,
 worldBossImpactTotalV108,worldBossPhaseV108,worldBossSigilsEarnedV108,WORLD_BOSS_SIGILS_V108,
 type WorldBossAccountEventV108,type WorldBossAttemptReceiptV108,type WorldBossChestKindV108,type WorldBossEventV108,
 type WorldBossFightResultV108,type WorldBossIdV108,type WorldBossWorldV108} from '../../../../backend/src/server/combat/v2/world-boss-season-v108';
import {creditWorldSigilsV108,newWorldSigilWalletV108,purchaseWorldSigilItemV108,worldSigilShopViewV108,
 type WorldSigilReceiptV108,type WorldSigilShopWindowV108,type WorldSigilWalletV108} from '../../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';
import {worldBossBoardViewV108,type WorldBossBoardViewV108,type WorldBossPastEventV108,
 type WorldBossRankingRowV108} from '../../../../backend/src/server/combat/v2/world-boss-rankings-v108';
import type {WorldBossReplayInput} from './world-boss-replay-presentation';

export const WORLD_BOSS_SEASON_PREVIEW_V108_RELEASED=false as const;
export type WorldBossCampTrackPreviewV108='fortifications'|'fieldProvisions'|'siegecraft';
export type WorldBossCampEffectPreviewV108='boss_damage'|'starting_hp'|'starting_hp_healing'|'guard'|'guard_weak_points';
export interface WorldBossCampBonusPreviewV108{readonly track:WorldBossCampTrackPreviewV108;readonly tier:1|2;
 readonly effect:WorldBossCampEffectPreviewV108;readonly percent:number;}
/** The War Camp bonuses in force (V11): what each raised track does for every party in the event. */
export function worldBossPreviewCampBonusesV108(levels:Readonly<Record<WorldBossCampTrackPreviewV108,0|1|2>>):WorldBossCampBonusPreviewV108[]{
 const out:WorldBossCampBonusPreviewV108[]=[];
 const tier=(track:WorldBossCampTrackPreviewV108)=>{
  const value=levels?.[track];
  if(value!==0&&value!==1&&value!==2)throw Error('world_boss_preview_v108_invalid_camp');
  return value;
 };
 const f=tier('fortifications'),p=tier('fieldProvisions'),g=tier('siegecraft');
 if(f)out.push({track:'fortifications',tier:f,effect:'boss_damage',percent:f*5});
 if(p)out.push({track:'fieldProvisions',tier:p,effect:p===2?'starting_hp_healing':'starting_hp',percent:5});
 if(g)out.push({track:'siegecraft',tier:g,effect:g===2?'guard_weak_points':'guard',percent:5});
 return out;
}
const DAY=86_400_000;
type ReplayRow=readonly [number,string,string,string|0,string|0,number,number,string|0];
export interface WorldBossPreviewChestReceiptV108{
 readonly sourceKey:string;readonly kind:WorldBossChestKindV108;
 readonly resources:readonly {itemId:string;name:string;quantity:number}[];
 readonly gear:null|{readonly instanceId:string;readonly name:string;readonly rarity:string;readonly quality:number;readonly skill:string;
  readonly slot:string;readonly gatheringSpeedBasisPoints:number;
  readonly bonusStats:readonly {stat:string;skill:string;bonusBasisPoints:number}[]};
}
export interface WorldBossSeasonFixtureV108{
 readonly event:{eventId:string;bossId:string;startsAtMs:number;endsAtMs:number;worldMaxHp:number};
 readonly accountId:string;readonly camp:{tracksAtLeastTier1:number};
 /** War Camp levels the recorded fights were fought with. */
 readonly campLevels:Readonly<Record<WorldBossCampTrackPreviewV108,0|1|2>>;
 readonly worldHpBeforeAttempt:readonly number[];
 /** [party size - 1][attempt - 1] */
 readonly attempts:readonly (readonly {
  result:{phase:string;roles:readonly string[];localBossHpLoss:number;matchedSubsetMaximum:number;survivors:number};
  replay:{bossId:string;phase:string;
   /** The one tonic the whole party fought under (V112). */
   tonicItemId:string|null;
   /** `companionId` is the companion that character brought, or null. */
   party:readonly {characterId:string;name:string;classId:string;level:number;maxHp:number;companionId:string|null}[];
   /** Rows of [round,type,abilityId,actorId,targetId,amount,absorbed,detail]; a companion's assist is a `companion_strike|companion_heal|companion_shield` row. */
   events:readonly (readonly (string|number)[])[];
   ledger:readonly {characterId:string;role:string;bossHpDamage:number;effectiveHealing:number;shieldConsumed:number;tankProtection:number;
    cleansePrevented:number;interrupts:number;companionAssists:number;survived:boolean}[]};
 }[])[];
 readonly damageChestRolls:readonly number[];
 readonly chestReceipts:Readonly<Record<string,unknown>>;
 readonly rivals:readonly WorldBossRankingRowV108[];
 readonly pastEvents:readonly unknown[];
 readonly startingSigils:number;
}
/** The fight-screen input: the replay model plus each hero's maximum HP for the party bars. */
export type WorldBossPreviewReplayV108=Omit<WorldBossReplayInput,'party'>&{readonly party:readonly {characterId:string;name:string;classId:string;level:number;
 maxHp:number;companionId:string|null}[]};
export interface WorldBossSeasonPreviewV108{
 readonly event:WorldBossEventV108;readonly world:WorldBossWorldV108;readonly account:WorldBossAccountEventV108;
 readonly wallet:WorldSigilWalletV108;readonly nowMs:number;
 readonly receipts:readonly WorldBossAttemptReceiptV108[];
 readonly openedChests:readonly WorldBossPreviewChestReceiptV108[];
 readonly purchases:readonly WorldSigilReceiptV108[];
}
const fail=(code:string):never=>{throw Error('world_boss_preview_v108_'+code);};

export function createWorldBossSeasonPreviewV108(fixture:WorldBossSeasonFixtureV108):WorldBossSeasonPreviewV108{
 const made=createWorldBossEventV108({...fixture.event,bossId:fixture.event.bossId as WorldBossIdV108});
 if(worldBossPreviewCampBonusesV108(fixture.campLevels).length!==fixture.camp.tracksAtLeastTier1)fail('invalid_camp');
 const world=applyWorldBossCommunityDamageV108(made.event,made.world,made.world.remainingHp-fixture.worldHpBeforeAttempt[0]);
 let wallet=newWorldSigilWalletV108(fixture.accountId);
 // Sigils saved from earlier sample events, so the shop can be tried before the first fight.
 for(let left=fixture.startingSigils,i=1;left>0;left-=100,i++)wallet=creditWorldSigilsV108(wallet,'PREVIEW_EARLIER_EVENT_'+i,Math.min(100,left));
 return {event:made.event,world,account:newWorldBossAccountEventV108(made.event,fixture.accountId),wallet,
  nowMs:made.event.startsAtMs+3_600_000,receipts:[],openedChests:[],purchases:[]};
}
/** Move the event's Sigil ledger into the account-wide wallet; every entry is credited once. */
function creditLedger(state:WorldBossSeasonPreviewV108,account:WorldBossAccountEventV108):WorldSigilWalletV108{
 let wallet=state.wallet;
 for(const entry of account.sigils)wallet=creditWorldSigilsV108(wallet,state.event.eventId+':'+entry.key,entry.sigils);
 return wallet;
}
export const worldBossPreviewPhaseV108=(state:WorldBossSeasonPreviewV108)=>worldBossPhaseV108(state.event,state.world);
export const worldBossPreviewSummaryV108=(state:WorldBossSeasonPreviewV108)=>({
 attemptsLeft:worldBossAttemptsLeftV108(state.account),
 sigilsThisEvent:worldBossSigilsEarnedV108(state.account),sigilCap:WORLD_BOSS_SIGILS_V108.eventCap,
 impactTotal:worldBossImpactTotalV108(state.account),creditedTotal:worldBossCreditedTotalV108(state.account),
 donationsLeft:WORLD_BOSS_SIGILS_V108.donationsPerEvent-state.account.donations,
 worldHpFraction:state.world.remainingHp/state.event.worldMaxHp,defeated:state.world.remainingHp===0,
 unopenedChests:state.account.chests.filter(c=>!c.opened).length,
});

/**
 * Spend one attempt with a party of one, two or three characters. Returns the
 * settled receipt and the replay of that exact fight for the fight screen.
 */
export function previewWorldBossAttackV108(state:WorldBossSeasonPreviewV108,fixture:WorldBossSeasonFixtureV108,partySize:number,
 reduceMotion=false):{state:WorldBossSeasonPreviewV108;receipt:WorldBossAttemptReceiptV108;replay:WorldBossPreviewReplayV108}{
 const ordinal=state.account.attempts.length;
 const fight=fixture.attempts[partySize-1]?.[ordinal];
 if(!Number.isSafeInteger(partySize)||!fight)fail(ordinal>=3?'no_attempts_left':'invalid_party');
 if(fight.result.phase!==worldBossPhaseV108(state.event,state.world))fail('phase_mismatch');
 const nowMs=state.nowMs+3_600_000;
 const settled=settleWorldBossAttemptV108({event:state.event,world:state.world,account:state.account,camp:fixture.camp,nowMs,
  result:fight.result as WorldBossFightResultV108,
  chestRoll:sourceKey=>fixture.damageChestRolls[Number(sourceKey.slice(sourceKey.lastIndexOf('_')+1))-1]??9_999});
 // The rest of the realm keeps fighting between your attempts, and finishes the boss after your last one.
 const target=ordinal<2?fixture.worldHpBeforeAttempt[ordinal+1]:0;
 const world=applyWorldBossCommunityDamageV108(state.event,settled.world,Math.max(0,settled.world.remainingHp-target));
 const account=syncWorldBossAccountV108({event:state.event,world,account:settled.account,camp:fixture.camp,nowMs});
 const events=(fight.replay.events as unknown as readonly ReplayRow[]).map(([round,type,abilityId,actorId,targetId,amount,absorbed,detail])=>({
  round,type,abilityId,...(actorId?{actorId}:{}),...(targetId?{targetId}:{}),amount,...(absorbed?{absorbed}:{}),...(detail?{detail}:{})}));
 const replay:WorldBossPreviewReplayV108={bossId:fight.replay.bossId,phase:fight.replay.phase as WorldBossReplayInput['phase'],
  party:fight.replay.party,tonicItemId:fight.replay.tonicItemId,events,ledger:fight.replay.ledger,reduceMotion,
  world:{maxHp:state.event.worldMaxHp,hpBefore:settled.receipt.worldHpBefore,creditedHp:settled.receipt.worldHpDamage}};
 const next={...state,world,account,nowMs,receipts:[...state.receipts,settled.receipt]};
 return {state:{...next,wallet:creditLedger(next,account)},receipt:settled.receipt,replay};
}
export function previewWorldBossDonateV108(state:WorldBossSeasonPreviewV108,fixture:WorldBossSeasonFixtureV108):WorldBossSeasonPreviewV108{
 const account=donateWorldBossSuppliesV108({event:state.event,world:state.world,account:state.account,camp:fixture.camp,nowMs:state.nowMs});
 return {...state,account,wallet:creditLedger(state,account)};
}
export function previewWorldBossOpenChestV108(state:WorldBossSeasonPreviewV108,fixture:WorldBossSeasonFixtureV108,sourceKey:string):
 {state:WorldBossSeasonPreviewV108;receipt:WorldBossPreviewChestReceiptV108}{
 const receipt=fixture.chestReceipts[sourceKey.toLowerCase()] as WorldBossPreviewChestReceiptV108|undefined;
 if(!receipt)fail('unknown_chest');
 const account=markWorldBossChestOpenedV108(state.account,sourceKey);
 return {state:{...state,account,openedChests:[...state.openedChests,receipt!]},receipt:receipt!};
}
const shopWindow=(state:WorldBossSeasonPreviewV108):WorldSigilShopWindowV108=>({eventId:state.event.eventId,featuredBossId:state.event.bossId,
 opensAtMs:state.event.startsAtMs,closesAtMs:state.event.startsAtMs+14*DAY});
export const previewWorldSigilShopV108=(state:WorldBossSeasonPreviewV108,collectionOnly=false)=>worldSigilShopViewV108(state.wallet,shopWindow(state),state.nowMs,collectionOnly);
export function previewWorldSigilBuyV108(state:WorldBossSeasonPreviewV108,itemId:string,optionId:string|null=null,collectionOnly=false):
 {state:WorldBossSeasonPreviewV108;receipt:WorldSigilReceiptV108}{
 const bought=purchaseWorldSigilItemV108({wallet:state.wallet,window:shopWindow(state),nowMs:state.nowMs,
  requestId:'preview-purchase-'+(state.purchases.length+1),itemId,optionId,collectionOnly});
 return {state:{...state,wallet:bought.wallet,purchases:[...state.purchases,bought.receipt]},receipt:bought.receipt};
}
/** Both boards of the current event (sample rivals plus your own settled attempts) and the past events. */
export function previewWorldBossRankingsV108(state:WorldBossSeasonPreviewV108,fixture:WorldBossSeasonFixtureV108):
 {damage:WorldBossBoardViewV108;season:WorldBossBoardViewV108;pastEvents:readonly WorldBossPastEventV108[]}{
 const a=state.account;
 const rows:WorldBossRankingRowV108[]=[...fixture.rivals,{accountId:a.accountId,displayName:'You',attempts:a.attempts.length,
  creditedDamage:worldBossCreditedTotalV108(a),impact:worldBossImpactTotalV108(a),
  bestAttemptDamage:Math.max(0,...a.attempts.map(x=>x.creditedDamage)),reachedAtMs:a.attempts.length?a.attempts[a.attempts.length-1].settledAtMs:0}];
 return {damage:worldBossBoardViewV108(rows,'damage',a.accountId,10),season:worldBossBoardViewV108(rows,'season',a.accountId,10),
  pastEvents:fixture.pastEvents as readonly WorldBossPastEventV108[]};
}
