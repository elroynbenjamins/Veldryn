const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../src');
// Deluxe pet retirement: these obsolete runtime modules must stay deleted.
for(const file of ['core/next-premium-pet-review.ts','components/profile/NextPremiumPetReviewSprite.tsx','theme/next-premium-pet-review-assets.ts']){
 assert(!fs.existsSync(path.join(src,file)),'retired pet runtime exists: '+file);
}
const showcase=fs.readFileSync(path.join(src,'components/profile/NextPremiumShowcaseReview.tsx'),'utf8');
assert(!showcase.includes('NextPremiumPetReviewSprite')&&!showcase.includes('NEXT_PREMIUM_REACTION'));
assert(showcase.includes('alternatePetArt')&&showcase.includes('resizeMode="contain"'),'ordinary static pets remain supported');
console.log('PASS: retired premium pet runtime absent, ordinary pet display retained');
