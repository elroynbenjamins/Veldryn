/**
 * Hidden QA store for the World Boss V109 service: an in-memory stand-in for
 * the Postgres transaction. Transactions run one at a time on a private copy
 * of the data and replace it only when the work finishes without throwing,
 * which is the all-or-nothing behaviour the service relies on.
 */
import type {WorldBossRankingRowV108} from '../world-boss-rankings-v108';
import {WORLD_BOSS_KEPT_ATTEMPTS_V108} from '../world-boss-season-v108';
import type {WorldSigilWalletV108} from '../world-boss-sigil-shop-v108';
import type {WorldBossAccountRowV109,WorldBossCampLevelsV109,WorldBossCampTrackV109,WorldBossEventRowV109,WorldBossGrantV109,
 WorldBossStoreV109,WorldBossTxV109} from '../world-boss-service-v109';

interface Data{
 events:Record<string,WorldBossEventRowV109>;
 accounts:Record<string,WorldBossAccountRowV109>;
 wallets:Record<string,WorldSigilWalletV108>;
 rankings:Record<string,Record<string,WorldBossRankingRowV108>>;
 replays:Record<string,unknown>;
 grants:Record<string,WorldBossGrantV109>;
 /** War Supplies bundles each account can still pay for. */
 supplies:Record<string,number>;
 campProgress:Record<string,Record<WorldBossCampTrackV109,number>>;
 ownedSlots:Record<string,string[]>;
 /** Tonics each account still holds, by item ID. */
 tonics:Record<string,Record<string,number>>;
}
/** Bundles a track needs for Tier I and Tier II in this QA store. */
export const QA_CAMP_TIER_BUNDLES_V109=[1,3] as const;
export class WorldBossMemoryStoreV109 implements WorldBossStoreV109{
 data:Data={events:{},accounts:{},wallets:{},rankings:{},replays:{},grants:{},supplies:{},campProgress:{},ownedSlots:{},tonics:{}};
 transactions=0;rollbacks=0;
 private tail:Promise<unknown>=Promise.resolve();
 seasons:Record<string,string>={};
 addEvent(row:WorldBossEventRowV109,seasonId?:string){this.data.events[row.event.eventId]=structuredClone(row);if(seasonId)this.seasons[row.event.eventId]=seasonId;}
 async transaction<T>(scope:{eventId:string;accountId:string},work:(tx:WorldBossTxV109)=>Promise<T>):Promise<T>{
  const run=async()=>{
   this.transactions++;
   const copy=structuredClone(this.data),key=scope.eventId+'|'+scope.accountId;
   const tx:WorldBossTxV109={
    event:async()=>structuredClone(copy.events[scope.eventId]??null),
    account:async()=>structuredClone(copy.accounts[key]??null),
    wallet:async()=>structuredClone(copy.wallets[scope.accountId]??null),
    putWorld:async world=>{copy.events[scope.eventId]={...copy.events[scope.eventId],world:structuredClone(world)};},
    putAccount:async row=>{copy.accounts[key]=structuredClone(row);},
    putWallet:async wallet=>{copy.wallets[scope.accountId]=structuredClone(wallet);},
    putRanking:async row=>{(copy.rankings[scope.eventId]??={})[row.accountId]=structuredClone(row);},
    putReplay:async(ordinal,replay)=>{copy.replays[key+'|'+ordinal]=structuredClone(replay);delete copy.replays[key+'|'+(ordinal-WORLD_BOSS_KEPT_ATTEMPTS_V108)];},
    enqueueGrant:async(grantKey,grant)=>{if(!(grantKey in copy.grants))copy.grants[grantKey]=structuredClone(grant);},
    contributeSupplies:async track=>{
     if((copy.supplies[scope.accountId]??0)<1)throw Error('qa_insufficient_supplies');
     copy.supplies[scope.accountId]--;
     const progress=copy.campProgress[scope.eventId]??={fortifications:0,fieldProvisions:0,siegecraft:0};
     progress[track]++;
     const tier=(n:number)=>(n>=QA_CAMP_TIER_BUNDLES_V109[1]?2:n>=QA_CAMP_TIER_BUNDLES_V109[0]?1:0) as 0|1|2;
     const campLevels:WorldBossCampLevelsV109={fortifications:tier(progress.fortifications),fieldProvisions:tier(progress.fieldProvisions),
      siegecraft:tier(progress.siegecraft)};
     copy.events[scope.eventId]={...copy.events[scope.eventId],campLevels};
     return campLevels;
    },
    spendTonic:async itemId=>{
     const held=copy.tonics[scope.accountId]??={};
     if((held[itemId]??0)<1)throw Error('world_boss_v112_tonic_not_carried');
     held[itemId]--;
    },
    ownedGatheringSlots:async()=>[...(copy.ownedSlots[scope.accountId]??[])],
   };
   try{
    const result=await work(tx);
    this.data=copy;
    return result;
   }catch(error){this.rollbacks++;throw error;}
  };
  const next=this.tail.then(run,run);
  this.tail=next.catch(()=>undefined);
  return next;
 }
 async rankings(eventId:string){return Object.values(this.data.rankings[eventId]??{}).map(r=>structuredClone(r));}
 async seasonRankings(eventId:string){
  const season=this.seasons[eventId]??eventId,total:Record<string,WorldBossRankingRowV108>={};
  for(const id of Object.keys(this.data.rankings))if((this.seasons[id]??id)===season)for(const r of Object.values(this.data.rankings[id])){
   const had=total[r.accountId],latest=!had||r.reachedAtMs>=had.reachedAtMs?r:had;
   total[r.accountId]={...structuredClone(latest),attempts:(had?.attempts??0)+r.attempts,creditedDamage:(had?.creditedDamage??0)+r.creditedDamage,
    impact:(had?.impact??0)+r.impact,bestAttemptDamage:Math.max(had?.bestAttemptDamage??0,r.bestAttemptDamage),reachedAtMs:Math.max(had?.reachedAtMs??0,r.reachedAtMs)};
  }
  return Object.values(total);
 }
 async replay(scope:{eventId:string;accountId:string;ordinal:number}){
  return structuredClone(this.data.replays[scope.eventId+'|'+scope.accountId+'|'+scope.ordinal]??null);
 }
}
