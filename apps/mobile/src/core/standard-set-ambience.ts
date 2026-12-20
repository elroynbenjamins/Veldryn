/** Scene ambience of the eight standard animated sets.
 *
 * Every set gets the same four ingredients in its own art: a slow far layer and a larger
 * near layer of its two sprites, a gust that sweeps through once per loop, glints, and
 * soft light on the archway and the citadel. Everything is a keyframe track on one
 * 0..1 loop, so a scene runs on a single native clock.
 * Positions are fractions of the scene; sizes are dp at a 340dp wide scene. */
export type AmbienceSprite='a'|'b'|'sparkle'|'glow'|'ray';
export type AmbienceTrack={key:string;sprite:AmbienceSprite;tint?:string;size:number;aspect:number;phase:number[];x:number[];y:number[];opacity:number[];rotate:number[];scale:number[];flip:number[]};
export const STANDARD_SET_AMBIENCE_LOOP_MS=24000;
export const STANDARD_SET_AMBIENCE_KEYS=['frostbound','tideborne','briarbound','amberglass','crimson-oath','nightreaver','amethyst-sanctum','sunforged-crown'] as const;
export type StandardSetAmbienceKey=typeof STANDARD_SET_AMBIENCE_KEYS[number];
export function standardSetAmbienceKey(profile:string|null|undefined):StandardSetAmbienceKey|undefined{
 return STANDARD_SET_AMBIENCE_KEYS.find(key=>key===profile);
}
const TAU=Math.PI*2,PER=24;
const rnd=(i:number,salt:number)=>{const v=Math.sin(i*127.1+salt*311.7)*43758.5453;return v-Math.floor(v);};
const smooth=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
const lerp=(r:readonly [number,number],t:number)=>r[0]+(r[1]-r[0])*t;
type Drift={key:string;sprite:AmbienceSprite;tint?:string;count:number;size:readonly [number,number];aspect?:number;
 /** Lives per loop; whole numbers so the loop closes. */
 cycles:readonly number[];
 x:readonly [number,number];from:number;to:number;
 /** Sideways travel and sway over one life, as a fraction of the scene width. */
 wind?:number;sway?:number;
 /** Degrees turned over one life, and the resting tilt. */
 spin?:number;tilt?:number;
 alpha:readonly [number,number];
 /** Flip around the vertical axis while travelling, like a falling leaf. */
 tumble?:boolean;
 /** Scale at the start and end of a life. */
 grow?:readonly [number,number];
 /** Brightness flicker, for embers and fireflies. */
 flicker?:number;
 /** Loop window [start, peak, end] outside which the sprites stay hidden. */
 gust?:readonly [number,number,number]};
/** A sprite is transparent on the first and last sample of each life and jumps back
 * between those two samples, so the return is never drawn. */
