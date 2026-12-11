/** Ultra Luxe IV: review-only design and rendering contracts.
 * No catalogue registration, entitlements or live routes. */
export const PARADOX_IDS={
 background:'ascendant-paradox-beyond-the-veil',border:'ascendant-paradox-fractured-eternity',
 showcase:'ascendant-paradox-reality-rewritten',badge:'ascendant_beyond_existence',
} as const;
export const PARADOX_COLLECTION={
 id:'ascendant-paradox-eternal',name:'Paradox Eternal',backgroundName:'Beyond the Veil',
 borderName:'Fractured Eternity',showcaseName:'Reality Rewritten',
 badgeName:'Beyond Existence',accent:'#EDEBFF',softAccent:'#8E71C9',
} as const;
export const PARADOX_STAGE={width:340,height:205,minWidth:320,maxWidth:480,maxFontScale:1.05} as const;
export const PARADOX_BOXES={
 plate:{x:35,y:69,w:183,h:72},portrait:{x:40,y:76,w:54,h:54},
 identity:{x:100,y:74,w:112,h:45},badges:{x:100,y:119,w:110,h:21},guild:{x:35,y:143,w:183,h:16},
 alternate:{x:245,y:89,w:46,h:46},
} as const;
export const PARADOX_CYCLE_MS=24000;
export const PARADOX_PHASE=[0,2/24,4/24,8/24,11/24,14/24,16/24,19/24,22/24,1] as const;
export const PARADOX_ENERGY=[0,.44,.64,.14,.56,.88,1,.48,.12,0] as const;
export function paradoxAwakeningCurve(){
 const phase:number[]=[0],energy:number[]=[0];
 for(let i=1;i<PARADOX_PHASE.length;i++)for(let j=1;j<=4;j++){
  const t=j/4,e=t*t*(3-2*t),a=PARADOX_PHASE[i-1],b=PARADOX_PHASE[i];
  phase.push(j===4?b:a+(b-a)*t);
  energy.push(j===4?PARADOX_ENERGY[i]:PARADOX_ENERGY[i-1]+(PARADOX_ENERGY[i]-PARADOX_ENERGY[i-1])*e);
 }
 return {phase,energy};
}
export function paradoxStageSupported(width:number,fontScale:number){
 const s=PARADOX_STAGE;
 return Number.isFinite(width)&&width>=s.minWidth&&width<=s.maxWidth&&Number.isFinite(fontScale)&&fontScale>0&&fontScale<=s.maxFontScale;
}
export const PARADOX_BUDGET={standardBorderNodes:6,showcaseBorderNodes:8,ambientNodes:3,badgeAnimatedNodes:0} as const;
/** Two opposing temporal glints fade to zero at the fold point before changing
 * direction. No full-card distortion, opacity flicker or shifting content. */
export const PARADOX_GLINT_PHASE=[0,2/24,6/24,10/24,12/24,14/24,16/24,20/24,22/24,1] as const;
export const PARADOX_GLINT_PATHS=[
 [[48,18],[75,18],[142,18],[280,18],[292,18],[280,18],[170,18],[75,18],[48,18],[48,18]],
 [[292,189],[265,189],[198,189],[60,189],[48,189],[60,189],[170,189],[265,189],[292,189],[292,189]],
] as const;
export const PARADOX_GLINT_OPACITY=[.18,.7,.48,.25,0,.4,.95,.48,.3,.18] as const;

export const PARADOX_REVIEW={collectionId:PARADOX_COLLECTION.id,titleId:'ascendant-paradox-title',effectId:'premium:paradox-eternal:reality-rewritten'} as const;
export type ParadoxSelection={background?:string|null;border?:string|null;pet?:string|null;effect?:string|null;verifiedTitleId?:string|null;displayedBadges?:readonly string[]};
/** Explicit trusted review grant, exact equipped pieces; does not grant or persist ownership. */
export function paradoxReviewTier(enabled:boolean,verifiedIds:readonly string[],selection:ParadoxSelection):'hidden'|'paired'|'awakened'|'ascendant'{
 if(!enabled||!verifiedIds.includes(PARADOX_REVIEW.collectionId))return 'hidden';
 if(selection.background!==PARADOX_IDS.background||selection.border!==PARADOX_IDS.border)return 'hidden';
 if(selection.effect&&selection.effect!==PARADOX_REVIEW.effectId)return 'hidden';
 return 'ascendant';
}
export const PARADOX_AMBIENT_PATHS=[
 [[239,40],[266,29],[297,40],[310,53],[297,40],[266,29],[239,40]],
 [[239,165],[261,174],[287,165],[310,164],[287,165],[261,174],[239,165]],
 [[35,42],[75,37],[110,43],[145,36],[110,43],[75,37],[35,42]],
] as const;


/** Three existing ambient nodes receive staggered rift illumination, with no
 * geometry change or extra animation clock. Fold dimming precedes reversal. */
export function paradoxAmbientEnergy(node:number){
 const {phase,energy}=paradoxAwakeningCurve();
 const secondary=node>=3;
 const base=node%3,offset=node*.055;
 return {phase,opacity:phase.map((t,i)=>{
  if(t===0||t===1)return secondary?.09:.12;
  const wave=.5-.5*Math.cos(2*Math.PI*(2*t-offset));
  const fold=1-.78*Math.max(0,1-Math.abs(t-.5)/.10);
  return (.12+(.62-base*.08)*energy[i]*(.45+.55*wave))*fold*(secondary?.76:1);
 })};
}
