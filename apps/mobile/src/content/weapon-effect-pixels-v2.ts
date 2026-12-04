/** Small authored visual motifs. All share the same nine-pixel square;
 * no image files or asset decoding, no damage-type implication. */
export const WEAPON_EFFECT_PIXELS_V2={"slash":[".......21","......221",".....221.","....221..","...221...","..221....",".221.....","221......","1........"],"flurry":[".....2..2","....21.21","...21.21.","..21.21..",".21.21...","21.21....","1.21.....",".21......","21......."],"arrow":[".........",".........","......1..","12....21.","122222221","12....21.","......1..",".........","........."],"volley":[".....1...","1222221..",".....1...",".........","......1..",".1222221.","......1..",".........","........."],"bolt":["....2....","...212...","..21112..",".2111112.","211131112",".2111112.","..21112..","...212...","....2...."],"chain":[".........",".........","..111....",".12.211..",".12.2.21.","..112.21.","....111..",".........","........."],"impact":["....1....",".1..2..1.","..2.2.2..","...222...","122232221","...222...","..2.2.2..",".1..2..1.","....1...."]} as const;
export type WeaponEffectPixelIdV2=keyof typeof WEAPON_EFFECT_PIXELS_V2;
export function weaponEffectPixelsV2(shape:string){
 if(!Object.prototype.hasOwnProperty.call(WEAPON_EFFECT_PIXELS_V2,shape))return undefined;
 return WEAPON_EFFECT_PIXELS_V2[shape as WeaponEffectPixelIdV2];
}

/** Horizontal runs reduce native view count and are cached once per motif. */
const runsByShape=Object.fromEntries(Object.entries(WEAPON_EFFECT_PIXELS_V2).map(([id,rows])=>{
 const runs:{x:number;y:number;width:number;tone:string}[]=[];
 rows.forEach((row,y)=>{for(let x=0;x<row.length;){const tone=row[x];let end=x+1;while(end<row.length&&row[end]===tone)end++;if(tone!=='.')runs.push({x,y,width:end-x,tone});x=end;}});
 return [id,runs] as const;
}));
export function weaponEffectRunsV2(shape:string){
 return Object.prototype.hasOwnProperty.call(runsByShape,shape)?runsByShape[shape]:undefined;
}