function drift(d:Drift):AmbienceTrack[]{
 // Each layer gets its own seed, so layers never travel in step.
 const seed=[...d.key].reduce((a,c)=>a*31+c.charCodeAt(0),7)%997;
 return Array.from({length:d.count},(_,k)=>{
  const i=k+seed,cycles=d.cycles[k%d.cycles.length],n=cycles*PER,shift=Math.floor(rnd(i,1)*PER);
  const size=lerp(d.size,rnd(i,2)),alpha=lerp(d.alpha,rnd(i,3)),swing=.7+.9*rnd(i,4),turn=rnd(i,5),flips=1.5+2*rnd(i,6),side=k%2?1:-1;
  const t:AmbienceTrack={key:d.key+':'+k,sprite:d.sprite,tint:d.tint,size,aspect:d.aspect??1,phase:[],x:[],y:[],opacity:[],rotate:[],scale:[],flip:[]};
  for(let j=0;j<=n;j++){
   const step=(j+shift)%n,life=Math.floor(step/PER),u=(step%PER)/(PER-1),at=j/n;
   const x0=lerp(d.x,(k+rnd(i*17+life,7))/d.count);
   const gate=d.gust?smooth((at-d.gust[0])/(d.gust[1]-d.gust[0]))*smooth((d.gust[2]-at)/(d.gust[2]-d.gust[1])):1;
   const flick=d.flicker?1-d.flicker*(.5+.5*Math.sin(TAU*(u*5+turn))):1;
   t.phase.push(at);
   t.x.push(x0+(d.wind??0)*u+(d.sway??0)*Math.sin(TAU*(u*swing+turn)));
   t.y.push(d.from+(d.to-d.from)*u);
   t.opacity.push(alpha*smooth(u/.12)*smooth((1-u)/.18)*gate*flick);
   t.rotate.push((d.tilt??0)+(d.spin??0)*(turn-.5+u)*side);
   t.scale.push(d.grow?lerp(d.grow,u):1);
   t.flip.push(d.tumble?Math.cos(TAU*(u*flips+turn)):1);
  }
  return t;
 });
}
/** Large out-of-focus lights drifting slowly, for depth. */
const bokeh=(tint:string,up:boolean):AmbienceTrack[]=>drift({key:'bokeh',sprite:'glow',tint,count:6,size:[30,54],cycles:[1,2],x:[0,1],from:up?1.15:-.15,to:up?-.15:1.15,sway:.05,alpha:[.2,.34],grow:[.8,1.2]});
function still(key:string,sprite:AmbienceSprite,tint:string|undefined,size:number,aspect:number,x:number,y:number,rotate:number,samples:number,f:(t:number)=>{o:number;s:number;r?:number}):AmbienceTrack{
 const t:AmbienceTrack={key,sprite,tint,size,aspect,phase:[],x:[],y:[],opacity:[],rotate:[],scale:[],flip:[]};
 for(let j=0;j<=samples;j++){const at=j/samples,v=f(at);t.phase.push(at);t.x.push(x);t.y.push(y);t.opacity.push(v.o);t.rotate.push(rotate+(v.r??0));t.scale.push(v.s);t.flip.push(1);}
 return t;
}
/** Glints on the two landmark sides; the calm centre belongs to the banner. */
function glints(tint:string,count:number,alpha=.9):AmbienceTrack[]{
 return Array.from({length:count},(_,i)=>{
  const left=i%2===0,x=left?.05+.25*rnd(i,11):.70+.25*rnd(i,11),y=.12+.72*rnd(i,12),cycles=3+(i%4),offset=rnd(i,13);
  return still('glint:'+i,'sparkle',tint,7+7*rnd(i,14),1,x,y,0,96,t=>{const s=Math.max(0,Math.sin(TAU*(cycles*t+offset)))**6;return {o:alpha*s,s:.5+.5*s,r:45*s};});
 });
}
function lights(tint:string,alpha:number):AmbienceTrack[]{
 return [[.2,.52,150,0],[.82,.46,170,.37],[.5,.94,230,.71]].map(([x,y,size,offset],i)=>
  still('light:'+i,'glow',tint,size,i===2?.42:.8,x,y,0,48,t=>{const w=.5-.5*Math.cos(TAU*(2*t+offset));return {o:alpha*(.45+.55*w),s:.94+.1*w};}));
}
function rays(tint:string,alpha:number,slant:number):AmbienceTrack[]{
 return [.14,.3,.72,.88].map((x,i)=>still('ray:'+i,'ray',tint,34+10*(i%2),5.2,x,.42,slant,48,t=>{const w=.5-.5*Math.cos(TAU*((i%2?3:2)*t+i*.23));return {o:alpha*(.25+.75*w),s:1};}));
}
const GUST=[.56,.7,.9] as const;
const BUILD:Record<StandardSetAmbienceKey,()=>AmbienceTrack[]>={
 frostbound:()=>[...lights('#8fd4ff',.13),...bokeh('#bfe6ff',false),
  ...drift({key:'far',sprite:'a',count:12,size:[7,13],cycles:[2,2,3],x:[-.05,1.05],from:-.08,to:1.08,wind:.06,sway:.03,spin:120,alpha:[.7,.9]}),
  ...drift({key:'near',sprite:'a',count:8,size:[16,26],cycles:[3,4],x:[-.05,1],from:-.12,to:1.12,wind:.12,sway:.05,spin:220,alpha:[.9,1]}),
  ...drift({key:'shard',sprite:'b',count:5,size:[12,18],aspect:1,cycles:[3,4],x:[0,1],from:-.1,to:1.1,wind:.05,sway:.015,spin:40,tilt:12,alpha:[.8,1]}),
  ...drift({key:'gust',sprite:'a',count:10,size:[9,20],cycles:[5,6],x:[-.5,.6],from:-.1,to:1.1,wind:.6,sway:.02,spin:360,alpha:[.9,1],gust:GUST}),
  ...glints('#e8f7ff',9)],
 tideborne:()=>[...lights('#5fe6dc',.13),...bokeh('#9ff5ec',true),...rays('#bffff6',.2,14),
  ...drift({key:'far',sprite:'a',count:12,size:[7,13],cycles:[2,3],x:[0,1],from:1.08,to:-.08,sway:.025,alpha:[.7,.9],grow:[.7,1.15]}),
  ...drift({key:'near',sprite:'a',count:8,size:[16,29],cycles:[3,4],x:[0,1],from:1.12,to:-.12,sway:.045,alpha:[.9,1],grow:[.65,1.25]}),
  ...drift({key:'pearl',sprite:'b',count:6,size:[9,16],cycles:[2,3],x:[.02,.98],from:1.06,to:.1,sway:.03,alpha:[.8,1],flicker:.35}),
  ...drift({key:'gust',sprite:'a',count:10,size:[7,14],cycles:[6,7],x:[.05,.95],from:1.1,to:-.1,sway:.02,alpha:[.9,1],grow:[.6,1.2],gust:GUST}),
  ...glints('#d6fffb',8)],
 briarbound:()=>[...lights('#8be36a',.13),...bokeh('#d6ff9a',false),...rays('#eaffc8',.16,-16),
  ...drift({key:'far',sprite:'a',count:10,size:[10,16],cycles:[2,3],x:[-.1,1],from:-.08,to:1.08,wind:.1,sway:.05,spin:200,alpha:[.7,.92],tumble:true}),
  ...drift({key:'near',sprite:'a',count:8,size:[17,27],cycles:[3,4],x:[-.15,.95],from:-.12,to:1.12,wind:.18,sway:.07,spin:300,alpha:[.8,1],tumble:true}),
  ...drift({key:'firefly',sprite:'b',count:10,size:[12,21],cycles:[1,2],x:[.02,.98],from:.92,to:.18,wind:.04,sway:.08,alpha:[.9,1],flicker:.7}),
  ...drift({key:'gust',sprite:'a',count:10,size:[12,21],cycles:[5,6],x:[-.6,.5],from:.05,to:.95,wind:.75,sway:.03,spin:540,alpha:[.9,1],tumble:true,gust:GUST}),
  ...glints('#f4ffd6',6,.8)],
 amberglass:()=>[...lights('#ff9a3c',.13),...bokeh('#ffb866',true),
  ...drift({key:'far',sprite:'a',count:12,size:[7,12],cycles:[3,4],x:[0,1],from:1.06,to:-.06,wind:.05,sway:.03,alpha:[.9,1],grow:[1,.55],flicker:.5}),
  ...drift({key:'near',sprite:'a',count:9,size:[13,22],cycles:[4,5],x:[0,1],from:1.1,to:-.1,wind:.08,sway:.05,tilt:6,alpha:[.8,1],grow:[1.1,.6],flicker:.45}),
  ...drift({key:'spark',sprite:'b',count:8,size:[8,14],cycles:[4,5,6],x:[0,1],from:1.02,to:.05,wind:-.06,sway:.04,spin:180,alpha:[.9,1],flicker:.6}),
  ...drift({key:'gust',sprite:'b',count:12,size:[7,13],cycles:[7,8],x:[.1,.9],from:1.05,to:-.05,wind:.14,sway:.03,spin:240,alpha:[.8,1],flicker:.4,gust:GUST}),
  ...glints('#ffe2a8',7)],
 'crimson-oath':()=>[...lights('#ff5a78',.13),...bokeh('#ff8fa2',false),
  ...drift({key:'far',sprite:'a',count:11,size:[9,15],cycles:[2,3],x:[-.1,1],from:-.08,to:1.08,wind:.12,sway:.04,spin:240,alpha:[.7,.92],tumble:true}),
  ...drift({key:'near',sprite:'a',count:9,size:[16,26],cycles:[3,4],x:[-.2,.95],from:-.12,to:1.12,wind:.22,sway:.06,spin:340,alpha:[.8,1],tumble:true}),
  ...drift({key:'ruby',sprite:'b',count:6,size:[10,17],cycles:[2,3],x:[.02,.98],from:.95,to:.1,sway:.02,spin:60,alpha:[.8,1],flicker:.4}),
  ...drift({key:'gust',sprite:'a',count:11,size:[10,20],cycles:[5,6],x:[-.6,.5],from:-.05,to:.9,wind:.8,sway:.03,spin:600,alpha:[.8,1],tumble:true,gust:GUST}),
  ...glints('#ffd9de',7)],
 nightreaver:()=>[...lights('#8f7bff',.13),...bokeh('#b8a8ff',false),
  ...drift({key:'far',sprite:'a',count:11,size:[9,15],cycles:[2,3],x:[0,1.15],from:-.08,to:1.08,wind:-.14,sway:.04,spin:220,alpha:[.7,.92],tumble:true}),
  ...drift({key:'near',sprite:'a',count:8,size:[16,26],cycles:[3,4],x:[.05,1.2],from:-.12,to:1.12,wind:-.24,sway:.06,spin:320,alpha:[.8,1],tumble:true}),
  ...drift({key:'moon',sprite:'b',count:6,size:[10,17],cycles:[1,2],x:[.03,.97],from:.9,to:.15,sway:.05,spin:50,tilt:-20,alpha:[.8,1],flicker:.5}),
  ...drift({key:'gust',sprite:'a',count:10,size:[10,20],cycles:[5,6],x:[.5,1.6],from:-.05,to:.9,wind:-.8,sway:.03,spin:600,alpha:[.8,1],tumble:true,gust:GUST}),
  ...glints('#e6deff',11)],
 'amethyst-sanctum':()=>[...lights('#c77dff',.13),...bokeh('#e0a8ff',true),
  ...drift({key:'far',sprite:'a',count:10,size:[9,15],cycles:[1,2],x:[0,1],from:1.08,to:-.08,sway:.02,spin:50,tilt:8,alpha:[.7,.92]}),
  ...drift({key:'near',sprite:'a',count:8,size:[16,26],cycles:[2,3],x:[0,1],from:1.12,to:-.12,sway:.035,spin:90,tilt:-10,alpha:[.9,1],grow:[.85,1.1]}),
  ...drift({key:'mote',sprite:'b',count:9,size:[10,18],cycles:[2,3],x:[.02,.98],from:.95,to:.08,sway:.05,spin:180,alpha:[.9,1],flicker:.6}),
  ...drift({key:'gust',sprite:'b',count:11,size:[8,16],cycles:[6,7],x:[.05,.95],from:1.05,to:-.05,sway:.03,spin:300,alpha:[.8,1],flicker:.3,gust:GUST}),
  ...glints('#f6e2ff',9)],
 'sunforged-crown':()=>[...lights('#ffc23a',.13),...bokeh('#ffe08a',true),...rays('#fff2c0',.22,-12),
  ...drift({key:'far',sprite:'a',count:9,size:[10,16],cycles:[1,2],x:[-.05,1.05],from:-.08,to:1.08,wind:.06,sway:.07,spin:140,alpha:[.7,.92],tumble:true}),
  ...drift({key:'near',sprite:'a',count:7,size:[18,29],cycles:[2,3],x:[-.1,1],from:-.12,to:1.12,wind:.1,sway:.1,spin:200,alpha:[.8,1],tumble:true}),
  ...drift({key:'spark',sprite:'b',count:10,size:[9,17],cycles:[3,4],x:[0,1],from:1.04,to:.05,sway:.03,spin:160,alpha:[.9,1],flicker:.55}),
  ...drift({key:'gust',sprite:'b',count:12,size:[8,16],cycles:[6,7],x:[.05,.95],from:1.05,to:-.05,wind:.08,sway:.03,spin:260,alpha:[.8,1],flicker:.3,gust:GUST}),
  ...glints('#fff4cc',8)],
};
const CACHE=new Map<StandardSetAmbienceKey,readonly AmbienceTrack[]>();
export function standardSetAmbienceTracks(key:StandardSetAmbienceKey):readonly AmbienceTrack[]{
 let tracks=CACHE.get(key);
 if(!tracks){tracks=BUILD[key]();CACHE.set(key,tracks);}
 return tracks;
}
/** The loop position drawn when motion is off: mid-gust, so the still looks alive. */
export const STANDARD_SET_AMBIENCE_STILL_AT=.7;
