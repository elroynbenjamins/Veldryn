// Isolated 2.0 gifting policy candidate. Not a checkout or settlement implementation.
// Evidence and eligibility inputs MUST come from trusted server lookups, never client assertions.
// Transaction uniqueness, reservation locking, replay fencing and revocation ordering belong in persistence.
export const GIFT_PRODUCTS = Object.freeze({gift_vip:Object.freeze({tier:'vip',googlePlay:'gift_vip',apple:'gift_vip'}),gift_vip_plus:Object.freeze({tier:'vip_plus',googlePlay:'gift_vip_plus',apple:'gift_vip_plus'})});

export function giftProduct(platform, sku) {
  if (platform !== "google_play" && platform !== "apple") return null;
  if (typeof sku !== "string" || !Object.hasOwn(GIFT_PRODUCTS, sku)) return null;
  const product = GIFT_PRODUCTS[sku];
  return {sku, tier: product.tier};
}

export function giftEligibility(input) {
  const {buyerId, recipientId, buyerRecoverable, recipientRecoverable, isFriend, isGuildmate, blocked, recipientOwnsTier, hasOpenReservation, acceptsGifts} = input;
  if (typeof buyerId !== "string" || !buyerId || typeof recipientId !== "string" || !recipientId) return "ACCOUNT_REQUIRED";
  if (buyerId === recipientId) return "SELF_GIFT";
  if (buyerRecoverable !== true || recipientRecoverable !== true) return "LINKED_ACCOUNTS_REQUIRED";
  if ((isFriend !== true && isGuildmate !== true) || blocked !== false || acceptsGifts !== true) return "RECIPIENT_UNAVAILABLE";
  if (recipientOwnsTier !== false) return "TIER_ALREADY_OWNED_OR_UNKNOWN";
  if (hasOpenReservation !== false) return "GIFT_IN_PROGRESS_OR_UNKNOWN";
  return null;
}

export function classifyGiftEvidence(intent, evidence) {
  const product = giftProduct(evidence.platform, evidence.sku);
  if (!product || !intent || !intent.id || !intent.buyerId || !intent.recipientId || intent.buyerId === intent.recipientId ||
      evidence.buyerId !== intent.buyerId || evidence.intentId !== intent.id || evidence.platform !== intent.platform ||
      evidence.sku !== intent.sku || product.tier !== intent.tier || evidence.quantity !== 1 ||
      typeof evidence.transactionKey !== "string" || !evidence.transactionKey ||
      evidence.bindingVerified !== true || evidence.storeVerified !== true || evidence.isTest !== false) return "reject";
  if (evidence.state === "refunded" || evidence.state === "revoked" || evidence.state === "canceled") return "revoke";
  if (evidence.state === "pending") return "pending";
  if (evidence.state !== "purchased") return "reject";
  return "settle";
}

export function projectGiftEntitlements(accountId, current, grants) {
  let vip = current.vip === true;
  let vipPlus = current.vipPlus === true;
  for (const grant of grants) {
    if (grant.recipientId !== accountId || grant.state !== "delivered") continue;
    if (grant.tier === "vip") vip = true;
    if (grant.tier === "vip_plus") vipPlus = true;
  }
  return {...current, vip, vipPlus};
}
