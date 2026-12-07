/**
 * Hidden Player Market V17 abuse controls: per-account value limits, velocity
 * throttles and repeated-pair monitoring
 * (docs/roadmap/player-market-launch-readiness-v12.md, "Abuse controls").
 *
 * SERVER ONLY, on purpose. The V16 acquisition policy lives in mobile core
 * because a player must be told why an offer is locked. A throttle is the
 * opposite: publishing the exact window and ceiling in the client bundle tells
 * an abuser precisely how to stay under it. The client only ever learns that a
 * limit was hit, never which one or how close it came.
 *
 * This module decides nothing on its own. Every limit ships
 * `provisional_unapproved`, so `evaluateMarketPurchaseAbuseV17` refuses until
 * an owner approves real numbers: an unreviewed throttle must never read as
 * "no throttle". `private.market_assert_purchase_within_limits_v17` repeats
 * these checks inside the locked purchase transaction against the immutable
 * settlement ledger, because a module like this one can always be bypassed.
 *
 * NOT here: the 20 active-listing ceiling. That is already enforced in
 * `market_publish_sale_offer_v5` and `market_publish_equipment_offer_v9` and
 * covered by player_market_seller_offers_v5.sql; duplicating it would create a
 * second number to drift.
 */
export const MARKET_ABUSE_POLICY_RELEASED_V17=false as const;
export const MARKET_ABUSE_POLICY_MODEL_VERSION_V17=17 as const;

export type MarketAbuseLimitIdV17=
 |'buyer_purchase_velocity'
 |'buyer_gold_outflow'
 |'seller_sale_velocity'
 |'seller_gold_inflow'
 |'counterparty_pair_trades';

export type MarketAbuseBlockerV17=
 |'abuse_policy_not_released'
 |'abuse_limit_missing'
 |'abuse_limit_unreviewed'
 |'abuse_usage_unknown'
 |'buyer_purchase_velocity_exceeded'
 |'buyer_gold_outflow_exceeded'
 |'seller_sale_velocity_exceeded'
 |'seller_gold_inflow_exceeded'
 |'counterparty_pair_trades_exceeded';

export type MarketAbuseLimitKindV17='count'|'gold';
export type MarketAbuseReviewStatusV17='owner_approved'|'provisional_unapproved';

export interface MarketAbuseLimitV17{
 id:MarketAbuseLimitIdV17;
 kind:MarketAbuseLimitKindV17;
 windowSeconds:number;
 /** Inclusive ceiling. The limit refuses the action that would EXCEED it. */
 maxValue:number;
 reviewStatus:MarketAbuseReviewStatusV17;
 ownerApproved:boolean;
 rationale:string;
}

/** Provisional and deliberately UNAPPROVED. These numbers are a starting point
 * for the owner, not a policy: every one of them refuses while unapproved. */
export const MARKET_ABUSE_LIMITS_V17:Readonly<Record<MarketAbuseLimitIdV17,MarketAbuseLimitV17>>={
 buyer_purchase_velocity:{id:'buyer_purchase_velocity',kind:'count',windowSeconds:3600,
  maxValue:40,reviewStatus:'provisional_unapproved',ownerApproved:false,
  rationale:'Bounds scripted sweeping of every cheap listing the moment it appears.'},
 buyer_gold_outflow:{id:'buyer_gold_outflow',kind:'gold',windowSeconds:86400,
  maxValue:5000000,reviewStatus:'provisional_unapproved',ownerApproved:false,
  rationale:'Caps how much Gold one account can move out through the Market per day.'},
 seller_sale_velocity:{id:'seller_sale_velocity',kind:'count',windowSeconds:3600,
  maxValue:40,reviewStatus:'provisional_unapproved',ownerApproved:false,
  rationale:'Bounds a mule account liquidating a stockpile in one burst.'},
 seller_gold_inflow:{id:'seller_gold_inflow',kind:'gold',windowSeconds:86400,
  maxValue:5000000,reviewStatus:'provisional_unapproved',ownerApproved:false,
  rationale:'Caps Gold concentrated into one account per day.'},
 counterparty_pair_trades:{id:'counterparty_pair_trades',kind:'count',windowSeconds:86400,
  maxValue:6,reviewStatus:'provisional_unapproved',ownerApproved:false,
  rationale:'Repeated trades between the same two accounts are the shape of wash '
   +'trading and of real-money transfer; this bounds a pair, not an account.'},
};
export const MARKET_ABUSE_LIMIT_IDS_V17=
 Object.keys(MARKET_ABUSE_LIMITS_V17).sort() as MarketAbuseLimitIdV17[];

/** Counts and totals measured by the SERVER over the immutable completed-sale
 * ledger. `null` means the server could not measure it, which must fail
 * closed rather than read as zero usage. */
export interface MarketAbuseUsageV17{
 buyerPurchaseCount:number|null;
 buyerGoldSpent:number|null;
 sellerSaleCount:number|null;
 sellerGoldReceived:number|null;
 counterpartyPairTrades:number|null;
}

