import {MARKET_ABUSE_LIMITS_V17,MARKET_ABUSE_LIMIT_IDS_V17,
 MARKET_ABUSE_POLICY_RELEASED_V17,evaluateMarketPurchaseAbuseV17,
 marketAbusePlayerMessageV17,
 type MarketAbuseLimitIdV17,type MarketAbuseLimitV17,type MarketAbuseUsageV17,
} from '../market-abuse-limits-v17';

const check=(value:unknown,message:string)=>{if(!value)throw new Error(message);};

// --- Nothing is approved, so nothing passes --------------------------------
check(!MARKET_ABUSE_POLICY_RELEASED_V17,'The V17 abuse policy must stay unreleased');
for(const id of MARKET_ABUSE_LIMIT_IDS_V17){
 const limit=MARKET_ABUSE_LIMITS_V17[id];
 check(!limit.ownerApproved&&limit.reviewStatus==='provisional_unapproved',
  id+' must ship unapproved; a provisional throttle may never read as policy');
 check(limit.windowSeconds>0&&limit.maxValue>0,id+' needs a usable window and ceiling');
}
const idle:MarketAbuseUsageV17={buyerPurchaseCount:0,buyerGoldSpent:0,
 sellerSaleCount:0,sellerGoldReceived:0,counterpartyPairTrades:0};
const unreviewed=evaluateMarketPurchaseAbuseV17({usage:idle,grossGold:100});
check(!unreviewed.withinLimits,'An unreviewed limit set must refuse even a first purchase');
check(unreviewed.blockers.includes('abuse_limit_unreviewed'),'The refusal must name the unreviewed policy');
check(unreviewed.verdicts.every(verdict=>verdict.exceeded),
 'Every unapproved limit must read as exceeded, so a caller reading only `exceeded` still refuses');

// --- Approved thresholds, to exercise the arithmetic ------------------------
const approve=(overrides:Partial<Record<MarketAbuseLimitIdV17,number>>={})=>{
 const out={} as Record<MarketAbuseLimitIdV17,MarketAbuseLimitV17>;
 for(const id of MARKET_ABUSE_LIMIT_IDS_V17){
  out[id]={...MARKET_ABUSE_LIMITS_V17[id],ownerApproved:true,
   reviewStatus:'owner_approved',maxValue:overrides[id]??MARKET_ABUSE_LIMITS_V17[id].maxValue};
 }
 return out;
};
const limits=approve();
const clean=evaluateMarketPurchaseAbuseV17({usage:idle,grossGold:100,limits});
// The release gate is still a blocker, so `withinLimits` stays false; the
// per-limit verdicts are what the SQL gate mirrors.
check(clean.verdicts.every(verdict=>!verdict.exceeded),'An idle account must breach no approved limit');
check(clean.blockers.length===1&&clean.blockers[0]==='abuse_policy_not_released',
 'With approved limits the only remaining blocker is the release gate itself');

// The ceiling is inclusive: the purchase that reaches it is allowed, the one
// that would pass it is not.
const atCeiling=evaluateMarketPurchaseAbuseV17({limits,grossGold:1,
 usage:{...idle,buyerPurchaseCount:MARKET_ABUSE_LIMITS_V17.buyer_purchase_velocity.maxValue-1}});
check(!atCeiling.verdicts.find(v=>v.id==='buyer_purchase_velocity')!.exceeded,
 'Reaching the ceiling exactly must be allowed');
const overCeiling=evaluateMarketPurchaseAbuseV17({limits,grossGold:1,
 usage:{...idle,buyerPurchaseCount:MARKET_ABUSE_LIMITS_V17.buyer_purchase_velocity.maxValue}});
check(overCeiling.blockers.includes('buyer_purchase_velocity_exceeded'),
 'The purchase that would exceed the ceiling must be refused and named');

// Value limits count the purchase's own gross, not just prior spend.
const goldLimit=MARKET_ABUSE_LIMITS_V17.buyer_gold_outflow.maxValue;
const outflow=evaluateMarketPurchaseAbuseV17({limits,grossGold:2,
 usage:{...idle,buyerGoldSpent:goldLimit-1}});
