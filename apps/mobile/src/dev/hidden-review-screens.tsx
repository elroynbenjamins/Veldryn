/** Review screens of modes players cannot see yet. The hosted review page is public: without the flag Metro drops this
 * whole list, so that page does not even contain them. To see them, start the review locally with
 * EXPO_PUBLIC_REVIEW_UNRELEASED=1. */
import type {ComponentType,ReactNode} from 'react';
import type {GameState} from '../core/types';

type HiddenScreen='WorldBossScreenReview'|'PartyEventVisualReview'|'MarketReview'|'MarketHubReview'|'PartyEventLiveReview'|'PartyEventCosmeticsReview';
export const SHOW_UNRELEASED=process.env.EXPO_PUBLIC_REVIEW_UNRELEASED==='1';
const screens:Partial<Record<HiddenScreen,ComponentType<{state?:GameState}>>>=process.env.EXPO_PUBLIC_REVIEW_UNRELEASED==='1'?{
 WorldBossScreenReview:require('./WorldBossScreenReview').default,
 PartyEventVisualReview:require('./PartyEventVisualReview').default,
 MarketReview:require('./MarketReview').default,
 MarketHubReview:require('./MarketHubReview').default,
 PartyEventLiveReview:require('./PartyEventLiveReview').default,
 PartyEventCosmeticsReview:require('./PartyEventCosmeticsReview').default,
}:{};
export function hiddenScreen(name:HiddenScreen,state?:GameState):ReactNode{
 const Screen=screens[name];return Screen?<Screen state={state}/>:null;
}
