const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const mobile=path.resolve(__dirname,'..'),src=path.join(mobile,'src');
const cache=new Map();
function load(name){
 const file=path.join(src,'core',name+'.ts');
 if(cache.has(file))return cache.get(file);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const mod={exports:{}};cache.set(file,mod.exports);
 new Function('exports','module','require',out)(mod.exports,mod,request=>load(request.replace('./','')));
 return mod.exports;
}
const accents=load('luxe-showcase-accents'),layout=load('luxe-showcase-identity-layout'),lighting=load('luxe-signature-lighting');
const themes=['sakura','stormforged'],sides=['left','right','center'];
const read=file=>fs.readFileSync(path.join(src,file),'utf8');

let samples=0;
for(const theme of themes)for(const side of sides){
 const boxes=layout.luxeShowcaseCard(side),plate=boxes.plate,pet=side==='center'?undefined:layout.luxeShowcasePetBox(side),tracks=accents.luxeShowcaseAccentTracks(theme,plate,pet);
 assert.deepEqual(boxes.portrait,layout.luxeCardPortrait(plate),'edge glints orbit the real portrait');
 // One showcase is on screen at a time; keep the whole choreography a bounded native graph.
 assert(tracks.length>=60&&tracks.length<=110,theme+' choreography stays within the node budget: '+tracks.length);
 assert.equal(tracks.filter(t=>/^pet-/.test(t.key)).length,pet?4:0,'pet light exists only beside an ordinary pet');
 assert.equal(new Set(tracks.map(t=>t.key)).size,tracks.length,'stable unique keys');
 for(const kind of ['card-halo','card-sheen'])assert.equal(tracks.filter(t=>t.key===kind).length,1,theme+' has '+kind);
 for(const t of tracks){
  assert(t.width>0&&t.height>0&&['scene','plate','card','frame'].includes(t.layer));
  assert.equal(t.phase.length,t.frames.length);
  assert.equal(t.phase[0],0);assert.equal(t.phase.at(-1),1);
  for(let i=1;i<t.phase.length;i++)assert(t.phase[i]>t.phase[i-1],t.key+' phase is strictly increasing');
  assert.deepEqual(t.frames[0],t.frames.at(-1),t.key+' closes its loop');
  for(const f of t.frames){
   for(const v of [f.x,f.y,f.opacity,f.scaleX,f.scaleY,f.rotate])assert(Number.isFinite(v));
   assert(f.opacity>=0&&f.opacity<=1);
   samples++;
  }
  // Sprites that reset across the scene may only do so while fully transparent.
  for(let i=1;i<t.frames.length;i++){
   const a=t.frames[i-1],b=t.frames[i];
   if(Math.hypot(b.x-a.x,b.y-a.y)>70&&t.layer==='scene')assert(a.opacity===0&&b.opacity===0,t.key+' has a visible return leg at sample '+i);
  }
  // Large soft lights never become a card-wide or scene-wide flash.
  if(t.texture==='glow'&&t.width*t.height>4000)assert(Math.max(...t.frames.map(f=>f.opacity))<=.66,t.key+' stays a soft light');
 }
 // Only the sheen is drawn on the plate, it stays faint, and it is away for most of the loop.
 const onPlate=tracks.filter(t=>t.layer==='plate');
 assert.deepEqual(onPlate.map(t=>t.key),['card-sheen']);
 assert(Math.max(...onPlate[0].frames.map(f=>f.opacity))<=.3);
 assert(onPlate[0].frames.filter(f=>f.opacity>0).length<onPlate[0].frames.length/4);
 // Card glints are tiny, few, and never over the name, title or badges.
 const onCard=tracks.filter(t=>t.layer==='card');
 const shafts=onCard.filter(t=>t.texture==='ray'),glints=onCard.filter(t=>t.texture!=='ray');
 assert(glints.length===8&&glints.every(t=>t.texture==='sparkle'&&t.width<=9));
 // Light shafts may cross the card, but only as translucent light.
 assert(shafts.length<=5&&shafts.every(t=>Math.max(...t.frames.map(f=>f.opacity))<=.32),theme+' light shafts stay translucent');
 for(const t of glints)for(const f of t.frames)for(const box of [boxes.identity,boxes.badges]){
  assert(!(f.x+t.width/2>box.x&&f.x-t.width/2<box.x+box.w&&f.y+t.height/2>box.y&&f.y-t.height/2<box.y+box.h),t.key+' crosses protected text');
 }
 // The living frame: one bloom of the frame art that stays translucent, light confined to the frame band and crest.
 const onFrame=tracks.filter(t=>t.layer==='frame');
 assert(onFrame.length>=24&&onFrame.length<=40,theme+' frame budget: '+onFrame.length);
 assert.equal(onFrame.filter(t=>t.key==='frame-bloom').length,1);
 for(const t of onFrame){
  if(t.texture==='frame'){assert(t.width===340&&t.height===205&&Math.max(...t.frames.map(f=>f.opacity))<=.36,t.key+' never hides the frame art');continue;}
  for(const f of t.frames){
   if(f.opacity===0)continue;
   const band=f.x<26||f.x>314||f.y<26||f.y>179,crest=Math.abs(f.x-170)<60&&f.y<48;
   assert(band||crest,t.key+' leaves the frame at '+f.x.toFixed(1)+','+f.y.toFixed(1));
  }
 }
 // The finale is a short event: silent for most of the loop.
 for(const t of tracks.filter(t=>/^(shockwave|burst):/.test(t.key)))assert(t.frames.filter(f=>f.opacity>0).length<t.frames.length/5,t.key+' is a brief event');
 // The procession hugs the outside of the plate; it is never authored inside it.
 for(const t of tracks.filter(t=>/^(arc-run|collapse|burst):/.test(t.key)))for(const f of t.frames){
  if(f.opacity===0)continue;
  const inside=f.x>plate.x+1&&f.x<plate.x+plate.w-1&&f.y>plate.y+1&&f.y<plate.y+plate.h-1;
  assert(!inside,t.key+' enters the plate');
 }
}
assert.deepEqual(Object.keys(accents.LUXE_SIGNATURE_WINDOW),themes,'only the two retained Luxe sets are choreographed');
for(const theme of themes){
 const [start,peak,end]=accents.LUXE_SIGNATURE_WINDOW[theme];
 assert(0<start&&start<peak&&peak<end&&end<1);
 assert(lighting.luxeLightingEnvelope(theme,peak)>.6,'procession peaks with the set\'s own signature lighting');
 assert(accents.luxeSignatureStart(theme)>0&&accents.luxeSignatureStart(theme)<start);
 const rim=accents.luxeRimLight(theme);
 assert.equal(rim.length,accents.LUXE_IDLE_PHASE.length);assert.equal(rim[0],rim.at(-1));
 assert(Math.min(...rim)>=.4&&Math.max(...rim)<=1);
}
assert.equal(accents.LUXE_PET_BOB[0],accents.LUXE_PET_BOB.at(-1));
assert(Math.min(...accents.LUXE_PET_BOB)>=-2&&Math.max(...accents.LUXE_PET_BOB)<=0,'a pet only breathes; it never leaves its slot');
// Perimeter helper is a closed clockwise path on the inflated plate.
const r={x:10,y:20,w:100,h:40};
assert.deepEqual(accents.luxePerimeterPoint(r,0,0),{x:10,y:20,angle:0});
const corner=accents.luxePerimeterPoint(r,0,.5);assert(Math.abs(corner.x-110)<1e-9&&Math.abs(corner.y-60)<1e-9&&corner.angle===180,'half way round is the opposite corner');
assert.deepEqual(accents.luxePerimeterPoint(r,5,0),{x:5,y:15,angle:0});
console.log('PASS: two themed showcase choreographies, three card positions, '+samples+' closed and bounded samples');

