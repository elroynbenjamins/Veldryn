/** Scene choreography shared by the four retained Luxe showcases.
 * Every set gets the same premium vocabulary on the one existing 24s clock:
 *  - living artwork: landmark lights that breathe or flicker where the painting has them;
 *  - weather: a themed fall across the whole scene (petals, rain, embers, time motes);
 *  - atmosphere: slow mist and light shafts that give the painting depth;
 *  - signature: each set's own event (sunshine and a petal shower, current racing the
 *    card, an inferno rising, time collapsing onto the card), with a halo, a sheen and a
 *    finale at the peak (a shockwave off the card and a burst of the set's own particles);
 *  - living frame: every jewel on the frame breathes and glints, light runs the rails,
 *    the whole frame blooms in the set's colour and its crest flares at the peak.
 * Pure samples only. No timers, no native imports, no ownership input. Scene tracks are
 * drawn behind the card; card tracks are tiny glints on its edges; frame tracks stay on
 * the frame band. Nothing here can cover the name, title, badges or guild. */
import {luxeLightingEnvelope,type LuxeLightingTheme} from './luxe-signature-lighting';
import {luxeCardPortrait} from './luxe-showcase-identity-layout';

export type LuxeAccentTheme=LuxeLightingTheme;
/** glow/particle are the set's own art; the rest are shared tintable light shapes. */
export type LuxeAccentTexture='glow'|'particle'|'sparkle'|'sheen'|'streak'|'outline'|'ray'|'ring'|'flare'|'frame';
/** scene: behind pet and card. plate: clipped to the inside of the card plate.
 * card: over the card (edge glints, and soft light shafts that stay translucent). frame: over the frame artwork. */
export type LuxeAccentLayer='scene'|'plate'|'card'|'frame';
export type LuxeAccentFrame={x:number;y:number;opacity:number;scaleX:number;scaleY:number;rotate:number};
export type LuxeAccentTrack={key:string;layer:LuxeAccentLayer;texture:LuxeAccentTexture;tint?:string;width:number;height:number;phase:number[];frames:LuxeAccentFrame[]};
type Rect={x:number;y:number;w:number;h:number};

const TAU=2*Math.PI;
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const frac=(v:number)=>((v%1)+1)%1;
const smooth=(t:number)=>{const c=clamp(t);return c*c*(3-2*c);};
const wave=(t:number)=>.5-.5*Math.cos(TAU*t);
const rnd=(i:number,salt:number)=>frac(Math.sin(i*127.1+salt*311.7)*43758.5453);
function bell(t:number,start:number,peak:number,end:number){
 if(t<=start||t>=end)return 0;
 return smooth(t<peak?(t-start)/(peak-start):(end-t)/(end-peak));
}
const UNIFORM=Array.from({length:97},(_,i)=>i/96);
const frame=(x:number,y:number,opacity:number,scaleX=1,scaleY=scaleX,rotate=0):LuxeAccentFrame=>({x,y,opacity:clamp(opacity),scaleX,scaleY,rotate});
type Base=Pick<LuxeAccentTrack,'key'|'layer'|'texture'|'tint'|'width'|'height'>;
function track(base:Base,phase:number[],fn:(t:number,index:number)=>LuxeAccentFrame):LuxeAccentTrack{
 const frames=phase.map(fn);
 frames[frames.length-1]={...frames[0]};
 return {...base,phase,frames};
}

/** Per-theme signature window: when the procession circles the card. */
export const LUXE_SIGNATURE_WINDOW:Record<LuxeAccentTheme,readonly [number,number,number]>={
 draconic:[.40,.62,.86],
 paradox:[.42,.66,.90],
 sakura:[.36,.52,.74],
 stormforged:[.40,.49,.64],
};
/** Loop position just before the signature begins; used by review tooling to jump to it. */
export function luxeSignatureStart(theme:LuxeAccentTheme){return LUXE_SIGNATURE_WINDOW[theme][0]-.02;}

// ------------------------------------------------------------------ living artwork
type Light={key:string;x:number;y:number;w:number;h:number;tint:string;base:number;amp:number;cycles:number;offset?:number;boost?:number;flicker?:number;swell?:number;texture?:LuxeAccentTexture;rotate?:number;spin?:number};
function light(theme:LuxeAccentTheme,l:Light):LuxeAccentTrack{
 const o=l.offset??0;
 return track({key:l.key,layer:'scene',texture:l.texture??'glow',tint:l.tint,width:l.w,height:l.h},UNIFORM,t=>{
  const shape=l.flicker?clamp(.5+.5*(.62*Math.sin(TAU*(l.cycles*t+o))+.38*Math.sin(TAU*(l.flicker*t+1.7*o)))):wave(l.cycles*t+o);
  const energy=luxeLightingEnvelope(theme,t);
  const scale=1+(l.swell??.08)*(.5*shape+energy);
  return frame(l.x,l.y,l.base+l.amp*shape+(l.boost??0)*energy,scale,scale,(l.rotate??0)+(l.spin??0)*360*t);
 });
}
/** Brief star glints: bright for a few samples, dark the rest of the cycle. */
function twinkle(key:string,x:number,y:number,size:number,tint:string,cycles:number,offset:number,alpha=.9,layer:LuxeAccentLayer='scene'):LuxeAccentTrack{
 return track({key,layer,texture:'sparkle',tint,width:size,height:size},UNIFORM,t=>{
  const s=Math.max(0,Math.sin(TAU*(cycles*t+offset)))**6;
  return frame(x,y,alpha*s,.55+.45*s,.55+.45*s,40*s);
 });
}

