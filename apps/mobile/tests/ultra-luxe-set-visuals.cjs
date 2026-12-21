const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
assert(!fs.existsSync(path.join(__dirname,'../src/core/ultra-luxe-set-visuals.ts')),'the Celestial-only visual tier bridge is deleted');
const root=path.join(__dirname,'../src/components');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert(read('profile/UltraLuxeIdentityMotion.tsx').includes('if(!verified||!motion)'));
assert(!read('PlayerBadges.tsx').includes('Animated.')&&read('PlayerBadges.tsx').includes('art(size)'));
for(const name of ['LuxeIdentityCard'])assert(read('profile/'+name+'.tsx').includes('<UltraLuxeIdentityMotionProvider'));
// The two retained sets share one identity card, which owns the provider.
for(const name of ['NextPremiumShowcaseReview'])assert(read('profile/'+name+'.tsx').includes('<LuxeIdentityCard theme='));
for(const name of ['PublicProfileScene','ProfileScenePreview']){const source=read(name+'.tsx');assert((source.match(/<UltraLuxeTitleText/g)||[]).length===1);assert(source.includes('verified={!!candidateTitle}')&&source.includes('candidateShowcase('));}
console.log('Verified identity gating passed.');

for(const name of ['PublicProfileScene','ProfileScenePreview'])assert(!/resolveTesterUltraLuxeVisuals|ultraLuxeVisualTier|ultraLuxeSceneEffectCompatible|Celestial|abyssal|draconic/.test(read(name+'.tsx')),'no deleted Luxe branch remains in '+name);
assert(read('PublicProfileScene.tsx').includes('const testerPreview=profile.cosmeticsPreview===true'));
console.log('Deleted Luxe render bridge is gone from both profile scenes.');

for(const name of ['PublicProfileScene','ProfileScenePreview']){
 const source=read(name+'.tsx');
 assert(source.includes('profileBackgroundPreviewById.get(renderBackgroundId)'));
 assert(source.includes('personalBackgroundVariants.get(renderBackgroundId)'));
 assert(source.includes('profileBorderSourceById.get(renderBorderId)'));
 assert(source.includes('petArtSource(renderPetId)'));
 assert(!source.includes('CELESTIAL_IDS')&&!source.includes('DRACONIC_IDS'));
 // An equipped scene that no longer exists (a deleted set) renders the starter scene instead of nothing.
 assert(source.includes("BASE_PROFILE_BACKGROUNDS.find(")&&source.includes("===renderBackgroundId)??BASE_PROFILE_BACKGROUNDS.find(")&&source.includes(".id==='asterfall-night')"),'unknown scene falls back to the starter scene in '+name);
}
console.log('Dedicated artwork preserved on standard and narrow-screen fallback paths.');

const stage=read('profile/ProfileStage.tsx');
assert(stage.indexOf('if(collapsed)return')>=0&&stage.indexOf('return <View style={s.dedicatedRoot}>')>stage.indexOf('if(collapsed)return'));
assert(stage.includes('<ProfileScenePreview state={state} backgroundId={backgroundId} active={active} managedPrivateName={{style:privateName}}/>'));
assert(stage.includes('dedicatedTools:{flexDirection:')&&stage.includes('active={false} reduceMotion'));
const customize=fs.readFileSync(path.join(root,'../screens/ProfileCustomizeScreen.tsx'),'utf8');
assert(customize.includes('collapsed={collapsed} active={!previewOpen}'));
console.log('Dedicated wardrobe stage, mixed effects, lifecycle and texture stability passed.');

for(const name of ['ProfileScenePreview','PublicProfileScene']){
 const source=read(name+'.tsx');
 assert(source.includes('borderArt?.border??directBorder??'));
 assert(source.includes('borderId={borderArt||directBorder?'));
 assert(source.includes('reduceMotion={!active||'),'inactive profile names stay static');
}
assert(stage.includes('reduceMotion numberOfLines={1} style={s.stripName}'));
console.log('Direct artwork, inactive scene cleanup and closed ordinary border motion passed.');

