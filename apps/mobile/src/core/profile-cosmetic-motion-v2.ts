export type MotionTrack={points:readonly (readonly [number,number])[];phase:number;width:number;maxDp:number;opacity:number;rotation:number;cycles:number};
export type MotionProfile='gloamward'|'frostbound'|'amberglass'|'briarbound'|'celestial'|'draconic'|'abyssal'|'paradox'|'tideborne'|'clockwork'|'stormforged'|'crimson-oath'|'nightreaver'|'amethyst-sanctum'|'sunforged-crown';
export const MOTION_STEPS=Array.from({length:121},(_,i)=>i/120);
// Close the shared native clock exactly while preserving authored tempo variation.
 // The integer lap count prevents reset jumps; the smooth warp preserves relative speed.
export function periodicCosmeticPhase(clock:number,cycles:number,offset=0){
 const t=clock===1?0:clock;
 const laps=Math.max(1,Math.round(cycles));
 const phase=t*laps+(cycles-laps)*Math.sin(2*Math.PI*t)/(2*Math.PI)+offset;
 return ((phase%1)+1)%1;
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function sampleCosmeticTrack(t:MotionTrack,clock:number,width:number,height:number){
 return sampleTrackPhase(t,periodicCosmeticPhase(clock,t.cycles,t.phase/120),width,height);
}
/** Keep legacy easing for regular/premium tracks. Signature paths use continuous
 * cubic tangents instead of stopping at every authored waypoint. */
function sampleTrackPhase(t:MotionTrack,f:number,width:number,height:number,continuous=false){
 const n=t.points.length-1,p=f*n,i=Math.min(n-1,Math.floor(p)),u=p-i;
 const a=t.points[i],b=t.points[i+1],smooth=u*u*(3-2*u);
 const before=t.points[Math.max(0,i-1)],after=t.points[Math.min(n,i+2)];
 const axis=(k:0|1)=>{
  if(!continuous)return a[k]+(b[k]-a[k])*smooth;
  const u2=u*u,u3=u2*u;
  return .5*((2*a[k])+(-before[k]+b[k])*u+(2*before[k]-5*a[k]+4*b[k]-after[k])*u2+(-before[k]+3*a[k]-3*b[k]+after[k])*u3);
 };
 const spriteWidth=Math.min(t.maxDp,width*t.width,height*.35),spriteHeight=spriteWidth;
 const x=clamp(axis(0)*width,spriteWidth/2,width-spriteWidth/2);
 const y=clamp(axis(1)*height,spriteHeight/2,height-spriteHeight/2);
 return {x:x-spriteWidth/2,y:y-spriteHeight/2,width:spriteWidth,height:spriteHeight,opacity:t.opacity*Math.pow(Math.sin(Math.PI*f),1.5),rotation:t.rotation*f};
}
export function cosmeticGlowOpacity(profile:MotionProfile,clock:number,periodMs:number,phaseMs:number,peak:number,lantern=false){
 const f=periodicCosmeticPhase(clock,12000/periodMs,phaseMs/periodMs);
 if(lantern)return peak*(.35+.30*Math.sin(Math.PI*f)**2+.20*Math.sin(5*Math.PI*f)**2);
 const pulse=Math.sin(Math.PI*f)**2;
 switch(profile){case 'gloamward':return peak*(.06+.94*pulse**2.5);case 'frostbound':return peak*(.06+.94*pulse**3);case 'amberglass':return peak*(.06+.94*pulse**1.5);case 'briarbound':return peak*(.06+.94*pulse);case 'celestial':return peak*(.2+.8*pulse**3);case 'draconic':return peak*(.25+.75*pulse**2);case 'abyssal':return peak*(.18+.82*pulse);case 'paradox':return peak*(.15+.85*Math.abs(Math.sin(3*Math.PI*f)));case 'tideborne':return peak*(.06+.94*Math.sin(Math.PI*f)**3);case 'clockwork':return peak*(.06+.94*pulse**1.8);case 'stormforged':return peak*(.06+.94*pulse**2);case 'crimson-oath':return peak*(.06+.94*pulse**1.7);case 'nightreaver':return peak*(.06+.94*pulse**2.4);case 'amethyst-sanctum':return peak*(.06+.94*pulse**1.9);case 'sunforged-crown':return peak*(.06+.94*pulse**1.4);}
}

/** Scroll-content coordinates. Treat missing measurements and zero-sized cards as inactive. */
export function cosmeticViewportVisible(sceneTop:number,sceneHeight:number,scrollTop:number,viewportHeight:number){
 return [sceneTop,sceneHeight,scrollTop,viewportHeight].every(Number.isFinite)&&sceneHeight>0&&viewportHeight>0&&sceneTop+sceneHeight>scrollTop&&sceneTop<scrollTop+viewportHeight;
}

/** Standard-tier presentation only. Authored registries and premium motion remain unchanged. */
type StandardProfile=Exclude<MotionProfile,'celestial'|'draconic'|'abyssal'|'paradox'>;
type Signature={paths:readonly [MotionTrack['points'],MotionTrack['points']];sources:readonly [number,number];turns:readonly [number,number];pulse:number;growth:number};
const STANDARD_SIGNATURES:Record<StandardProfile,Signature>={
 gloamward:{paths:[[[.08,.72],[.15,.42],[.25,.25],[.38,.19]],[[.93,.78],[.83,.56],[.91,.37],[.76,.18]]],sources:[0,4],turns:[140,-90],pulse:2,growth:.26},
 frostbound:{paths:[[[.08,-.06],[.16,.22],[.08,.53],[.19,.94]],[[.94,.04],[.84,.32],[.92,.59],[.83,.99]]],sources:[0,2],turns:[240,-220],pulse:1,growth:.18},
 amberglass:{paths:[[[.09,.98],[.16,.75],[.12,.47],[.27,.20]],[[.91,.96],[.83,.74],[.92,.46],[.78,.19]]],sources:[0,3],turns:[-95,85],pulse:2,growth:.32},
 briarbound:{paths:[[[.06,.12],[.18,.38],[.09,.63],[.25,.89]],[[.94,.83],[.85,.64],[.91,.37],[.78,.15]]],sources:[0,4],turns:[270,0],pulse:1,growth:.22},
 tideborne:{paths:[[[.06,.95],[.12,.68],[.07,.42],[.19,.13]],[[.93,.92],[.82,.81],[.91,.67],[.76,.60]]],sources:[0,3],turns:[0,20],pulse:1,growth:.30},
 clockwork:{paths:[[[.08,.72],[.08,.38],[.22,.38],[.22,.14]],[[.92,.78],[.79,.78],[.79,.42],[.92,.22]]],sources:[0,1],turns:[360,-45],pulse:2,growth:.16},
 stormforged:{paths:[[[.06,.82],[.18,.61],[.10,.42],[.26,.15]],[[.94,.16],[.83,.34],[.92,.49],[.77,.76]]],sources:[0,2],turns:[30,-65],pulse:3,growth:.23},
 nightreaver:{paths:[[[.07,.75],[.11,.48],[.20,.31],[.30,.16]],[[.93,.18],[.85,.35],[.90,.57],[.76,.81]]],sources:[0,1],turns:[-110,95],pulse:2,growth:.24},
 'amethyst-sanctum':{paths:[[[.09,.82],[.18,.62],[.12,.39],[.25,.17]],[[.91,.73],[.82,.54],[.90,.32],[.77,.12]]],sources:[0,2],turns:[155,-145],pulse:3,growth:.21},
 'sunforged-crown':{paths:[[[.06,.96],[.13,.77],[.18,.49],[.29,.21]],[[.94,.97],[.87,.70],[.91,.44],[.77,.14]]],sources:[0,3],turns:[70,-65],pulse:1,growth:.30},
 'crimson-oath':{paths:[[[.07,.06],[.18,.29],[.09,.56],[.23,.90]],[[.94,.87],[.84,.66],[.92,.41],[.78,.16]]],sources:[0,3],turns:[-180,90],pulse:1,growth:.25},
};
export function isStandardCosmeticMotion(profile:MotionProfile):profile is StandardProfile{
 return Object.prototype.hasOwnProperty.call(STANDARD_SIGNATURES,profile);
}
/** Two quieter edge sprites reuse the collection's own particle assets/kinds, not a second clock. */
export function standardCosmeticTracks<T extends MotionTrack>(profile:MotionProfile,tracks:readonly T[]):readonly T[]{
 if(!isStandardCosmeticMotion(profile)||tracks.length!==5)return tracks;
 const signature=STANDARD_SIGNATURES[profile];
 return [...tracks,...signature.paths.map((points,i)=>({...tracks[signature.sources[i]],points,phase:i===0?36:89,width:i===0?.034:.029,maxDp:i===0?16:14,opacity:i===0?.56:.49,rotation:signature.turns[i],cycles:i===0?1.15:.9}))];
}
/** Enlarged sprite footprint, animated scale and a theme-specific smooth secondary pulse.
 * Scale never exceeds the reserved footprint. Reduced motion uses a fixed sample. */
export function samplePresentedCosmeticTrack(profile:MotionProfile,t:MotionTrack,clock:number,width:number,height:number,index=-1,phaseOverride?:number){
 if(!isStandardCosmeticMotion(profile))return {...sampleCosmeticTrack(t,clock,width,height),scale:1};
 const sig=STANDARD_SIGNATURES[profile],signature=index===5||index===6,trail=index===4;
 const paired=signature||trail;
 const f=phaseOverride??(paired?standardSignaturePhase(profile,clock,index):periodicCosmeticPhase(clock,t.cycles,t.phase/120));
 // Compact cards need a readable silhouette; reserve the space before clamping the path.
 const signatureSize=Math.min(22,Math.min(width,height)*.18,Math.max(9,width*.052));
 const diameter=trail?signatureSize*.60:signatureSize;
 const snow=profile==='frostbound'&&index>=0;
 // Perspective through a fixed seven-sprite budget: far dust, middle crystals,
 // and occasional foreground flakes. Slow rotation and continuous wind drift.
 const far=snow&&(index===1||index===3||index===4);
 const ambient=index>=0&&!snow;
 const small=ambient&&(profile==='briarbound'?index>=3&&index<=4:index===3||index===4);
 const factor=snow?(far?.64:.86):ambient?(small?.78:profile==='tideborne'?.94:1.04):1.22;
 // Every theme has its own restrained rotation, instead of identical spinning.
 const spin=snow?.28:ambient?({gloamward:.36,amberglass:.24,briarbound:.60,tideborne:.22,clockwork:.70,stormforged:.32,'crimson-oath':.56,nightreaver:.32,'amethyst-sanctum':.52,'sunforged-crown':.24,frostbound:.28}[profile]):1;
 const track={...t,points:trail?sig.paths[0]:t.points,rotation:(trail?sig.turns[0]:t.rotation)*spin,width:paired&&width>0?diameter/width:t.width*factor,maxDp:paired?diameter:Math.min(22,t.maxDp*factor)};
 const p=sampleTrackPhase(track,f,width,height,paired||snow||ambient);
 const envelope=Math.sin(Math.PI*f);
 const accent=Math.sin(sig.pulse*Math.PI*f)**2;
 const moment=paired?standardSignatureMoment(profile,f):0;
 // A rare local crest gives each edge accent a moment to breathe, rather
 // than permanently competing with the profile. It is phase-local and smooth.
 const flourish=signature?standardSignatureMoment(profile,f):0;
 const clearance=width>0?clamp((width-90)/120,0,1):0;
 const centerDistance=Math.abs((p.x+p.width/2)/Math.max(width,1)-.5);
 const readability=1-.18*clearance*clamp((.24-centerDistance)/.24,0,1);
 if(snow){
  const ceiling=index===4?.26:far?.36:index===5?.73:index===6?.54:.64;
  // Subtle crystalline glints, not a repeated full-size pulse. Fixed-size flakes
  // retain their silhouette; brightness and depth are independent of spin.
  return {...p,opacity:Math.min(ceiling,t.opacity)*envelope**1.25*(.80+.14*accent+.06*flourish)*readability,scale:.88+.08*envelope};
 }
 if(ambient){
  const ceiling=trail?.33:small?.43:signature?(index===5?.78:.60):.72;
  // Soft water glints, measured mechanical pulses and brief electrical accents.
  // Never strobe, and do not animate React state per frame.
  const flicker=profile==='amberglass'?.82+.18*Math.sin(3*Math.PI*f)**2:profile==='gloamward'?.90+.10*accent:profile==='stormforged'?.76+.24*accent:profile==='clockwork'?.88+.12*accent:.96+.04*accent;
  const swell=profile==='tideborne'?.88+.08*envelope:profile==='clockwork'?.91+.05*accent:.84+.10*envelope+.06*moment;
  return {...p,opacity:Math.min(ceiling,t.opacity+.09)*envelope**1.15*flicker*(signature?.80+.20*flourish:1)*readability,scale:clamp(swell,.84,1)};
 }
 // The trailing sprite uses its existing source artwork, stays quieter than the lead,
 // and fades in/out on the same local lifetime instead of generating extra nodes.
 if(trail)return {...p,opacity:Math.min(.44,(.18+.26*moment)*envelope**1.4),scale:clamp(.70+.25*envelope+.05*moment,.68,1)};
 const strength=signature&&index===6?.82:1;
 return {...p,opacity:Math.min(.88,t.opacity*1.16*envelope**1.05*(.78+.22*accent)+.22*strength*moment*envelope),scale:clamp(1-sig.growth+sig.growth*(.65*envelope+.35*accent)+.18*strength*moment,.68,1)};
}

/** A slow, set-specific ornament sweep layered over the existing local glow.
 * No extra glow nodes, no full-frame flashes, scale is contained in the original clipping box. */
const BORDER_SIGNATURE:Record<StandardProfile,readonly [number,number,number,number]>={
 gloamward:[1,1,2,.24],frostbound:[1,-1,1,.26],amberglass:[2,1,1,.23],briarbound:[1,-1,2,.22],
 tideborne:[2,-1,1,.25],clockwork:[2,1,2,.26],stormforged:[1,1,3,.28],'crimson-oath':[1,-1,3,.23],nightreaver:[1,-1,2,.24],'amethyst-sanctum':[2,1,3,.22],'sunforged-crown':[1,1,1,.25],
};
export function samplePresentedCosmeticGlow(profile:MotionProfile,clock:number,periodMs:number,phaseMs:number,peak:number,x:number,y:number,lantern=false){
 const base=cosmeticGlowOpacity(profile,clock,periodMs,phaseMs,peak,lantern);
 if(!isStandardCosmeticMotion(profile))return {opacity:base,scale:1};
 const [laps,direction,beats,mix]=BORDER_SIGNATURE[profile];
 const angle=(Math.atan2(y-.5,x-.5)/(2*Math.PI)+1)%1;
 const f=periodicCosmeticPhase(clock,laps,angle*direction);
 const crest=Math.sin(Math.PI*f)**4*(.72+.28*Math.sin(beats*Math.PI*f)**2);
 // Keep each edge ornament legible at rest, then illuminate it in a
 // narrow traveling crest. Never brighten the entire frame simultaneously.
 const rest=base*.84;
 return {opacity:clamp(rest+(peak-rest)*mix*crest,0,peak),scale:clamp(.82+.13*crest+.05*base/Math.max(peak,.001),.82,1)};
}
// Slow, theme-specific ambient artwork timing on the existing native clock.
const AMBIENT_CADENCE:Record<StandardProfile,readonly [number,number]>={
 gloamward:[1,3],frostbound:[0,2],amberglass:[2,5],briarbound:[3,3],
 tideborne:[4,2],clockwork:[0,4],stormforged:[5,5],'crimson-oath':[2,3],nightreaver:[1,3],'amethyst-sanctum':[3,4],'sunforged-crown':[4,2],
};
export function ambientFrameTimeline(profile:MotionProfile,track?:MotionTrack){
 if(!isStandardCosmeticMotion(profile))return {inputRange:[0,1],frames:[0,0]};
 const [offset,cycles]=AMBIENT_CADENCE[profile];
 if(!track)return signatureFrameTimeline(offset,cycles);
 // Phase-lock artwork to the actual particle lifetime. The existing native
 // transform clock still owns both paths, including invisible wrap anchors.
 const order=[0,1,2,3,2,1];
 const frame=(clock:number)=>order[(Math.floor(periodicCosmeticPhase(clock,track.cycles,track.phase/120)*cycles*6)+offset)%6];
 const inputRange=[0],frames=[frame(0)];let previous=frames[0];
 for(let i=1;i<=480;i++){
  const t=i/480,next=frame(t);if(next===previous)continue;
  let lo=(i-1)/480,hi=t;
  for(let j=0;j<16;j++){const mid=(lo+hi)/2;if(frame(mid)===previous)lo=mid;else hi=mid;}
  const last=inputRange[inputRange.length-1];
  if(hi-.00004>last){inputRange.push(hi-.00004);frames.push(previous);}
  if(hi>last){inputRange.push(hi);frames.push(next);}
  previous=next;
 }
 if(inputRange[inputRange.length-1]<1){inputRange.push(1);frames.push(frames[0]);}
 return {inputRange,frames};
}
/** Native interpolation uses held frame positions with a sub-millisecond transition.
 * Eight complete ping-pong cycles per clock; exact endpoint avoids a reset jump. */
export function signatureFrameTimeline(offset=0,cycles=8){
 const order=[0,1,2,3,2,1],count=6*Math.max(1,Math.min(8,Math.round(cycles)));
 const frame=(i:number)=>order[((i+offset)%order.length+order.length)%order.length];
 const inputRange=[0],frames=[frame(0)];
 for(let i=1;i<=count;i++){const t=i/count;inputRange.push(t-.00004,t);frames.push(frame(i-1),frame(i));}
 return {inputRange,frames};
}

/** Distinct finite signature accents, independent of the frame-swap clock.
 * Phase is the local particle lifetime; endpoints return to rest. */
const MOMENT_WINDOWS:Record<StandardProfile,readonly [number,number,number]>={
 gloamward:[.45,.29,1],frostbound:[.36,.25,1],amberglass:[.53,.32,2],briarbound:[.62,.34,1],
 tideborne:[.48,.36,1],clockwork:[.42,.32,2],stormforged:[.55,.29,2],'crimson-oath':[.58,.27,2],nightreaver:[.43,.30,1],'amethyst-sanctum':[.52,.24,2],'sunforged-crown':[.60,.32,1],
};
export function standardSignatureMoment(profile:MotionProfile,phase:number){
 if(!isStandardCosmeticMotion(profile))return 0;
 const [center,radius,beats]=MOMENT_WINDOWS[profile];
 const u=(phase-center)/radius;
 if(Math.abs(u)>=1)return 0;
 const envelope=Math.cos(Math.PI*u/2)**2;
 return envelope*(beats===1?1:.72+.28*Math.cos(Math.PI*u*2)**2);
}
/** Only two authored border ornaments receive changing artwork. Other glows
 * keep their existing art. On small footprints the static highlight reads better. */
export function standardOrnamentFrame(profile:MotionProfile,index:number,diameter:number){
 return isStandardCosmeticMotion(profile)&&(index===0||index===4)&&diameter>=6;
}

/** A single scene clock drives a lead, a quieter echo on the opposite edge,
 * and a smaller trail following the lead path. Delays are normalized lifetime
 * fractions; the original assets/track identities and seven-node budget stay intact. */
const SIGNATURE_DELAYS:Record<StandardProfile,readonly [number,number]>={
 gloamward:[.10,.055],frostbound:[.14,.085],amberglass:[.075,.045],briarbound:[.16,.09],
 tideborne:[.13,.07],clockwork:[.09,.05],stormforged:[.06,.035],'crimson-oath':[.12,.065],nightreaver:[.11,.065],'amethyst-sanctum':[.15,.08],'sunforged-crown':[.085,.045],
};
export function standardSignaturePhase(profile:MotionProfile,clock:number,index:number){
 if(!isStandardCosmeticMotion(profile))return periodicCosmeticPhase(clock,1);
 const [echo,trail]=SIGNATURE_DELAYS[profile];
 return periodicCosmeticPhase(clock,1.15,.30-(index===6?echo:index===4?trail:0));
}

/** Frame swaps follow the same local phase as the lead/echo trajectories.
 * More artwork changes during the signature moment, fewer during quiet travel.
 * Build held keyframes once per interpolation graph, not on animation ticks. */
export function standardSignatureFrame(profile:MotionProfile,clock:number,index:number){
 if(!isStandardCosmeticMotion(profile))return 0;
 const f=standardSignaturePhase(profile,clock,index),center=MOMENT_WINDOWS[profile][0];
 const warped=f+.45*Math.sin(2*Math.PI*(f-center))/(2*Math.PI);
 const slot=Math.floor(36*warped);
 const order=[0,1,2,3,2,1];
 return order[((slot%6)+6)%6];
}
const sceneFrameCache=new Map<string,{inputRange:number[];frames:number[]}>();
export function signatureSceneFrameTimeline(profile:MotionProfile,index:number){
 const key=profile+':'+index;
 const cacheable=isStandardCosmeticMotion(profile)&&(index===5||index===6);
 const cached=cacheable?sceneFrameCache.get(key):undefined;
 if(cached)return cached;
 const inputRange=[0],frames=[standardSignatureFrame(profile,0,index)];
 let previous=frames[0];
 for(let i=1;i<=480;i++){
  const t=i/480,next=standardSignatureFrame(profile,t,index);
  if(next===previous)continue;
  // At most one transition per interval at the bounded phase speed.
  let lo=(i-1)/480,hi=t;
  for(let j=0;j<14;j++){const mid=(lo+hi)/2;if(standardSignatureFrame(profile,mid,index)===previous)lo=mid;else hi=mid;}
  const last=inputRange[inputRange.length-1];
  if(hi-.00004>last){inputRange.push(hi-.00004);frames.push(previous);}
  if(hi>last){inputRange.push(hi);frames.push(next);}
  previous=next;
 }
 if(inputRange[inputRange.length-1]<1){inputRange.push(1);frames.push(frames[0]);}
 const result={inputRange,frames};
 if(cacheable)sceneFrameCache.set(key,result);
 return result;
}

/** A moving sprite can wrap from the end of its path to the start between
 * ordinary samples. Make the native interpolation cross that reset at zero
 * opacity rather than visibly flying across the card in a single frame. */
export function standardTrackWrapTimes(profile:MotionProfile,t:MotionTrack,index:number){
 if(!isStandardCosmeticMotion(profile))return [];
 const phase=(clock:number)=>index>=4&&index<=6?standardSignaturePhase(profile,clock,index):periodicCosmeticPhase(clock,t.cycles,t.phase/120);
 const wraps:number[]=[];
 for(let i=1;i<MOTION_STEPS.length;i++){
  const a=MOTION_STEPS[i-1],b=MOTION_STEPS[i];
  if(phase(b)>=phase(a))continue;
  let lo=a,hi=b;
  for(let j=0;j<20;j++){const mid=(lo+hi)/2;if(phase(mid)>=phase(a))lo=mid;else hi=mid;}
  wraps.push(hi);
 }
 return wraps;
}
type PresentedSample=ReturnType<typeof samplePresentedCosmeticTrack>;
/** Preserve the usual native sampling grid, adding only two invisible reset
 * anchors per lifetime. Premium receives precisely the original grid. */
export function standardTrackInterpolation(profile:MotionProfile,t:MotionTrack,width:number,height:number,index:number,sample:(clock:number)=>PresentedSample){
 const entries=MOTION_STEPS.map(clock=>({clock,sample:sample(clock)}));
 for(const end of standardTrackWrapTimes(profile,t,index)){
  const start=Math.max(0,end-.00004);
  const old=samplePresentedCosmeticTrack(profile,t,start,width,height,index,1);
  const next=samplePresentedCosmeticTrack(profile,t,end,width,height,index,0);
  // If a wrap lands on a grid key, replace the grid value, not its timestamp.
  for(let i=entries.length-1;i>=0;i--)if(entries[i].clock>=start&&entries[i].clock<=end)entries.splice(i,1);
  entries.push({clock:start,sample:{...old,opacity:0}},{clock:end,sample:{...next,opacity:0}});
 }
 entries.sort((a,b)=>a.clock-b.clock);
 return {inputRange:entries.map(e=>e.clock),samples:entries.map(e=>e.sample)};
}
