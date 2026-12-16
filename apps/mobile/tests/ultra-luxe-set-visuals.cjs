const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/core/ultra-luxe-set-visuals.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const mod={exports:{}};new Function('exports','module',code)(mod.exports,mod);
const {ultraLuxeVisualTier,resolveTesterUltraLuxeVisuals}=mod.exports;
const set={background:'b',border:'f',pet:'p',title:'t',badge:'g'};
const matching={background:'b',border:'f',pet:'p',verifiedTitleId:'t',displayedBadges:['g']};
assert.equal(ultraLuxeVisualTier(set,matching),'ascendant');
assert.equal(ultraLuxeVisualTier(set,{...matching,verifiedTitleId:undefined}),'ascendant');
assert.equal(ultraLuxeVisualTier(set,{...matching,displayedBadges:[]}),'ascendant');
assert.equal(ultraLuxeVisualTier(set,{...matching,pet:'other'}),'ascendant');
assert.equal(ultraLuxeVisualTier(set,{...matching,pet:undefined,verifiedTitleId:undefined,displayedBadges:[]}),'ascendant');
assert.equal(ultraLuxeVisualTier(set,{...matching,border:'other'}),'individual');
assert.equal(ultraLuxeVisualTier(set,{...matching,background:'other'}),'individual');
const root=path.join(__dirname,'../src/components');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert(read('profile/UltraLuxeIdentityMotion.tsx').includes('if(!verified||!motion)'));
assert(!read('PlayerBadges.tsx').includes('Animated.')&&read('PlayerBadges.tsx').includes('art(size)'));
for(const name of ['CelestialSovereignPreview','DraconicDominionPreview','AbyssalMajestyPreview','ParadoxEternalPreview'])assert(read('profile/'+name+'.tsx').includes('<UltraLuxeIdentityMotionProvider'));
for(const name of ['PublicProfileScene','ProfileScenePreview']){const source=read(name+'.tsx');assert((source.match(/<UltraLuxeTitleText/g)||[]).length===3);assert(source.includes('verified={!!candidateTitle}')&&source.includes('candidateShowcase('));}
console.log('Full-set visual tier, mixed pieces and verified identity gating passed.');

const allow={background:true,border:true,pet:true},deny={background:false,border:false,pet:false};
const groups=[[["background","premium:celestial-sovereign:astral-sanctum","ascendant-celestial-astral-sanctum"],["border","premium:celestial-sovereign:crown-of-cosmos","ascendant-celestial-crown-of-the-cosmos"],["pet","premium:celestial-sovereign:aetherion-starborn","ascendant-celestial-aetherion"]],[["background","premium:draconic-dominion:dominion-of-ash","ascendant-draconic-dominion-of-ash"],["border","premium:draconic-dominion:throne-of-embers","ascendant-draconic-throne-of-embers"],["pet","premium:draconic-dominion:vharaxis-eternal-flame","ascendant-draconic-vharaxis"]]];
for(const group of groups){
 const old=Object.fromEntries(group.map(([kind,id])=>[kind,id]));
 const expected=Object.fromEntries(group.map(([kind,,id])=>[kind,kind==='pet'?group.find(g=>g[0]==='pet')[1]:id]));
 const selection={...old,verifiedTitleId:'verified',displayedBadges:['badge']};
 const original=JSON.stringify(selection);
 const resolved=resolveTesterUltraLuxeVisuals(selection,allow);
 assert.deepEqual(resolved,{...selection,...expected});
 assert.deepEqual(resolveTesterUltraLuxeVisuals(selection,deny),selection);
 assert.deepEqual(resolveTesterUltraLuxeVisuals(resolved,allow),resolved);
 assert.equal(resolveTesterUltraLuxeVisuals(selection,{...allow,pet:false}).pet,old.pet);
 assert.equal(JSON.stringify(selection),original);
 assert.equal(ultraLuxeVisualTier({...expected,title:'verified',badge:'badge'},resolved),'ascendant');
}
for(const id of ['premium:abyssal-majesty:forgotten-abyss','premium:paradox-eternal:fractured-eternity','PET_001',null,undefined]){
 const item={background:id,border:id,pet:id,displayedBadges:[]};
 assert.deepEqual(resolveTesterUltraLuxeVisuals(item,allow),item);
}
assert(read('ProfileScenePreview.tsx').includes('state.account.unlockedProfileBackgroundIds?.includes(backgroundId)')&&!read('ProfileScenePreview.tsx').includes('profileCosmeticsTester(state)'));
assert(read('PublicProfileScene.tsx').includes('const testerPreview=profile.cosmeticsPreview===true'));
console.log('Tester render-only ID bridge passed: per-piece eligibility, no mutation, identity and unrelated items preserved.');

