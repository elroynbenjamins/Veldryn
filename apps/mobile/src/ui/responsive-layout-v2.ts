/** Pure geometry for equal-width responsive controls; never derived from game state. */
export function responsiveColumnsV2(width:number,count:number,minCell:number,gap:number,fontScale=1,maxColumns=count){
 const available=Math.max(0,Number.isFinite(width)?width:0);
 const scale=Number.isFinite(fontScale)?Math.max(1,fontScale):1;
 const cells=Math.max(1,Math.floor(count)),limit=Math.max(1,Math.min(cells,Math.floor(maxColumns)));
 const spacing=Math.max(0,gap),minimum=Math.max(44,minCell*scale);
 const fit=Math.max(1,Math.min(limit,Math.floor((available+spacing)/(minimum+spacing))));
 // Balance rows instead of leaving a single stretched orphan.
 const columns=Math.max(1,Math.ceil(cells/Math.ceil(cells/fit)));
 const cellWidth=Math.max(0,Math.floor((available-spacing*(columns-1))/columns));
 return {columns,cellWidth};
}
export function quantityRowLayoutV2(width:number,fontScale:number){
 const scale=Number.isFinite(fontScale)?Math.max(1,fontScale):1;
 // Two 44dp buttons, growing numeric field, MAX and three 7dp gaps.
 const required=88+Math.ceil(72*scale)+Math.ceil(54*scale)+21;
 return {stackMax:width<required};
}