export interface MarketAbuseLimitVerdictV17{
 id:MarketAbuseLimitIdV17;
 windowSeconds:number;
 observed:number|null;
 /** Usage once this action settles: observed + this action's contribution. */
 projected:number|null;
 maxValue:number|null;
 exceeded:boolean;
 reviewStatus:MarketAbuseReviewStatusV17;
}

export interface MarketAbuseDecisionV17{
 verdicts:readonly MarketAbuseLimitVerdictV17[];
 blockers:readonly MarketAbuseBlockerV17[];
 /** True only when every limit is owner-approved, measured and respected.
  * Never a permission to trade: the release guards still decide that. */
 withinLimits:boolean;
 modelVersion:typeof MARKET_ABUSE_POLICY_MODEL_VERSION_V17;
}

const EXCEEDED:Readonly<Record<MarketAbuseLimitIdV17,MarketAbuseBlockerV17>>={
 buyer_purchase_velocity:'buyer_purchase_velocity_exceeded',
 buyer_gold_outflow:'buyer_gold_outflow_exceeded',
 seller_sale_velocity:'seller_sale_velocity_exceeded',
 seller_gold_inflow:'seller_gold_inflow_exceeded',
 counterparty_pair_trades:'counterparty_pair_trades_exceeded',
};

function whole(value:number|null):number|null{
 return value===null||!Number.isFinite(value)||value<0?null:Math.floor(value);
}

/** One purchase, evaluated against the buyer's, the seller's and the pair's
 * recent settled activity. `limits` is what the database holds, so a test or a
 * future owner approval can exercise real thresholds without editing this
 * catalog; it defaults to the unapproved one above. */
export function evaluateMarketPurchaseAbuseV17(input:{
 usage:MarketAbuseUsageV17;
 /** Gross Gold of the purchase being attempted, before the 5% fee split. */
 grossGold:number;
 limits?:Readonly<Record<MarketAbuseLimitIdV17,MarketAbuseLimitV17>>;
}):MarketAbuseDecisionV17{
 const limits=input.limits??MARKET_ABUSE_LIMITS_V17;
 const blockers:MarketAbuseBlockerV17[]=[];
 const block=(reason:MarketAbuseBlockerV17)=>{if(!blockers.includes(reason))blockers.push(reason);};
 if(!MARKET_ABUSE_POLICY_RELEASED_V17)block('abuse_policy_not_released');
 const gross=whole(input.grossGold);
 if(gross===null||gross<1)block('abuse_usage_unknown');
 const contribution:Readonly<Record<MarketAbuseLimitIdV17,number>>={
  buyer_purchase_velocity:1,
  buyer_gold_outflow:gross??0,
  seller_sale_velocity:1,
  seller_gold_inflow:gross??0,
  counterparty_pair_trades:1,
 };
 const observedBy:Readonly<Record<MarketAbuseLimitIdV17,number|null>>={
  buyer_purchase_velocity:whole(input.usage.buyerPurchaseCount),
  buyer_gold_outflow:whole(input.usage.buyerGoldSpent),
  seller_sale_velocity:whole(input.usage.sellerSaleCount),
  seller_gold_inflow:whole(input.usage.sellerGoldReceived),
  counterparty_pair_trades:whole(input.usage.counterpartyPairTrades),
 };
 const verdicts:MarketAbuseLimitVerdictV17[]=[];
 for(const id of MARKET_ABUSE_LIMIT_IDS_V17){
  const limit=limits[id];
  if(limit===undefined){
   block('abuse_limit_missing');
   verdicts.push({id,windowSeconds:0,observed:null,projected:null,maxValue:null,
    exceeded:true,reviewStatus:'provisional_unapproved'});
   continue;
  }
  const approved=limit.ownerApproved&&limit.reviewStatus==='owner_approved';
  if(!approved)block('abuse_limit_unreviewed');
  const observed=observedBy[id];
  if(observed===null)block('abuse_usage_unknown');
  const projected=observed===null||gross===null?null:observed+contribution[id];
  // An unapproved or unmeasured limit counts as exceeded, so a caller that
  // reads only `exceeded` still refuses.
  const exceeded=!approved||projected===null||projected>limit.maxValue;
  if(exceeded&&approved&&projected!==null)block(EXCEEDED[id]);
  verdicts.push({id,windowSeconds:limit.windowSeconds,observed,projected,
   maxValue:limit.maxValue,exceeded,reviewStatus:limit.reviewStatus});
 }
 return {verdicts,blockers,
  withinLimits:blockers.length===0&&verdicts.every(verdict=>!verdict.exceeded),
  modelVersion:MARKET_ABUSE_POLICY_MODEL_VERSION_V17};
}

/** What the player may be told. Deliberately one opaque string for every
 * limit: a message naming the window or the ceiling is a tuning hint. */
export function marketAbusePlayerMessageV17():string{
 return 'market_limit_reached';
}
