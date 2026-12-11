/** Approved December 9 catalogue: two animated tiers, four retained Luxe sets.
 * Historical Celestial and Abyssal identifiers remain available for receipt compatibility. */
export const ACTIVE_LUXE_COLLECTION_IDS=['ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-sakura-enchantment','ascendant-stormforged-sovereign'] as const;
export function isActiveLuxeCollection(id:unknown){return ACTIVE_LUXE_COLLECTION_IDS.some(active=>active===id);}
export function profileDensityUpgradeEnabled(profile:string){return profile!=='celestial'&&profile!=='abyssal';}
/** Two independently phased, smaller secondary sprites per authored effect anchor.
 * Keep one native clock per scene and never duplicate large background/haze layers. */
export const PROFILE_EFFECT_DENSITY=2 as const;
type Point=readonly [number,number];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function doubleProfileMotionTracks<T extends {points:readonly Point[];phase:number;width:number;maxDp:number;opacity:number}>(tracks:readonly T[]):readonly T[]{
 return [...tracks,...tracks.map((t,i)=>({...t,
  points:t.points.map(([x,y])=>[clamp(x+(i%2?.035:-.035),-.06,1.06),clamp(y+(i%3===0?.025:-.025),-.06,1.06)] as const),
  phase:(t.phase+43+(i%5)*7)%120,width:t.width*.78,maxDp:t.maxDp*.78,opacity:t.opacity*.76,
 }))];
}
/** Existing artwork glows stay at their authored anchors; add a small distinct glint
 * along the nearest rail, rather than duplicating a large glow texture. */
export function secondaryProfileGlowPoint(x:number,y:number,index:number):Point{
 const horizontal=Math.min(y,1-y)<=Math.min(x,1-x);
 const direction=(horizontal?x:y)>.5?-1:1;
 const delta=direction*(.035+(index%3)*.008);
 return horizontal?[clamp(x+delta,.025,.975),y]:[x,clamp(y+delta,.025,.975)];
}
export function doubleProfileGlowTracks<T extends {x:number;y:number;size:number;periodMs:number;phaseMs:number;peakOpacity:number}>(tracks:readonly T[]):readonly T[]{
 return [...tracks,...tracks.map((t,i)=>{const [x,y]=secondaryProfileGlowPoint(t.x,t.y,i);return {...t,x,y,size:t.size*.72,phaseMs:t.phaseMs+t.periodMs*.41,peakOpacity:t.peakOpacity*.74};})];
}
/** Shift a closed series by a fraction of its sample count without allocating a clock.
 * All existing track frames (including their hidden return legs) remain unchanged. */
export function shiftProfileClosed<T>(values:readonly T[],fraction:number):T[]{
 if(values.length<2)return [...values];
 const n=values.length-1,shift=Math.max(1,Math.floor(n*fraction))%n,body=values.slice(0,-1);
 return [...body.slice(shift),...body.slice(0,shift),body[shift]];
}
export function doubleProfileRailTracks<T extends {key:string;size:number;x:number[];y:number[];opacity:number[]}>(tracks:readonly T[],width:number,height:number):T[]{
 return [...tracks,...tracks.map((t,i)=>{
  const fraction=.28+(i%3)*.09;
  const x=shiftProfileClosed(t.x,fraction),y=shiftProfileClosed(t.y,fraction);
  const fixed=x.every(v=>v===x[0])&&y.every(v=>v===y[0]);
  const size=t.size*.72,r=size/2;
  const [nx,ny]=secondaryProfileGlowPoint(x[0]/width,y[0]/height,i);
  return {...t,key:t.key+'-secondary',size,
   x:fixed?x.map(()=>clamp(nx*width,r,width-r)):x,
   y:fixed?y.map(()=>clamp(ny*height,r,height-r)):y,
   opacity:shiftProfileClosed(t.opacity,fraction).map(v=>v*.76)};
 })];
}
export function doubleProfilePoints(points:readonly Point[],width=340,height=205):Point[]{
 return [...points,...points.map(([x,y],i)=>[clamp(x+(i%2?-8:8),7,width-7),clamp(y+(i%3===0?8:-7),7,height-7)] as const)];
}
/** Small ambient sprite paths only. Offset along an already-safe path with a
 * different phase; the original path and all its safe-zone geometry are retained. */
export function doubleProfilePaths(paths:readonly (readonly Point[])[]):(readonly Point[])[]{
 return [...paths,...paths.map((path,i)=>shiftProfileClosed(path,.31+(i%2)*.14))];
}
type Frame={x:number;y:number;opacity:number;scale:number};
export function doubleProfileKeyframeSprites<T extends {kind:string;radius:number;frames:Frame[]}>(tracks:readonly T[],width:number,height:number):T[]{
 return [...tracks,...tracks.flatMap((t,i)=>{
  if(t.kind==='haze'||t.kind==='light'||!t.frames.length)return [];
  const frames=shiftProfileClosed(t.frames,.29+(i%3)*.08);
  const first=frames[0],fixed=frames.every(f=>f.x===first.x&&f.y===first.y);
  const [nx,ny]=secondaryProfileGlowPoint(first.x/width,first.y/height,i);
  const radius=t.radius*.72;
  return [{...t,radius,frames:frames.map(f=>({...f,x:fixed?clamp(nx*width,radius,width-radius):f.x,y:fixed?clamp(ny*height,radius,height-radius):f.y,opacity:f.opacity*.76}))}];
 })];
}

/** Constant animation channels use a plain native value, not a graph node.
 * Empty inputs deliberately have no constant value. */
export function constantProfileChannel<T extends number|string>(values:readonly T[]):T|undefined{
 const first=values[0];
 return values.length>0&&values.every(value=>value===first)?first:undefined;
}