// ------------------------------------------------------------------ weather
type Fall={key:string;layer?:LuxeAccentLayer;count:number;texture:LuxeAccentTexture;tint?:string;size:readonly [number,number];aspect?:number;cycles:readonly number[];samples?:number;
 startX:readonly [number,number];fromY:number;toY:number;wind:number;sway:number;spin:number;alpha:readonly [number,number];tumble?:boolean;tilt?:number;
 /** Loop-position gain, for a fall that only happens during the signature. */
 gate?:(t:number)=>number};
/** Each sprite lives for all but the last sample of its cycle and resets while fully
 * transparent, so linear interpolation can never draw a visible return leg. */
function fall(f:Fall):LuxeAccentTrack[]{
 return Array.from({length:f.count},(_,i)=>{
  const cycles=f.cycles[i%f.cycles.length],per=f.samples??Math.round(96/cycles),n=cycles*per;
  const shift=Math.floor(rnd(i,1)*per),size=f.size[0]+(f.size[1]-f.size[0])*rnd(i,2);
  const alpha=f.alpha[0]+(f.alpha[1]-f.alpha[0])*rnd(i,3),swing=.7+.9*rnd(i,4),turn=rnd(i,5),flips=1.5+2*rnd(i,6);
  const phase=Array.from({length:n+1},(_,j)=>j/n);
  return track({key:f.key+':'+i,layer:f.layer??'scene',texture:f.texture,tint:f.tint,width:size,height:size*(f.aspect??1)},phase,(t,j)=>{
   const step=(j+shift)%n,life=Math.floor(step/per),u=(step%per)/(per-1);
   const x0=f.startX[0]+(f.startX[1]-f.startX[0])*rnd(i*17+life,7);
   const edge=smooth(u/.14)*smooth((1-u)/.2);
   return frame(x0+f.wind*u+f.sway*Math.sin(TAU*(u*swing+turn)),f.fromY+(f.toY-f.fromY)*u,alpha*edge*(f.gate?f.gate(t):1),
    f.tumble?Math.cos(TAU*(u*flips+turn)):1,1,(f.tilt??0)+f.spin*(turn-.5+u)*(i%2?1:-1));
  });
 });
}

/** 0..1 through a set's signature window; used to gate signature-only weather. */
const during=(theme:LuxeAccentTheme)=>(t:number)=>{const [a,b,c]=LUXE_SIGNATURE_WINDOW[theme];return bell(t,a,b,c);};

// ------------------------------------------------------------------ signature procession
/** Clockwise point on a rectangle's perimeter, starting at its top-left corner. */
export function luxePerimeterPoint(r:Rect,inflate:number,u:number):{x:number;y:number;angle:number}{
 const x=r.x-inflate,y=r.y-inflate,w=r.w+2*inflate,h=r.h+2*inflate,total=2*(w+h);
 let d=frac(u)*total;
 if(d<w)return {x:x+d,y,angle:0};
 d-=w;if(d<h)return {x:x+w,y:y+d,angle:90};
 d-=h;if(d<w)return {x:x+w-d,y:y+h,angle:180};
 return {x,y:y+h-(d-w),angle:270};
}
type Procession={key:string;count:number;texture:LuxeAccentTexture;tint?:string;size:number;laps:number;inflate:number;alpha:number;spin?:number;rewind?:boolean;reverse?:boolean;spread?:number};
function procession(theme:LuxeAccentTheme,plate:Rect,p:Procession):LuxeAccentTrack[]{
 const [start,peak,end]=LUXE_SIGNATURE_WINDOW[theme];
 // Dense samples: a perimeter path has corners, and coarse samples would cut them.
 const phase=Array.from({length:193},(_,i)=>i/192);
 return Array.from({length:p.count},(_,i)=>track({key:p.key+':'+i,layer:'scene',texture:p.texture,tint:p.tint,width:p.size,height:p.size},phase,t=>{
  const s=smooth((t-start)/(end-start));
  const travel=p.rewind?Math.sin(Math.PI*s):s;
  const u=i*(p.spread??1)/p.count+(p.reverse?-1:1)*p.laps*travel;
  const at=luxePerimeterPoint(plate,p.inflate,u);
  const energy=bell(t,start,peak,end);
  return frame(at.x,at.y,p.alpha*Math.min(1,energy*1.6),.7+.3*energy,.7+.3*energy,at.angle+(p.spin??0)*s);
 }));
}
/** Soft light behind the whole card. It lifts the plate off the artwork at rest and
 * swells with the signature; it never draws over the card. */
function halo(theme:LuxeAccentTheme,plate:Rect,tint:string,rest:number,peak:number):LuxeAccentTrack{
 return track({key:'card-halo',layer:'scene',texture:'glow',tint,width:plate.w+64,height:plate.h+60},UNIFORM,t=>{
  const energy=luxeLightingEnvelope(theme,t);
  return frame(plate.x+plate.w/2,plate.y+plate.h/2,rest+(peak-rest)*energy,1+.05*energy,1+.08*energy,0);
 });
}
/** A narrow band of light crosses the plate on opening and again at the signature. */
function sheen(theme:LuxeAccentTheme,plate:Rect,tint:string,alpha:number):LuxeAccentTrack{
 const peak=LUXE_SIGNATURE_WINDOW[theme][1];
 const sweeps:readonly [number,number,number][]=[[.02,.10,.75],[peak-.03,peak+.07,1]];
 return track({key:'card-sheen',layer:'plate',texture:'sheen',tint,width:54,height:plate.h*1.9},UNIFORM,t=>{
  let x=plate.x-40,opacity=0;
  for(const [a,b,gain] of sweeps)if(t>=a&&t<=b){const s=(t-a)/(b-a);x=plate.x-40+(plate.w+80)*smooth(s);opacity=alpha*gain*Math.sin(Math.PI*s);}
  return frame(x,plate.y+plate.h/2,opacity,1,1,18);
 });
}

