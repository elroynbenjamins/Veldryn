/**
 * Hidden, read-only Bosses 2.0 tell/counterplay contract.
 * Called ONLY after the trusted storage owner validates a persisted Solo V2
 * encounter receipt. Structural kit validation is not an authorization token.
 * Does not alter fight outcomes, legacy dungeon snapshots or live UI.
 */
import type {CombatantDefinition,TargetRule} from '../types';
import {verifyPersistedEnemyKitsV2,type PersistedEnemyKitV2} from './enemy-kit-composer';

type CounterKindV2='ward_or_heal'|'interrupt_or_guard'|'shield_break'|'cleanse_or_ward';
type AuthoredCounterV2=Readonly<{
  name:string;kind:CounterKindV2;interruptible:boolean;target:TargetRule;
  minCastMs:number;tell:string;counter:string;fallback:string;
}>;
export const BOSS_COUNTERPLAY_CONTRACT_V2='boss-counterplay-v1' as const;
/**
 * Human-authored alternatives intentionally work with any class: all four
 * interruptible threats permit ward/healing/timing as a second response.
 * Text never requires a specific specialization, companion or rare item.
 */
const COUNTERS:Readonly<Record<string,AuthoredCounterV2>>={
 ROOT_V2_LIVING_BARK:{
  name:'Living Bark',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1100,tell:'The roots harden into bark.',
  counter:'Use smaller hits to break the short reflective bark shield.',
  fallback:'Hold burst damage for the exposed-heart window after bark fades.',
 },
 BELL_V2_SOUL_CURSE:{
  name:'Soul Curse',kind:'cleanse_or_ward',interruptible:false,target:'current_target',
  minCastMs:1200,tell:'A bell toll marks its next target.',
  counter:'Ward the shadow hit and manage the short healing penalty.',
  fallback:'Save major healing until the weakening hex expires.',
 },
 BELL_V2_VEIL_MIRROR:{
  name:'Veil Mirror',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1100,tell:'The bell catches light in a mirror.',
  counter:'Break the short shield with steady damage.',
  fallback:'Hold your strongest hit until the mirror fades.',
 },
 SOLAR_V2_SUNFALL:{
  name:'Sunfall',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1500,tell:'The buried sun begins to flare.',
  counter:'Interrupt Sunfall before its burn and brief exposure effect land.',
  fallback:'Ward the fire damage and recover before the exposed mark fades.',
 },
 SPHINX_V2_MIRAGE:{
  name:'Mirage Veil',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1100,tell:'Mirage images gather around the Sphinx.',
  counter:'Chip down the reflecting mirage with modest attacks.',
  fallback:'Delay burst damage until the mirror shield fades.',
 },
 BELLBEAST_V2_SHATTER:{
  name:'Glacial Shatter',kind:'interrupt_or_guard',interruptible:true,target:'current_target',
  minCastMs:1500,tell:'The Bellbeast winds up a glacial strike.',
  counter:'Interrupt the heavy cast and prevent the follow-up bleed.',
  fallback:'Guard the impact, then heal or cleanse the short bleed.',
 },
 CANTOR_V2_DISSONANCE:{
  name:'Deep Dissonance',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1400,tell:'The Cantor draws breath for a dissonant chorus.',
  counter:'Interrupt the chorus before the weakening note resolves.',
  fallback:'Ward the ice and outlast the short slowing, weakening effect.',
 },
 // World Boss V2 counters
 WB_HOLLOWROOT_V2_ROOT_GRASP:{
  name:'Deep Root Grasp',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1500,tell:'Ancient roots stir beneath the battlefield.',
  counter:'Interrupt the grasp before the entangling roots and slow land.',
  fallback:'Ward the nature damage and cleanse the root DoT early.',
 },
 WB_HOLLOWROOT_V2_BARK_SHELL:{
  name:'Ironbark Shell',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1100,tell:'The ancient hardens its bark into a reflective shell.',
  counter:'Break the short reflecting shell with steady attacks.',
  fallback:'Hold burst damage until the ironbark fades.',
 },
 WB_SUNSCAR_V2_MOLTEN_ERUPTION:{
  name:'Molten Eruption',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1400,tell:'Magma pools beneath the titan\'s feet.',
  counter:'Interrupt the eruption before the burn and exposure mark land.',
  fallback:'Ward the fire damage and heal through the short burn.',
 },
 WB_FROSTMARCH_V2_GLACIAL_HOWL:{
  name:'Glacial Howl',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1500,tell:'The sentinel draws in a frigid breath.',
  counter:'Interrupt the howl before the frost and slow take hold.',
  fallback:'Ward the ice and cleanse the deep frost DoT.',
 },
 WB_FROSTMARCH_V2_PERMAFROST:{
  name:'Permafrost Shell',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1000,tell:'A layer of permafrost crystallizes around the sentinel.',
  counter:'Chip through the frost shield with steady damage.',
  fallback:'Wait for the shell to fade before committing burst.',
 },
 // Party Event Boss V2 counters
 PE_V2_RALLY_CLEAVE:{
  name:'Rallying Cleave',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1200,tell:'The captain raises a blade above the formation.',
  counter:'Interrupt the cleave before the exposure debuff lands.',
  fallback:'Guard the physical hit and outlast the short vulnerability.',
 },
 PE_V2_IRON_BARRICADE:{
  name:'Iron Barricade',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1000,tell:'The captain braces behind a heavy shield.',
  counter:'Break the barricade with sustained damage.',
  fallback:'Wait for the shield to drop before using burst.',
 },
 PE_V2_RENDING_HOWL:{
  name:'Rending Howl',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1300,tell:'The alpha throws back its head to howl.',
  counter:'Interrupt the howl before the bleed is applied.',
  fallback:'Ward the physical hit and cleanse or heal the short bleed.',
 },
 PE_V2_HUNTER_LUNGE:{
  name:'Hunter Lunge',kind:'ward_or_heal',interruptible:true,target:'current_target',
  minCastMs:1000,tell:'The alpha crouches low, targeting the weakest.',
  counter:'Guard or ward before the execute-enhanced strike connects.',
  fallback:'Keep HP above the execute threshold to reduce bonus damage.',
 },
 PE_V2_RUNE_STORM:{
  name:'Rune Storm',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1500,tell:'Runes ignite in the air around the guardian.',
  counter:'Interrupt the storm before the arcane hit and damage penalty land.',
  fallback:'Ward the arcane damage and wait for the weakening to fade.',
 },
 PE_V2_STONE_HEART:{
  name:'Stone Heart',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:900,tell:'Stone hardens over the guardian\'s chest.',
  counter:'Break the stone shield with sustained attacks.',
  fallback:'Hold burst until the stone crumbles.',
 },
 PE_V2_SHADOW_ECHO:{
  name:'Shadow Echo',kind:'interrupt_or_guard',interruptible:true,target:'all_enemies',
  minCastMs:1400,tell:'Shadows ripple outward from the sentinel.',
  counter:'Interrupt the echo before the shadow damage and DoT land.',
  fallback:'Ward the shadow hit and cleanse the dissonance DoT.',
 },
 PE_V2_MIRROR_VEIL:{
  name:'Mirror Veil',kind:'shield_break',interruptible:false,target:'self',
  minCastMs:1100,tell:'Light twists around the sentinel into a mirror.',
  counter:'Break the mirror shield with steady damage.',
  fallback:'Delay burst damage until the veil fades.',
 },
};
const PHASES:Readonly<Record<string,{name:string;hpPct:number}>>={
 ROOT_V2_PHASE_70:{name:'Bark Awakens',hpPct:.70},
 ROOT_V2_PHASE_35:{name:'Heart Exposed',hpPct:.35},
 BELL_V2_PHASE_70:{name:'Echoing Toll',hpPct:.70},
 BELL_V2_PHASE_35:{name:'Shattered Veil',hpPct:.35},
 SOLAR_V2_PHASE_70:{name:'Solar Ascendance',hpPct:.70},
 SOLAR_V2_PHASE_35:{name:'Cracked Corona',hpPct:.35},
 SPHINX_V2_PHASE_70:{name:'Three Reflections',hpPct:.70},
 SPHINX_V2_PHASE_35:{name:'True Reflection',hpPct:.35},
 BELLBEAST_V2_PHASE_70:{name:'Resonant Ice',hpPct:.70},
 BELLBEAST_V2_PHASE_35:{name:'Shattered Horn',hpPct:.35},
 CANTOR_V2_PHASE_70:{name:'Broken Harmony',hpPct:.70},
 CANTOR_V2_PHASE_35:{name:'Final Echo',hpPct:.35},
 // World Boss V2 phases
 WB_HOLLOWROOT_V2_PHASE_70:{name:'Rootbound Awakening',hpPct:.70},
 WB_HOLLOWROOT_V2_PHASE_35:{name:'Ancient Heart Exposed',hpPct:.35},
 WB_SUNSCAR_V2_PHASE_70:{name:'Sun-Forged Fury',hpPct:.70},
 WB_SUNSCAR_V2_PHASE_35:{name:'Corona Collapse',hpPct:.35},
 WB_FROSTMARCH_V2_PHASE_70:{name:'Whiteout Surge',hpPct:.70},
 WB_FROSTMARCH_V2_PHASE_35:{name:'Sentinel\'s Last Stand',hpPct:.35},
 // Party Event Boss V2 phases
 PE_V2_CARAVAN_FORMATION:{name:'Caravan Formation',hpPct:.70},
 PE_V2_CARAVAN_LAST_STAND:{name:'Last Stand',hpPct:.35},
 PE_V2_NIGHTFALL_SHROUD:{name:'Nightfall Shroud',hpPct:.70},
 PE_V2_NIGHTFALL_LAST_HUNT:{name:'Last Hunt',hpPct:.35},
 PE_V2_WARD_IGNITION:{name:'Ward Ignition',hpPct:.70},
 PE_V2_WARD_FRACTURE:{name:'Ward Fracture',hpPct:.35},
 PE_V2_RELIQUARY_REFLECTION:{name:'Reliquary Reflection',hpPct:.70},
 PE_V2_RELIQUARY_SHATTER:{name:'Fractured Mirror',hpPct:.35},
};
type BossTraitPreviewV2=Readonly<{
 id:string;name:string;mechanic:string;counter:string;
}>;
/** Display-safe boss-exclusive traits; never send internal roll magnitudes. */
const BOSS_TRAITS:Readonly<Record<string,BossTraitPreviewV2>>={
 BOSS_EXP_ROOT:{id:'reflective_bark',name:'Reflective Bark',
  mechanic:'Its bark shield reflects a small portion of absorbed attacks.',
  counter:'Break the short shield carefully and save heavy hits for exposure.'},
 BOSS_EXP_BELL:{id:'weakening_hex',name:'Weakening Hex',
  mechanic:'Shadow curses briefly reduce damage and incoming healing.',
  counter:'Ward the hit and time important heals after the curse fades.'},
 BOSS_EXP_SOLAR:{id:'searing_exposure',name:'Searing Exposure',
  mechanic:'Sunfall applies a brief burn and increases follow-up damage taken.',
  counter:'Interrupt the readable flare or guard, ward and recover.'},
 BOSS_EXP_SPHINX:{id:'mirage_reflection',name:'Mirage Reflection',
  mechanic:'Mirage shields briefly reflect a fraction of absorbed hits.',
  counter:'Use steady attacks to strip the veil, then unleash burst.'},
 BOSS_EXP_BELLBEAST:{id:'rending_frost',name:'Rending Frost',
  mechanic:'A heavy glacial blow leaves a short physical bleed.',
  counter:'Interrupt or guard the strike; cleanse or heal the bleed.'},
 BOSS_EXP_CANTOR:{id:'chilling_dissonance',name:'Chilling Dissonance',
  mechanic:'Broken Harmony inflicts an ice DoT and briefly reduces attack speed.',
  counter:'Ward the ice; time cooldowns while the slow expires.'},
 // World Boss V2 traits
 BOSS_WB_HOLLOWROOT:{id:'ancient_rootweave',name:'Ancient Rootweave',
  mechanic:'Roots entangle the party, dealing nature damage and slowing attack speed. The ancient periodically grows a reflective bark shell.',
  counter:'Interrupt the root grasp and break the bark shell with steady damage.'},
 BOSS_WB_SUNSCAR:{id:'sunforged_carapace',name:'Sun-Forged Carapace',
  mechanic:'Molten eruptions burn the party and briefly increase damage taken. The titan shields itself with sun-forged plating.',
  counter:'Interrupt the eruption and push damage during the exposure window after phase transitions.'},
 BOSS_WB_FROSTMARCH:{id:'permafrost_shell',name:'Permafrost Shell',
  mechanic:'Glacial howls freeze the party, inflicting ice damage and reducing speed. The sentinel encases itself in permafrost.',
  counter:'Interrupt the howl and break the frost shell before the next phase.'},
 // Party Event Boss V2 traits
 PARTY_EVENT_BOSS_CARAVAN:{id:'roadbreaker_rally',name:'Roadbreaker Rally',
  mechanic:'Cleaving strikes expose the party to increased damage. The captain raises barricades for protection.',
  counter:'Interrupt the cleave and break the barricade with sustained pressure.'},
 PARTY_EVENT_BOSS_NIGHTFALL:{id:'nightfall_rend',name:'Nightfall Rend',
  mechanic:'Rending attacks bleed the party. The alpha lunges at weakened targets for bonus damage.',
  counter:'Interrupt the howl and keep HP above the execute threshold.'},
 PARTY_EVENT_BOSS_WARDS:{id:'runebound_ward',name:'Runebound Ward',
  mechanic:'Arcane storms weaken the party and the guardian shields itself in stone.',
  counter:'Interrupt the rune storm and break the stone heart shield.'},
 PARTY_EVENT_BOSS_RELIQUARY:{id:'reliquary_mirror',name:'Reliquary Mirror',
  mechanic:'Shadow echoes deal damage over time and the sentinel raises a mirror shield.',
  counter:'Interrupt the echo and break the mirror before burst windows.'},
};
export interface BossCounterplayPreviewV2 {
 readonly bossId:string;readonly bossName:string;
 readonly traits:readonly BossTraitPreviewV2[];
 readonly casts:readonly Readonly<{
  abilityId:string;name:string;castMs:number;target:TargetRule;
  interruptible:boolean;tell:string;counter:string;fallback:string;
 }>[];
 readonly phases:readonly Readonly<{phaseId:string;name:string;hpPercent:number}>[];
}
function fail(code:string):never{throw Error('combat_v2_boss_counterplay_'+code);}
const own=(obj:object,key:string)=>Object.prototype.hasOwnProperty.call(obj,key);