const sharedLayout=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/core/luxe-showcase-identity-layout.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const layoutMod={exports:{}};new Function('exports','module',sharedLayout)(layoutMod.exports,layoutMod);
const {LUXE_CENTERED_IDENTITY:b,luxeIdentityBoxes}=layoutMod.exports;
assert.equal(b.plate.x*2+b.plate.w,340);
assert(b.portrait.x+b.portrait.w<b.identity.x);
assert(b.identity.x+b.identity.w<=b.plate.x+b.plate.w);
assert(b.badges.y+b.badges.h<=b.plate.y+b.plate.h);
assert(b.guild.y>=b.plate.y+b.plate.h);
assert.equal(luxeIdentityBoxes(b,true),b);
for(const name of ['PublicProfileScene','ProfileScenePreview','profile/VerifiedCandidateShowcase'])assert(!/DraconicDominionPreview|ParadoxEternalPreview/.test(read(name+'.tsx')),'deleted Luxe stages are not wired: '+name);
for(const name of ['NextPremiumShowcaseReview'])assert(read('profile/'+name+'.tsx').includes('luxeShowcaseCard(side)'),'one shared card geometry: '+name);
console.log('PASS: shared pet-free identity layout and production preview wiring');

const premiumShowcase=read('profile/NextPremiumShowcaseReview.tsx'),verifiedShowcase=read('profile/VerifiedCandidateShowcase.tsx');
const identityCard=read('profile/LuxeIdentityCard.tsx');
for(const slot of ['plate','power','portrait','identity','rule','badges','guild'])assert(identityCard.includes('b.'+slot),'shared card draws protected '+slot);
assert(identityCard.includes('<UltraLuxeIdentityMotionProvider clock={clock} fullSet={fullSet} active={running}>'));
assert(premiumShowcase.includes('<LuxeIdentityCard theme={theme}'));
assert(!verifiedShowcase.includes('badgeId={fullSet?set.badge:undefined}'),'never infer a worn badge from matching appearance');
// Every card position keeps the whole identity group inside the frame aperture, with the
// text, rule and badge shelf stacked without overlap and the pet clear of the card.
const {luxeShowcaseCard,luxeShowcasePetBox,luxeShowcaseSide}=layoutMod.exports;
for(const side of ['left','right','center']){
 const c=luxeShowcaseCard(side);
 for(const width of [320,340,390,480]){
  const k=width/340;
  for(const slot of [c.plate,c.power,c.portrait,c.identity,c.rule,c.badges,c.guild]){
   assert(slot.x*k>=28*k&&((slot.x+slot.w)*k)<=width-28*k);
   assert(slot.y*k>=34*k&&((slot.y+slot.h)*k)<=171*k);
  }
 }
 for(const slot of [c.portrait,c.identity,c.rule,c.badges])assert(slot.x>=c.plate.x&&slot.x+slot.w<=c.plate.x+c.plate.w&&slot.y>=c.plate.y&&slot.y+slot.h<=c.plate.y+c.plate.h);
 assert(c.portrait.x+c.portrait.w<c.identity.x&&c.identity.y+c.identity.h<=c.rule.y&&c.rule.y+c.rule.h<=c.badges.y);
 assert.equal(c.power.x+c.power.w/2,c.plate.x+c.plate.w/2,'power crest is centered on its plate');
 assert.equal(c.guild.x+c.guild.w/2,c.plate.x+c.plate.w/2,'guild tab is centered on its plate');
 assert(c.power.y<c.plate.y&&c.power.y+c.power.h<=c.identity.y&&c.guild.y>=c.plate.y+c.plate.h);
 if(side!=='center'){const p=luxeShowcasePetBox(side);assert(side==='left'?p.x>=c.plate.x+c.plate.w:p.x+p.w<=c.plate.x,'pet never stands under the card');assert(p.x>=28&&p.x+p.w<=312&&p.y>=34&&p.y+p.h<=171);}
}
// The showcase presents the profile alone: with the pet switched off every stage uses the large centered card.
const showsPet=layoutMod.exports.LUXE_SHOWCASE_SHOWS_PET;assert.equal(showsPet,false);
assert.equal(luxeShowcaseSide('left',true),showsPet?'right':'center');assert.equal(luxeShowcaseSide('right',true),showsPet?'left':'center');assert.equal(luxeShowcaseSide('left',false),'center');
{const big=luxeShowcaseCard('center'),small=luxeShowcaseCard('left');assert(big.plate.w>small.plate.w&&big.plate.h>small.plate.h&&big.portrait.w>=64,'the centered card is the large profile');}
assert.deepEqual(b,luxeShowcaseCard('center'));
console.log('PASS: shared protected identity slots, static reduced-motion path and no synthetic matching badge');


