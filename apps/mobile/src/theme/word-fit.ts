/** Cyrillic letters are about a fifth wider than Latin ones in the app font. A Chinese character is nearly twice
 * as wide, but a line may break after each one, so long Chinese text wraps instead of shrinking to nothing. */
const wordWidth=(word:string)=>/[\u4E00-\u9FFF]/.test(word)?Math.min(word.length,7)*1.8:word.length*(/[\u0400-\u04FF]/.test(word)?1.2:1);
/** Font size at which the longest word still fits on one line: `characters` Latin letters fit at the base size. */
export function wordFitSize(text:string,baseSize:number,characters:number,minimum=8):number{
 const longest=text.split(/[\s-]+/).reduce((most,word)=>Math.max(most,wordWidth(word)),0);
 return longest<=characters?baseSize:Math.max(minimum,Math.floor(baseSize*characters/longest*2)/2);
}
