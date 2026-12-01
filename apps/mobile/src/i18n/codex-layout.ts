import type {Language} from './languages';

// Keep the original grid policy for other locales. German compound names
// need more usable width and a third title line on smaller handsets.
export function codexLayout(language:Language,width:number,fontScale:number,textScale:number){
 const scale=Math.max(fontScale,textScale);
 const legacyColumns=scale>=1.5?2:width<300||scale>=1.2?3:4;
 if(language!=='de')return {columns:legacyColumns,titleLines:2,tileHeight:118,wrapHeader:false};
 const columns=scale>=1.2||width<320?2:width<=420?3:4;
 return {columns,titleLines:3,tileHeight:Math.ceil(118+15*scale+Math.max(0,scale-1)*65),wrapHeader:width<=380||scale>=1.2};
}