// Both retained Luxe collections must ship their own artwork; do not silently
// fall back to another theme, a retired pet, or an unresolved Git LFS pointer.
const retainedLuxeArtwork={
 sakura:{
  'next-premium-frame-review-assets.ts':['blossom_crown_v2.webp','blossom_crown_v2_standard.webp'],
  'next-premium-background-review-assets.ts':['petal_sanctuary.webp','petal_sanctuary_square.webp'],
  'next-premium-decoration-review-assets.ts':['blossom_crest_64.webp','blossom_crest_256.webp','petal.webp','petal_curl.webp','blossom.webp','crest_glow.webp','ambient_haze.webp'],
 },
 stormforged:{
  'next-premium-frame-review-assets.ts':['steel_crown_v2.webp','steel_crown_v2_standard.webp'],
  'next-premium-background-review-assets.ts':['thunderkeep.webp','thunderkeep_square.webp'],
  'next-premium-decoration-review-assets.ts':['wolf_crest_64.webp','wolf_crest_256.webp','lightning_arc.webp','bolt.webp','spark.webp','crest_glow.webp','ambient_haze.webp'],
 },
};
let retainedArtCount=0;
for(const [theme,registries] of Object.entries(retainedLuxeArtwork)){
 for(const [registry,files] of Object.entries(registries)){
  const source=fs.readFileSync(path.join(__dirname,'../src/theme',registry),'utf8');
  for(const file of files){
   const relative='ascendant/'+theme+'/'+file;
   assert(source.includes("require('../../assets/"+relative+"')"),'Missing dedicated registry reference: '+relative);
   const buf=fs.readFileSync(path.join(__dirname,'../assets',relative));
   assert(buf.length>=20&&buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP','Expected real WebP, not an LFS pointer: '+relative);
   retainedArtCount++;
  }
 }
}
assert.equal(retainedArtCount,22);
console.log('PASS: both retained Luxe collections have 22 dedicated, bundled WebP assets');

const cpBox=layoutMod.exports.LUXE_COMBAT_POWER_BOX;
assert(cpBox.x>=40&&cpBox.x+cpBox.w<=300);
assert(cpBox.y>=51&&cpBox.y<b.plate.y&&cpBox.y+cpBox.h<=b.identity.y,'crest clears every frame crest and never reaches the name');
assert(identityCard.includes('<LuxeCombatPower value={combatPower}')&&identityCard.includes('box={b.power}'));
for(const name of ['NextPremiumShowcaseReview'])assert(read('profile/'+name+'.tsx').includes('combatPower={combatPower}'));
for(const name of ['PublicProfileScene','ProfileScenePreview'])assert(read(name+'.tsx').includes(' combatPower={'));
assert(read('profile/VerifiedCandidateShowcase.tsx').includes('combatPower={combatPower}'));
console.log('PASS: all retained Luxe paths use a separate protected CP plaque');

const plaque=read('profile/LuxeCombatPower.tsx');
assert(plaque.includes("accessibilityLabel={accountText(language,'COMBAT POWER')+' '+formatted}"),'localized full rating announced to assistive technology');
assert((plaque.match(/allowFontScaling=\{false\}/g)||[]).length===2,'fixed plaque cannot independently overflow its supported layout');
assert(plaque.includes('lineHeight:14*ratio')&&plaque.includes('borderWidth:ratio'),'plaque text and border scale together');
for(const width of [320,340,390,480]){
 const k=width/340;
 assert((14+2)*k<cpBox.h*k,'one scaled line and two borders fit in protected plaque height');
}
for(const [file,gate] of [['next-premium-set-review.ts','nextPremiumStageSupported']]){
 const src=fs.readFileSync(path.join(__dirname,'../src/core',file),'utf8');
 assert(src.includes(gate)&&src.includes('fontScale<='),'large text uses the ordinary layout: '+gate);
}
console.log('PASS: shared Luxe power plaque geometry and accessible rating contract');

for(const [theme,ornament] of [['sakura','petal'],['stormforged','bolt']]){
 assert(plaque.includes(theme+':{')&&plaque.includes("ornament:'"+ornament+"'"),'distinct plaque treatment: '+theme);
}
assert(read('profile/NextPremiumShowcaseReview.tsx').includes("const theme=set.motion==='petal-waltz'?'sakura':'stormforged';"));
assert(2*9+3*3+2*4+2+20<cpBox.w-70,'ornaments leave at least 70 units for the rating');
assert(12+2<cpBox.h,'ornament stays inside vertical aperture');
assert(!plaque.includes('Animated.')&&!plaque.includes('setInterval('));
for(const gone of ["draconic:{","paradox:{","ornament:'ember'","ornament:'rift'"])assert(!plaque.includes(gone),'deleted plaque treatment: '+gone);
console.log('PASS: two distinct static Luxe plaque treatments within existing aperture');
