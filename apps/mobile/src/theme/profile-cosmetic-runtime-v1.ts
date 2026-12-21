import {STANDARD_REWORK_MOTION_REVIEW} from './profile-standard-replacement-motion';
import {standardReplacementFor} from '../core/profile-standard-replacement-catalogue';
export type ProfileParticleKind='arcane'|'snowflake'|'ember'|'leaf'|'firefly';
export type ProfileMotionProfile='frostbound'|'amberglass'|'briarbound'|'nightreaver'|'amethyst-sanctum'|'sunforged-crown';
export interface ProfileProceduralTrack{
 particle:ProfileParticleKind;points:readonly (readonly [number,number])[];phase:number;width:number;maxDp:number;opacity:number;rotation:number;cycles:number;
}
export interface ProfileProceduralGlow{x:number;y:number;size:number;periodMs:number;phaseMs:number;peakOpacity:number}
export interface ProfileCosmeticRuntime{
 borderId:string;fallbackBorderId:string;effectId:string;collection:string;effectName:string;motionProfile:ProfileMotionProfile;
 accent:string;softAccent:string;effectPeriodMs:number;glows:readonly ProfileProceduralGlow[];tracks:readonly ProfileProceduralTrack[];
}
const G=(x:number,y:number,size:number,periodMs:number,phaseMs:number,peakOpacity=.72):ProfileProceduralGlow=>({x,y,size,periodMs,phaseMs,peakOpacity});
const T=(particle:ProfileParticleKind,points:readonly (readonly [number,number])[],phase:number,width:number,maxDp:number,opacity:number,rotation:number,cycles:number):ProfileProceduralTrack=>({particle,points,phase,width,maxDp,opacity,rotation,cycles});
export const PROFILE_COSMETIC_RUNTIME:readonly ProfileCosmeticRuntime[]=[
 {borderId:'cosmetic:frostbound:chime-frame',fallbackBorderId:'dungeon:frostmarch:frostbound-chime',effectId:'effect_frostbound_winter_veil',collection:'Frostbound Chime',effectName:'Winter Veil',motionProfile:'frostbound',accent:'#D8F3FF',softAccent:'#73BEE6',effectPeriodMs:12600,
  glows:[G(0.5,0.05,8,3000,0,.86),G(0.97,0.045,7,2600,550,.86),G(0.975,0.48,8,3200,1000,.86),G(0.97,0.955,7,2700,1600,.86),G(0.5,0.95,9,3500,2200,.86),G(0.03,0.955,8,2800,2800,.86),G(0.025,0.48,9,3300,3500,.86),G(0.03,0.045,8,3000,4200,.86)],
  tracks:[
   T('snowflake',[[.13,-.06],[.18,.30],[.15,.68],[.20,1.05]],7,.039,17,.715,190,1),
   T('snowflake',[[.36,-.10],[.42,.28],[.38,.66],[.44,1.04]],28,.0293,13,.572,-230,1.15),
   T('snowflake',[[.62,-.08],[.57,.24],[.66,.61],[.61,1.06]],47,.0342,16,.65,260,.95),
   T('snowflake',[[.86,-.06],[.91,.22],[.84,.56],[.90,1.04]],69,.0268,12,.52,-190,1.2),
   T('snowflake',[[.72,.02],[.80,.19],[.88,.36],[.93,.58]],88,.022,10,.39,150,.8),
  ]},
 {borderId:'cosmetic:amberglass:loop-frame',fallbackBorderId:'dungeon:sunscar:amberglass-loop',effectId:'effect_amberglass_ember_motes',collection:'Amberglass Loop',effectName:'Ember Motes',motionProfile:'amberglass',accent:'#FFD58A',softAccent:'#D47A27',effectPeriodMs:10800,
  glows:[G(0.5,0.05,8,3000,0,.86),G(0.97,0.045,9,2600,500,.86),G(0.975,0.48,8,3300,1100,.86),G(0.97,0.955,9,2800,1700,.86),G(0.5,0.95,8,3500,2300,.86),G(0.03,0.955,9,3000,2900,.86),G(0.025,0.48,8,2700,3500,.86),G(0.03,0.045,7,3200,4100,.86)],
  tracks:[
   T('ember',[[.18,1.02],[.23,.78],[.30,.52],[.38,.28]],5,.0342,15,.715,-120,1),
   T('ember',[[.42,1.03],[.47,.76],[.55,.48],[.65,.18]],24,.0268,12,.585,160,1.15),
   T('ember',[[.69,1.02],[.72,.74],[.78,.46],[.86,.14]],44,.0317,13,.676,-180,.95),
   T('ember',[[.84,.88],[.88,.66],[.91,.43],[.95,.20]],63,.022,10,.468,130,1.25),
   T('arcane',[[.58,.80],[.69,.63],[.78,.42],[.88,.30]],87,.0195,9,.351,80,.75),
  ]},
 {borderId:'cosmetic:briarbound:verdant-frame',fallbackBorderId:'dungeon:asterfall:briarbound-frame',effectId:'effect_briarbound_verdant_whispers',collection:'Briarbound',effectName:'Verdant Whispers',motionProfile:'briarbound',accent:'#9DE59A',softAccent:'#3E9D63',effectPeriodMs:13200,
  glows:[G(0.5,0.05,8,3500,0,.86),G(0.97,0.045,9,2900,600,.86),G(0.975,0.48,8,3300,1200,.86),G(0.97,0.955,9,2800,1800,.86),G(0.5,0.95,8,3600,2500,.86),G(0.03,0.955,9,3100,3100,.86),G(0.025,0.48,8,3400,3800,.86),G(0.03,0.045,9,3000,4400,.86)],
  tracks:[
   T('leaf',[[.08,.10],[.24,.27],[.43,.44],[.60,.65]],8,.0415,18,.65,240,.75),
   T('leaf',[[.34,-.04],[.47,.22],[.60,.48],[.74,.78]],31,.0342,16,.585,-260,.85),
   T('leaf',[[.76,.04],[.83,.24],[.88,.48],[.82,.78]],54,.0293,13,.494,210,.95),
   T('firefly',[[.18,.72],[.31,.58],[.48,.47],[.66,.38]],70,.022,10,.546,0,1),
   T('firefly',[[.62,.82],[.72,.64],[.84,.43],[.93,.24]],92,.0195,9,.468,0,1.15),
  ]},
] as const;
/** Only standard frames use ornament anchors calibrated in artwork space. */
export function usesArtworkGlowAnchors(profile:ProfileMotionProfile){
 return profile==='frostbound'||profile==='amberglass'||profile==='briarbound'||profile==='nightreaver'||profile==='amethyst-sanctum'||profile==='sunforged-crown';
}
const renderRuntime=[...PROFILE_COSMETIC_RUNTIME,...STANDARD_REWORK_MOTION_REVIEW.filter(row=>standardReplacementFor('border',row.borderId))];
export const profileCosmeticRuntimeByBorder=new Map(renderRuntime.map(row=>[row.borderId,row]));
export const profileCosmeticRuntimeByEffect=new Map(renderRuntime.map(row=>[row.effectId,row]));
