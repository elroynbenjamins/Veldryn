/** Layout-only policy for hidden 2.0 previews. No gameplay or device assumptions.
 * Use actual measured content widths for grids; window widths are only a
 * fallback before layout. Font scale is never reduced or capped. */
export function reviewMobileLayoutV2(width:number,height:number,fontScale:number){
 const w=Number.isFinite(width)&&width>0?width:320;
 const h=Number.isFinite(height)&&height>0?height:568;
 const f=Number.isFinite(fontScale)&&fontScale>0?Math.max(1,fontScale):1;
 const compact=w<375||f>=1.25;
 const largeText=f>=1.5;
 return {compact,largeText,short:h<650,stackFields:w<350||f>=1.3,
  treeFooterMaxHeight:Math.floor(h*((h<650||largeText) ? 0.30 : 0.38)),
  gearColumns:largeText?2:compact?3:4};
}
export function reviewGridCellWidthV2(contentWidth:number,columns:number,gap:number){
 if(!Number.isFinite(contentWidth)||contentWidth<=0||!Number.isInteger(columns)||columns<1||columns>10||!Number.isFinite(gap)||gap<0)return 0;
 return Math.max(0,Math.floor((contentWidth-gap*(columns-1))/columns));
}
