import type {GameState,LiveEventRuntime} from '../../apps/mobile/src/core/types';
import {unlockCombatCompanion,sanitizeCombatCompanionState} from '../../apps/mobile/src/core/combat-companions';
import {normalizeOwnedPetIds} from '../../apps/mobile/src/core/pet-collection';
import {REMEMBRANCE_2026,remembranceOfferStatus,remembranceVoucherRemaining,type RemembranceKind} from '../../apps/mobile/src/content/remembrance-policy';
import {remembranceOffer} from '../../apps/mobile/src/content/remembrance-catalog';

export interface RemembranceReceipt{rewardId:string;redeemedAtMs:number}
export interface TrustedRemembranceContext{
 /** All fields supplied by authenticated server loaders, never request JSON. */
 serverNowMs:number;
 accountCreatedAtMs:number;
 liveEvent:LiveEventRuntime|undefined;
 /** Published, actually-run source events, verified against durable Live-Ops records. */
 releasedSourceEventIds:readonly string[];
}
const season=REMEMBRANCE_2026;
const runtimeId='EVT_ANNUAL_001_2026';
export function remembranceRuntimeMatches(context:TrustedRemembranceContext):boolean{
 const e=context.liveEvent;
 return !!e?.enabled&&e.eventId===runtimeId&&e.startsAtMs===season.startsAtMs&&
 e.endsAtMs===season.endsAtMs&&e.graceEndsAtMs===season.claimsEndAtMs;
}
export function remembranceOwned(state:GameState,kind:RemembranceKind,id:string):boolean{
 if(kind==='companion')return (sanitizeCombatCompanionState(state).account.unlockedCombatCompanionIds??[]).includes(id);
 if(kind==='emote')return (state.account.unlockedEmoteIds??[]).includes(id);
 return normalizeOwnedPetIds(state.account.unlockedCosmeticPetIds,state.character?.ownedPetIds,
   ...(state.otherCharacters??[]).map(row=>row.character.ownedPetIds)).includes(id);
}
export function validatedRemembranceReceipts(state:GameState):readonly RemembranceReceipt[]{
 const rows=state.account.remembranceRedemptionsByYear?.['2026']??[];
 if(!Array.isArray(rows))throw new Error('remembrance_invalid_ledger');
 const seen=new Set<string>();
 const counts:Record<RemembranceKind,number>={pet:0,companion:0,emote:0};
 for(const row of rows){
   const offer=row&&remembranceOffer(season.year,row.rewardId);
   if(!offer||seen.has(row.rewardId)||!Number.isFinite(row.redeemedAtMs)||
      row.redeemedAtMs<season.startsAtMs||row.redeemedAtMs>=season.claimsEndAtMs||
      !remembranceVoucherRemaining(offer.kind,counts[offer.kind]))throw new Error('remembrance_invalid_ledger');
   seen.add(row.rewardId);counts[offer.kind]++;
 }
 return rows;
}
/** Candidate transition only: caller must persist the resulting account state
 * and receipt together with authoritative version CAS, under the existing
 * account lock and request-id idempotency contract. No route is exposed here.
 */
export function redeemRemembranceReward(previous:GameState,rewardId:string,context:TrustedRemembranceContext):GameState{
 const offer=remembranceOffer(season.year,rewardId);
 if(!offer||!context.releasedSourceEventIds.includes(offer.sourceEventId))throw new Error('remembrance_ineligible_reward');
 const rows=validatedRemembranceReceipts(previous);
 const count=rows.filter(row=>remembranceOffer(season.year,row.rewardId)?.kind===offer.kind).length;
 const status=remembranceOfferStatus({season,serverNowMs:context.serverNowMs,enabled:remembranceRuntimeMatches(context),
   createdAtMs:context.accountCreatedAtMs,offer,owned:remembranceOwned(previous,offer.kind,rewardId),redeemedCount:count});
 if(status!=='available')throw new Error('remembrance_'+status);
 // A receipt without ownership indicates inconsistent persisted state; never grant again.
 if(rows.some(row=>row.rewardId===rewardId))throw new Error('remembrance_invalid_ledger');
 let next:GameState;
 if(offer.kind==='companion'){
   // Canonical progression initializer, without ordinary event duplicate/Bondbloom bonuses.
   next=unlockCombatCompanion(previous,rewardId,context.serverNowMs);
 }else if(offer.kind==='pet'){
   next={...previous,account:{...previous.account,unlockedCosmeticPetIds:[
     ...normalizeOwnedPetIds(previous.account.unlockedCosmeticPetIds,previous.character?.ownedPetIds,
       ...(previous.otherCharacters??[]).map(row=>row.character.ownedPetIds)),rewardId]},
     character:previous.character?{...previous.character,ownedPetIds:[...new Set([...(previous.character.ownedPetIds??[]),rewardId])]}:null};
 }else{
   next={...previous,account:{...previous.account,unlockedEmoteIds:[...(previous.account.unlockedEmoteIds??[]),rewardId]}};
 }
 if(!remembranceOwned(next,offer.kind,rewardId))throw new Error('remembrance_grant_failed');
 return {...next,account:{...next.account,remembranceRedemptionsByYear:{
   ...next.account.remembranceRedemptionsByYear,'2026':[...rows,{rewardId,redeemedAtMs:context.serverNowMs}]
 }}};
}