// ------------------------------------------------------------------ atmosphere
/** Slow mist: a wide soft band crosses the scene and resets while transparent. */
function mist(key:string,tint:string,y:number,alpha:number,dir:1|-1,cycles=1):LuxeAccentTrack[]{
 return fall({key,count:1,texture:'glow',tint,size:[170,170],aspect:.26,cycles:[cycles],startX:dir>0?[-40,20]:[320,380],fromY:y,toY:y-4,wind:dir*330,sway:0,spin:0,alpha:[alpha,alpha]});
}
/** Light shafts fanning from a landmark. They sway a few degrees and swell with the signature. */
function rays(theme:LuxeAccentTheme,key:string,x:number,y:number,angles:readonly number[],length:number,width:number,tint:string,alpha:number,boost=.3,layer:LuxeAccentLayer='scene'):LuxeAccentTrack[]{
 return angles.map((angle,i)=>track({key:key+':'+i,layer,texture:'ray',tint,width,height:length},UNIFORM,t=>{
  const a=angle+3.5*Math.sin(TAU*(t+i*.31)),r=a*Math.PI/180,energy=luxeLightingEnvelope(theme,t);
  return frame(x-Math.sin(r)*length/2,y+Math.cos(r)*length/2,alpha*(.45+.55*wave(2*t+i*.37))+boost*energy,1,1,a);
 }));
}

// ------------------------------------------------------------------ signature finale
/** At the peak the card throws a shockwave and a burst of the set's own particles. */
function finale(theme:LuxeAccentTheme,plate:Rect,tint:string,texture:LuxeAccentTexture,particleTint:string|undefined,size:number):LuxeAccentTrack[]{
 const peak=LUXE_SIGNATURE_WINDOW[theme][1],cx=plate.x+plate.w/2,cy=plate.y+plate.h/2;
 const wave1=(delay:number,key:string)=>track({key,layer:'scene',texture:'outline',tint,width:plate.w,height:plate.h},UNIFORM,t=>{
  const s=clamp((t-peak-delay)/.1),live=s>0&&s<1?1:0,out=1-(1-s)*(1-s);
  // Equal growth in stage units on both axes, so the wave stays parallel to the card.
  return frame(cx,cy,live*.9*(1-s),1+out*44/plate.w,1+out*44/plate.h,0);
 });
 const count=8;
 const burst=Array.from({length:count},(_,i)=>track({key:'burst:'+i,layer:'scene',texture,tint:particleTint,width:size,height:size},UNIFORM,t=>{
  const s=clamp((t-peak+.005)/.13),live=s>0&&s<1?1:0,out=1-(1-s)*(1-s)*(1-s);
  const at=luxePerimeterPoint(plate,5+(30+16*rnd(i,31))*out,(i+.5)/count+.04*(rnd(i,32)-.5));
  return frame(at.x,at.y,live*Math.sin(Math.PI*Math.sqrt(s)),.6+.6*out,.6+.6*out,at.angle+(i%2?-1:1)*200*out);
 }));
 return [wave1(0,'shockwave:0'),wave1(.035,'shockwave:1'),...burst];
}
/** An ordinary pet joins the signature: light gathers under it and glints rise beside it. */
function petAura(theme:LuxeAccentTheme,pet:Rect|undefined,tint:string):LuxeAccentTrack[]{
 if(!pet)return [];
 const [start,peak,end]=LUXE_SIGNATURE_WINDOW[theme],cx=pet.x+pet.w/2;
 return [
  track({key:'pet-aura',layer:'scene',texture:'glow',tint,width:pet.w*1.35,height:pet.h*1.25},UNIFORM,t=>{
   const e=luxeLightingEnvelope(theme,t);return frame(cx,pet.y+pet.h*.56,.1+.08*wave(3*t)+.4*e,1+.12*e,1+.12*e,0);}),
  ...[0,1,2].map(i=>track({key:'pet-glint:'+i,layer:'scene',texture:'sparkle',tint,width:8,height:8},UNIFORM,t=>{
   const e=bell(t,start,peak,end),u=frac(5*t+i/3),x=cx+(i-1)*pet.w*.42+3*Math.sin(TAU*u);
   return frame(x,pet.y+pet.h*(.9-.9*u),e*Math.sin(Math.PI*u),.5+.6*Math.sin(Math.PI*u),.5+.6*Math.sin(Math.PI*u),90*u);
  })),
 ];
}

// ------------------------------------------------------------------ card edges
/** Tiny glints over the card: two orbit the portrait, the corners and the power crest
 * catch the light in turn. They are confined to the card's edges, never its text. */
function cardGlints(theme:LuxeAccentTheme,plate:Rect,tint:string,round:boolean):LuxeAccentTrack[]{
 const phase=Array.from({length:193},(_,i)=>i/192);
 const portrait=luxeCardPortrait(plate),half=portrait.w/2,pcx=portrait.x+half,pcy=portrait.y+half;
 const orbit=[0,.5].map(o=>track({key:'portrait-orbit:'+o,layer:'card',texture:'sparkle',tint,width:7,height:7},phase,t=>{
  const u=2*t+o,energy=luxeLightingEnvelope(theme,t);
  const at=round?{x:pcx+(half+1.5)*Math.sin(TAU*u),y:pcy-(half+1.5)*Math.cos(TAU*u)}:luxePerimeterPoint(portrait,1.5,u);
  return frame(at.x,at.y,.5+.5*energy,.8+.35*energy,.8+.35*energy,360*u);
 }));
 const corners=[[plate.x,plate.y],[plate.x+plate.w,plate.y],[plate.x+plate.w,plate.y+plate.h],[plate.x,plate.y+plate.h]];
 const crest=[[plate.x+plate.w/2-64,plate.y-.5],[plate.x+plate.w/2+64,plate.y-.5]];
 return [...orbit,
  ...corners.map(([x,y],i)=>twinkle('card-corner:'+i,x,y,9,tint,3,i/4,.95,'card')),
  ...crest.map(([x,y],i)=>twinkle('card-crest:'+i,x,y,8,tint,4,.12+i/2,.9,'card')),
 ];
}