check(outflow.blockers.includes('buyer_gold_outflow_exceeded'),
 'A purchase must be measured including its own gross Gold, or the cap is off by one trade');
const verdict=outflow.verdicts.find(row=>row.id==='buyer_gold_outflow')!;
check(verdict.observed===goldLimit-1&&verdict.projected===goldLimit+1,
 'The verdict must report both observed and projected usage for an audit trail');

// Seller side and the pair are measured independently of the buyer.
check(evaluateMarketPurchaseAbuseV17({limits,grossGold:1,
 usage:{...idle,sellerGoldReceived:MARKET_ABUSE_LIMITS_V17.seller_gold_inflow.maxValue}})
 .blockers.includes('seller_gold_inflow_exceeded'),'Gold concentrated into a seller must be capped');
check(evaluateMarketPurchaseAbuseV17({limits,grossGold:1,
 usage:{...idle,counterpartyPairTrades:MARKET_ABUSE_LIMITS_V17.counterparty_pair_trades.maxValue}})
 .blockers.includes('counterparty_pair_trades_exceeded'),'A repeated pair must be capped');

// --- Unmeasured usage fails closed, never as zero ---------------------------
for(const field of ['buyerPurchaseCount','buyerGoldSpent','sellerSaleCount',
 'sellerGoldReceived','counterpartyPairTrades'] as const){
 const blind=evaluateMarketPurchaseAbuseV17({limits,grossGold:100,
  usage:{...idle,[field]:null}});
 check(blind.blockers.includes('abuse_usage_unknown'),
  'Unmeasured '+field+' must fail closed rather than count as no usage');
 check(blind.verdicts.some(row=>row.exceeded),'Unmeasured usage must refuse the purchase');
}
// A negative or non-finite measurement is a broken measurement, not zero.
for(const value of [-1,Number.NaN,Number.POSITIVE_INFINITY]){
 check(evaluateMarketPurchaseAbuseV17({limits,grossGold:100,
  usage:{...idle,buyerGoldSpent:value}}).blockers.includes('abuse_usage_unknown'),
  'A nonsense usage measurement must fail closed');
}
// A nonsense gross is refused too: it would mis-measure both value limits.
for(const gross of [0,-5,Number.NaN]){
 check(!evaluateMarketPurchaseAbuseV17({limits,grossGold:gross,usage:idle}).withinLimits,
  'A purchase with no usable gross Gold must be refused');
}

// --- A missing limit row is not an absent limit ----------------------------
const partial={...approve()} as Record<MarketAbuseLimitIdV17,MarketAbuseLimitV17>;
delete (partial as Partial<Record<MarketAbuseLimitIdV17,MarketAbuseLimitV17>>).counterparty_pair_trades;
const missing=evaluateMarketPurchaseAbuseV17({limits:partial,usage:idle,grossGold:100});
check(missing.blockers.includes('abuse_limit_missing'),'A dropped limit row must be reported');
check(missing.verdicts.find(row=>row.id==='counterparty_pair_trades')!.exceeded,
 'A dropped limit row must refuse, so deleting a row cannot disable a control');

// --- The player is told nothing tunable ------------------------------------
const message=marketAbusePlayerMessageV17();
check(message==='market_limit_reached','The player message must stay a single opaque code');
for(const id of MARKET_ABUSE_LIMIT_IDS_V17){
 check(!message.includes(String(MARKET_ABUSE_LIMITS_V17[id].maxValue))
  &&!message.includes(String(MARKET_ABUSE_LIMITS_V17[id].windowSeconds)),
  'The player message must never leak '+id+"'s window or ceiling");
}

console.log(JSON.stringify({limits:MARKET_ABUSE_LIMIT_IDS_V17.length,
 approvedLimits:MARKET_ABUSE_LIMIT_IDS_V17.filter(id=>MARKET_ABUSE_LIMITS_V17[id].ownerApproved).length}));
console.log('PASS: V17 abuse limits refuse while unreviewed, measure the purchase itself, and fail closed on any unmeasured or missing limit');
