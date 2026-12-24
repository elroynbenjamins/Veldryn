import type {Language} from './languages';

// English keeps the original grid. Translated names are longer and get a third title line;
// German compound names also need more usable width on smaller handsets.
export function codexLayout(language:Language,width:number,fontScale:number,textScale:number){
 const scale=Math.max(fontScale,textScale);
 const legacyColumns=scale>=1.5?2:width<300||scale>=1.2?3:4;
 if(language==='en')return {columns:legacyColumns,titleLines:2,tileHeight:118,wrapHeader:false};
 if(language!=='de')return {columns:legacyColumns,titleLines:3,tileHeight:Math.ceil(118+15*scale),wrapHeader:false};
 const columns=scale>=1.2||width<320?2:width<=420?3:4;
 return {columns,titleLines:3,tileHeight:Math.ceil(118+15*scale+Math.max(0,scale-1)*65),wrapHeader:width<=380||scale>=1.2};
}