// ------------------------------------------------------------------ living frame
/** Rail centreline of every showcase frame, in stage units. */
const FRAME_RAIL:Rect={x:7,y:7,w:326,h:191};
type Gem={x:number;y:number;size:number;tint:string;glint?:boolean};
/** Every jewel breathes; the marked ones also catch a star glint in turn and all of
 * them sparkle together through the signature. */
function gems(theme:LuxeAccentTheme,list:readonly Gem[],glintTint:string):LuxeAccentTrack[]{
 const [start,peak,end]=LUXE_SIGNATURE_WINDOW[theme];
 return list.flatMap((g,i)=>{
  const o=i/list.length;
  const glow=track({key:'gem:'+i,layer:'frame',texture:'glow',tint:g.tint,width:g.size*2.2,height:g.size*2.2},UNIFORM,t=>{
   const e=luxeLightingEnvelope(theme,t);return frame(g.x,g.y,.16+.3*wave(3*t+o)+.46*e,1+.3*e,1+.3*e,0);});
  if(!g.glint)return [glow];
  return [glow,track({key:'gem-glint:'+i,layer:'frame',texture:'sparkle',tint:glintTint,width:g.size*1.35,height:g.size*1.35},UNIFORM,t=>{
   const idle=Math.max(0,Math.sin(TAU*(4*t+o)))**10,sig=bell(t,start,peak,end)*(.55+.45*wave(14*t+3*o)),v=Math.max(idle,sig);
   return frame(g.x,g.y,v,.45+.7*v,.45+.7*v,(i%2?-1:1)*40*v);
  })];
 });
}
type Comet={key:string;head:LuxeAccentTexture;headTint?:string;tint:string;size:number;laps:number;offset:number;reverse?:boolean;rewind?:boolean;alpha:number;flicker?:number};
/** Light running the frame rail: a bright head and a short fading tail. */
function comet(theme:LuxeAccentTheme,c:Comet):LuxeAccentTrack[]{
 const phase=Array.from({length:289},(_,i)=>i/288),dir=c.reverse?-1:1;
 return [0,1,2].map(k=>track({key:c.key+':'+k,layer:'frame',texture:k?'glow':c.head,tint:k?c.tint:c.headTint,width:c.size*(k?1.5-.3*k:1),height:c.size*(k?1.5-.3*k:1)},phase,t=>{
  // rewind: out along the rail, then the same path backwards; the tail swaps sides with it.
  const travel=c.rewind?c.laps*.5*(1-Math.cos(TAU*t)):c.laps*t,heading=c.rewind?Math.sign(Math.sin(TAU*t))||1:1;
  const at=luxePerimeterPoint(FRAME_RAIL,0,c.offset+dir*(travel-heading*k*.012));
  const energy=luxeLightingEnvelope(theme,t),beat=c.flicker?.6+.4*Math.sin(TAU*c.flicker*t+k):1;
  return frame(at.x,at.y,c.alpha*(.5+.5*energy)*beat*(k?.55-.18*k:1),1+.25*energy,1+.25*energy,k?0:at.angle+360*t*c.laps);
 }));
}
/** The crest's moment: a star opens, a lens streak crosses it and a ring rolls off. */
function crestFlare(theme:LuxeAccentTheme,key:string,x:number,y:number,tint:string,size:number,at=LUXE_SIGNATURE_WINDOW[theme][1]):LuxeAccentTrack[]{
 const open=(t:number)=>bell(t,at-.05,at,at+.1);
 return [
  track({key:key+':star',layer:'frame',texture:'sparkle',tint,width:size,height:size},UNIFORM,t=>{const b=open(t);return frame(x,y,b,.35+1.15*b,.35+1.15*b,90*b);}),
  track({key:key+':streak',layer:'frame',texture:'flare',tint,width:size*3.4,height:size*.55},UNIFORM,t=>{const b=open(t);return frame(x,y,.95*b,.25+.95*b,.6+.6*b,0);}),
  track({key:key+':ring',layer:'frame',texture:'ring',tint,width:size*.9,height:size*.9},UNIFORM,t=>{const s=clamp((t-at)/.09),live=s>0&&s<1?1:0;return frame(x,y,live*.85*(1-s),.4+1.9*s,.4+1.9*s,0);}),
 ];
}
/** The frame artwork itself, tinted and laid over the frame: the whole frame blooms. */
function frameBloom(theme:LuxeAccentTheme,tint:string,rest:number,peak:number,pulse?:(t:number)=>number):LuxeAccentTrack{
 return track({key:'frame-bloom',layer:'frame',texture:'frame',tint,width:340,height:205},UNIFORM,t=>frame(170,102.5,Math.min(.3,rest*wave(2*t)+peak*luxeLightingEnvelope(theme,t)+(pulse?pulse(t):0)),1,1,0));
}

