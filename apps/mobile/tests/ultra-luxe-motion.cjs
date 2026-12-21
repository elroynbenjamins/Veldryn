const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../src');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('core/ultra-luxe-motion.ts');
const mod={exports:{}};
new Function('exports','module','require',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(mod.exports,mod,require);
const {ULTRA_LUXE_CYCLE_MS,SIGNATURE_PHASE,SIGNATURE_ENERGY,RAIL_PATH,LOOP_PHASE,ORBIT_X,ORBIT_Y,shiftClosed}=mod.exports;
assert.equal(ULTRA_LUXE_CYCLE_MS,24000);
assert.equal(SIGNATURE_PHASE.length,SIGNATURE_ENERGY.length);
assert.deepEqual(SIGNATURE_PHASE,[0,8/24,14/24,16/24,19/24,1]);
assert.equal(SIGNATURE_ENERGY[0],0);assert.equal(SIGNATURE_ENERGY.at(-1),0);
assert.equal(SIGNATURE_ENERGY[3],1);
for(const path of [RAIL_PATH,ORBIT_X,ORBIT_Y]){
 assert.equal(path.length,LOOP_PHASE.length);
 assert.deepEqual(path[0],path.at(-1));
 for(let i=0;i<8;i++){const shifted=shiftClosed(path,i);assert.equal(shifted.length,9);assert.deepEqual(shifted[0],shifted.at(-1));}
}
for(const [x,y] of RAIL_PATH)assert(x<=26||x>=314||y<=12||y>=190,'rail stays outside the identity and guild slots');
for(const name of ['soft_glow']){
 const asset=fs.readFileSync(path.join(root,'../assets/ascendant/shared',name+'.webp'));
 assert.equal(asset.subarray(0,4).toString(),'RIFF');
 assert.equal(asset.subarray(8,12).toString(),'WEBP');
 assert(asset.length<2048,'shared effect texture budget');
}
for(const gone of ['components/profile/UltraLuxeMotion.tsx','components/profile/CelestialSovereignPreview.tsx','components/profile/AbyssalMajestyPreview.tsx','components/profile/CelestialBorderLight.tsx','components/profile/AbyssalBorderLight.tsx','core/celestial-border-motion.ts','core/abyssal-border-motion.ts'])assert(!fs.existsSync(path.join(root,gone)),'deleted Luxe stage must not ship: '+gone);
console.log('Ultra Luxe shared timing, closed paths, native-driver and pet-independent layer contracts passed.');

assert(read('components/profile/LuxeIdentityCard.tsx').includes('<UltraLuxeIdentityMotionProvider clock={clock} fullSet={fullSet} active={running}>'));
assert(read('components/profile/UltraLuxeIdentityMotion.tsx').includes('active?{clock,fullSet}:null'));
console.log('Inactive and reduced-motion layers remain static; verified identity motion is disabled.');

const {SIGNATURE_CURVE_PHASE:cp,SIGNATURE_CURVE_ENERGY:ce,SIGNATURE_TITLE_OPACITY:to,SIGNATURE_BADGE_OPACITY:bo,SIGNATURE_BADGE_SCALE:bs,SIGNATURE_PARTIAL_BADGE_SCALE:ps}=mod.exports;
assert.equal(cp.length,21);assert.equal(cp.length,ce.length);
for(let i=0;i<SIGNATURE_PHASE.length;i++){assert.equal(cp[i*4],SIGNATURE_PHASE[i]);assert.equal(ce[i*4],SIGNATURE_ENERGY[i]);}
for(let i=1;i<cp.length;i++){assert(cp[i]>cp[i-1]);assert(ce[i]>=0&&ce[i]<=1);}
for(const [curve,min,max] of [[to,.96,1],[bo,.92,1],[bs,1,1.09],[ps,1,1.04]]){
 assert.equal(curve.length,cp.length);assert.equal(curve[0],curve.at(-1));
 assert(curve.every(v=>v>=min-1e-10&&v<=max+1e-10));assert(Math.abs(curve[12]-max)<1e-10);
}
assert(read('components/profile/UltraLuxeIdentityMotion.tsx').includes('outputRange:SIGNATURE_TITLE_OPACITY'));
assert(!read('components/PlayerBadges.tsx').includes('SIGNATURE_BADGE_'));
console.log('Eased native signature, synchronized readable title and static badges and memoized layers passed.');

const badgeSource=read('components/PlayerBadges.tsx');
assert(!badgeSource.includes('badgeMotion')&&!badgeSource.includes('Animated.')&&!badgeSource.includes('useUltraLuxeIdentityMotion'));
assert(badgeSource.includes('source={source} fadeDuration={0} resizeMode="contain" style={{width:artSize,height:artSize}}'));
console.log('Identity geometry, static ordinary-pet presentation and synchronized rail energy passed.');

const {RAIL_GLOW_RADIUS,railGlowPoint}=mod.exports;
for(const point of RAIL_PATH){
 const [x,y]=railGlowPoint(point),r=RAIL_GLOW_RADIUS;
 assert(x-r>=0&&x+r<=340&&y-r>=0&&y+r<=205);
}
console.log('Frame glow bounds and pet-independent rendering passed.');

async function sharedMotionLifecycle(){
 const callbacks={},reads=[],counts={app:0,motion:0,removed:0};
 const fakeNative={
  Platform:{OS:'android'},
  AppState:{currentState:'active',addEventListener:(_event,fn)=>{counts.app++;callbacks.app=fn;return {remove:()=>counts.removed++};}},
  AccessibilityInfo:{addEventListener:(_event,fn)=>{counts.motion++;callbacks.motion=fn;return {remove:()=>counts.removed++};},isReduceMotionEnabled:()=>new Promise(resolve=>reads.push(resolve))},
 };
 let pendingSubscribe;
 const fakeReact={useSyncExternalStore:(subscribe,getSnapshot)=>{pendingSubscribe=subscribe;return getSnapshot();}};
 const motion={exports:{}};
 new Function('exports','module','require',ts.transpileModule(read('components/anim/motion.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(motion.exports,motion,name=>name==='react'?fakeReact:name==='react-native'?fakeNative:{});
 const {useCosmeticMotionPolicy:policy}=motion.exports;
 assert.equal(policy(false).running,false);
 const offInactive=pendingSubscribe(()=>{});assert.equal(counts.app,0);offInactive();
 assert.equal(policy(true,true).running,false);
 const offReduced=pendingSubscribe(()=>{});assert.equal(counts.motion,0);offReduced();
 assert.equal(policy(true).running,false,'Do not animate before the OS preference is known');
 const offA=pendingSubscribe(()=>{});policy(true);const offB=pendingSubscribe(()=>{});
 assert.equal(counts.app,1);assert.equal(counts.motion,1);assert.equal(reads.length,1);
 callbacks.motion(true);reads[0](false);await Promise.resolve();
 assert.equal(policy(true).running,false,'A late initial read cannot override a newer reduced-motion event');
 callbacks.motion(false);assert.equal(policy(true).running,true);
 fakeNative.AppState.currentState='background';callbacks.app('background');assert.equal(policy(true).running,false);
 fakeNative.AppState.currentState='active';callbacks.app('active');assert.equal(policy(true).running,true);
 assert.equal(reads.length,2,'Refresh accessibility preference after resume');
 reads[1](true);await Promise.resolve();assert.equal(policy(true).running,false,'Preference changed while suspended must apply on resume');
 fakeNative.AppState.currentState='background';callbacks.app('background');
 fakeNative.AppState.currentState='active';callbacks.app('active');assert.equal(reads.length,3);
 callbacks.motion(false);reads[2](true);await Promise.resolve();assert.equal(policy(true).running,true,'Late resume query cannot overwrite newer accessibility event');
 offA();assert.equal(counts.removed,0);offB();assert.equal(counts.removed,2);
 assert.equal(policy(true).running,false,'A new subscription cannot animate from a stale preference');
 const offC=pendingSubscribe(()=>{});const oldCallback=callbacks.motion;offC();
 policy(true);const offD=pendingSubscribe(()=>{});oldCallback(false);reads[3](false);await Promise.resolve();
 assert.equal(policy(true).running,false,'An old subscription cannot enable a new stage');
 reads[4](false);await Promise.resolve();assert.equal(policy(true).running,true);
 offD();assert.equal(counts.removed,6);
 assert(read('components/anim/motion.ts').includes('useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false'));
 console.log('Shared motion policy, subscription cleanup, foreground and preference race checks passed.');
}
sharedMotionLifecycle().catch(error=>{console.error(error);process.exitCode=1;});



// The production render layer doubles the authored budget without altering the validated base geometry or clock.
const density={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/profile-effect-density.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(density.exports,density);
const {doubleProfileRailTracks,doubleProfilePoints,doubleProfilePaths,doubleProfileKeyframeSprites,ACTIVE_LUXE_COLLECTION_IDS,isActiveLuxeCollection}=density.exports;
assert.deepEqual(ACTIVE_LUXE_COLLECTION_IDS,['ascendant-sakura-enchantment','ascendant-stormforged-sovereign']);
assert(ACTIVE_LUXE_COLLECTION_IDS.every(isActiveLuxeCollection));
for(const id of ['ascendant-celestial-sovereign','ascendant-abyssal-majesty','ascendant-draconic-dominion','ascendant-paradox-eternal'])assert(!isActiveLuxeCollection(id));
assert.equal(density.exports.profileDensityUpgradeEnabled,undefined,'every remaining animated set uses the doubled density');
{const points=[[20,20],[170,100],[320,190]],dense=doubleProfilePoints(points);assert.equal(dense.length,points.length*2);assert.deepEqual(dense.slice(0,points.length),points);assert(dense.every(([x,y])=>x>=0&&x<=340&&y>=0&&y<=205));}
{const base=[{key:'a',size:10,x:[20,170,20],y:[12,12,12],opacity:[0,.8,0]}],dense=doubleProfileRailTracks(base,340,205);assert.equal(dense.length,2);assert.equal(new Set(dense.map(t=>t.key)).size,2);assert(dense[1].size<base[0].size);for(const t of dense)for(const seq of [t.x,t.y,t.opacity]){assert.equal(seq[0],seq.at(-1));assert(seq.every(Number.isFinite));}}
const samplePath=[[20,20],[30,25],[40,20],[20,20]],densePaths=doubleProfilePaths([samplePath]);
assert.equal(densePaths.length,2);assert.notDeepEqual(densePaths[1],samplePath);
assert.deepEqual(densePaths[1][0],densePaths[1].at(-1));
const sampleFrames=samplePath.map(([x,y])=>({x,y,opacity:.6,scale:1}));
const samples=[{kind:'petal',radius:4,frames:sampleFrames},{kind:'haze',radius:8,frames:sampleFrames},{kind:'light',radius:5,frames:sampleFrames}];
const denseFrames=doubleProfileKeyframeSprites(samples,340,205);
assert.equal(denseFrames.length,4,'double small particles, not full-scene haze and light layers');
assert.equal(denseFrames[3].kind,'petal');
assert.deepEqual(denseFrames[3].frames[0],denseFrames[3].frames.at(-1));
assert(denseFrames[3].frames.every(f=>f.opacity<.6));
assert(read('components/profile/NextPremiumShowcaseReview.tsx').includes('doubleProfileKeyframeSprites('));
console.log('PASS: doubled premium effect density, closed loops, stable originals, and no duplicate full-scene layers');

const lighting={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/luxe-signature-lighting.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(lighting.exports,lighting);
const {LUXE_LIGHTING_PHASE,luxeSignatureLightingTracks,luxeLightingFrameFits}=lighting.exports;
let lightingChecks=0;
const themes=['sakura','stormforged'];
const signatures=themes.map(theme=>{
 const tracks=luxeSignatureLightingTracks(theme);
 assert.equal(tracks.length,2,'two local lighting accents, no new ambient emitters');
 assert.equal(new Set(tracks.map(track=>track.key)).size,2);
 for(const track of tracks){
  const frames=track.frames;
  assert.equal(frames.length,LUXE_LIGHTING_PHASE.length);
  assert.deepEqual(frames[0],frames.at(-1));
  assert.equal(frames[0].opacity,0);
  assert(frames.slice(0,13).some(f=>f.opacity>.08),'visible opening cue');
  assert(Math.max(...frames.map(f=>f.opacity))>.45,'visible localized signature');
  for(let i=1;i<frames.length;i++)for(let j=0;j<=10;j++){
   const a=frames[i-1],b=frames[i],t=j/10;
   const f=Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+(b[k]-a[k])*t]));
   assert(luxeLightingFrameFits(track,f),theme+' '+track.key+' must avoid identity and CP');
   assert(f.opacity>=0&&f.opacity<=.72&&f.scaleX>0&&f.scaleY>0);
   lightingChecks++;
  }
 }
 return tracks.map(t=>t.frames.map(f=>f.opacity));
});
assert.equal(new Set(signatures.map(v=>JSON.stringify(v))).size,themes.length,'distinct lighting envelopes');
const lightComponent=read('components/profile/LuxeSignatureLighting.tsx');
assert(lightComponent.includes('pointerEvents="none"')&&!lightComponent.includes('Animated.loop('));
for(const file of ['NextPremiumShowcaseReview'])assert(read('components/profile/'+file+'.tsx').includes('<LuxeSignatureLighting'));
console.log('PASS: '+lightingChecks+' interpolated local-light frames, two retained showcases only');

const {constantProfileChannel}=density.exports;
assert.equal(constantProfileChannel([0,0,0]),0);
assert.equal(constantProfileChannel(['0deg','0deg']),'0deg');
assert.equal(constantProfileChannel([0,1,0]),undefined);
assert.equal(constantProfileChannel([]),undefined);
assert(lightComponent.includes('constantProfileChannel(outputRange)??clock.interpolate'));
console.log('PASS: constant-channel optimization');
