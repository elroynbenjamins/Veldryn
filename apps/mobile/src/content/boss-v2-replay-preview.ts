/**
 * Hidden-only, read-only Bosses 2.0 replay projection.
 * Input must originate from a server-verified persisted SOLO V2 encounter.
 * This projection is never a rules engine or an authority boundary.
 * No wall-clock extrapolation: countdown advances only with server replay cursor.
 */
import {BOSS_V2_CAST_IDS} from './boss-v2-preview-locales';

// Typed map kept distinct from game data. No user-authored ability name may be
// used to add UI authority or alter combat outcomes.
export const BOSS_V2_PRESENTATION_IDS:Readonly<Record<string,Readonly<{
 casts:readonly string[];phases:readonly string[];
}>>>={
 BOSS_EXP_ROOT:{casts:['ROOT_V2_LIVING_BARK'],
  phases:['ROOT_V2_PHASE_70','ROOT_V2_PHASE_35']},
 BOSS_EXP_BELL:{casts:['BELL_V2_SOUL_CURSE','BELL_V2_VEIL_MIRROR'],
  phases:['BELL_V2_PHASE_70','BELL_V2_PHASE_35']},
 BOSS_EXP_SOLAR:{casts:['SOLAR_V2_SUNFALL'],
  phases:['SOLAR_V2_PHASE_70','SOLAR_V2_PHASE_35']},
 BOSS_EXP_SPHINX:{casts:['SPHINX_V2_MIRAGE'],
  phases:['SPHINX_V2_PHASE_70','SPHINX_V2_PHASE_35']},
 BOSS_EXP_BELLBEAST:{casts:['BELLBEAST_V2_SHATTER'],
  phases:['BELLBEAST_V2_PHASE_70','BELLBEAST_V2_PHASE_35']},
 BOSS_EXP_CANTOR:{casts:['CANTOR_V2_DISSONANCE'],
  phases:['CANTOR_V2_PHASE_70','CANTOR_V2_PHASE_35']},
 // World Boss V2
 BOSS_WB_HOLLOWROOT:{casts:['WB_HOLLOWROOT_V2_ROOT_GRASP','WB_HOLLOWROOT_V2_BARK_SHELL'],
  phases:['WB_HOLLOWROOT_V2_PHASE_70','WB_HOLLOWROOT_V2_PHASE_35']},
 BOSS_WB_SUNSCAR:{casts:['WB_SUNSCAR_V2_MOLTEN_ERUPTION'],
  phases:['WB_SUNSCAR_V2_PHASE_70','WB_SUNSCAR_V2_PHASE_35']},
 BOSS_WB_FROSTMARCH:{casts:['WB_FROSTMARCH_V2_GLACIAL_HOWL','WB_FROSTMARCH_V2_PERMAFROST'],
  phases:['WB_FROSTMARCH_V2_PHASE_70','WB_FROSTMARCH_V2_PHASE_35']},
 // Party Event Boss V2
 PARTY_EVENT_BOSS_CARAVAN:{casts:['PE_V2_RALLY_CLEAVE','PE_V2_IRON_BARRICADE'],
  phases:['PE_V2_CARAVAN_FORMATION','PE_V2_CARAVAN_LAST_STAND']},
 PARTY_EVENT_BOSS_NIGHTFALL:{casts:['PE_V2_RENDING_HOWL','PE_V2_HUNTER_LUNGE'],
  phases:['PE_V2_NIGHTFALL_SHROUD','PE_V2_NIGHTFALL_LAST_HUNT']},
 PARTY_EVENT_BOSS_WARDS:{casts:['PE_V2_RUNE_STORM','PE_V2_STONE_HEART'],
  phases:['PE_V2_WARD_IGNITION','PE_V2_WARD_FRACTURE']},
 PARTY_EVENT_BOSS_RELIQUARY:{casts:['PE_V2_SHADOW_ECHO','PE_V2_MIRROR_VEIL'],
  phases:['PE_V2_RELIQUARY_REFLECTION','PE_V2_RELIQUARY_SHATTER']},
};
/** Frozen hidden preview version: UI rejects stale/forged cast rules rather
 * than displaying an incorrect interrupt affordance or countdown. */
