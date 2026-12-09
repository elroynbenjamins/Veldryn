const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=path.join(__dirname,'../src');
const removed=['core/next-premium-pet-review.ts','components/profile/NextPremiumPetReviewSprite.tsx'];
for(const name of removed)assert(!fs.existsSync(path.join(src,name)),'Retired pet module returned: '+name);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const file of walk(src)){
 if(!/\.[jt]sx?$/.test(file))continue;
 const source=fs.readFileSync(file,'utf8');
 assert(!/next-premium-pet-review|NextPremiumPetReviewSprite|NEXT_PREMIUM_PET_ATLAS|nextPremiumPetAtlasTimeline|nextPremiumPetIdleSamples/.test(source),'Retired pet runtime reference: '+file);
}
console.log('PASS: retired next-premium pet atlas and renderer absent from runtime.');

// Deluxe pet retirement: these obsolete runtime modules must stay deleted.
for(const file of ['core/next-premium-pet-review.ts','components/profile/NextPremiumPetReviewSprite.tsx','theme/next-premium-pet-review-assets.ts']){
 assert(!fs.existsSync(path.join(src,file)),'retired pet runtime exists: '+file);
}
const showcase=fs.readFileSync(path.join(src,'components/profile/NextPremiumShowcaseReview.tsx'),'utf8');
assert(!showcase.includes('NextPremiumPetReviewSprite')&&!showcase.includes('NEXT_PREMIUM_REACTION'));
assert(showcase.includes('alternatePetArt')&&showcase.includes('resizeMode="contain"'),'ordinary static pets remain supported');
console.log('PASS: retired premium pet runtime absent, ordinary pet display retained');
