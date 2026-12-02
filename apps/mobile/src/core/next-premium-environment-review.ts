/** Review-only background motion targets for the next two premium sets.
 * No native clock or asset imports here. A visible, motion-enabled renderer
 * may interpolate these samples using its existing 24s showcase clock.
 */
export type NextPremiumEnvironmentTheme='petal-waltz'|'thunder-pulse';
type EnvironmentFrame={x:number;y:number;opacity:number;scale:number;rotate:number};
type EnvironmentTrack={kind:'petal'|'mote'|'haze'|'light';radius:number;frames:EnvironmentFrame[]};
export const NEXT_ENVIRONMENT_PHASE=Array.from({length:97},(_,i)=>i/96);
const cycle=(v:number)=>((v%1)+1)%1;
const wave=(v:number)=>.5-.5*Math.cos(2*Math.PI*v);
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const frame=(x:number,y:number,opacity:number,scale:number,rotate:number):EnvironmentFrame=>({x,y,opacity:clamp(opacity),scale,rotate});
/** Approximate landmark centers in the fitted 340×205 wide background.
 * Final native composition must map to the actual fitted image rectangle.
 * These affect the wide review stage only; square artwork remains static in this pass.
 */
export const NEXT_PREMIUM_ENVIRONMENT_ANCHORS={
 'petal-waltz':{haze:[90,177],light:[88,35]},
 'thunder-pulse':{haze:[275,175],light:[250,28]},
} as const;
export function nextPremiumEnvironmentTracks(theme:NextPremiumEnvironmentTheme,fullSet:boolean):EnvironmentTrack[]{
 const sakura=theme==='petal-waltz', strength=fullSet?1:.92;
 // The identity is right for Sakura, left for Stormforged.
 const mx=(x:number)=>sakura?x:340-x;
 const make=(kind:EnvironmentTrack['kind'],radius:number,fn:(t:number)=>EnvironmentFrame):EnvironmentTrack=>{
  const frames=NEXT_ENVIRONMENT_PHASE.map(fn);frames[frames.length-1]={...frames[0]};return {kind,radius,frames};
 };
 const tracks:EnvironmentTrack[]=[];
 for(let i=0;i<4;i++){
  tracks.push(make(sakura?'petal':'mote',3,t=>{
   const p=cycle(t*(sakura?3:4)+i*.25);
   // Sakura petals fall diagonally and tumble, fading before respawn.
   // Stormforged sparks climb along a jagged, charging route, not a mirrored petal path.
   const zig=(q:number)=>1-4*Math.abs(q-.5);
   const x=mx(sakura?28+i*18+18*p+5*Math.sin(2*Math.PI*p):36+i*16+8*zig(cycle(p*3))+6*p);
   const y=sakura?16+36*p:54-36*p;
   const visibility=Math.sin(Math.PI*p)**2;
   return frame(x,y,(sakura?.68:.52)*visibility*strength,1+.12*wave(p),sakura?25*Math.sin(2*Math.PI*p):12*zig(cycle(p*3)));
  }));
 }
 const {haze,light}=NEXT_PREMIUM_ENVIRONMENT_ANCHORS[theme];
 tracks.push(make('haze',8,t=>frame(haze[0],haze[1],.10*strength*wave(t*3),1+.15*wave(t),0)));
 tracks.push(make('light',5,t=>frame(light[0],light[1],.23*strength*wave(t*3+.3),1+.15*wave(t),0)));
 return tracks;
}
/** No geometry intersects identity, guild or pet interaction boxes, even when inactive. */
export function nextPremiumEnvironmentFits(f:EnvironmentFrame,radius:number){
 const r=radius*f.scale;
 return f.x-r>=0&&f.x+r<=340&&f.y-r>=0&&f.y+r<=205&&
  (f.y+r<=65||f.y-r>=161);
}