const AUTHORED_CAST:Readonly<Record<string,{castMs:number;interruptible:boolean}>>={
 ROOT_V2_LIVING_BARK:{castMs:1200,interruptible:false},
 BELL_V2_SOUL_CURSE:{castMs:1350,interruptible:false},
 BELL_V2_VEIL_MIRROR:{castMs:1150,interruptible:false},
 SOLAR_V2_SUNFALL:{castMs:1800,interruptible:true},
 SPHINX_V2_MIRAGE:{castMs:1200,interruptible:false},
 BELLBEAST_V2_SHATTER:{castMs:2000,interruptible:true},
 CANTOR_V2_DISSONANCE:{castMs:1500,interruptible:true},
 // World Boss V2
 WB_HOLLOWROOT_V2_ROOT_GRASP:{castMs:1800,interruptible:true},
 WB_HOLLOWROOT_V2_BARK_SHELL:{castMs:1200,interruptible:false},
 WB_SUNSCAR_V2_MOLTEN_ERUPTION:{castMs:1600,interruptible:true},
 WB_FROSTMARCH_V2_GLACIAL_HOWL:{castMs:1700,interruptible:true},
 WB_FROSTMARCH_V2_PERMAFROST:{castMs:1100,interruptible:false},
 // Party Event Boss V2
 PE_V2_RALLY_CLEAVE:{castMs:1400,interruptible:true},
 PE_V2_IRON_BARRICADE:{castMs:1100,interruptible:false},
 PE_V2_RENDING_HOWL:{castMs:1500,interruptible:true},
 PE_V2_HUNTER_LUNGE:{castMs:1200,interruptible:true},
 PE_V2_RUNE_STORM:{castMs:1750,interruptible:true},
 PE_V2_STONE_HEART:{castMs:1050,interruptible:false},
 PE_V2_SHADOW_ECHO:{castMs:1650,interruptible:true},
 PE_V2_MIRROR_VEIL:{castMs:1250,interruptible:false},
};
export interface BossV2SafeCast {
 readonly abilityId:string;readonly castMs:number;readonly interruptible:boolean;
 // Authored source labels intentionally NOT used for client UI; localized IDs only.
 readonly name:string;readonly tell:string;readonly counter:string;readonly fallback:string;
}
export interface BossV2SafePreview{
 readonly bossId:string;readonly bossName:string;
 readonly casts:readonly BossV2SafeCast[];
 readonly phases:readonly {phaseId:string;name:string;hpPercent:number}[];
}
export interface BossV2ReplayEvent{
 readonly atMs:number;readonly type:string;
 readonly actorId?:string;readonly targetId?:string;
 readonly abilityId?:string;readonly interruptedAbilityId?:string;
}
export interface BossV2ReplayView{
 readonly currentCast:null|{abilityId:string;remainingMs:number;durationMs:number};
 readonly latestPhase:null|{phaseId:string;hpPercent:number};
 readonly currentAtMs:number;
}
const safeInt=(n:unknown)=>Number.isSafeInteger(n)&&(n as number)>=0;
export function projectBossV2Replay(
 preview:BossV2SafePreview|null,
 events:readonly BossV2ReplayEvent[],serverCursorMs:number,
):BossV2ReplayView|null{
 if(!preview||!Array.isArray(preview.casts)||!Array.isArray(preview.phases)||
    !Array.isArray(events)||events.length>5000||!safeInt(serverCursorMs)||
    serverCursorMs>180000)return null;
 if(typeof preview.bossId!=='string'||
    !Object.prototype.hasOwnProperty.call(BOSS_V2_PRESENTATION_IDS,preview.bossId))
    return null;
 const expected=BOSS_V2_PRESENTATION_IDS[preview.bossId];
 if(!expected||preview.casts.length!==expected.casts.length||
    preview.phases.length!==2||
    preview.casts.some((c,i)=>!c||typeof c!=='object'||
      c.abilityId!==expected.casts[i]||
      !(BOSS_V2_CAST_IDS as readonly string[]).includes(c.abilityId)||
      !Object.prototype.hasOwnProperty.call(AUTHORED_CAST,c.abilityId)||
      c.castMs!==AUTHORED_CAST[c.abilityId].castMs||
      c.interruptible!==AUTHORED_CAST[c.abilityId].interruptible)||
    preview.phases.some((p,i)=>!p||typeof p!=='object'||
      p.phaseId!==expected.phases[i]||
      p.hpPercent!==(i===0?70:35)))return null;
 let at=-1;
 let pending:null|{abilityId:string;startedAt:number;endsAt:number}=null;
 let latestPhase:null|{phaseId:string;hpPercent:number}=null;
 for(const event of events){
  if(!event||!safeInt(event.atMs)||event.atMs<at||event.atMs>180000)
   return null;
  at=event.atMs;
  if(event.atMs>serverCursorMs)continue;
  if(event.actorId===preview.bossId&&event.type==='cast_start'){
   const cast=preview.casts.find(c=>c.abilityId===event.abilityId);
   if(cast){
    pending={abilityId:cast.abilityId,startedAt:event.atMs,
     endsAt:event.atMs+cast.castMs};
   }
  }else if(event.actorId===preview.bossId&&
      event.type==='cast_complete'&&pending?.abilityId===event.abilityId){
   pending=null;
  }else if(event.type==='interrupt'&&event.targetId===preview.bossId&&
      pending?.abilityId===event.interruptedAbilityId){
   pending=null;
  }else if(event.actorId===preview.bossId&&
      (event.type==='death'||event.type==='down')){
   pending=null;
  }else if(event.actorId===preview.bossId&&event.type==='phase'){
   const phase=preview.phases.find(p=>p.phaseId===event.abilityId);
   if(phase)latestPhase={phaseId:phase.phaseId,hpPercent:phase.hpPercent};
  }
 }
 const currentCast=pending===null?null:{
  abilityId:pending.abilityId,
  durationMs:pending.endsAt-pending.startedAt,
  remainingMs:Math.max(0,pending.endsAt-serverCursorMs),
 };
 return {currentCast,latestPhase,currentAtMs:serverCursorMs};
}
