/** Shared visual definitions only. These rows never confer entitlement.
 * Both use an equal five-second travelling, closed gradient cycle. */
export const ULTRA_LUXE_GRADIENTS=[
 {id:'ascendant-sakura-name',name:'Sakura Radiance',colors:['#F5A6C8','#FFF5FA','#E58BB7'],motion:'petal'},
 {id:'ascendant-stormforged-name',name:'Stormborn Radiance',colors:['#63CFFF','#E0EAF5','#639AF8'],motion:'storm'},
] as const;
export type UltraLuxeGradientId=typeof ULTRA_LUXE_GRADIENTS[number]['id'];

/** Solid accent name colours granted by standard cosmetic set purchase. */
export const STANDARD_SET_NAME_STYLES=[
 {id:'cosmetic:frostbound:name',name:'Frostbound Chime',color:'#9FDCFF'},
 {id:'cosmetic:amberglass:name',name:'Amberglass Loop',color:'#FFC878'},
 {id:'cosmetic:briarbound:name',name:'Briarbound',color:'#A6E38F'},
 {id:'cosmetic:tideborne:name',name:'Tideborne',color:'#7FE6E0'},
 {id:'cosmetic:crimson-oath:name',name:'Crimson Oath',color:'#F08A92'},
 {id:'cosmetic:nightreaver:name',name:'Nightreaver',color:'#A9B4FF'},
 {id:'cosmetic:amethyst-sanctum:name',name:'Amethyst Sanctum',color:'#CDA4FF'},
 {id:'cosmetic:sunforged-crown:name',name:'Sunforged Crown',color:'#FFD77A'},
] as const;
export type StandardSetNameStyleId=typeof STANDARD_SET_NAME_STYLES[number]['id'];
export function standardSetNameStyle(id:unknown){return STANDARD_SET_NAME_STYLES.find(row=>row.id===id);}
export const ULTRA_LUXE_NAME_TICK_MS=180;
export const ULTRA_LUXE_NAME_CYCLE_MS=5040;
export function ultraLuxeGradient(id:unknown){return ULTRA_LUXE_GRADIENTS.find(row=>row.id===id);}
/** Visual match only, NOT ownership. Same palette chosen manually may look the same,
 * but only verified preset ID grants access to the private selector. */
export function ultraLuxeGradientForColors(colors:readonly string[]|undefined){
 return ULTRA_LUXE_GRADIENTS.find(row=>colors?.length===row.colors.length&&row.colors.every((c,i)=>c===colors[i]));
}
const cycle=(t:number)=>Number.isFinite(t)?((t%1)+1)%1:0;
const smooth=(t:number)=>t*t*(3-2*t);
function rgb(hex:string){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
function mix(a:string,b:string,t:number){
 const A=rgb(a),B=rgb(b),f=smooth(t);
 return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*f).toString(16).padStart(2,'0')).join('').toUpperCase();
}
/** Closed gradient with distinct crest width/direction; no hard wrap or flash.
 * Each sequence traverses all three colors and returns to the first. */
export function ultraLuxeGradientColor(id:UltraLuxeGradientId,position:number,phase:number){
 const row=ultraLuxeGradient(id);
 if(!row)return undefined;
 const p=cycle(phase);
 // The retained collections use different spatial wavelengths and softly
 // modulated speeds, but retain the same five-second shared ticker and RGB
 // palettes projected by the existing server.
 const wave=
  row.motion==='petal'?{span:.62,drift:.026,offset:.50}:{span:.89,drift:.036,offset:.75};
 const drift=wave.drift*(Math.sin(2*Math.PI*(p+wave.offset))-Math.sin(2*Math.PI*wave.offset));
 const t=cycle(position*wave.span+p+drift);
 const peak=row.motion==='storm'?.23:.39;
 const tail=row.motion==='storm'?.62:.72;
 const [a,b,c]=row.colors;
 if(t<peak)return mix(a,b,t/peak);
 if(t<tail)return mix(b,c,(t-peak)/(tail-peak));
 return mix(c,a,(t-tail)/(1-tail));
}
