const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../src');
for(const file of ['components/profile/UltraLuxePetPoseSprite.tsx','components/profile/UltraLuxePetReaction.tsx','core/ultra-luxe-pet-poses.ts','theme/next-premium-pet-review-assets.ts'])assert(!fs.existsSync(path.join(root,file)),file+' must not ship');
for(const name of ['CelestialSovereignPreview','DraconicDominionPreview','AbyssalMajestyPreview','ParadoxEternalPreview']){
 const s=fs.readFileSync(path.join(root,'components/profile',name+'.tsx'),'utf8');
 assert(!/UltraLuxePetPoseSprite|UltraLuxePetReaction|assets\.(?:aeon|leviathan|dragon|petShowcase|smoothPoseAtlas|idleAtlas)|reactionEnabled/.test(s),name+' contains retired pet code');
 assert(s.includes('source={alternatePetSource}'),'ordinary pet art remains supported');
}
console.log('PASS: retired Deluxe sprite, reaction and pet art modules absent; ordinary pet display retained');
