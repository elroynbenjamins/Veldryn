const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const mobile=path.resolve(__dirname,'..'),src=path.join(mobile,'src');
const component=path.join(src,'components/profile/NextPremiumShowcaseReview.tsx');
// Render pure component structure with a mock native host. This is not device or visual QA.
const clock={interpolate:config=>({config})};
const jsx=(type,props)=>typeof type==='function'?type(props):({type,props});
let starts=0,stops=0,finish,cleanups=[],mockWidth=340,mockFontScale=1,mockSize={width:340,height:205},motionCalls=[];
const rn={useWindowDimensions:()=>({fontScale:mockFontScale}),View:'View',Image:'Image',Text:'Text',Pressable:'Pressable',Easing:{linear:x=>x},
 Animated:{Image:'Animated.Image',View:'Animated.View',multiply:()=>clock,modulo:()=>clock,
 Value:class {constructor(v){this.v=v;} interpolate(config){return {config};} setValue(v){this.v=v;}},
 timing:(value,cfg)=>({start:cb=>{starts++;finish=cb;assert.equal(cfg.useNativeDriver,true);assert.equal(cfg.isInteraction,false);},stop:()=>{stops++;}})},
 StyleSheet:{create:x=>x,absoluteFill:{position:'absolute'}}};
const cache=new Map();
function load(file){
 if(cache.has(file))return cache.get(file);
 const source=fs.readFileSync(file,'utf8');
 const transpile=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}});
 assert(!transpile.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error),file);
 const mod={exports:{}};cache.set(file,mod.exports);
 const req=name=>{
  if(name==='react')return {createContext:()=>({Provider:({children})=>children}),useContext:()=>null,memo:x=>x,useMemo:f=>f(),useRef:x=>({current:x}),useState:x=>[typeof x==='number'?mockWidth:mockSize,()=>{}],useEffect:f=>{const cleanup=f();if(cleanup)cleanups.push(cleanup);}};
  if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:'Fragment'};
  if(name==='react-native')return rn;
  if(name.endsWith('.webp'))return name;
  if(name==='../anim/motion')return {useCosmeticMotionPolicy:(active,reduced)=>{motionCalls.push([active,reduced]);return {running:active&&!reduced};},useLoopProgress:()=>clock};
  if(/^(\.\/)(AbyssalMajestyPreview|ParadoxEternalPreview|AbyssalBorderLight|ParadoxBorderLight)$/.test(name))return new Proxy({}, {get:()=>props=>({type:'Legacy',props})});
  if(/integration-assets$/.test(name))return new Proxy({}, {get:()=>()=>({scene:{}})});
  if(name.startsWith('.')){
   const base=path.resolve(path.dirname(file),name);
   for(const ext of ['.ts','.tsx'])if(fs.existsSync(base+ext))return load(base+ext);
  }
  throw Error('Unexpected mocked import '+name+' from '+file);
 };
 new Function('exports','module','require',transpile.outputText)(mod.exports,mod,req);return mod.exports;
}
const {NextPremiumShowcaseReview:render}=load(component);
const {NEXT_PREMIUM_SETS:sets}=load(path.join(src,'core/next-premium-set-review.ts'));
function nodes(node){
 if(Array.isArray(node))return node.flatMap(nodes);
 if(!node||typeof node!=='object'||!node.type)return [];
 return [node,...nodes(node.props?.children)];
}
const count=(tree,type)=>nodes(tree).filter(x=>x.type===type).length;
// 26 frame and artwork FX nodes, plus the shared showcase choreography for the card position,
// the portrait's rim light and (with an ordinary pet) its bob and shadow.
const accents=load(path.join(src,'core/luxe-showcase-accents.ts')),cardLayout=load(path.join(src,'core/luxe-showcase-identity-layout.ts'));
const animated=(set,{portrait=false,pet=false}={})=>{
 const theme=set.motion==='petal-waltz'?'sakura':'stormforged',side=cardLayout.luxeShowcaseSide(set.petSide,pet);
 pet=pet&&side!=='center';
 // 26 set-art nodes + the breathing backdrop + every non-outline accent (pet light only beside a pet, portrait orbit only with a portrait).
 const tracks=accents.luxeShowcaseAccentTracks(theme,cardLayout.luxeShowcaseCard(side).plate,side==='center'?undefined:cardLayout.luxeShowcasePetBox(side));
 return 27+tracks.filter(t=>t.texture!=='outline'&&(portrait||!t.key.startsWith('portrait-'))).length+(portrait?1:0)+(pet?2:0);
};
const bySource=(tree,fragment)=>nodes(tree).filter(x=>typeof x.props?.source==='string'&&x.props.source.includes(fragment));
for(const [i,set] of sets.entries()){
 const badge=i===0?'blossom_crest_64':'wolf_crest_64';
 const p={setId:set.id,width:340,fontScale:1,clock,running:true,fullSet:true,badgeId:set.badge,combatPower:24850,identity:'Identity',guild:'Guild',fallback:'Fallback'};
 const live=render(p);
 assert.equal(count(live,'Animated.Image'),animated(set));
 assert.equal(bySource(live,badge).length,1);
 assert.equal(bySource(live,badge)[0].type,'Image');
 assert.equal(bySource(live,badge)[0].props.accessibilityLabel,set.badgeName);
 assert.equal(count(live,'Pressable'),0);
 assert(JSON.stringify(live).includes('CP')&&JSON.stringify(live).includes((24850).toLocaleString()));
 const still=render({...p,running:false});
 assert.equal(count(still,'Animated.Image'),0);assert.equal(count(still,'Pressable'),0);
 assert.equal(bySource(still,badge).length,1);
 const realIdentity=render({...p,portrait:{type:'Portrait',props:{}},badges:{type:'BadgeShelf',props:{}}});
 assert.equal(count(realIdentity,'Portrait'),1);assert.equal(count(realIdentity,'BadgeShelf'),1);
 assert.equal(bySource(realIdentity,badge).length,0);
 assert.equal(count(realIdentity,'Animated.Image'),animated(set,{portrait:true}));
 const alternate=render({...p,alternatePetArt:'other.webp'});
 assert.equal(count(alternate,'Animated.Image'),animated(set,{pet:true}));assert.equal(count(alternate,'Pressable'),0);
 // The showcase presents the profile alone; an ordinary pet is drawn only if the layout switch is on.
 const showsPet=cardLayout.LUXE_SHOWCASE_SHOWS_PET;
 assert.equal(bySource(alternate,'other.webp').length,showsPet?1:0);
 if(showsPet)assert.equal(bySource(alternate,'other.webp')[0].type,'Animated.Image','a live ordinary pet only breathes');
 const stillPet=render({...p,running:false,alternatePetArt:'other.webp'});
 assert.equal(count(stillPet,'Animated.Image'),0);if(showsPet)assert.equal(bySource(stillPet,'other.webp')[0].type,'Image');else assert.equal(bySource(stillPet,'other.webp').length,0);
 assert.equal(bySource(live,'other.webp').length,0);
 assert.equal(bySource(render({...p,badgeId:'other'}),badge).length,0);
 for(const width of [320,480])assert.equal(count(render({...p,width}),'Animated.Image'),animated(set));
 for(const invalid of [{width:319},{width:481},{fontScale:1.06},{setId:'unknown'}]){
  const tree=render({...p,...invalid});assert.equal(tree.type,'Fragment');assert.equal(tree.props.children,'Fallback');
 }
}
function walk(dir){return fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]):[];}
for(const file of [...walk(src),...walk(path.join(mobile,'app'))]){
 if(!/\.[jt]sx?$/.test(file)||file===component||file===path.join(src,'components/profile/VerifiedCandidateShowcase.tsx'))continue;
 assert(!fs.readFileSync(file,'utf8').includes('NextPremiumShowcaseReview'),'isolated showcase cannot be imported by '+file);
}
const adapter=fs.readFileSync(path.join(src,'components/profile/VerifiedCandidateShowcase.tsx'),'utf8');
assert(adapter.includes('useCosmeticMotionPolicy(active&&supported,reduceMotion)')&&adapter.includes('useLoopProgress(NEXT_PREMIUM_STAGE.loopMs,running)')&&adapter.includes('alternatePetArt={alternatePetSource}')&&!adapter.includes('badgeId={fullSet?set.badge:undefined}')&&adapter.includes('portrait={portrait}')&&adapter.includes('badges={badges}'));
const source=fs.readFileSync(component,'utf8');
assert(!/Animated\.loop\(|setInterval\(|setTimeout\(|\.start\(/.test(source));
console.log('Both isolated showcase trees, 26 FX nodes plus shared card choreography, no Deluxe pet atlas, static badge, fallback and import isolation passed in mocked host.');

const standard=load(path.join(src,'core/next-premium-standard-border.ts'));
const safe=load(path.join(src,'core/profile-frame-layout.ts')).PROFILE_SCENE_SAFE_LAYOUT;
const {VerifiedCandidateShowcase,VerifiedCandidateBorderEffects}=load(path.join(src,'components/profile/VerifiedCandidateShowcase.tsx'));
let checks=0;
for(const set of sets){
 for(const [w,h] of [[44,32],[104,104],[260,168],[340,205],[480,270],[340,340]]){
  const tracks=standard.nextPremiumStandardBorderTracks(set.motion,w,h);
  assert.equal(tracks.length,6);
  const q=Math.min(1,w/safe.referenceWidth,h/safe.referenceHeight),side=safe.sideRail*q,rail=safe.horizontalRail*q;
  for(const [index,t] of tracks.entries()){
   assert.deepEqual(t.frames[0],t.frames.at(-1));
   for(let i=1;i<t.frames.length;i++)for(let j=0;j<=4;j++){
    const a=t.frames[i-1],b=t.frames[i],p=j/4,x=a.x+(b.x-a.x)*p,y=a.y+(b.y-a.y)*p,r=t.radius*(a.scale+(b.scale-a.scale)*p),eps=1e-8;
    assert(x-r>=-eps&&x+r<=w+eps&&y-r>=-eps&&y+r<=h+eps);
    assert(index===0?x+r<=side+eps:index===1?x-r>=w-side-eps:t.frames[0].y<h/2?y+r<=rail+eps:y-r>=h-rail-eps);
    checks++;
   }
  }
 }
 assert.deepEqual(standard.nextPremiumStandardBorderTracks(set.motion,43,32),[]);
 const props={collectionId:set.id,active:true,fullSet:true,combatPower:24850,portrait:'Portrait',identity:'Identity',badges:'Badge shelf',guild:'Guild',fallback:'Fallback'};
 mockWidth=340;mockFontScale=1;
 const tree=VerifiedCandidateShowcase(props);
 assert.equal(count(tree,'Animated.Image'),animated(set,{portrait:true}));
 assert.equal(bySource(tree,'_crest_64').length,0,'avoid duplicate static badge when a shelf is supplied');
 assert(JSON.stringify(tree).includes('Portrait')&&JSON.stringify(tree).includes('Badge shelf'));
 assert.equal(count(VerifiedCandidateShowcase({...props,active:false}),'Animated.Image'),0);
 assert.equal(count(VerifiedCandidateShowcase({...props,reduceMotion:true}),'Animated.Image'),0);
 mockWidth=319;assert(JSON.stringify(VerifiedCandidateShowcase(props)).includes('Fallback'));
 mockWidth=340;mockFontScale=1.1;assert(JSON.stringify(VerifiedCandidateShowcase(props)).includes('Fallback'));mockFontScale=1;
 mockSize={width:340,height:205};
 assert.equal(count(VerifiedCandidateBorderEffects({id:set.border,active:true}),'Animated.Image'),24,'twelve rail glints, each over one premium halo');
 assert.equal(count(VerifiedCandidateBorderEffects({id:set.border,active:true,reduceMotion:true}),'Animated.Image'),0);
 assert.equal(count(VerifiedCandidateBorderEffects({id:set.border,active:false}),'Animated.Image'),0);
}
assert(motionCalls.some(([active,reduced])=>active&&reduced)&&motionCalls.some(([active])=>!active));
console.log('PASS: verified native route mock, portrait/badge shelf, static fallback, twelve-glint standard rails with premium halos; '+checks+' interpolated perimeter samples');
