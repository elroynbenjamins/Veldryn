/** Signature flourish samples. Review-only; no clocks or native imports. */
export type SignatureTheme='petal-waltz'|'thunder-pulse';
type Layer='border'|'environment';
type Sample={x:number;y:number;opacity:number;scale:number;rotate?:number};
type Track={kind:string;radius:number;frames:Sample[]};
const smooth=(t:number)=>t*t*(3-2*t);
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
function bell(t:number,start:number,peak:number,end:number){
 if(t<=start||t>=end)return 0;
 return t<peak?smooth((t-start)/(peak-start)):smooth((end-t)/(end-peak));
}
/** A short themed welcome and a larger, softly ramped signature per 24s cycle. No rapid/full-screen flash. */
export function nextPremiumSignatureEnvelope(theme:SignatureTheme,t:number,node:number,layer:Layer){
 if(!Number.isFinite(t)||t<0||t>1||!Number.isInteger(node)||node<0)return 0;
 const index=layer==='border'?node%8:node%6;
 if(theme==='petal-waltz'){
  // Bloom from the crest out to the corners, then petal and lantern shimmer.
  const offsets=layer==='border'?[.04,.07,0,.12,.02,.09,.04,.10]:[.07,.10,.13,.16,.12,.04];
  const d=offsets[index];
  // The crest blooms first, then the surrounding petals; visible on opening.
  return Math.max(.60*bell(t,.01+d*.35,.085+d*.35,.22+d*.35),bell(t,.36+d,.51+d,.70+d));
 }
 // Charge top jewels, travel down rails, discharge into the lower crest.
 const offsets=layer==='border'?[.07,.09,0,.15,.02,.13,.04,.11]:[.06,.08,.10,.12,.15,.02];
 const d=offsets[index];
 // A restrained charge travels from top jewels to the lower rail before the main storm.
 return Math.max(.68*bell(t,.005+d*.35,.065+d*.35,.16+d*.35),bell(t,.38+d,.48+d,.60+d));
}
/** Keep the proven geometry unchanged; only redistribute opacity within prior limits. */
export function nextPremiumSignatureTracks<T extends Track>(theme:SignatureTheme,tracks:T[],layer:Layer,fullSet:boolean):T[]{
 if(!fullSet)return tracks;
 return tracks.map((track,node)=>({...track,frames:track.frames.map((f,i)=>{
  const t=i/(track.frames.length-1),e=nextPremiumSignatureEnvelope(theme,t,node,layer);
  const ceiling=layer==='border'?.84:track.kind==='haze'?.10:track.kind==='light'?.23:theme==='petal-waltz'?.68:.52;
  const strength=layer==='border'?.66:track.kind==='haze'?.35:.48;
  // Never illuminate the hidden return leg of a moving rail or particle.
  // A soft visibility gate also avoids an abrupt onset near zero opacity.
  const moving=track.kind==='rail'||track.kind==='petal'||track.kind==='mote';
  const visibility=moving?smooth(clamp(f.opacity/.12)):1;
  return {...f,opacity:clamp(f.opacity+Math.max(0,ceiling-f.opacity)*e*strength*visibility)};
 })}));
}
