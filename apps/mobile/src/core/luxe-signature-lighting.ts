/** Local artwork lighting for the four retained Luxe showcases.
 * Two bounded, themed accents share the existing 24s scene clock. No new
 * particle emitters, new assets, full-card flashes, or entitlement changes. */
export type LuxeLightingTheme='draconic'|'paradox'|'sakura'|'stormforged';
type Band='upper'|'lower';
type Texture='primary'|'secondary';
type LightingFrame={x:number;y:number;opacity:number;scaleX:number;scaleY:number};
type LightingTrack={key:string;band:Band;texture:Texture;width:number;height:number;tint:string;frames:LightingFrame[]};
type Accent={key:string;band:Band;texture:Texture;x:number;y:number;width:number;height:number;tint:string;travel:number;peak:number;stretch:number;delay:number};
export const LUXE_LIGHTING_PHASE=Array.from({length:97},(_,i)=>i/96);
const ACCENTS:Record<LuxeLightingTheme,readonly [Accent,Accent]>={
 draconic:[
  {key:'forge-ignition',band:'upper',texture:'primary',x:270,y:25,width:76,height:26,tint:'#FFC078',travel:12,peak:.68,stretch:.30,delay:0},
  {key:'molten-updraft',band:'lower',texture:'secondary',x:266,y:181,width:92,height:28,tint:'#FF713B',travel:10,peak:.58,stretch:.25,delay:.045},
 ],
 paradox:[
  {key:'rift-collapse',band:'upper',texture:'primary',x:264,y:25,width:80,height:25,tint:'#C9ADFF',travel:16,peak:.72,stretch:.38,delay:0},
  {key:'echo-reformation',band:'lower',texture:'secondary',x:73,y:181,width:82,height:26,tint:'#8AA8FF',travel:-16,peak:.62,stretch:.32,delay:.035},
 ],
 sakura:[
  {key:'blossom-lantern',band:'upper',texture:'primary',x:74,y:25,width:86,height:27,tint:'#FFD1A8',travel:8,peak:.61,stretch:.18,delay:0},
  {key:'petal-bloom',band:'lower',texture:'secondary',x:97,y:181,width:106,height:28,tint:'#FBA5D0',travel:14,peak:.53,stretch:.24,delay:.04},
 ],
 stormforged:[
  {key:'crest-charge',band:'upper',texture:'primary',x:269,y:25,width:82,height:25,tint:'#9DE1FF',travel:10,peak:.72,stretch:.25,delay:0},
  {key:'thunder-discharge',band:'lower',texture:'secondary',x:264,y:181,width:66,height:26,tint:'#D2EDFF',travel:-9,peak:.66,stretch:.34,delay:.055},
 ],
};
const smooth=(t:number)=>t*t*(3-2*t);
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
function bell(t:number,start:number,peak:number,end:number){
 if(t<=start||t>=end)return 0;
 return smooth(t<peak?(t-start)/(peak-start):(end-t)/(end-peak));
}
/** The early cue is visible on opening. Main peaks follow the authored
 * theme-specific signature timings instead of a generic synchronized flash. */
export function luxeLightingEnvelope(theme:LuxeLightingTheme,t:number,delay=0){
 const u=t-delay;
 switch(theme){
  case 'draconic':return Math.max(.64*bell(u,0,.14,.29),bell(u,.33,.665,.89));
  case 'paradox':return Math.max(.65*bell(u,0,.16,.34),.48*bell(u,.35,.43,.48),bell(u,.52,.67,.91));
  case 'sakura':return Math.max(.59*bell(u,0,.09,.24),bell(u,.34,.52,.76));
  case 'stormforged':return Math.max(.68*bell(u,0,.075,.19),bell(u,.36,.49,.65),.37*bell(u,.66,.72,.83));
 }
}
export function luxeSignatureLightingTracks(theme:LuxeLightingTheme):LightingTrack[]{
 return ACCENTS[theme].map(a=>{
  const frames=LUXE_LIGHTING_PHASE.map(t=>{
   const energy=luxeLightingEnvelope(theme,t,a.delay);
   const fold=theme==='paradox'?bell(t,.40,.50,.60):0;
   const wave=Math.sin(2*Math.PI*t);
   const drift=theme==='paradox'?Math.sin(4*Math.PI*t):theme==='stormforged'?Math.sin(2*Math.PI*(t*2)):wave;
   return {x:a.x+a.travel*drift*energy,y:a.y,
    opacity:clamp(a.peak*energy*(1-.82*fold)),
    scaleX:(.84+a.stretch*energy)*(1-.50*fold),scaleY:.88+.12*energy};
  });
  frames[frames.length-1]={...frames[0]};
  return {key:a.key,band:a.band,texture:a.texture,width:a.width,height:a.height,tint:a.tint,frames};
 });
}
/** Conservative rectangular aperture; protects CP, identity, guild and pet
 * layout. No rotation, so interpolated transformed extents can be tested. */
export function luxeLightingFrameFits(track:Pick<LightingTrack,'band'|'width'|'height'>,frame:LightingFrame){
 const w=track.width*frame.scaleX/2,h=track.height*frame.scaleY/2;
 return frame.x-w>=0&&frame.x+w<=340&&frame.y-h>=0&&frame.y+h<=205&&
  (track.band==='upper'?frame.y+h<=49:frame.y-h>=161);
}
