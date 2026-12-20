const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../src');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('core/ultra-luxe-motion.ts');
const mod={exports:{}};
new Function('exports','module','require',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(mod.exports,mod,require);
const {ULTRA_LUXE_CYCLE_MS,SIGNATURE_PHASE,SIGNATURE_ENERGY,RAIL_PATH,LOOP_PHASE,ORBIT_X,ORBIT_Y,FX_POINTS,shiftClosed}=mod.exports;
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
for(const points of Object.values(FX_POINTS)){assert(points.length<=8);for(const [x,y] of points)assert(x>=0&&x<=340&&y>=0&&y<=205);}
const fx=read('components/profile/UltraLuxeMotion.tsx');
for(const name of ['soft_glow','drifting_haze']){
 const asset=fs.readFileSync(path.join(root,'../assets/ascendant/shared',name+'.webp'));
 assert.equal(asset.subarray(0,4).toString(),'RIFF');
 assert.equal(asset.subarray(8,12).toString(),'WEBP');
 assert(asset.length<2048,'shared effect texture budget');
 assert(fx.includes(name+'.webp'));
}
assert(!fx.includes('Animated.loop('),'effect layers must not create their own clocks');
assert(fx.includes('pointerEvents="none"')&&fx.includes('importantForAccessibility="no-hide-descendants"'));
for(const name of ['CelestialSovereignPreview','DraconicDominionPreview']){
 const s=read('components/profile/'+name+'.tsx');
 assert(s.includes('duration:ULTRA_LUXE_CYCLE_MS')&&s.includes(name==='DraconicDominionPreview'?'useNativeDriver:LOOP_NATIVE_DRIVER':'useNativeDriver:true'));
 assert(s.includes('loop.stop()')&&s.includes('useCosmeticMotionPolicy(')&&!s.includes('AppState.addEventListener')&&!s.includes('AccessibilityInfo.addEventListener'));
 assert(s.includes('<UltraLuxeEnvironment')&&s.includes('<UltraLuxeRail'));
 assert(s.includes(name==='DraconicDominionPreview'?'<LuxeShowcasePet source={alternatePetSource}':'<Image source={alternatePetSource}'),'ordinary pet stays a plain image with no reaction sprite');
 assert(!s.includes('UltraLuxePetReaction')&&!s.includes('UltraLuxePetPoseSprite'));
}
console.log('Ultra Luxe shared timing, closed paths, native-driver and pet-independent layer contracts passed.');

for(const name of ['CelestialSovereignPreview','DraconicDominionPreview']){
 const s=read('components/profile/'+name+'.tsx');
 for(const layer of ['UltraLuxeEnvironment','UltraLuxeRail'])assert(s.includes('{running?<'+layer),'inactive scene must not mount '+layer);
 assert(s.includes('{running&&fullSet?<UltraLuxeAscendantFlourish'));
 // Draconic delegates its identity group to the shared card, which owns the motion provider.
 assert(name==='DraconicDominionPreview'?s.includes('<LuxeIdentityCard theme="draconic"')&&s.includes('running={running} fullSet={fullSet}'):s.includes('fullSet={fullSet} active={running}'));
}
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
for(const layer of ['UltraLuxeEnvironment','UltraLuxeRail','UltraLuxeAscendantFlourish'])assert(fx.includes('export const '+layer+'=memo('));
assert(read('components/profile/UltraLuxeIdentityMotion.tsx').includes('outputRange:SIGNATURE_TITLE_OPACITY'));
assert(!read('components/PlayerBadges.tsx').includes('SIGNATURE_BADGE_'));
console.log('Eased native signature, synchronized readable title and static badges and memoized layers passed.');

const {AWAKENING_PHASE,AWAKENING_ENERGY,AWAKENING_CURVES}=mod.exports;
assert.equal(AWAKENING_PHASE[0],0);assert.equal(AWAKENING_PHASE.at(-1),1);
for(const theme of ['celestial','draconic']){
 const {phase,energy}=AWAKENING_CURVES[theme],anchors=AWAKENING_ENERGY[theme];
 assert.equal(anchors.length,AWAKENING_PHASE.length);
 assert.equal(phase.length,(anchors.length-1)*4+1);
 assert.equal(energy.length,phase.length);
 assert.equal(energy[0],0);assert.equal(energy.at(-1),0);
 assert.equal(Math.max(...energy),1);
 assert(anchors[2]>=.4,'visible early signature within four seconds');
 for(let i=0;i<anchors.length;i++){assert.equal(phase[i*4],AWAKENING_PHASE[i]);assert.equal(energy[i*4],anchors[i]);}
 for(let i=1;i<phase.length;i++){assert(phase[i]>phase[i-1]);assert(energy[i]>=0&&energy[i]<=1);}
}
assert.notDeepEqual(AWAKENING_CURVES.celestial.energy,AWAKENING_CURVES.draconic.energy);
assert(fx.includes('AWAKENING_CURVES[theme]')&&fx.includes('awakeningEnergy(clock,theme)'));
for(const [name,theme] of [['CelestialSovereignPreview','celestial'],['DraconicDominionPreview','draconic']]){
 const s=read('components/profile/'+name+'.tsx');
 assert(theme==='draconic'?s.includes('theme="draconic" primary={LUXE_GLOW}'):s.includes("awakeningEnergy(clock,'"+theme+"')"));
 assert.equal((s.match(/Animated.loop\(/g)||[]).length,1,'one ambient native clock per preview');
}
console.log('Distinct awakening envelopes, early signature, smooth closed loop and pet-independent effects passed.');

const badgeSource=read('components/PlayerBadges.tsx');
assert(!badgeSource.includes('badgeMotion')&&!badgeSource.includes('Animated.')&&!badgeSource.includes('useUltraLuxeIdentityMotion'));
assert(badgeSource.includes('source={source} fadeDuration={0} resizeMode="contain" style={{width:artSize,height:artSize}}'));
assert(fx.includes("if(theme==='celestial')return <CelestialBorderLight"));
assert(fx.includes("return <DraconicBorderLight"));
assert(fx.includes('height={205*k} ember={particle} showcase'));
console.log('Identity geometry, static ordinary-pet presentation and synchronized rail energy passed.');

const {RAIL_GLOW_RADIUS,railGlowPoint,FRAME_ORNAMENTS}=mod.exports;
for(const point of RAIL_PATH){
 const [x,y]=railGlowPoint(point),r=RAIL_GLOW_RADIUS;
 assert(x-r>=0&&x+r<=340&&y-r>=0&&y+r<=205);
}
for(const theme of ['celestial','draconic']){
 for(const [x,y] of FRAME_ORNAMENTS[theme])assert(x>=0&&x+12<=340&&y>=0&&y+12<=205);
}
assert.notDeepEqual(FRAME_ORNAMENTS.celestial,FRAME_ORNAMENTS.draconic);
const celScene=read('components/profile/CelestialSovereignPreview.tsx'),dragonScene=read('components/profile/DraconicDominionPreview.tsx');
assert(fx.includes('CelestialBorderLight')&&fx.includes('DraconicBorderLight'));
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

const layoutMod={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/profile-frame-layout.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(layoutMod.exports,layoutMod);
const celBorder={exports:{}};
new Function('exports','module','require',ts.transpileModule(read('core/celestial-border-motion.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(celBorder.exports,celBorder,id=>id==='./profile-frame-layout'?layoutMod.exports:id==='./ultra-luxe-motion'?mod.exports:require(id));
const {celestialBorderTracks,CELESTIAL_BORDER_PHASE:bp,CELESTIAL_BORDER_NODE_BUDGET:budget}=celBorder.exports;
assert(bp.every((p,i)=>!i||p>bp[i-1]));
assert(bp.includes(16/24));
assert.deepEqual(celestialBorderTracks(0,0,false),[]);
assert.deepEqual(celestialBorderTracks(NaN,205,true),[]);
for(const showcase of [false,true]){
 for(const [w,h] of showcase?[[300,300*205/340],[320,320*205/340],[340,205],[390,390*205/340],[480,480*205/340]]:[[44,44],[104,72],[260,174],[340,205],[480,270]]){
  const tracks=celestialBorderTracks(w,h,showcase);
  assert.equal(tracks.length,showcase?budget.showcase:budget.standard);
  assert.equal(new Set(tracks.map(t=>t.key)).size,tracks.length);
  for(const t of tracks){
   assert(t.size>0);
   for(const seq of [t.x,t.y,t.opacity]){assert.equal(seq.length,bp.length);assert.equal(seq[0],seq.at(-1));}
   assert(t.opacity.some(a=>a>=.5));
   for(let i=1;i<bp.length;i++)for(let j=0;j<=10;j++){
    const q=j/10,x=t.x[i-1]+q*(t.x[i]-t.x[i-1]),y=t.y[i-1]+q*(t.y[i]-t.y[i-1]),r=t.size/2;
    assert(x-r>=-1e-6&&x+r<=w+1e-6&&y-r>=-1e-6&&y+r<=h+1e-6);
    const safe=showcase?34*w/340:layoutMod.exports.PROFILE_SCENE_SAFE_LAYOUT.horizontalRail*Math.min(1,w/300,h/205);
    assert(y+r<=safe+1e-6||y-r>=h-safe-1e-6);
    assert(t.opacity[i]>=0&&t.opacity[i]<=1);
   }
  }
  assert(tracks.find(t=>t.key==='upper-rail').x[0]<tracks.find(t=>t.key==='upper-rail').x[Math.floor(bp.length/2)]);
 }
}
const borderLayer=read('components/profile/CelestialBorderLight.tsx');
const standardLayer=read('components/profile/CelestialStandardEffects.tsx');
assert(!borderLayer.includes('Animated.loop(')&&!borderLayer.includes('setInterval('));
assert(borderLayer.includes('pointerEvents="none"')&&borderLayer.includes('useMemo('));
assert(standardLayer.includes('running?<CelestialBorderLight'));
assert(fx.includes('height={205*k} star={particle} showcase'));
console.log('Celestial border polish: closed staggered motion, responsive perimeter, bounded node budget and existing clock passed.');

const drBorder={exports:{}};
new Function('exports','module','require',ts.transpileModule(read('core/draconic-border-motion.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(drBorder.exports,drBorder,id=>id==='./profile-frame-layout'?layoutMod.exports:id==='./ultra-luxe-motion'?mod.exports:require(id));
const {draconicBorderTracks,DRACONIC_BORDER_PHASE:dp,DRACONIC_BORDER_NODE_BUDGET:db}=drBorder.exports;
assert.deepEqual(db,budget);
assert.deepEqual(draconicBorderTracks(0,0,false),[]);
assert.deepEqual(draconicBorderTracks(NaN,205,true),[]);
for(const showcase of [false,true]){
 for(const [w,h] of showcase?[[320,320*205/340],[340,205],[390,390*205/340],[480,480*205/340]]:[[44,44],[104,72],[260,174],[340,205],[480,270]]){
  const tracks=draconicBorderTracks(w,h,showcase),k=Math.min(1,w/300,h/205),side=showcase?28*w/340:18*k,rail=showcase?32*w/340:24*k;
  assert.equal(tracks.length,showcase?db.showcase:db.standard);
  for(const t of tracks){
   assert(t.size>0&&t.opacity.some(a=>a>=.5));
   for(const seq of [t.x,t.y,t.opacity]){assert.equal(seq.length,dp.length);assert.equal(seq[0],seq.at(-1));}
   for(let i=1;i<dp.length;i++)for(let j=0;j<=10;j++){
    const q=j/10,x=t.x[i-1]+q*(t.x[i]-t.x[i-1]),y=t.y[i-1]+q*(t.y[i]-t.y[i-1]),r=t.size/2;
    assert(x-r>=-1e-6&&x+r<=w+1e-6&&y-r>=-1e-6&&y+r<=h+1e-6);
    assert(x+r<=side+1e-6||x-r>=w-side-1e-6||y+r<=rail+1e-6||y-r>=h-rail-1e-6);
    assert(t.opacity[i]>=0&&t.opacity[i]<=.98);
    if(showcase){const f=w/340,b={x:100,y:51,w:140,h:17};assert(x+r<=b.x*f+1e-6||x-r>=(b.x+b.w)*f-1e-6||y+r<=b.y*f+1e-6||y-r>=(b.y+b.h)*f-1e-6,'CP plaque stays clear of Draconic border effects');}
   }
  }
  const left=tracks.find(t=>t.key==='left-ember');
  if(showcase)assert(left.x.every(x=>x<=12*w/340));
  assert(Math.max(...left.y)-Math.min(...left.y)>.4*h);
  assert(left.opacity[4]>left.opacity[12],'visible rise, dim return');
  assert.notDeepEqual(left.opacity,tracks.find(t=>t.key==='right-ember').opacity);
 }
}
const drLayer=read('components/profile/DraconicBorderLight.tsx');
assert(!drLayer.includes('Animated.loop(')&&!drLayer.includes('setInterval('));
assert(drLayer.includes('pointerEvents="none"')&&drLayer.includes('useMemo('));
assert(dragonScene.includes('running?<DraconicBorderLight'));
console.log('Draconic parity: rising embers, staggered molten ornament pulses, safe perimeter and equal native node budget passed.');

const {draconicHeatTrack}=mod.exports;
const heat=[0,1,2].map(draconicHeatTrack);
for(const t of heat){
 assert.equal(t.phase.length,97);
 for(const [values,min,max] of [[t.opacity,0,.9],[t.lift,-23,0],[t.stretch,.65,1.3]]){
  assert.equal(values.length,t.phase.length);
  assert.equal(values[0],values.at(-1));
  assert(values.every(v=>Number.isFinite(v)&&v>=min-1e-9&&v<=max+1e-9));
 }
 assert(t.opacity.some((v,i)=>t.phase[i]<=4/24&&v>.25));
}
assert(heat[0].opacity.indexOf(Math.max(...heat[0].opacity))<heat[2].opacity.indexOf(Math.max(...heat[2].opacity)));
assert(fx.includes('draconicHeatTrack(i)'));
console.log('PASS: staggered molten channels on the existing clock');

// The production render layer doubles the authored budget without altering the validated base geometry or clock.
const density={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/profile-effect-density.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(density.exports,density);
const {doubleProfileRailTracks,doubleProfilePoints,doubleProfilePaths,doubleProfileKeyframeSprites,ACTIVE_LUXE_COLLECTION_IDS,isActiveLuxeCollection,profileDensityUpgradeEnabled}=density.exports;
assert.deepEqual(ACTIVE_LUXE_COLLECTION_IDS,['ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-sakura-enchantment','ascendant-stormforged-sovereign']);
assert(ACTIVE_LUXE_COLLECTION_IDS.every(isActiveLuxeCollection));
for(const id of ['ascendant-celestial-sovereign','ascendant-abyssal-majesty'])assert(!isActiveLuxeCollection(id));
assert(!profileDensityUpgradeEnabled('celestial')&&!profileDensityUpgradeEnabled('abyssal'));
assert(profileDensityUpgradeEnabled('draconic')&&profileDensityUpgradeEnabled('paradox')&&profileDensityUpgradeEnabled('frostbound'));
for(const points of Object.values(FX_POINTS)){
 const dense=doubleProfilePoints(points);
 assert.equal(dense.length,points.length*2);
 assert.deepEqual(dense.slice(0,points.length),points);
 assert(dense.every(([x,y])=>x>=0&&x<=340&&y>=0&&y<=205));
}
for(const build of [celestialBorderTracks,draconicBorderTracks]){
 for(const [w,h] of [[240,150],[340,205],[480,289]]){
  for(const showcase of [false,true]){
   const base=build(w,h,showcase),dense=doubleProfileRailTracks(base,w,h);
   assert.equal(dense.length,base.length*2);
   assert.equal(new Set(dense.map(t=>t.key)).size,dense.length);
   for(const [i,t] of dense.entries()){
    if(i>=base.length)assert(t.size<base[i-base.length].size);
    for(const seq of [t.x,t.y,t.opacity]){assert.equal(seq[0],seq.at(-1));assert(seq.every(Number.isFinite));}
    for(let n=0;n<t.x.length;n++){
     const r=t.size/2;
     assert(t.x[n]-r>=-1e-6&&t.x[n]+r<=w+1e-6&&t.y[n]-r>=-1e-6&&t.y[n]+r<=h+1e-6);
     assert(t.opacity[n]>=0&&t.opacity[n]<=1);
    }
   }
  }
 }
}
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
for(const file of ['DraconicBorderLight','ParadoxBorderLight'])assert(read('components/profile/'+file+'.tsx').includes('doubleProfileRailTracks('));
for(const file of ['CelestialBorderLight','AbyssalBorderLight'])assert(!read('components/profile/'+file+'.tsx').includes('doubleProfileRailTracks('));
assert(read('components/profile/NextPremiumShowcaseReview.tsx').includes('doubleProfileKeyframeSprites('));
assert(fx.includes("theme==='draconic'?doubleProfilePoints(FX_POINTS.draconic):FX_POINTS.celestial"));
console.log('PASS: doubled premium effect density, closed loops, stable originals, and no duplicate full-scene layers');

const lighting={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/luxe-signature-lighting.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(lighting.exports,lighting);
const {LUXE_LIGHTING_PHASE,luxeSignatureLightingTracks,luxeLightingFrameFits}=lighting.exports;
let lightingChecks=0;
const themes=['draconic','paradox','sakura','stormforged'];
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
assert.equal(new Set(signatures.map(v=>JSON.stringify(v))).size,themes.length,'four distinct lighting envelopes');
const {draconicEmberTrack}=mod.exports;
for(let i=0;i<16;i++){
 const track=draconicEmberTrack(i,i>=8,24);
 assert.equal(track.phase.length,97);
 assert.deepEqual(track.samples[0],track.samples.at(-1));
 assert(track.samples.every(f=>f.y>=-24-1e-9&&f.y<=0&&f.opacity>=0&&f.opacity<=(i>=8?.55:.82)+1e-9));
 for(let j=1;j<track.samples.length;j++){
  const a=track.samples[j-1],b=track.samples[j];
  if(b.y>a.y+1e-9)assert(Math.max(a.opacity,b.opacity)<.02,'ember returns only while nearly invisible');
 }
}
const lightComponent=read('components/profile/LuxeSignatureLighting.tsx');
assert(lightComponent.includes('pointerEvents="none"')&&!lightComponent.includes('Animated.loop('));
for(const file of ['DraconicDominionPreview','ParadoxEternalPreview','NextPremiumShowcaseReview'])assert(read('components/profile/'+file+'.tsx').includes('<LuxeSignatureLighting'));
for(const file of ['CelestialSovereignPreview','AbyssalMajestyPreview'])assert(!read('components/profile/'+file+'.tsx').includes('<LuxeSignatureLighting'));
console.log('PASS: '+lightingChecks+' interpolated local-light frames, 16 rising ember tracks, four retained showcases only');

const paradoxLayoutMod={exports:{}};
new Function('exports','module',ts.transpileModule(read('core/paradox-showcase-layout.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(paradoxLayoutMod.exports,paradoxLayoutMod);
const paradoxRailMod={exports:{}};
new Function('exports','module','require',ts.transpileModule(read('core/paradox-border-motion.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(paradoxRailMod.exports,paradoxRailMod,id=>id==='./profile-frame-layout'?layoutMod.exports:id==='./paradox-showcase-layout'?paradoxLayoutMod.exports:require(id));
let denseRailChecks=0;
for(const [theme,build] of [['draconic',draconicBorderTracks],['paradox',paradoxRailMod.exports.paradoxBorderTracks]]){
 for(const [w,h] of [[44,32],[64,64],[104,72],[160,90],[240,150],[320,193],[340,205],[480,289],[360,120],[180,240],[480,205]])for(const showcase of [false,true]){
  const k=Math.min(showcase?1.42:1,w/340,h/205),q=Math.min(1,w/300,h/205);
  const side=showcase?28*k:18*q,rail=showcase?(theme==='paradox'?34:32)*k:24*q;
  const base=build(w,h,showcase,true),dense=doubleProfileRailTracks(base,w,h);
  assert.equal(dense.length,showcase?16:12);
  for(const t of dense)for(let i=1;i<t.x.length;i++)for(let j=0;j<=4;j++){
   const p=j/4,x=t.x[i-1]+p*(t.x[i]-t.x[i-1]),y=t.y[i-1]+p*(t.y[i]-t.y[i-1]),r=t.size/2;
   assert(x-r>=-1e-6&&x+r<=w+1e-6&&y-r>=-1e-6&&y+r<=h+1e-6,'expanded rail stays inside card');
   assert(x+r<=side+1e-6||x-r>=w-side-1e-6||y+r<=rail+1e-6||y-r>=h-rail-1e-6,theme+' expanded rail stays outside identity');
   denseRailChecks++;
  }
 }
}
const {constantProfileChannel}=density.exports;
assert.equal(constantProfileChannel([0,0,0]),0);
assert.equal(constantProfileChannel(['0deg','0deg']),'0deg');
assert.equal(constantProfileChannel([0,1,0]),undefined);
assert.equal(constantProfileChannel([]),undefined);
assert(lightComponent.includes('constantProfileChannel(outputRange)??clock.interpolate'));
console.log('PASS: '+denseRailChecks+' expanded Draconic/Paradox rail intervals and constant-channel optimization');