/** No raw stats, seeds, coefficients, probabilities or internal RNG here. */
export function projectPersistedBossCounterplayV2(
 baseEnemies:readonly CombatantDefinition[],
 stored:PersistedEnemyKitV2,
):readonly BossCounterplayPreviewV2[]{
 const verified=verifyPersistedEnemyKitsV2(baseEnemies,stored);
 if(stored.bossProfileVersion!==2)fail('counterplay_profile_not_selected');
 const output:BossCounterplayPreviewV2[]=[];
 for(let i=0;i<verified.enemies.length;i++){
  const boss=verified.enemies[i],base=baseEnemies[i];
  if(!boss.boss)continue;
  const existingAbilityIds=new Set(base.abilities.map(a=>a.id));
  const existingPhaseIds=new Set((base.phases??[]).map(p=>p.id));
  const authoredCasts=boss.abilities.filter(a=>!existingAbilityIds.has(a.id));
  const authoredPhases=(boss.phases??[]).filter(p=>!existingPhaseIds.has(p.id));
  if(authoredCasts.length<1||authoredPhases.length!==2)
    fail('incomplete_boss_mechanics');
  const casts=authoredCasts.map(a=>{
   if(!own(COUNTERS,a.id))fail('missing_cast_counter');
   const spec=COUNTERS[a.id];
   if(a.name!==spec.name||a.target!==spec.target||
      Boolean(a.interruptible)!==spec.interruptible||
      !Number.isSafeInteger(a.castTimeMs)||a.castTimeMs<spec.minCastMs||
      a.castTimeMs>5000||a.effects.length===0)
      fail('cast_counter_contract_mismatch');
   return {abilityId:a.id,name:spec.name,castMs:a.castTimeMs,
     target:a.target,interruptible:spec.interruptible,
     tell:spec.tell,counter:spec.counter,fallback:spec.fallback};
  });
  const phases=authoredPhases.map(p=>{
   if(!own(PHASES,p.id))fail('missing_phase_counter');
   const spec=PHASES[p.id];
   if(p.name!==spec.name||p.hpPct!==spec.hpPct||p.effects.length===0)
     fail('phase_counter_contract_mismatch');
   return {phaseId:p.id,name:spec.name,hpPercent:Math.round(p.hpPct*100)};
  });
  if(phases[0].hpPercent!==70||phases[1].hpPercent!==35)
    fail('phase_order_or_threshold');
  const familyTag=(boss.tags??[]).find(t=>t.startsWith('enemy-v2:boss-family:'));
  const traitKey=familyTag?boss.id+'_'+{
   broken_caravan:'CARAVAN',nightfall_hunt:'NIGHTFALL',
   broken_wards:'WARDS',lost_reliquary:'RELIQUARY',
  }[familyTag.slice('enemy-v2:boss-family:'.length)]!:boss.id;
  const trait=BOSS_TRAITS[traitKey];
  if(!trait||!boss.tags?.includes('enemy-v2:boss-trait:'+trait.id)||
     boss.tags.filter(tag=>tag.startsWith('enemy-v2:boss-trait:')).length!==1)
   fail('missing_or_duplicated_authored_boss_trait');
  output.push({bossId:boss.id,bossName:boss.name,casts,phases,
   traits:[{...trait}]});
 }
 return output;
}
