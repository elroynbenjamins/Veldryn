import {giftProduct,giftEligibility,classifyGiftEvidence,projectGiftEntitlements} from '../backend/src/shared/membership-gift-policy.mjs';

function runTests() {
  let n=0;
  function eq(actual,expected,label){if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+": "+JSON.stringify(actual));n++;}
  const base={buyerId:"buyer",recipientId:"friend",buyerRecoverable:true,recipientRecoverable:true,isFriend:true,isGuildmate:false,blocked:false,recipientOwnsTier:false,hasOpenReservation:false,acceptsGifts:true};
  eq(giftEligibility(base),null,"friend");
  eq(giftEligibility({...base,isFriend:false,isGuildmate:true}),null,"guildmate");
  eq(giftEligibility({...base,recipientId:"buyer"}),"SELF_GIFT","self");
  eq(giftEligibility({...base,recipientRecoverable:false}),"LINKED_ACCOUNTS_REQUIRED","guest");
  eq(giftEligibility({...base,isFriend:false}),"RECIPIENT_UNAVAILABLE","stranger");
  eq(giftEligibility({...base,blocked:true}),"RECIPIENT_UNAVAILABLE","blocked");
  eq(giftEligibility({...base,acceptsGifts:false}),"RECIPIENT_UNAVAILABLE","opt out");
  eq(giftEligibility({...base,recipientOwnsTier:true}),"TIER_ALREADY_OWNED_OR_UNKNOWN","owned");
  eq(giftEligibility({...base,hasOpenReservation:true}),"GIFT_IN_PROGRESS_OR_UNKNOWN","reserved");
  eq(giftEligibility({...base,blocked:undefined}),"RECIPIENT_UNAVAILABLE","unknown block state");
  eq(giftEligibility({...base,recipientOwnsTier:undefined}),"TIER_ALREADY_OWNED_OR_UNKNOWN","unknown ownership");
  eq(giftProduct("apple","gift_vip_plus"),{sku:"gift_vip_plus",tier:"vip_plus"},"apple plus");
  eq(giftProduct("google_play","vip"),null,"not self purchase");
  eq(giftProduct("other","gift_vip"),null,"unknown platform");
  const intent={id:"intent",buyerId:"buyer",recipientId:"friend",platform:"google_play",sku:"gift_vip",tier:"vip"};
  const e={intentId:"intent",buyerId:"buyer",platform:"google_play",sku:"gift_vip",quantity:1,transactionKey:"verified-key",bindingVerified:true,storeVerified:true,isTest:false,state:"purchased"};
  eq(classifyGiftEvidence(intent,e),"settle","paid");
  eq(classifyGiftEvidence(intent,{...e,state:"pending"}),"pending","pending");
  eq(classifyGiftEvidence(intent,{...e,state:"refunded"}),"revoke","refund");
  eq(classifyGiftEvidence(intent,{...e,state:"revoked"}),"revoke","revoked");
  eq(classifyGiftEvidence(intent,{...e,state:"canceled"}),"revoke","canceled");
  for(const [key,value] of Object.entries({buyerId:"other",intentId:"other",sku:"gift_vip_plus",platform:"apple",quantity:2,bindingVerified:false,storeVerified:false,isTest:true,transactionKey:"",state:"unknown"})){
    eq(classifyGiftEvidence(intent,{...e,[key]:value}),"reject","mismatch "+key);
  }
  const own={vip:false,vipPlus:false,supporter:true};
  const grants=[{recipientId:"friend",tier:"vip_plus",state:"delivered"},{recipientId:"friend",tier:"vip",state:"revoked"},{recipientId:"buyer",tier:"vip",state:"pending"}];
  eq(projectGiftEntitlements("friend",own,grants),{vip:false,vipPlus:true,supporter:true},"plus independent");
  eq(projectGiftEntitlements("buyer",own,grants),own,"no buyer entitlement");
  eq(projectGiftEntitlements("friend",{...own,vip:true},grants),{vip:true,vipPlus:true,supporter:true},"preserve other source");
  eq(projectGiftEntitlements("friend",own,[{...grants[0],state:"revoked"}]),own,"refund removes gift");
  return n;
}
console.log(`Membership gifting policy: ${runTests()} assertions passed`);
