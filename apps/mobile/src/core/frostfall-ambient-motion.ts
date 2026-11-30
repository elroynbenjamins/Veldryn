export type FrostfallSnowDensity='hero'|'compact'|'combat'|'boss';
export const FROSTFALL_SNOW_COUNTS:Record<FrostfallSnowDensity,number>={hero:16,compact:8,combat:6,boss:10};
export const FROSTFALL_SNOW_PERIOD_MS=14000;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function frostfallSnowTrack(index:number,height:number,density:FrostfallSnowDensity){
 const size=index%5===0?4:index%3===0?3:2;
 const cycles=index%3===0?2:1,offset=(index*.61803398875+.19)%1;
 const left=5+(index*37)%89,drift=(index%2===0?1:-1)*(5+index%4*3);
 const peak=((density==='combat'||density==='boss') ? .34:.53)*(index%3===0?1:.8);
 const knots=[0,.02,.12,.88,.98,1];
 const inputRange=[0,1];
 for(let cycle=0;cycle<=cycles;cycle++)for(const knot of knots){
  const t=(cycle+knot-offset)/cycles;
  if(t>0&&t<1)inputRange.push(t);
 }
 const input=[...new Set(inputRange)].sort((a,b)=>a-b).filter((t,i,all)=>i===0||t-all[i-1]>1e-8);
 const samples=input.map(t=>{
  const raw=t*cycles+offset;
  const phase=raw-Math.floor(raw);
  const fall=clamp((phase-.02)/.96);
  // Return to the top only while invisible; endpoints match at every wrap.
  const y=phase>=.98?(height+size)*(1-(phase-.98)/.02)-size*((phase-.98)/.02):-size+(height+2*size)*fall;
  const opacity=peak*Math.min(clamp((phase-.02)/.10),clamp((.98-phase)/.10));
  return {y,x:phase>=.98?drift*(1-(phase-.98)/.02):drift*fall,opacity};
 });
 return {size,left,inputRange:input,translateY:samples.map(p=>p.y),translateX:samples.map(p=>p.x),opacity:samples.map(p=>p.opacity)};
}
