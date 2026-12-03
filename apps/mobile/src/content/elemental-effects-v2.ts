/** Hand-authored compact pixel motifs for private visual review.
 * Palette indices 1–3 are visual only. No damage-element inference.
 */
export const ELEMENT_PIXEL_ART_V2={
 fire:{palette:['#B64135','#F8913E','#FFE19A'],rows:['....1....','...12....','...123...','..12321..','..123321.','.1233321.','.1233321.','..12221..','...111...']},
 frost:{palette:['#427FAE','#8DDCFF','#E2F8FF'],rows:['....3....','.1..2..1.','..2.2.2..','...323...','322333223','...323...','..2.2.2..','.1..2..1.','....3....']},
 lightning:{palette:['#6963B3','#A4B5FF','#FFF5AD'],rows:['.....233.','....233..','...233...','..233....','..23332..','....233..','...233...','..233....','.233.....']},
 nature:{palette:['#376C59','#79BA75','#D1E9A0'],rows:['....2....','...232...','.2.232.2.','232232232','.2333332.','..23332..','...232...','...232...','...121...']},
 solar:{palette:['#C77B36','#F8CB62','#FFF2B0'],rows:['....2....','.2..2..2.','..23332..','..33333..','223333322','..33333..','..23332..','.2..2..2.','....2....']},
 shadow:{palette:['#53366D','#9774C6','#E3B7FA'],rows:['...121...','..23332..','.233.332.','233...332','23.....32','233...332','.233.332.','..23332..','...121...']}
} as const;
export type ElementVisualIdV2=keyof typeof ELEMENT_PIXEL_ART_V2;
export const ELEMENT_VISUAL_LABELS_V2:Record<ElementVisualIdV2,string>={fire:'Fire',frost:'Frost',lightning:'Lightning',nature:'Nature',solar:'Solar',shadow:'Shadow'};
/** These are named visual concepts, not server damage type declarations. */
export const BOSS_TELL_ART_V2={"ROOT_V2_LIVING_BARK":{"element":"nature","frame":"shield"},"BELL_V2_SOUL_CURSE":{"element":"shadow","frame":"mark"},"BELL_V2_VEIL_MIRROR":{"element":"shadow","frame":"mirror"},"SOLAR_V2_SUNFALL":{"element":"solar","frame":"burst"},"SPHINX_V2_MIRAGE":{"element":"solar","frame":"mirror"},"BELLBEAST_V2_SHATTER":{"element":"frost","frame":"fracture"},"CANTOR_V2_DISSONANCE":{"element":"frost","frame":"wave"}} as const;
export type BossTellIdV2=keyof typeof BOSS_TELL_ART_V2;
export function bossTellArtV2(id:string){
 return Object.prototype.hasOwnProperty.call(BOSS_TELL_ART_V2,id)?BOSS_TELL_ART_V2[id as BossTellIdV2]:undefined;
}
export function pixelRunsV2(id:ElementVisualIdV2){
 const art=ELEMENT_PIXEL_ART_V2[id];
 if(!art)return [];
 const runs:{x:number;y:number;width:number;color:string}[]=[];
 art.rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const value=row[x];let end=x+1;
   while(end<row.length&&row[end]===value)end++;
   if(value!=='.')runs.push({x,y,width:end-x,color:art.palette[Number(value)-1]});
   x=end;
  }
 });
 return runs;
}