// ------------------------------------------------------------------ themes
function sakura(plate:Rect,pet?:Rect):LuxeAccentTrack[]{
 const T='sakura' as const;
 return [
  light(T,{key:'moon',x:91,y:34,w:74,h:74,tint:'#FFD9EC',base:.14,amp:.14,cycles:2,boost:.42,swell:.14}),
  light(T,{key:'lantern-great',x:49,y:46,w:34,h:38,tint:'#FFC98A',base:.22,amp:.34,cycles:7,flicker:17,offset:.1,boost:.2}),
  light(T,{key:'lantern-low',x:31,y:70,w:24,h:26,tint:'#FFC98A',base:.18,amp:.32,cycles:9,flicker:19,offset:.43,boost:.2}),
  light(T,{key:'lantern-bridge-left',x:85,y:97,w:15,h:15,tint:'#FFD3A0',base:.2,amp:.4,cycles:11,flicker:23,offset:.7}),
  light(T,{key:'lantern-bridge-right',x:153,y:101,w:15,h:15,tint:'#FFD3A0',base:.2,amp:.4,cycles:13,flicker:21,offset:.27}),
  light(T,{key:'pagoda',x:152,y:43,w:30,h:18,tint:'#FFB98A',base:.1,amp:.22,cycles:5,flicker:13,offset:.6}),
  light(T,{key:'lotus-near',x:179,y:158,w:30,h:20,tint:'#FFE2F4',base:.1,amp:.3,cycles:3,offset:.2,boost:.3}),
  light(T,{key:'lotus-far',x:272,y:178,w:34,h:20,tint:'#FFE2F4',base:.1,amp:.3,cycles:3,offset:.7,boost:.3}),
  twinkle('water:0',110,176,9,'#FFEFF8',5,.05),
  twinkle('water:1',146,146,7,'#FFEFF8',7,.4),
  twinkle('water:2',214,168,8,'#FFEFF8',6,.75),
  twinkle('water:3',128,160,6,'#FFEFF8',8,.2),
  ...fall({key:'petal',count:20,texture:'particle',size:[7,13],cycles:[2,3,3,2,4,3],startX:[40,400],fromY:-10,toY:214,wind:-92,sway:13,spin:300,alpha:[.72,.98],tumble:true}),
  // Signature: the sun breaks through and the petals come down in a shower.
  light(T,{key:'sun',x:54,y:34,w:150,h:120,tint:'#FFE2A0',base:.08,amp:.08,cycles:2,boost:.48,swell:.2}),
  // Sunbeams cross in front of the card as soft light; they never get dense enough to hide text.
  ...rays(T,'sunshine',30,18,[-82,-69,-55,-42,-28],420,26,'#FFF3CC',.04,.28,'card'),
  ...fall({key:'shower',count:10,texture:'particle',size:[10,15],cycles:[6,8,6,8,12],startX:[60,420],fromY:-12,toY:216,wind:-110,sway:10,spin:360,alpha:[.9,1],tumble:true,gate:during(T)}),
  ...mist('mist:0','#FFD9EC',150,.2,1),
  ...mist('mist:1','#F6B8DA',176,.16,-1),
  ...finale(T,plate,'#FFD3E6','particle',undefined,12),
  ...petAura(T,pet,'#FFC4E0'),
  halo(T,plate,'#F7A8CE',.16,.5),
  sheen(T,plate,'#FFE6F2',.22),
  ...cardGlints(T,plate,'#FFE6F2',true),
  // Frame: blossoms and corner jewels breathe, petals shed from the crown, light runs the vines.
  frameBloom(T,'#FFB3D6',.03,.17),
  ...gems(T,[{x:170,y:13,size:17,tint:'#FF9FCB',glint:true},{x:170,y:189,size:12,tint:'#FF6FB5',glint:true},
   {x:11,y:12,size:10,tint:'#FF6FB5',glint:true},{x:329,y:12,size:10,tint:'#FF6FB5',glint:true},{x:11,y:191,size:10,tint:'#FF6FB5',glint:true},{x:329,y:191,size:10,tint:'#FF6FB5',glint:true},
   {x:11,y:83,size:11,tint:'#FFB3D6'},{x:329,y:83,size:11,tint:'#FFB3D6'},{x:113,y:15,size:9,tint:'#FFB3D6'},{x:228,y:15,size:9,tint:'#FFB3D6'}],'#FFF1F8'),
  ...fall({key:'crown-petal',layer:'frame',count:4,texture:'particle',size:[6,8],cycles:[4,6,4,6],startX:[118,222],fromY:14,toY:46,wind:-10,sway:5,spin:220,alpha:[.8,.95],tumble:true}),
  ...comet(T,{key:'vine-light:0',head:'sparkle',headTint:'#FFF1F8',tint:'#FF9FCB',size:11,laps:1,offset:.05,alpha:.95}),
  ...comet(T,{key:'vine-light:1',head:'sparkle',headTint:'#FFF1F8',tint:'#FF9FCB',size:11,laps:1,offset:.55,alpha:.95}),
  ...crestFlare(T,'crown-flare',170,13,'#FFE6F2',30),
 ];
}
function stormforged(plate:Rect,pet?:Rect):LuxeAccentTrack[]{
 const T='stormforged' as const;
 // Lightning is a hard event: authored phases rather than the uniform samples.
 const strikes:readonly [number,number][]=[[.07,.7],[.49,1],[.72,.5]];
 const phase:number[]=[0],level:number[]=[0];
 // Each strike: a leader, the flash, two re-strikes and a slow die-away. Windows never overlap.
 for(const [t,a] of strikes){phase.push(t-.012,t-.004,t,t+.01,t+.02,t+.034,t+.046,t+.085);level.push(0,a*.35,a,a*.22,a*.72,a*.2,a*.5,0);}
 phase.push(1);level.push(0);
 const strike=(base:Base,x:number,y:number,gain:number,rotate:number,grow:number):LuxeAccentTrack=>track(base,phase,(_,i)=>frame(x,y,gain*level[i],1+grow*level[i],1+grow*level[i],rotate));
 const corner=(u:number)=>luxePerimeterPoint(plate,2,u);
 const a=corner(0),b=corner(.5);
 return [
  strike({key:'sky-flash',layer:'scene',texture:'glow',tint:'#B9DCFF',width:190,height:110},240,36,.62,0,.12),
  strike({key:'bolt-main',layer:'scene',texture:'particle',width:58,height:58},236,30,.95,58,.1),
  strike({key:'bolt-fork',layer:'scene',texture:'particle',width:34,height:34},262,46,.8,104,.1),
  strike({key:'keep-lit',layer:'scene',texture:'glow',tint:'#D7ECFF',width:120,height:90},286,80,.3,0,.06),
  light(T,{key:'torch:0',x:252,y:106,w:13,h:15,tint:'#FFB45E',base:.2,amp:.46,cycles:9,flicker:19,offset:.1}),
  light(T,{key:'torch:1',x:274,y:107,w:13,h:15,tint:'#FFB45E',base:.2,amp:.46,cycles:11,flicker:23,offset:.5}),
  light(T,{key:'torch:2',x:310,y:91,w:15,h:17,tint:'#FFB45E',base:.2,amp:.46,cycles:7,flicker:17,offset:.8}),
  light(T,{key:'torch:3',x:233,y:119,w:11,h:13,tint:'#FFB45E',base:.2,amp:.46,cycles:13,flicker:21,offset:.3}),
  light(T,{key:'keep-windows',x:290,y:67,w:44,h:34,tint:'#FFC37A',base:.06,amp:.16,cycles:5,flicker:11,offset:.2}),
  light(T,{key:'crystal:0',x:298,y:157,w:34,h:28,tint:'#5DB4FF',base:.14,amp:.3,cycles:3,boost:.5,swell:.16}),
  light(T,{key:'crystal:1',x:237,y:177,w:22,h:18,tint:'#5DB4FF',base:.12,amp:.3,cycles:3,offset:.5,boost:.5,swell:.16}),
  twinkle('lake:0',217,160,7,'#DDF1FF',6,.1),
  twinkle('lake:1',150,172,8,'#DDF1FF',5,.55),
  ...fall({key:'rain',count:14,texture:'streak',tint:'#CFE6FF',size:[3.5,5],aspect:7,cycles:[12,16,12,16,8],samples:8,startX:[10,390],fromY:-24,toY:214,wind:-46,sway:0,spin:0,alpha:[.36,.62],tilt:11}),
  ...procession(T,plate,{key:'arc-run',count:6,texture:'sparkle',tint:'#9FE0FF',size:13,laps:2,inflate:4,alpha:1,spin:360,spread:.5}),
  strike({key:'arc-corner:0',layer:'scene',texture:'particle',width:30,height:30},a.x,a.y,.95,-35,.2),
  strike({key:'arc-corner:1',layer:'scene',texture:'particle',width:30,height:30},b.x,b.y,.95,145,.2),
  strike({key:'sky-flash-far',layer:'scene',texture:'glow',tint:'#B9DCFF',width:150,height:90},78,34,.4,0,.1),
  strike({key:'bolt-far',layer:'scene',texture:'particle',width:40,height:40},84,32,.8,-64,.1),
  ...mist('squall:0','#BFDFFF',132,.16,-1,2),
  ...mist('squall:1','#8FC4F5',170,.14,-1),
  ...finale(T,plate,'#BFEAFF','sparkle','#CFF0FF',12),
  ...petAura(T,pet,'#9FE0FF'),
  halo(T,plate,'#63CFFF',.14,.5),
  sheen(T,plate,'#E4F6FF',.24),
  ...cardGlints(T,plate,'#DDF4FF',false),
  // Frame: the steel takes every lightning strike, current runs the channels, jewels arc.
  frameBloom(T,'#8FD4FF',.03,.15),
  strike({key:'frame-strike',layer:'frame',texture:'frame',tint:'#DFF1FF',width:340,height:205},170,102.5,.34,0,0),
  ...gems(T,[{x:170,y:13,size:14,tint:'#4FB4FF',glint:true},{x:170,y:193,size:12,tint:'#4FB4FF',glint:true},
   {x:11,y:11,size:11,tint:'#4FB4FF',glint:true},{x:329,y:11,size:11,tint:'#4FB4FF',glint:true},{x:11,y:194,size:11,tint:'#4FB4FF',glint:true},{x:329,y:194,size:11,tint:'#4FB4FF',glint:true},
   {x:77,y:10,size:9,tint:'#7FD0FF'},{x:263,y:10,size:9,tint:'#7FD0FF'},{x:6,y:100,size:9,tint:'#7FD0FF'},{x:334,y:100,size:9,tint:'#7FD0FF'}],'#EAF7FF'),
  ...[[11,11,-35],[329,11,55],[329,194,145],[11,194,-125]].map(([x,y,r],i)=>strike({key:'frame-arc:'+i,layer:'frame',texture:'particle',width:24,height:24},x,y,.95,r,.25)),
  ...comet(T,{key:'current:0',head:'sparkle',headTint:'#EAF7FF',tint:'#63CFFF',size:10,laps:3,offset:0,alpha:.95,flicker:37}),
  ...comet(T,{key:'current:1',head:'sparkle',headTint:'#EAF7FF',tint:'#63CFFF',size:10,laps:3,offset:.5,alpha:.95,flicker:41,reverse:true}),
  ...crestFlare(T,'crown-flare',170,13,'#DFF1FF',30),
 ];
}
function draconic(plate:Rect,pet?:Rect):LuxeAccentTrack[]{
 const T='draconic' as const;
 return [
  light(T,{key:'blood-moon',x:57,y:47,w:88,h:88,tint:'#FF6A2E',base:.12,amp:.16,cycles:2,boost:.4,swell:.14}),
  light(T,{key:'lava-fall',x:229,y:134,w:20,h:60,tint:'#FFB04A',base:.16,amp:.3,cycles:7,flicker:15,boost:.3}),
  light(T,{key:'crater',x:160,y:44,w:40,h:30,tint:'#FFB04A',base:.16,amp:.34,cycles:9,flicker:19,offset:.2,boost:.4,swell:.2}),
  light(T,{key:'keep-fire',x:285,y:68,w:44,h:54,tint:'#FF8A3C',base:.1,amp:.24,cycles:5,flicker:13,offset:.4,boost:.3}),
  light(T,{key:'lava-pool:0',x:150,y:166,w:90,h:22,tint:'#FF6A2A',base:.12,amp:.26,cycles:3,offset:.1,boost:.3}),
  light(T,{key:'lava-pool:1',x:229,y:160,w:64,h:22,tint:'#FF6A2A',base:.12,amp:.26,cycles:3,offset:.6,boost:.3}),
  light(T,{key:'lava-pool:2',x:296,y:184,w:60,h:22,tint:'#FF7A2A',base:.12,amp:.26,cycles:4,offset:.35,boost:.3}),
  twinkle('dragon-eye',104,39,10,'#FFE9A8',2,.02,1),
  ...fall({key:'cinder',count:9,texture:'particle',size:[5,9],cycles:[3,4,2,3],startX:[14,230],fromY:196,toY:24,wind:26,sway:8,spin:120,alpha:[.6,.92]}),
  // Signature: the ground opens. Heat climbs behind the card and embers surge upward.
  light(T,{key:'inferno',x:170,y:190,w:300,h:84,tint:'#FF6A2A',base:.1,amp:.1,cycles:5,flicker:11,boost:.44,swell:.2}),
  ...rays(T,'heat',170,200,[146,163,180,197,214],190,46,'#FFA860',.03,.2,'card'),
  ...fall({key:'surge',count:10,texture:'particle',size:[8,12],cycles:[6,8,6,8,12],startX:[30,310],fromY:204,toY:-6,wind:14,sway:9,spin:200,alpha:[.9,1],gate:during(T)}),
  ...mist('heat:0','#FF7A2E',156,.2,1),
  ...mist('smoke:0','#B8482A',126,.16,-1),
  ...finale(T,plate,'#FFCF8A','particle',undefined,11),
  ...petAura(T,pet,'#FFB060'),
  halo(T,plate,'#FF8A3C',.16,.52),
  sheen(T,plate,'#FFE2B8',.2),
  ...cardGlints(T,plate,'#FFE2B8',false),
  // Frame: the dragon wakes. Its eyes kindle, the rubies smoulder to a heartbeat and fire runs the rails.
  frameBloom(T,'#FFB060',.02,.07,t=>.035*Math.max(0,Math.sin(TAU*8*t))**6),
  ...gems(T,[{x:170,y:9,size:11,tint:'#FF5A2A',glint:true},{x:170,y:183,size:15,tint:'#FF5A2A',glint:true},
   {x:13,y:13,size:12,tint:'#FF4A2A',glint:true},{x:327,y:13,size:12,tint:'#FF4A2A',glint:true},{x:13,y:188,size:12,tint:'#FF4A2A',glint:true},{x:327,y:188,size:12,tint:'#FF4A2A',glint:true},
   {x:9,y:100,size:10,tint:'#FF6A2A'},{x:331,y:100,size:10,tint:'#FF6A2A'}],'#FFE9C2'),
  ...[163.5,177].map((x,i)=>track({key:'dragon-gaze:'+i,layer:'frame',texture:'glow',tint:'#FFD36A',width:9,height:7},UNIFORM,t=>{
   const e=luxeLightingEnvelope(T,t),blink=1-bell(t,.20,.21,.22);return frame(x,20.5,(.35+.25*wave(5*t)+.4*e)*blink,1+.5*e,1+.5*e,0);})),
  ...comet(T,{key:'rail-fire:0',head:'particle',tint:'#FF8A3C',size:11,laps:1,offset:.3,alpha:1,reverse:true,flicker:23}),
  ...comet(T,{key:'rail-fire:1',head:'particle',tint:'#FF8A3C',size:11,laps:1,offset:.8,alpha:1,reverse:true,flicker:29}),
  ...crestFlare(T,'crown-flare',170,19,'#FFD9A0',32),
 ];
}
function paradox(plate:Rect,pet?:Rect):LuxeAccentTrack[]{
 const T='paradox' as const;
 const cx=plate.x+plate.w/2,cy=plate.y+plate.h/2;
 // Reality splits around the card at the fold and snaps back together.
 const split=(t:number)=>Math.max(.5*bell(t,.10,.16,.24),bell(t,.40,.50,.60));
 const echo=(key:string,tint:string,dir:number):LuxeAccentTrack=>track({key,layer:'scene',texture:'outline',tint,width:plate.w,height:plate.h},UNIFORM,t=>{
  const e=split(t);return frame(cx+dir*10*e,cy-dir*3*e,.85*e,1,1,0);
 });
 // Time motes drift out along their path, then run the same path backwards.
 const motes=Array.from({length:8},(_,i)=>{
  const x=24+rnd(i,11)*210,y=150-rnd(i,12)*92,dx=(rnd(i,13)-.5)*46,dy=-18-rnd(i,14)*30,size=5+rnd(i,15)*4,offset=rnd(i,16);
  return track({key:'time-mote:'+i,layer:'scene',texture:'particle',width:size,height:size},UNIFORM,t=>{
   const m=wave(2*t+offset);
   return frame(x+dx*m,y+dy*m,.14+.72*Math.sin(Math.PI*m),.7+.3*m,.7+.3*m,90*m);
  });
 });
 return [
  light(T,{key:'vortex',x:205,y:27,w:76,h:76,tint:'#D9C4FF',base:.12,amp:.14,cycles:2,boost:.34,texture:'sparkle',spin:1,swell:.1}),
  light(T,{key:'vortex-core',x:205,y:27,w:60,h:60,tint:'#A77BFF',base:.1,amp:.14,cycles:2,offset:.5,boost:.34}),
  light(T,{key:'portal',x:283,y:80,w:70,h:96,tint:'#B98CFF',base:.12,amp:.22,cycles:3,boost:.4,swell:.12}),
  light(T,{key:'dais',x:272,y:134,w:104,h:26,tint:'#C9A6FF',base:.14,amp:.24,cycles:3,offset:.5,boost:.4}),
  twinkle('crystal:0',22,138,9,'#E9DCFF',5,.1),
  twinkle('crystal:1',31,148,7,'#E9DCFF',7,.6),
  twinkle('crystal:2',22,172,10,'#E9DCFF',6,.35),
  twinkle('crystal:3',272,163,9,'#E9DCFF',4,.8),
  ...motes,
  echo('echo:past','#9F7BFF',-1),
  echo('echo:future','#7FB0FF',1),
  // Signature: time collapses. Glints fall in from every side onto the card, then rewind outward.
  ...Array.from({length:10},(_,i)=>track({key:'collapse:'+i,layer:'scene',texture:'particle',width:12,height:12},UNIFORM,t=>{
   const pull=during(T)(t),at=luxePerimeterPoint(plate,4+(40+26*rnd(i,41))*(1-pull),(i+.5)/10+.12*pull);
   return frame(at.x,at.y,Math.min(1,pull*2.2),.6+.5*pull,.6+.5*pull,at.angle+300*pull);
  })),
  ...rays(T,'portal-light',283,96,[38,62,86],120,26,'#CDB4FF',.15),
  ...mist('veil:0','#9F7BFF',128,.18,1),
  ...mist('veil:1','#6F8CFF',172,.15,-1),
  ...finale(T,plate,'#E2D2FF','particle',undefined,12),
  ...petAura(T,pet,'#C9A6FF'),
  halo(T,plate,'#A98BFF',.16,.5),
  sheen(T,plate,'#EDE4FF',.22),
  ...cardGlints(T,plate,'#EDE4FF',false),
  // Frame: the clock turns and runs backwards; the artwork itself is never washed out.
  frameBloom(T,'#C4A4FF',.02,.07),
  track({key:'clock-hand',layer:'frame',texture:'sparkle',tint:'#F1E8FF',width:30,height:30},UNIFORM,t=>{
   // Two turns forward, then the fold winds it back to where it started.
   const turn=t<.42?2*t/.42:t<.66?2-2*smooth((t-.42)/.24):0,e=luxeLightingEnvelope(T,t);
   return frame(170,19,.5+.45*e,.8+.3*e,.8+.3*e,360*turn);}),
  ...gems(T,[{x:170,y:19,size:20,tint:'#A77BFF'},{x:170,y:37,size:9,tint:'#C9A6FF',glint:true},{x:170,y:182,size:15,tint:'#B58CFF',glint:true},
   {x:13,y:14,size:12,tint:'#B58CFF',glint:true},{x:327,y:14,size:12,tint:'#B58CFF',glint:true},{x:13,y:187,size:12,tint:'#B58CFF',glint:true},{x:327,y:187,size:12,tint:'#B58CFF',glint:true},
   {x:11,y:97,size:11,tint:'#D9C4FF'},{x:329,y:97,size:11,tint:'#D9C4FF'}],'#F4EEFF'),
  ...comet(T,{key:'rift-run:0',head:'particle',tint:'#B58CFF',size:11,laps:1,offset:.16,alpha:1,rewind:true}),
  ...comet(T,{key:'rift-run:1',head:'particle',tint:'#7FB0FF',size:11,laps:1,offset:.16,alpha:1,rewind:true,reverse:true}),
  ...crestFlare(T,'crown-flare',170,19,'#EDE4FF',34),
 ];
}
const BUILDERS:Record<LuxeAccentTheme,(plate:Rect,pet?:Rect)=>LuxeAccentTrack[]>={draconic,paradox,sakura,stormforged};
/** pet: the ordinary pet's box when one stands beside the card. */
export function luxeShowcaseAccentTracks(theme:LuxeAccentTheme,plate:Rect,pet?:Rect):LuxeAccentTrack[]{return BUILDERS[theme](plate,pet);}

/** Idle pet bob and the plate's rim light share the same clock as everything else. */
export const LUXE_IDLE_PHASE=UNIFORM;
export const LUXE_PET_BOB=UNIFORM.map(t=>-1.6*wave(6*t));
export const LUXE_PET_SHADOW=UNIFORM.map(t=>.34-.1*wave(6*t));
export function luxeRimLight(theme:LuxeAccentTheme){return UNIFORM.map(t=>.42+.58*luxeLightingEnvelope(theme,t));}
/** The painting breathes: a slow push-in that never exposes an edge (scale stays >= 1). */
export const LUXE_BACKDROP_SCALE=UNIFORM.map(t=>1+.03*wave(t));
