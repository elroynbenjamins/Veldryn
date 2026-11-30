import type {Language} from './languages';

/** System fontScale is the actual OS scale; the app text setting currently caps it
 * via maxFontSizeMultiplier, rather than independently enlarging the base font.
 * Never shrink controls when the system requests enlarged text. */
export function compactGermanButtonLabel(language:Language,width:number,fontScale:number,compact:boolean,title:string):boolean{
 return compact&&language==='de'&&width<=380&&fontScale<=1&&(title.length>=18||title.split(/\s+/).some(word=>word.length>=14));
}
