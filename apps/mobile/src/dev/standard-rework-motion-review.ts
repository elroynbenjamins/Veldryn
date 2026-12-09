import type {ProfileCosmeticRuntime,ProfileProceduralTrack,ProfileProceduralGlow} from '../theme/profile-cosmetic-runtime-v1';
import {STANDARD_REWORK_REPLACEMENTS} from '../core/profile-standard-rework';
// DEV-only choreography. No live registry import, grants, or release switches.
// Existing native clocks own animation and reduced-motion behavior; replace
// procedural shapes with approved collection-specific sprites before cutover.
const G=(x:number,y:number,size:number,periodMs:number,phaseMs:number):ProfileProceduralGlow=>({x,y,size,periodMs,phaseMs,peakOpacity:.86});
const T=(particle:ProfileProceduralTrack['particle'],points:ProfileProceduralTrack['points'],phase:number,width:number,maxDp:number,opacity:number,rotation:number,cycles:number):ProfileProceduralTrack=>({particle,points,phase,width,maxDp,opacity,rotation,cycles});
type Candidate=typeof STANDARD_REWORK_REPLACEMENTS[number];
const build=(key:Candidate['setKey'],effectName:string,accent:string,softAccent:string,effectPeriodMs:number,glows:ProfileCosmeticRuntime['glows'],tracks:ProfileCosmeticRuntime['tracks']):ProfileCosmeticRuntime=>{
 const row=STANDARD_REWORK_REPLACEMENTS.find(r=>r.setKey===key);
 if(!row)throw new Error('replacement motion missing reserved identity: '+key);
 return {borderId:row.borderId,fallbackBorderId:row.borderId,effectId:row.effectId,collection:row.setName,effectName,motionProfile:key,accent,softAccent,effectPeriodMs,glows,tracks};
};
export const STANDARD_REWORK_MOTION_REVIEW=[
 build('nightreaver','Moonlit Veil','#E0C9FF','#7750B8',12400,
 [G(.5,.045,8,3400,0),G(.965,.055,9,2900,620),G(.974,.5,7,3100,1200),G(.965,.945,9,3600,1860),G(.5,.955,8,3300,2460),G(.035,.945,9,3000,3080),G(.026,.5,7,3500,3700),G(.035,.055,9,3200,4300)],
 [T('arcane',[[.10,.81],[.14,.59],[.27,.39],[.35,.17]],8,.039,17,.68,-105,1),T('leaf',[[.91,.11],[.82,.29],[.86,.55],[.74,.81]],31,.033,15,.58,125,.9),T('arcane',[[.20,.73],[.27,.53],[.20,.33],[.32,.19]],51,.029,13,.54,-90,1.1),T('leaf',[[.76,.22],[.84,.39],[.77,.60],[.88,.89]],75,.025,11,.48,130,.85),T('firefly',[[.12,.88],[.19,.67],[.25,.45],[.33,.25]],94,.022,10,.42,0,1)]),
 build('amethyst-sanctum','Crystal Reverie','#E9B8FF','#9B42C5',13200,
 [G(.5,.048,8,3300,0),G(.962,.053,9,3100,570),G(.974,.5,8,3500,1160),G(.962,.947,9,2900,1770),G(.5,.952,8,3600,2350),G(.038,.947,9,3200,2990),G(.026,.5,8,3400,3650),G(.038,.053,9,3000,4280)],
 [T('arcane',[[.08,.88],[.19,.67],[.13,.41],[.26,.15]],5,.039,17,.68,150,1),T('arcane',[[.91,.86],[.80,.64],[.89,.38],[.76,.13]],28,.034,15,.61,-140,1.05),T('arcane',[[.23,.75],[.16,.54],[.25,.39],[.20,.18]],49,.028,13,.54,175,.9),T('firefly',[[.71,.70],[.84,.60],[.78,.40],[.92,.26]],72,.025,11,.48,0,1.1),T('firefly',[[.12,.76],[.21,.57],[.15,.35],[.28,.19]],96,.022,10,.42,0,1)]),
 build('sunforged-crown','Solar Ascendance','#FFF2B3','#D99531',11400,
 [G(.5,.047,9,3000,0),G(.965,.053,8,2800,570),G(.974,.5,7,3200,1160),G(.965,.947,8,3400,1760),G(.5,.953,9,3100,2360),G(.035,.947,8,2900,2960),G(.026,.5,7,3300,3550),G(.035,.053,8,3000,4200)],
 [T('ember',[[.09,.98],[.13,.78],[.22,.50],[.29,.23]],6,.039,17,.68,-65,1),T('ember',[[.91,.99],[.86,.76],[.92,.49],[.80,.19]],29,.034,15,.61,70,1.1),T('arcane',[[.16,.83],[.24,.65],[.18,.43],[.34,.24]],50,.029,13,.54,100,.9),T('ember',[[.76,.88],[.84,.69],[.79,.45],[.90,.24]],73,.026,12,.48,-75,1.05),T('firefly',[[.12,.92],[.20,.72],[.24,.48],[.32,.24]],97,.022,10,.42,0,1)]),
] as const;
export function standardReworkMotionReview(id:string){
 return STANDARD_REWORK_MOTION_REVIEW.find(row=>row.borderId===id);
}
