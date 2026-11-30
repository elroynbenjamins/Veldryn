export type FrostfallSnowDensity='hero'|'compact'|'combat'|'boss';
export const FROSTFALL_SNOW_COUNTS:Record<FrostfallSnowDensity,number>={hero:16,compact:8,combat:6,boss:10};
export const FROSTFALL_SNOW_PERIOD_MS=18000;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function frostfallSnowTrack(index:number,height:number,density:FrostfallSnowDensity,width=360){
 const combat=density==='combat'||density==='boss';
 const size=combat?(index%4===0?3:2):index%5===0?4:index%3===0?3:2;
 const cycles=index%3===0?2:1,offset=(index*.61803398875+.19)%1;
 const left=8+(index*37)%85;
 const direction=index%2===0?1:-1;
 const drift=direction*Math.min(12,width*.035)*(index%3===0?1:.65);
 const sway=Math.min(4,width*.012)*(index%3===0?1:.7);
 const peak=(combat ? .30 : density==='compact' ? .38 : .53)*(index%3===0?1:.76);
 const knots=[0,.02,.12,.25,.5,.75,.88,.98,1];
 const inputRange=[0,1];
 for(let cycle=0;cycle<=cycles;cycle++)for(const knot of knots){
  const t=(cycle+knot-offset)/cycles;
  if(t>0&&t<1)inputRange.push(t);
 }
 const input=[...new Set(inputRange)].sort((a,b)=>a-b).filter((t,i,all)=>i===0||t-all[i-1]>1e-8);
 const samples=input.map(t=>{
  const raw=t*cycles+offset;
  // Snap only numerical residue at the cycle boundary; avoid visible upward jumps.
  const fraction=raw-Math.floor(raw);
  const phase=fraction>1-1e-9||fraction<1e-9?0:fraction;
  const fall=clamp((phase-.02)/.96);
  const reset=clamp((phase-.98)/.02);
  const y=phase>=.98?(height+size)*(1-reset)-size*reset:-size+(height+2*size)*fall;
  const opacity=peak*Math.min(clamp((phase-.02)/.10),clamp((.98-phase)/.10));
  const x=phase>=.98?drift*(1-reset):drift*fall+Math.sin(fall*Math.PI*2)*sway*direction;
  return {y,x,opacity};
 });
 return {size,left,inputRange:input,translateY:samples.map(p=>p.y),translateX:samples.map(p=>p.x),opacity:samples.map(p=>p.opacity)};
}