for(const name of ['PublicProfileScene','ProfileScenePreview']){
 const source=read(name+'.tsx');
 assert(source.includes('profileBackgroundPreviewById.get(renderBackgroundId)'));
 assert(source.includes('personalBackgroundVariants.get(renderBackgroundId)'));
 assert(source.includes('profileBorderSourceById.get(renderBorderId)'));
 assert(source.includes('petArtSource(renderPetId)'));
 assert(source.includes('renderBackgroundId===CELESTIAL_IDS.background')&&source.includes('renderBorderId===DRACONIC_IDS.border'));
}
console.log('Dedicated artwork preserved on standard and narrow-screen fallback paths.');

const {ultraLuxeSceneEffectCompatible}=mod.exports;
for(const match of ['premium:celestial-sovereign:celestial-alignment','premium:draconic-dominion:awakening-of-the-dragon']){
 for(const none of [null,undefined,''])assert(ultraLuxeSceneEffectCompatible(none,match));
 assert(ultraLuxeSceneEffectCompatible(match,match));
 assert(!ultraLuxeSceneEffectCompatible('effect_gloamward_wisps',match));
}
for(const name of ['PublicProfileScene','ProfileScenePreview']){
 const source=read(name+'.tsx');
 assert((source.match(/ultraLuxeSceneEffectCompatible\(/g)||[]).length===2,'each dedicated scene respects the separately selected effect');
}
const stage=read('profile/ProfileStage.tsx');
assert(read('ProfileScenePreview.tsx').includes('const ownsDedicated=canUseProfileCosmetic')&&read('ProfileScenePreview.tsx').includes('if(ownsDedicated&&draconic'));
assert(stage.indexOf('if(collapsed)return')>=0&&stage.indexOf('return <View style={s.dedicatedRoot}>')>stage.indexOf('if(collapsed)return'));
assert(stage.includes('<ProfileScenePreview state={state} backgroundId={backgroundId} active={active} managedPrivateName={{style:privateName}}/>'));
assert(stage.includes('dedicatedTools:{flexDirection:')&&stage.includes('active={false} reduceMotion'));
const customize=fs.readFileSync(path.join(root,'../screens/ProfileCustomizeScreen.tsx'),'utf8');
assert(customize.includes('collapsed={collapsed} active={!previewOpen}'));
for(const name of ['CelestialSovereignPreview','DraconicDominionPreview']){
 const source=read('profile/'+name+'.tsx');
 for(const asset of ['background','border'])assert(source.includes('source={assets.'+asset+'} fadeDuration={0}'));
}
assert(!read('profile/CelestialSovereignPreview.tsx').includes('const matchingLift='));
console.log('Dedicated wardrobe stage, mixed effects, lifecycle and texture stability passed.');

for(const name of ['ProfileScenePreview','PublicProfileScene']){
 const source=read(name+'.tsx');
 assert(source.includes('borderArt?.border??directBorder??'));
 assert(source.includes('borderId={borderArt||directBorder?'));
 for(const flag of ['celestialBackground','celestialBorder','draconicBackground','draconicBorder'])assert(source.includes('{active&&'+flag),'inactive preview must not mount '+flag);
 assert(source.includes('reduceMotion={!active||'),'inactive profile names stay static');
}
assert(stage.includes('reduceMotion numberOfLines={1} style={s.stripName}'));
const ambient=read('profile/CelestialStandardEffects.tsx');
assert(ambient.includes('running?<CelestialBorderLight'),'ordinary celestial rail uses the responsive closed-track renderer');
assert(read('profile/CelestialBorderLight.tsx').includes('celestialBorderTracks(width,height,showcase)'),'ordinary rail and showcase share numerically tested closed trajectories');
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
for(const name of ['PublicProfileScene','ProfileScenePreview'])assert(read(name+'.tsx').includes('<DraconicDominionPreview'));
assert(read('profile/VerifiedCandidateShowcase.tsx').includes('<ParadoxEternalPreview {...props}'));
assert(read('profile/NextPremiumShowcaseReview.tsx').includes('LUXE_CENTERED_IDENTITY.plate'));
console.log('PASS: shared pet-free identity layout and production preview wiring');

const premiumShowcase=read('profile/NextPremiumShowcaseReview.tsx'),verifiedShowcase=read('profile/VerifiedCandidateShowcase.tsx');
for(const slot of ['portrait','identity','badges','guild'])assert(premiumShowcase.includes('LUXE_CENTERED_IDENTITY.'+slot),'Sakura/Stormforged share protected '+slot);
assert(premiumShowcase.includes('<UltraLuxeIdentityMotionProvider clock={clock} fullSet={fullSet} active={running}>'));
assert(!verifiedShowcase.includes('badgeId={fullSet?set.badge:undefined}'),'never infer a worn badge from matching appearance');
for(const width of [320,340,390,480]){
 const k=width/340;
 for(const slot of [b.plate,b.portrait,b.identity,b.badges,b.guild]){
  assert(slot.x*k>=28*k&&((slot.x+slot.w)*k)<=width-28*k);
  assert(slot.y*k>=34*k&&((slot.y+slot.h)*k)<=171*k);
 }
 assert((b.identity.y+b.identity.h)*k<=b.badges.y*k);
}
console.log('PASS: shared protected identity slots, static reduced-motion path and no synthetic matching badge');


// All four retained Luxe collections must ship their own artwork; do not silently
// fall back to another theme, a retired pet, or an unresolved Git LFS pointer.
const retainedLuxeArtwork={
 paradox:{
  'paradox-integration-assets.ts':['fractured_eternity.webp','fractured_eternity_standard.webp','beyond_the_veil.webp','beyond_the_veil_square.webp','paradox_aura.webp','paradox_glint.webp','beyond_existence_64.webp','beyond_existence_256.webp'],
 },
 draconic:{
  'draconic-integration-assets.ts':['dominion_of_ash.webp','dominion_of_ash_square.webp','throne_of_embers.webp','throne_of_embers_standard.webp','ember.webp','dragon_sovereign_64.webp'],
 },
 sakura:{
  'next-premium-frame-review-assets.ts':['blossom_crown_v2.webp','blossom_crown_v2_standard.webp'],
  'next-premium-background-review-assets.ts':['petal_sanctuary.webp','petal_sanctuary_square.webp'],
  'next-premium-decoration-review-assets.ts':['blossom_crest_64.webp','blossom_crest_256.webp','petal.webp','crest_glow.webp','ambient_haze.webp'],
 },
 stormforged:{
  'next-premium-frame-review-assets.ts':['steel_crown_v2.webp','steel_crown_v2_standard.webp'],
  'next-premium-background-review-assets.ts':['thunderkeep.webp','thunderkeep_square.webp'],
  'next-premium-decoration-review-assets.ts':['wolf_crest_64.webp','wolf_crest_256.webp','lightning_arc.webp','crest_glow.webp','ambient_haze.webp'],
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
assert.equal(retainedArtCount,32);
console.log('PASS: all four retained Luxe collections have 32 dedicated, bundled WebP assets');

const cpBox=layoutMod.exports.LUXE_COMBAT_POWER_BOX;
assert(cpBox.x>=40&&cpBox.x+cpBox.w<=300);
assert(cpBox.y>=51&&cpBox.y+cpBox.h<=b.plate.y);
for(const name of ['DraconicDominionPreview','ParadoxEternalPreview','NextPremiumShowcaseReview'])assert(read('profile/'+name+'.tsx').includes('<LuxeCombatPower value={combatPower}'));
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
for(const [file,gate] of [['draconic-showcase-layout.ts','draconicStageSupported'],['paradox-showcase-layout.ts','paradoxStageSupported'],['next-premium-set-review.ts','nextPremiumStageSupported']]){
 const src=fs.readFileSync(path.join(__dirname,'../src/core',file),'utf8');
 assert(src.includes(gate)&&src.includes('fontScale<='),'large text uses the ordinary layout: '+gate);
}
console.log('PASS: shared Luxe power plaque geometry and accessible rating contract');

for(const [theme,ornament] of [['draconic','ember'],['paradox','rift'],['sakura','petal'],['stormforged','bolt']]){
 assert(plaque.includes(theme+':{')&&plaque.includes("ornament:'"+ornament+"'"),'distinct plaque treatment: '+theme);
}
assert(read('profile/DraconicDominionPreview.tsx').includes('theme="draconic"'));
assert(read('profile/ParadoxEternalPreview.tsx').includes('theme="paradox"'));
assert(read('profile/NextPremiumShowcaseReview.tsx').includes("theme={set.motion==='petal-waltz'?'sakura':'stormforged'}"));
assert(2*9+3*3+2*4+2+20<cpBox.w-70,'ornaments leave at least 70 units for the rating');
assert(12+2<cpBox.h,'ornament stays inside vertical aperture');
assert(!plaque.includes('Animated.')&&!plaque.includes('setInterval('));
console.log('PASS: four distinct static Luxe plaque treatments within existing aperture');
