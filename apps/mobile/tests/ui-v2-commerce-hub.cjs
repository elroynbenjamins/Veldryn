const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const hub=read('src/components/CommerceHubV2Review.tsx'),shell=read('src/dev/GameShellV2Review.tsx'),goals=read('src/components/GoalsHubV2Review.tsx');
for(const t of ['eventShopOffers(state,now)','eventOfferPurchaseCount(state,event.definition.id,o.id,now)','eventRewardOwned(state,o.reward)','equipmentShopTierUnlocked(state,o.reward.tier)','eventShopPurchaseStatus(o,','profileWardrobe(state,assets','wardrobeProgress(wardrobe)','wardrobeVisualTier(r)','profileCosmeticCollectionOwnership(state,c)','RewardArt reward={o.reward}','accessibilityState={{checked:affordable}}','r.equipped?','categoryFor(r.o.reward.kind)'])assert.ok(hub.includes(t),t);
assert.doesNotMatch(hub,/purchaseEventOffer\(|applyWardrobeEquipped\(|executeGameCommand|supabase|AsyncStorage/);
assert.match(shell,/detail==='shops'\|\|detail==='collections'/);
assert.match(goals,/onPress=\{onOpenShop\}/);
assert.doesNotMatch(read('App.tsx'),/CommerceHubV2Review/);
console.log('PASS: private commerce and wardrobe presentation, ownership and price guards');
