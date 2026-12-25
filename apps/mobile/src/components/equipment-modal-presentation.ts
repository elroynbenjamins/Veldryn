/** Presentation-only decisions for equipment modals: no combat or save mutation. */
export function equipmentComparisonVerdict(cpDelta:number,statGains:number,statLosses:number,rollGains:number,rollLosses:number,setGains:number,setLosses:number,losesEnhancementOrGem:boolean){
 const gains=cpDelta>0||statGains>0||rollGains>0||setGains>0;
 const losses=cpDelta<0||statLosses>0||rollLosses>0||setLosses>0||losesEnhancementOrGem;
 return gains&&losses?'tradeoff':losses?'downgrade':gains?'improvement':'neutral';
}

/** Keep actions fixed on small portrait phones when they still fit. Fall back
 * to scrolling only when the actual measured chrome would leave too little
 * readable content (landscape, very large type, or a long action error).
 * The reserve includes the native safe areas and modal padding; it is
 * intentionally conservative before the first layout measurement. */
export function equipmentModalActionsNeedScroll({height,width,textScale,headerHeight,actionsHeight}:{height:number;width:number;textScale:number;headerHeight:number|null;actionsHeight:number|null}){
 const scale=Number.isFinite(textScale)?Math.max(1,textScale):1;
 const header=headerHeight??(width<355?94:72)*scale,actions=actionsHeight??(width<355?122:100)*scale;
 return !Number.isFinite(height)||height-header-actions-96<120;
}
