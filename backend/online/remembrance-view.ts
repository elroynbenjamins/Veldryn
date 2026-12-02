import type {GameState} from '../../apps/mobile/src/core/types';
import {remembranceCatalog,remembranceOffer} from '../../apps/mobile/src/content/remembrance-catalog';
import {REMEMBRANCE_2026 as season,remembrancePhase,remembranceOfferStatus,remembranceVoucherRemaining,type RemembranceKind} from '../../apps/mobile/src/content/remembrance-policy';
import type {RemembranceFestivalView} from '../../apps/mobile/src/content/remembrance-view';
import {remembranceOwned,remembranceRuntimeMatches,validatedRemembranceReceipts,type TrustedRemembranceContext} from './remembrance-redemption';
import {readRemembranceChronicle,type ChronicleRepository} from './remembrance-chronicle';

/** Read-only server projection; no client-supplied eligibility or balances.
 * A transport must authenticate the account and provide verified loaders. */
export async function buildRemembranceFestivalView(input:{
 accountId:string;state:GameState;context:TrustedRemembranceContext;chronicleRepository:ChronicleRepository;
}):Promise<RemembranceFestivalView|null>{
 const {accountId,state,context,chronicleRepository}=input;
 if(!accountId||state.account.longTermAccountScopeId!==accountId||!remembranceRuntimeMatches(context))return null;
 const phase=remembrancePhase(season,context.serverNowMs);
 if(phase!=='festival'&&phase!=='claiming')return null;
 const receipts=validatedRemembranceReceipts(state);
 const counts:Record<RemembranceKind,number>={pet:0,companion:0,emote:0};
 for(const row of receipts)counts[remembranceOffer(2026,row.rewardId)!.kind]++;
 const remaining={pet:remembranceVoucherRemaining('pet',counts.pet),companion:remembranceVoucherRemaining('companion',counts.companion),emote:remembranceVoucherRemaining('emote',counts.emote)};
 const offers=remembranceCatalog(2026).filter(offer=>context.releasedSourceEventIds.includes(offer.sourceEventId)).map(offer=>({
  rewardId:offer.rewardId,status:remembranceOfferStatus({season,serverNowMs:context.serverNowMs,enabled:true,
   createdAtMs:context.accountCreatedAtMs,offer,owned:remembranceOwned(state,offer.kind,offer.rewardId),redeemedCount:counts[offer.kind]})
 }));
 const chronicle=await readRemembranceChronicle({accountId,accountCreatedAtMs:context.accountCreatedAtMs,
  serverNowMs:context.serverNowMs,eventReleased:true,repository:chronicleRepository});
 return {accountId,year:2026,phase,serverNowMs:context.serverNowMs,claimsEndAtMs:season.claimsEndAtMs,remaining,offers,chronicle};
}