// Rendering contract: effects behind the card, card behind the frame, nothing animated without the clock.
const renderer=read('components/profile/LuxeShowcaseAccents.tsx'),card=read('components/profile/LuxeIdentityCard.tsx');
assert(renderer.includes('pointerEvents="none"')&&renderer.includes('importantForAccessibility="no-hide-descendants"'));
assert(!/Animated\.loop\(|Animated\.timing\(|setInterval\(|setTimeout\(|requestAnimationFrame\(/.test(renderer+card),'the parent scene owns the one clock');
assert(renderer.includes("extrapolate:'clamp'")&&renderer.includes('constantProfileChannel('));
assert(card.includes('{running?<LuxeShowcaseAccents clock={clock} ratio={k} theme={theme} layer="plate"'),'plate light exists only while motion runs');
assert(card.includes('if(!motion)return <>'),'a still pet is plain artwork');
assert(card.includes('if(!scale)return <Image'),'a still backdrop is plain artwork');
assert(card.includes('layer="card"')&&card.includes("omit={portrait!=null?undefined:'portrait-'}"));
const scale=accents.LUXE_BACKDROP_SCALE;assert(scale[0]===1&&scale.at(-1)===1&&Math.min(...scale)>=1&&Math.max(...scale)<=1.04,'the backdrop only pushes in, never exposing an edge');
for(const name of ['NextPremiumShowcaseReview']){
 const s=read('components/profile/'+name+'.tsx');
 const scene=s.indexOf('<LuxeShowcaseAccents'),identity=s.indexOf('<LuxeIdentityCard'),frame=s.lastIndexOf('resizeMode="stretch"');
 assert(scene>0&&identity>scene&&frame>identity,name+' draws effects, then identity, then frame');
 assert(/running(\?|&&)<LuxeShowcaseAccents/.test(s),name+' mounts the choreography only while running');
 assert(s.includes('layer="scene"'));
 const frameFx=s.indexOf('layer="frame"');assert(frameFx>frame&&/running(\?|&&)<LuxeShowcaseAccents[^>]*layer="frame"/.test(s),name+' lights the frame above its artwork, only while running');
 assert(s.includes('<LuxeBackdrop source={')&&s.includes('running={running}'),name+' uses the breathing backdrop');
}
for(const name of ['luxe_sparkle','luxe_sheen','luxe_streak','luxe_gloss','luxe_rule','luxe_ray','luxe_ring','luxe_flare']){
 const asset=fs.readFileSync(path.join(mobile,'assets/ascendant/shared',name+'.webp'));
 assert.equal(asset.subarray(0,4).toString(),'RIFF');assert.equal(asset.subarray(8,12).toString(),'WEBP');
 assert(asset.length<1024,'shared light shape budget: '+name);
 assert((renderer+card).includes(name+'.webp'));
}
// The interactive review screen is a developer fixture and stays out of every product route.
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const file of walk(src)){
 if(!/\.[jt]sx?$/.test(file)||file.endsWith(path.join('dev','LuxeShowcaseReview.tsx')))continue;
 const source=fs.readFileSync(file,'utf8');
 assert(!source.includes('LuxeShowcaseReview'),'review screen imported by '+file);
 if(!file.includes(path.sep+'dev'+path.sep)&&!/VerifiedCandidateShowcase/.test(path.basename(file)))assert(!/\breviewClock\b/.test(source),'review clock leaked into '+file);
}
const entry=fs.readFileSync(path.join(mobile,'index.js'),'utf8');
assert(entry.indexOf("__DEV__&&process.env.EXPO_PUBLIC_VISUAL_QA==='1'")<entry.indexOf("'luxe-showcase'"),'review screen is behind the developer-only QA gate');
console.log('PASS: shared card renders above its effects and below the frame; review tooling isolated');
