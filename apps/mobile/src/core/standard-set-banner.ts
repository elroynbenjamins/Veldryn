/** Centre banner for the eight standard animated sets.
 *
 * The matching scenes are painted with a calm middle, an archway on the left and a citadel
 * on the right. The identity stands on one tall banner over that calm middle, so the
 * landmarks stay visible. Pure presentation: no ownership or release rule lives here. */
export type StandardSetBannerTheme={accent:string;rim:string;fill:string;radius:number;portraitRadius:number};
export const STANDARD_SET_BANNER_THEMES:Readonly<Record<string,StandardSetBannerTheme>>={
 'cosmetic:frostbound:chime-frame':{accent:'#9fdcff',rim:'#e3f6ff',fill:'rgba(9,22,40,.80)',radius:4,portraitRadius:6},
 'cosmetic:tideborne:pearlframe':{accent:'#7fe6e0',rim:'#d6fffb',fill:'rgba(6,28,38,.80)',radius:12,portraitRadius:27},
 'cosmetic:briarbound:verdant-frame':{accent:'#a6e38f',rim:'#e2ffd2',fill:'rgba(12,30,18,.80)',radius:9,portraitRadius:13},
 'cosmetic:amberglass:loop-frame':{accent:'#ffc878',rim:'#ffe9c2',fill:'rgba(38,18,8,.80)',radius:5,portraitRadius:8},
 'cosmetic:crimson-oath:oathguard':{accent:'#f08a92',rim:'#ffd3d6',fill:'rgba(36,9,14,.80)',radius:3,portraitRadius:5},
 'cosmetic:nightreaver:frame':{accent:'#a9b4ff',rim:'#dde2ff',fill:'rgba(12,13,34,.80)',radius:4,portraitRadius:6},
 'cosmetic:amethyst-sanctum:frame':{accent:'#cda4ff',rim:'#eedcff',fill:'rgba(24,12,40,.80)',radius:7,portraitRadius:10},
 'cosmetic:sunforged-crown:frame':{accent:'#ffd77a',rim:'#fff0c4',fill:'rgba(40,26,8,.82)',radius:6,portraitRadius:27},
};
/** The banner needs the full-height scene; shorter (compact) scenes keep the classic layout. */
export const STANDARD_SET_BANNER_MIN_HEIGHT=176;
export function standardSetBannerTheme(borderId:string|null|undefined,sceneHeight:number):StandardSetBannerTheme|undefined{
 return borderId&&sceneHeight>=STANDARD_SET_BANNER_MIN_HEIGHT?STANDARD_SET_BANNER_THEMES[borderId]:undefined;
}
export type BannerRect={x:number;y:number;w:number;h:number};
export const STANDARD_SET_BANNER_SIZE={w:156,h:151} as const;
/** Boxes in scene pixels. The banner keeps its size on wide scenes and only shrinks
 * when the scene is shorter or narrower than the 340x205 reference. */
export function standardSetBannerLayout(sceneWidth:number,sceneHeight:number){
 const k=Math.max(.5,Math.min(1.45,sceneWidth/340,sceneHeight/189));
 const w=STANDARD_SET_BANNER_SIZE.w*k,h=STANDARD_SET_BANNER_SIZE.h*k,x=(sceneWidth-w)/2,y=(sceneHeight-h)/2;
 const r=(dx:number,dy:number,rw:number,rh:number):BannerRect=>({x:x+dx*k,y:y+dy*k,w:rw*k,h:rh*k});
 return {k,plate:{x,y,w,h} as BannerRect,portrait:r(51,8,54,54),identity:r(5,65,146,44),rule:r(12,111,132,1.5),power:r(5,115,146,17),guild:r(5,132,146,15)};
}
/** Sheen and rim keyframes on the shared 0..1 loop. The sheen crosses twice per loop. */
export const STANDARD_SET_BANNER_LOOP_MS=16000;
export const STANDARD_SET_BANNER_SHEEN={phase:[0,.08,.14,.2,.58,.64,.7,1],opacity:[0,0,.5,0,0,.5,0,0],travel:[0,0,.5,1,0,.5,1,1]} as const;
const STEPS=33;
export const STANDARD_SET_BANNER_RIM_PHASE=Array.from({length:STEPS},(_,i)=>i/(STEPS-1));
export const STANDARD_SET_BANNER_RIM=STANDARD_SET_BANNER_RIM_PHASE.map(t=>.35+.5*(.5-.5*Math.cos(2*Math.PI*4*t)));
