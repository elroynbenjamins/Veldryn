/** Small authored visual motifs. All share the same nine-pixel square;
 * no image files or asset decoding, no damage-type implication. */
export const WEAPON_EFFECT_PIXELS_V2={"slash":[".......21","......221",".....221.","....221..","...221...","..221....",".221.....","221......","1........"],"flurry":[".....2..2","....21.21","...21.21.","..21.21..",".21.21...","21.21....","1.21.....",".21......","21......."],"arrow":[".........",".........","......1..","12....21.","122222221","12....21.","......1..",".........","........."],"volley":[".....1...","1222221..",".....1...",".........","......1..",".1222221.","......1..",".........","........."],"bolt":["....2....","...212...","..21112..",".2111112.","211131112",".2111112.","..21112..","...212...","....2...."],"chain":[".........",".........","..111....",".12.211..",".12.2.21.","..112.21.","....111..",".........","........."],"impact":["....1....",".1..2..1.","..2.2.2..","...222...","122232221","...222...","..2.2.2..",".1..2..1.","....1...."]} as const;
export type WeaponEffectPixelIdV2=keyof typeof WEAPON_EFFECT_PIXELS_V2;
export function weaponEffectPixelsV2(shape:string){
 if(!Object.prototype.hasOwnProperty.call(WEAPON_EFFECT_PIXELS_V2,shape))return undefined;
 return WEAPON_EFFECT_PIXELS_V2[shape as WeaponEffectPixelIdV2];
}
