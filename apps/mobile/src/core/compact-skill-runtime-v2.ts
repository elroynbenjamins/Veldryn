import type {NativeSupportOutputV2} from './native-solo-support-v2';
/** Versioned, server-compiled authored Skills 2.0 profile for the compact
 * idle and story engines. Direct and periodic damage/restoration, and encounter shields.
 * Includes bounded damage modifiers and explicitly interruptible story casts.
 * lane. Unsupported effect payloads are rejected by the server compiler rather
 * than silently dropped. */
import {treeDamageMultiplierV2,type TreeDamageChannelsV2,type TreeDamageChannelV2} from './stat-tree-stat-projection-v2';
import type {ClassId} from './types';
import {RESOURCE_BY_CLASS_V2,RESOURCE_CAP_V2,TRIGGERS_V2,type CombatV2Resource,type ResourceTriggerV2} from './class-resource-policy-v2';
const VERSION='compact-direct-skills-v2-20261211' as const;
export type CompactDamageV2={coeff:number;channel:TreeDamageChannelV2;executeBelowHpPct?:number;executeBonus?:number;critMultiplierBonus?:number;additionalExecuteBelowHpPct?:number;additionalExecuteBonus?:number;criticalDamageBonusVsMarked?:number;criticalHitBonusVsMarked?:number;bonusVsDebuffed?:number};
export type CompactDotV2=CompactDamageV2&{durationMs:number;tickMs:number};
export type CompactSpendV2={spend:'all'|number;bonusPerStack:number};
export type CompactStatBonusV2={hp:number;attack:number;defense:number;healing:number;accuracy:number;speed:number;critChance:number;critMultiplier:number};
export type CompactModifierV2={subject:'self'|'enemy';tag:'damage_done'|'damage_taken'|'crit'|'crit_taken'|'evasion'|'haste'|'healing_received'|'defense_pct';value:number;durationMs:number;authoredDebuff?:true};
export type CompactSkillV2={id:string;name:string;cooldownMs:number;priority:number;castTimeMs?:number;damage:readonly CompactDamageV2[];selfHealCoeff?:number;selfShieldCoeff?:number;lifestealPct?:number;consumeOwnedDotFraction?:number;dots?:readonly CompactDotV2[];modifiers?:readonly CompactModifierV2[];interrupt?:true;interruptOnly?:true;taunt?:true;totem?:true;resourceSpend?:CompactSpendV2};
export type CompactSupportEffectV2={kind:'heal'|'shield'|'hot';coeff:number;reflectPct?:number;partyShield?:true;belowHpPct?:number;bonus?:number;durationMs?:number;tickMs?:number};
export type CompactSupportSkillV2={id:string;name:string;cooldownMs:number;priority:number;castTimeMs?:number;condition:'always'|'below50'|'below80'|'threatened';effects:readonly CompactSupportEffectV2[];modifiers?:readonly CompactModifierV2[];resourceSpend?:CompactSpendV2};
export type CompactSkillProfileV2={version:typeof VERSION;classId:ClassId;direct:readonly CompactSkillV2[];support?:readonly CompactSupportSkillV2[];timedSupport?:true;dawnMendHuntTimeline?:true;offenseCapstoneTimeline?:true;rhythmEvadeTimeline?:true;knifeTalentTimeline?:true;guardTauntTimeline?:true;dreadStoryTimeline?:true;bastionStoryTimeline?:true;supportStoryTimeline?:true;timedSupportModifiers?:true;statBonus?:CompactStatBonusV2;resource?:CombatV2Resource;passiveRanks?:Readonly<Record<string,number>>;capstoneId?:string;selectedIds:readonly string[];unresolved:readonly string[]};
export const COMPACT_SKILL_VERSION_V2=VERSION;
const channels=new Set(['physical','fire','ice','shadow','arcane','nature']);
const validTiming=(duration:unknown,tick:unknown)=>typeof duration==='number'&&Number.isSafeInteger(duration)&&duration>=500&&duration<=60000&&typeof tick==='number'&&Number.isSafeInteger(tick)&&tick>=500&&tick<=duration&&Math.floor(duration/tick)<=60;
const validSpend=(s:CompactSpendV2|undefined)=>s===undefined||!!s&&(s.spend==='all'||Number.isSafeInteger(s.spend)&&s.spend>=1&&s.spend<=5)&&Number.isFinite(s.bonusPerStack)&&s.bonusPerStack>=0&&s.bonusPerStack<=.12;
const safeId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const invalidCompactModifierV2=(e:CompactModifierV2)=>!e||!['self','enemy'].includes(e.subject)||!['damage_done','damage_taken','crit','crit_taken','evasion','haste','healing_received','defense_pct'].includes(e.tag)||e.tag==='evasion'&&(e.subject!=='self'||e.value<0||e.value>.15)||e.tag==='haste'&&(e.value<-.2||e.value>.2)||(e.tag==='healing_received'||e.tag==='defense_pct')&&(e.subject!=='self'||e.value<0||e.value>.3)||!Number.isFinite(e.value)||Math.abs(e.value)>.5||!Number.isSafeInteger(e.durationMs)||e.durationMs<500||e.durationMs>60000;
export function assertCompactSkillsV2(profile:CompactSkillProfileV2,classId:string){
 if(!profile||profile.version!==VERSION||profile.classId!==classId||!Array.isArray(profile.direct)||profile.direct.length>3||!Array.isArray(profile.selectedIds)||profile.selectedIds.length>3||new Set(profile.selectedIds).size!==profile.selectedIds.length||!profile.selectedIds.every(safeId)||!Array.isArray(profile.unresolved)||profile.unresolved.length>32||!profile.unresolved.every(x=>typeof x==='string'&&x.length<=160))throw Error('invalid_compact_skill_profile');
 if(profile.resource!==undefined&&profile.resource!==RESOURCE_BY_CLASS_V2[profile.classId])throw Error('invalid_compact_resource');
 if(profile.statBonus!==undefined){const b=profile.statBonus;const bounded=(v:number,lo:number,hi:number)=>Number.isFinite(v)&&v>=lo&&v<=hi;
  if(!bounded(b.hp,-.100001,.150001)||!bounded(b.attack,-.100001,.150001)||!bounded(b.defense,-.100001,.200001)||!bounded(b.healing,-.100001,.150001)||!bounded(b.accuracy,-200/1400,200/1400)||!bounded(b.speed,-.5,.5)||!bounded(b.critChance,-.75,.75)||!bounded(b.critMultiplier,-2,2))throw Error('invalid_compact_stat_bonus');}
 if(new Set(profile.direct.map(x=>x.id)).size!==profile.direct.length)throw Error('invalid_compact_skill_profile');
 for(const s of profile.direct){
  if(!safeId(s.id)||!profile.selectedIds.includes(s.id)||typeof s.name!=='string'||s.name.length>100||!Number.isSafeInteger(s.cooldownMs)||s.cooldownMs<1200||s.cooldownMs>60000||s.castTimeMs!==undefined&&(!Number.isSafeInteger(s.castTimeMs)||s.castTimeMs<0||s.castTimeMs>5000)||!Number.isFinite(s.priority)||!Array.isArray(s.damage)||(!s.damage.length&&!s.dots?.length&&!s.modifiers?.length&&!s.interrupt)||s.damage.length>8||s.damage.some((e:CompactDamageV2)=>!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||!channels.has(e.channel)||e.executeBelowHpPct!==undefined&&(!Number.isFinite(e.executeBelowHpPct)||e.executeBelowHpPct<=0||e.executeBelowHpPct>.75)||e.executeBonus!==undefined&&(!Number.isFinite(e.executeBonus)||e.executeBonus<0||e.executeBonus>.5)))throw Error('invalid_compact_skill_profile');
  if(s.damage.some((e:CompactDamageV2)=>e.critMultiplierBonus!==undefined&&(!Number.isFinite(e.critMultiplierBonus)||e.critMultiplierBonus<0||e.critMultiplierBonus>.5)))throw Error('invalid_compact_crit_multiplier_bonus');
  if(s.damage.some((e:CompactDamageV2)=>(e.additionalExecuteBelowHpPct===undefined)!==(e.additionalExecuteBonus===undefined)||e.additionalExecuteBonus!==undefined&&(profile.classId!=='RAVAGER'||e.additionalExecuteBelowHpPct!==.30||!Number.isFinite(e.additionalExecuteBonus)||e.additionalExecuteBonus<0||e.additionalExecuteBonus>.15)))throw Error('invalid_compact_additional_execute');
  if(s.damage.some((e:CompactDamageV2)=>[e.criticalDamageBonusVsMarked,e.criticalHitBonusVsMarked].some(v=>v!==undefined)&&(profile.classId!=='WAYFINDER'||s.damage.length!==1||e.criticalDamageBonusVsMarked!==undefined&&(!Number.isFinite(e.criticalDamageBonusVsMarked)||e.criticalDamageBonusVsMarked<0||e.criticalDamageBonusVsMarked>.20)||e.criticalHitBonusVsMarked!==undefined&&(!Number.isFinite(e.criticalHitBonusVsMarked)||e.criticalHitBonusVsMarked<0||e.criticalHitBonusVsMarked>.15))||e.bonusVsDebuffed!==undefined&&(profile.classId!=='HEXWEAVER'||s.damage.length!==1||!Number.isFinite(e.bonusVsDebuffed)||e.bonusVsDebuffed<0||e.bonusVsDebuffed>.20)))throw Error('invalid_compact_conditional_damage');
  if(Array.isArray(s.modifiers)&&s.modifiers.some((m:CompactModifierV2)=>m.authoredDebuff!==undefined&&(m.authoredDebuff!==true||m.subject!=='enemy')))throw Error('invalid_compact_debuff_provenance');
  if(s.consumeOwnedDotFraction!==undefined&&(profile.classId!=='HEXWEAVER'||s.damage.length!==1||!Number.isFinite(s.consumeOwnedDotFraction)||s.consumeOwnedDotFraction<=0||s.consumeOwnedDotFraction>.5))throw Error('invalid_compact_dot_consumption');
  if(s.lifestealPct!==undefined&&(!['DREADGUARD','HEXWEAVER'].includes(profile.classId)||s.damage.length!==1||!Number.isFinite(s.lifestealPct)||s.lifestealPct<=0||s.lifestealPct>.20))throw Error('invalid_compact_lifesteal');
  if(s.selfShieldCoeff!==undefined&&(profile.classId!=='IRONWARDEN'||!s.modifiers?.length||!Number.isFinite(s.selfShieldCoeff)||s.selfShieldCoeff<=0||s.selfShieldCoeff>2))throw Error('invalid_compact_direct_self_shield');
  if(s.selfHealCoeff!==undefined&&(!s.damage.length||!Number.isFinite(s.selfHealCoeff)||s.selfHealCoeff<=0||s.selfHealCoeff>2))throw Error('invalid_compact_direct_self_heal');
  if(s.totem!==undefined&&(s.totem!==true||profile.classId!=='STONECALLER'||!profile.supportStoryTimeline||!/^SC_THUNDER:v2:[0-2]$/.test(s.id)||s.name!=='Thunder Totem'))throw Error('invalid_compact_totem');
  if(!validSpend(s.resourceSpend)||s.resourceSpend&&!profile.resource||s.taunt!==undefined&&s.taunt!==true)throw Error('invalid_compact_resource_spend');
  if(s.interrupt!==undefined&&s.interrupt!==true||s.interruptOnly!==undefined&&(s.interruptOnly!==true||s.interrupt!==true))throw Error('invalid_compact_interrupt');
  if(s.modifiers!==undefined&&(!Array.isArray(s.modifiers)||s.modifiers.length>8||s.modifiers.some(invalidCompactModifierV2)))throw Error('invalid_compact_modifier');
  if(s.dots!==undefined&&(!Array.isArray(s.dots)||s.dots.length>8||s.dots.some((e:CompactDotV2)=>!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||!channels.has(e.channel)||!validTiming(e.durationMs,e.tickMs))))throw Error('invalid_compact_dot');
 }
 if(profile.rhythmEvadeTimeline!==undefined&&(profile.rhythmEvadeTimeline!==true||profile.classId!=='KNIFE_DANCER'||profile.resource!=='rhythm'))throw Error('invalid_compact_rhythm_timeline');
 if(profile.supportStoryTimeline!==undefined&&(profile.supportStoryTimeline!==true||!(profile.classId==='STONECALLER'&&profile.resource==='resonance'||profile.classId==='DAWNKEEPER'&&profile.resource==='radiance')))throw Error('invalid_compact_support_story_timeline');
 if(profile.bastionStoryTimeline!==undefined&&(profile.bastionStoryTimeline!==true||profile.classId!=='BASTION'||profile.resource!=='barrier'))throw Error('invalid_compact_bastion_timeline');
 if(profile.dreadStoryTimeline!==undefined&&(profile.dreadStoryTimeline!==true||profile.classId!=='DREADGUARD'))throw Error('invalid_compact_dread_timeline');
 if(profile.guardTauntTimeline!==undefined&&(profile.guardTauntTimeline!==true||profile.classId!=='IRONWARDEN'||profile.resource!=='guard'))throw Error('invalid_compact_guard_timeline');
 if(profile.guardTauntTimeline&&Object.entries(profile.passiveRanks??{}).some(([id,rank])=>!id.startsWith('v2:passive:ironwarden:')||!Number.isSafeInteger(rank)||rank<1||rank>3))throw Error('invalid_compact_guard_talents');
 if(profile.knifeTalentTimeline!==undefined&&(profile.knifeTalentTimeline!==true||!profile.rhythmEvadeTimeline))throw Error('invalid_compact_knife_talents');
 if(profile.knifeTalentTimeline&&Object.entries(profile.passiveRanks??{}).some(([id,rank])=>!id.startsWith('v2:passive:knife_dancer:')||!Number.isSafeInteger(rank)||rank<1||rank>3))throw Error('invalid_compact_knife_talents');
 if(profile.offenseCapstoneTimeline!==undefined&&(profile.offenseCapstoneTimeline!==true||!['WAYFINDER','HEXWEAVER','RAVAGER'].includes(profile.classId)))throw Error('invalid_compact_offense_capstone_timeline');
 if(profile.timedSupportModifiers!==undefined&&profile.timedSupportModifiers!==true)throw Error('invalid_compact_support_modifier_timeline');
 if(profile.timedSupport!==undefined&&profile.timedSupport!==true)throw Error('invalid_compact_support_profile');
 if(profile.support!==undefined){
  if(!Array.isArray(profile.support)||profile.support.length+profile.direct.length>3||new Set([...profile.direct,...profile.support].map(s=>s.id)).size!==profile.direct.length+profile.support.length)throw Error('invalid_compact_support_profile');
  for(const s of profile.support){
   if(s.modifiers!==undefined&&(!profile.timedSupportModifiers||!Array.isArray(s.modifiers)||s.modifiers.length>8||s.modifiers.some((m:CompactModifierV2)=>invalidCompactModifierV2(m)||m.subject!=='self'||m.authoredDebuff!==undefined)))throw Error('invalid_compact_support_modifier');
   if(!validSpend(s.resourceSpend)||s.resourceSpend&&!profile.resource)throw Error('invalid_compact_resource_spend');
   if(!safeId(s.id)||!profile.selectedIds.includes(s.id)||typeof s.name!=='string'||s.name.length>100||!Number.isSafeInteger(s.cooldownMs)||s.cooldownMs<1200||s.cooldownMs>60000||s.castTimeMs!==undefined&&(!Number.isSafeInteger(s.castTimeMs)||s.castTimeMs<0||s.castTimeMs>5000)||!Number.isFinite(s.priority)||!['always','below50','below80','threatened'].includes(s.condition)||!Array.isArray(s.effects)||!s.effects.length||s.effects.length>8||s.effects.some((e:CompactSupportEffectV2)=>!['heal','shield','hot'].includes(e.kind)||e.reflectPct!==undefined&&(profile.classId!=='IRONWARDEN'||e.kind!=='shield'||!Number.isFinite(e.reflectPct)||e.reflectPct<=0||e.reflectPct>.5)||e.partyShield!==undefined&&(e.partyShield!==true||profile.classId!=='BASTION'||e.kind!=='shield')||e.kind==='hot'&&(!profile.timedSupport||!validTiming(e.durationMs,e.tickMs))||!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||e.belowHpPct!==undefined&&(!Number.isFinite(e.belowHpPct)||e.belowHpPct<0||e.belowHpPct>.75)||e.bonus!==undefined&&(!Number.isFinite(e.bonus)||e.bonus<0||e.bonus>.4)))throw Error('invalid_compact_support_profile');
  }
 }
 // The mixed hunt lane may omit the entire Radiance story timeline along
 // with its unsupported resource spends. Dawn Mend's reviewed timed heal is
 // independent of Radiance; keep this marker only with the exact legal cast.
 // Resource-bearing profiles still require the original story timeline.
 if(profile.dawnMendHuntTimeline!==undefined&&(profile.dawnMendHuntTimeline!==true||profile.classId!=='DAWNKEEPER'||profile.timedSupport!==true||profile.resource!==undefined&&!profile.supportStoryTimeline||!profile.support?.some(reviewedDawnMendCastV2)))throw Error('invalid_compact_dawn_mend_hunt_timeline');
 return profile;
}
/** A saved profile is a receipt, not permission to discard authored effects.
 * Keep this check at the simulation boundary as well as the server compiler:
 * old in-flight hunts and reloaded receipts must fail with the same reason. */
/** Capstones whose whole effect is an encounter-local proc in
 * compactTriggerSkillProcV2. They introduce no timeline of their own and no new
 * combat mechanic, so the hunt planner supports them as-is; the gate existed only
 * because the allowlist was keyed to the two reviewed timelines. Matched by suffix,
 * exactly as the runtime matches them, so a class re-skin keeps working.
 * HUNT ONLY. The story lane drives its own encounter and does not run these procs,
 * and combat-power.ts asserts that rejection, so the allowance is lane-scoped: the
 * other entries here are each conditioned on a timeline, and this one needs the
 * same discipline rather than widening both lanes at once.
 * A capstone with NO runtime implementation must NOT be listed here: it would pass
 * validation and then silently do nothing (v2:capstone:dreadguard:blood_oath). */
const LEGACY_PROC_ONLY_CAPSTONE_SUFFIXES_V2=[':unbroken_trail',':perfect_aim',':void_surge'] as const;
/** Newly frozen profiles opt into corrected, exact-ID proc semantics. Old
 * snapshots keep their historical rules so partial claims do not recalculate
 * an already-started hunt with a different kill boundary. */
function compactOffenseCapstoneSupportedV2(profile:CompactSkillProfileV2,lane:'hunt'|'story'){
 if(!profile.offenseCapstoneTimeline)return lane==='hunt'&&LEGACY_PROC_ONLY_CAPSTONE_SUFFIXES_V2.some(suffix=>profile.capstoneId?.endsWith(suffix));
 if(profile.classId==='RAVAGER'&&profile.capstoneId==='v2:capstone:ravager:final_verdict')return true;
 if(profile.classId==='RAVAGER'&&profile.resource==='fury'&&profile.capstoneId==='v2:capstone:ravager:unbound_fury')return lane==='story';
 // Endless Weave counts original direct spell hits, not basic strikes or ticks.
 if(profile.classId==='HEXWEAVER'&&profile.resource==='threads'&&profile.capstoneId==='v2:capstone:hexweaver:endless_weave')return profile.direct.every(s=>s.damage.length<=1);
 if(profile.direct.some(skill=>skill.damage.length>1))return false;
 return profile.classId==='WAYFINDER'&&profile.resource==='focus'&&['v2:capstone:wayfinder:perfect_aim','v2:capstone:wayfinder:unbroken_trail'].includes(profile.capstoneId??'')||profile.classId==='HEXWEAVER'&&profile.resource==='threads'&&profile.capstoneId==='v2:capstone:hexweaver:void_surge';
}

// Dawn Mend uses the ordinary timed-support clock; the story resource
// timeline is not needed to schedule and complete a resource-free heal.
const reviewedDawnMendCastV2=(skill:CompactSupportSkillV2)=>skill.name==='Dawn Mend'&&/^DK_HEAL:v2:[0-2]$/.test(skill.id)&&skill.castTimeMs===500&&skill.condition==='below50'&&skill.effects.every(e=>e.kind==='heal'||e.kind==='hot');
const reviewedHuntSupportCastV2=(profile:CompactSkillProfileV2,skill:CompactSupportSkillV2)=>profile.dawnMendHuntTimeline===true&&reviewedDawnMendCastV2(skill);
export function assertCompactRuntimeSupportV2(profile:CompactSkillProfileV2,lane:'hunt'|'story'){
 assertCompactSkillsV2(profile,profile.classId);
 const unsupported=(reason:string):never=>{throw Error('combat_v2_compact_unsupported_'+reason);};
 if(profile.unresolved.length)unsupported('effects:'+profile.unresolved.join(','));
 const ironStory=profile.guardTauntTimeline===true&&lane==='story';
 const dreadStory=lane==='story'&&profile.dreadStoryTimeline===true&&profile.resource==='dread';
 const bastionStory=lane==='story'&&profile.bastionStoryTimeline===true&&profile.resource==='barrier';
 const supportStory=lane==='story'&&profile.supportStoryTimeline===true;
 const ironDirectHunt=lane==='hunt'&&compactDirectGuardTimelineV2(profile);
 const ironSupportHunt=lane==='hunt'&&compactGuardSupportTimelineV2(profile);
 if(profile.capstoneId&&!(profile.knifeTalentTimeline&&['v2:capstone:knife_dancer:scarlet_crescendo','v2:capstone:knife_dancer:silent_answer'].includes(profile.capstoneId))&&!((ironStory||ironDirectHunt)&&['v2:capstone:ironwarden:oathkeeper','v2:capstone:ironwarden:runic_retribution'].includes(profile.capstoneId))&&!(dreadStory&&(profile.capstoneId==='v2:capstone:dreadguard:dread_dominion'||profile.capstoneId==='v2:capstone:dreadguard:blood_oath'&&!(profile.support??[]).some(s=>s.resourceSpend&&(s.resourceSpend.spend==='all'||s.resourceSpend.spend>=3))))&&!(bastionStory&&['v2:capstone:bastion:immovable','v2:capstone:bastion:sheltering_wall'].includes(profile.capstoneId)&&!(profile.support??[]).some(s=>s.effects.filter(e=>e.kind==='shield').length>1)&&!profile.direct.some(s=>s.selfShieldCoeff))&&!(supportStory&&(profile.classId==='DAWNKEEPER'&&profile.capstoneId==='v2:capstone:dawnkeeper:dawn_renewal'&&!(profile.support??[]).some(s=>s.effects.filter(e=>e.kind==='heal').length>1)||profile.classId==='STONECALLER'&&profile.capstoneId==='v2:capstone:stonecaller:ritual_surge'))&&!compactOffenseCapstoneSupportedV2(profile,lane))unsupported('capstone:'+profile.capstoneId);
 const wayfinderSingleHit=profile.classId==='WAYFINDER'&&profile.resource==='focus'&&profile.direct.every(skill=>skill.damage.length<=1);
 const storyHpTalent=lane==='story'&&profile.offenseCapstoneTimeline===true;
 const furyStory=lane==='story'&&profile.classId==='RAVAGER'&&profile.resource==='fury'&&profile.offenseCapstoneTimeline===true&&!(profile.support??[]).some(s=>s.resourceSpend);
 const hexThreadTimeline=profile.classId==='HEXWEAVER'&&profile.resource==='threads'&&profile.offenseCapstoneTimeline===true&&!(profile.support??[]).some(skill=>skill.resourceSpend);
 const reviewedKnifeTalents=new Set(['chain_keeper','perfect_point','light_steps','endless_dance','critical_tempo','exit_wound','countercraft'].map(n=>'v2:passive:knife_dancer:'+n));
 const reviewedIronTalents=new Set(['firm_challenge','tempered_edge','rune_sparks','steady_guard','last_bastion','stand_together','vengeful_rhythm'].map(n=>'v2:passive:ironwarden:'+n));
 // Firm Challenge is threat-only: a solo enemy has no other target. The
 // party engine retains its authored threat coefficient. Ability-scoped
 // Tempered Edge and Rune Sparks are already baked into the compiled effects.
 if(Object.entries(profile.passiveRanks??{}).some(([id,rank])=>rank>0&&!(wayfinderSingleHit&&id==='v2:passive:wayfinder:relentless_arrows'&&Number.isSafeInteger(rank)&&rank<=3)&&!(profile.classId==='WAYFINDER'&&profile.offenseCapstoneTimeline===true&&id==='v2:passive:wayfinder:trail_sense'&&Number.isSafeInteger(rank)&&rank<=3)&&!(storyHpTalent&&Number.isSafeInteger(rank)&&rank<=3&&(profile.classId==='WAYFINDER'&&profile.resource==='focus'&&id==='v2:passive:wayfinder:second_wind'||profile.classId==='HEXWEAVER'&&profile.resource==='threads'&&id==='v2:passive:hexweaver:calm_mind'))&&!(dreadStory&&['pain_dividend','scar_pact','oppressive_gaze','unbroken_will','predator','dark_presence'].some(n=>id==='v2:passive:dreadguard:'+n)&&Number.isSafeInteger(rank)&&rank<=3)&&!(bastionStory&&['immovability','seismic_guard','unbroken_line','heavy_presence'].some(n=>id==='v2:passive:bastion:'+n)&&Number.isSafeInteger(rank)&&rank<=3)&&!(supportStory&&profile.classId==='STONECALLER'&&['echo_flow','harmonic_circle'].some(n=>id==='v2:passive:stonecaller:'+n)&&Number.isSafeInteger(rank)&&rank<=3)&&!(furyStory&&['adrenaline','relentless','unchained'].some(n=>id==='v2:passive:ravager:'+n)&&Number.isSafeInteger(rank)&&rank<=3)&&!(hexThreadTimeline&&['v2:passive:hexweaver:thread_focus','v2:passive:hexweaver:void_memory'].includes(id)&&Number.isSafeInteger(rank)&&rank<=3)&&!(profile.knifeTalentTimeline&&reviewedKnifeTalents.has(id))&&!((ironStory||ironDirectHunt||ironSupportHunt&&['firm_challenge','tempered_edge','rune_sparks','steady_guard','last_bastion'].some(n=>id==='v2:passive:ironwarden:'+n))&&reviewedIronTalents.has(id))))unsupported('reactive_or_conditional_passive');
 // Direct casts use a real completion window in both planners. Dawn Mend
 // uses the reviewed delayed HP-aware support completion clock in new hunts;
 // other cast types retain the existing review gate and frozen profiles keep
 // their old behavior.
 if((profile.support??[]).some(skill=>(skill.castTimeMs??0)>0&&(!profile.timedSupport||lane==='hunt'&&!reviewedHuntSupportCastV2(profile,skill))))unsupported('cast_time');
 if(lane==='hunt'){
  if(profile.direct.some(s=>s.totem))unsupported('totem_timeline');
  if(profile.support?.some(s=>s.modifiers?.length))unsupported('support_modifier_timeline');
  if(profile.timedSupportModifiers&&profile.direct.some(s=>s.modifiers?.some(m=>m.tag==='healing_received'||m.tag==='defense_pct')))unsupported('self_modifier_timeline');
  const directGuard=compactDirectGuardTimelineV2(profile);
  if((profile.direct.some(skill=>skill.selfShieldCoeff)||(profile.support??[]).some(skill=>skill.effects.some(e=>e.reflectPct)))&&!compactGuardSupportTimelineV2(profile))unsupported('shield_timeline');
  if(profile.direct.some(skill=>skill.interrupt||skill.taunt&&!directGuard))unsupported('interrupt_or_taunt');
  // Ordinary enemy pressure is normalized, not a per-strike critical roll.
  if(profile.direct.some(skill=>skill.modifiers?.some(m=>m.subject==='enemy'&&m.tag==='crit'||m.subject==='self'&&m.tag==='crit_taken')))unsupported('incoming_critical_timeline');
  if(profile.direct.length&&profile.support?.length&&[...profile.direct,...profile.support].some(skill=>skill.resourceSpend))unsupported('split_resource');
  if(profile.support?.some(skill=>skill.resourceSpend)&&profile.resource&&!['barrier','radiance','resonance'].includes(profile.resource))unsupported('support_resource_timeline');
  if(profile.direct.some(skill=>skill.resourceSpend)&&profile.resource&&TRIGGERS_V2[profile.resource].some(trigger=>['damage_taken','evade','taunt','interrupt','shield_absorb','shield_granted','effective_heal'].includes(trigger)&&!(trigger==='evade'&&profile.rhythmEvadeTimeline)&&!directGuard))unsupported('resource_timeline');
 }
 return profile;
}
/** A legally saved build must never stop a player from starting combat merely
 * because this runtime cannot execute part of it yet. The server compiles the
 * whole authored selection, then projects the subset a lane can run faithfully
 * and reports what it set aside, so every engine keeps asserting FULL support
 * on the profile it actually receives: no capability check is relaxed and no
 * caller gains a bypass. Shape and payload validation stay hard failures,
 * because those mean a profile the server could not compile or did not author,
 * not a build whose mechanics are merely unimplemented.
 * Each reduction is driven by the assertion's own reason and must remove that
 * cause; an unknown or repeating reason is rethrown rather than looped over,
 * so a new capability gate cannot be silently degraded into nothing. */
export type CompactRuntimeProjectionV2={profile:CompactSkillProfileV2;omitted:readonly string[]};
export function projectCompactRuntimeSupportV2(profile:CompactSkillProfileV2,lane:'hunt'|'story'):CompactRuntimeProjectionV2{
 assertCompactSkillsV2(profile,profile.classId);
 let next:CompactSkillProfileV2=JSON.parse(JSON.stringify(profile));
 const omitted:string[]=[],seen=new Set<string>();
 const spenders=(p:CompactSkillProfileV2)=>p.direct.some(s=>s.resourceSpend)||(p.support??[]).some(s=>s.resourceSpend);
 // One pass per distinct cause. The bound is the number of reducible reasons,
 // so a reduction that fails to remove its own cause ends as a rethrow.
 for(let guard=0;guard<=20;guard++){
  try{assertCompactRuntimeSupportV2(next,lane);return {profile:next,omitted};}
  catch(error){
   const reason=(error instanceof Error?error.message:'').replace('combat_v2_compact_unsupported_','');
   if(reason===(error instanceof Error?error.message:'')||seen.has(reason))throw error;
   seen.add(reason);
   if(reason.startsWith('capstone:')){
    omitted.push(reason);
    next={...next,capstoneId:undefined};
   }else if(reason==='reactive_or_conditional_passive'){
    // Keep every rank this lane does execute: drop one entry at a time and
    // put back each that is not itself a cause, rather than discarding the
    // whole set because one talent is unimplemented.
    const ranks=Object.entries(next.passiveRanks??{});
    const kept:Record<string,number>={};
    for(const [id,rank] of ranks){
     const candidate={...next,passiveRanks:{...kept,[id]:rank}};
     let ok=true;
     try{assertCompactRuntimeSupportV2(candidate,lane);}
     catch(e){ok=!/_reactive_or_conditional_passive$/.test(e instanceof Error?e.message:'');}
     if(ok)kept[id]=rank;else omitted.push('passive:'+id);
    }
    next={...next,passiveRanks:kept};
   }else if(reason.startsWith('effects:')){
    // The compiler already left these out of the compiled profile; the list is
    // its report. Carry it as an omission instead of refusing the encounter.
    for(const id of next.unresolved)omitted.push('effect:'+id);
    next={...next,unresolved:[]};
   }else if(reason==='cast_time'){
    const dropped=(next.support??[]).filter(s=>(s.castTimeMs??0)>0&&(!next.timedSupport||lane==='hunt'&&!reviewedHuntSupportCastV2(next,s)));
    for(const s of dropped)omitted.push('support_cast:'+s.id);
    next={...next,support:(next.support??[]).filter(s=>!dropped.includes(s))};
   }else if(reason==='support_modifier_timeline'){
    for(const s of next.support??[])if(s.modifiers?.length)omitted.push('support_modifier:'+s.id);
    next={...next,support:(next.support??[]).map(({modifiers,...rest})=>rest)};
   }else if(reason==='self_modifier_timeline'){
    next={...next,direct:next.direct.flatMap(s=>{
     if(!s.modifiers?.some(m=>m.tag==='healing_received'||m.tag==='defense_pct'))return [s];
     omitted.push('self_modifier:'+s.id);
     const modifiers=s.modifiers.filter(m=>m.tag!=='healing_received'&&m.tag!=='defense_pct');
     const projected={...s,modifiers:modifiers.length?modifiers:undefined};
     if(projected.selfShieldCoeff&&!modifiers.length){omitted.push('self_shield:'+s.id);delete projected.selfShieldCoeff;}
     return projected.damage.length||projected.dots?.length||projected.interrupt||modifiers.length?[projected]:[];
    })};
   }else if(reason==='totem_timeline'){
    for(const s of next.direct)if(s.totem)omitted.push('totem:'+s.id);
    next={...next,direct:next.direct.map(({totem,...rest})=>rest)};
   }else if(reason==='shield_timeline'){
    for(const s of next.direct)if(s.selfShieldCoeff)omitted.push('self_shield:'+s.id);
    for(const s of next.support??[])if(s.effects.some(e=>e.reflectPct))omitted.push('shield_reflect:'+s.id);
    next={...next,
     direct:next.direct.map(({selfShieldCoeff,...rest})=>rest),
     support:(next.support??[]).map(s=>({...s,effects:s.effects.map(({reflectPct,...e})=>e)}))};
   }else if(reason==='interrupt_or_taunt'){
    for(const s of next.direct)if(s.interrupt||s.taunt)omitted.push('control:'+s.id);
    next={...next,direct:next.direct.flatMap(({interrupt,interruptOnly,taunt,...rest})=>
     // A skill whose only authored effect was the control verb has nothing
     // left to execute, so it leaves the rotation rather than becoming a
     // cooldown that does nothing.
     rest.damage.length||rest.dots?.length||rest.modifiers?.length||rest.selfHealCoeff||rest.selfShieldCoeff?[rest]:[])};
   }else if(reason==='incoming_critical_timeline'){
    for(const s of next.direct)if(s.modifiers?.some(m=>m.subject==='enemy'&&m.tag==='crit'||m.subject==='self'&&m.tag==='crit_taken'))omitted.push('incoming_crit:'+s.id);
    next={...next,direct:next.direct.flatMap(s=>{
     const modifiers=(s.modifiers??[]).filter(m=>!(m.subject==='enemy'&&m.tag==='crit'||m.subject==='self'&&m.tag==='crit_taken'));
     const rest={...s,...(modifiers.length?{modifiers}:{modifiers:undefined})};
     return rest.damage.length||rest.dots?.length||modifiers.length||rest.interrupt?[rest]:[];
    })};
   }else if(reason==='split_resource'||reason==='support_resource_timeline'||reason==='resource_timeline'){
    // The spend is what the planner cannot schedule, not the resource itself.
    // Drop the spends, then the resource only once nothing spends it.
    for(const s of next.direct)if(s.resourceSpend)omitted.push('resource_spend:'+s.id);
    for(const s of next.support??[])if(s.resourceSpend)omitted.push('resource_spend:'+s.id);
    next={...next,
     direct:next.direct.map(({resourceSpend,...rest})=>rest),
     support:(next.support??[]).map(({resourceSpend,...rest})=>rest)};
    if(!spenders(next)){
     // The evade and guard timelines are declared against a live resource, so
     // they cannot outlive it: dropping one without the other would leave a
     // profile the shape validator rightly refuses.
     omitted.push('resource:'+next.resource);
     if(next.guardTauntTimeline)omitted.push('guard_timeline');
     if(next.rhythmEvadeTimeline)omitted.push('evade_timeline');
     if(next.bastionStoryTimeline)omitted.push('bastion_timeline');
     if(next.dreadStoryTimeline)omitted.push('dread_timeline');
     if(next.supportStoryTimeline)omitted.push('support_story_timeline');
     next={...next,resource:undefined,guardTauntTimeline:undefined,rhythmEvadeTimeline:undefined,bastionStoryTimeline:undefined,dreadStoryTimeline:undefined,supportStoryTimeline:undefined};
    }
   }else throw error;
  }
 }
 throw Error('combat_v2_compact_projection_exhausted');
}
/** Pick only selected, ready skills; stable ordering even after JSON reload.
 * Hunt callers use the elapsed encounter clock, story callers the fight clock. */
export function compactReadySkillV2(profile:CompactSkillProfileV2,readyAt:ReadonlyMap<string,number>,nowMs:number,targetCasting=false){
 return [...profile.direct].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id)).find(s=>(!s.interruptOnly||targetCasting)&&nowMs+1e-6>=(readyAt.get(s.id)??0));
}
/** Replace one basic swing, do not append another free attack. The existing
 * compact baseline corresponds to the launch kit's .70 basic coefficient.
 * Apply typed tree damage only to the appropriate authored portion. */
export function compactStrikeScaleV2(skill:CompactSkillV2|undefined,channels:TreeDamageChannelsV2|undefined,abilityPower:number,targetHpFraction=1,criticalMultiplier?:number,queuedCritBonus=0,boss=false,conditions?:{marked:boolean;debuffed:boolean}){
 if(!skill)return treeDamageMultiplierV2(channels,'physical');
 return skill.damage.reduce((sum,e)=>sum+e.coeff/.70*treeDamageMultiplierV2(channels,e.channel)*
  (e.executeBelowHpPct!==undefined&&targetHpFraction<e.executeBelowHpPct?1+(e.executeBonus??0):1)*
  (e.additionalExecuteBelowHpPct!==undefined&&targetHpFraction<e.additionalExecuteBelowHpPct?1+Math.min(boss?.08:.15,e.additionalExecuteBonus??0):1)*
   (conditions?.debuffed?1+(e.bonusVsDebuffed??0):1)*
   (criticalMultiplier===undefined?1:Math.min(3,criticalMultiplier+Math.min(.5,(e.critMultiplierBonus??0)+queuedCritBonus)+(conditions?.marked?e.criticalDamageBonusVsMarked??0:0))/Math.max(1,criticalMultiplier)*(conditions?.marked?1+(e.criticalHitBonusVsMarked??0):1)),0)*Math.max(1,Math.min(1.5,1+abilityPower));
}

/** Final Verdict applies to an original direct hit (including basic attacks),
 * never periodic ticks or synthetic proc attacks. Its boss cap is authored
 * separately from Merciless; neither needs a Fury ledger in the solo lane. */
export function compactFinalVerdictScaleV2(profile:CompactSkillProfileV2|undefined,targetHpFraction:number,boss=false){
 return profile?.offenseCapstoneTimeline&&profile.classId==='RAVAGER'&&profile.capstoneId==='v2:capstone:ravager:final_verdict'&&targetHpFraction<.30?(boss?1.08:1.18):1;
}

/** Terminal lifesteal: credit only original skill damage actually removed
 * from the target's HP, excluding any companion-attributed portion. No
 * healing coefficient, resource, gem, passive or capstone proc is generated.
 * A caller may not use this to restore a defeated caster or overkill HP. */
export function compactLifestealRecoveryV2(rate:number|undefined,input:{hp:number;maxHp:number;actualDamage:number;companionDamage?:number}){
 if(rate===undefined||!Number.isFinite(rate)||rate<=0||rate>.20||![input.hp,input.maxHp,input.actualDamage,input.companionDamage??0].every(Number.isFinite)||input.hp<=1||input.maxHp<=input.hp||input.actualDamage<=0)return 0;
 const originalDamage=Math.max(0,input.actualDamage-Math.max(0,input.companionDamage??0));
 return Math.max(0,Math.min(input.maxHp-input.hp,originalDamage*rate));
}

/** A direct cast can restore its own caster even if its damage misses. The
 * original heal coefficient is separate from the damage, and effective HP
 * recovery is capped by missing HP and the existing compact support ceiling. */
export function compactDirectSelfHealV2(coeff:number|undefined,input:{hp:number;maxHp:number;healingBase:number;healingMultiplier:number}){
 if(!coeff||!Number.isFinite(coeff)||coeff<=0||![input.hp,input.maxHp,input.healingBase,input.healingMultiplier].every(Number.isFinite)||input.hp<=0||input.maxHp<=0)return 0;
 return Math.max(0,Math.min(input.maxHp-input.hp,input.maxHp*.35,Math.max(0,input.healingBase)*Math.max(0,input.healingMultiplier)*coeff));
}
/** A support cast answers a real incoming strike. Cooldowns use the persisted
 * absolute activity clock; only an applied benefit consumes a cooldown.
 * With timedSupport, unused shields persist for the current encounter and
 * HoTs are scheduled independently. Older candidate snapshots retain one-hit shields.
 * Support skills with mixed damage effects remain explicitly unresolved. */
export type CompactSupportCooldownsV2=Record<string,number>;
export function compactSupportCooldownsV2(profile:CompactSkillProfileV2,raw:CompactSupportCooldownsV2|undefined,atMs:number):CompactSupportCooldownsV2{
 const out:CompactSupportCooldownsV2={};
 if(raw===undefined)return out;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid_compact_support_cooldowns');
 for(const [id,ready] of Object.entries(raw)){
  if(!profile.support?.some(s=>s.id===id)||!Number.isFinite(ready)||ready<0||ready>atMs+60001)throw Error('invalid_compact_support_cooldowns');
  if(ready>atMs)out[id]=ready;
 }
 return out;
}
export function resolveCompactSupportV2(profile:CompactSkillProfileV2,readyAt:Readonly<CompactSupportCooldownsV2>,input:{atMs:number;hp:number;maxHp:number;incoming:number;baseHealing:number;healingBase:number;healingMultiplier:number;shieldBase:number;shieldMultiplier:number;resourceStacks?:number;spendMultiplier?:number;queuedHealScale?:number;receivedHealScale?:number;nativeSupport?:NativeSupportOutputV2;captureAttemptedHealing?:true}){
 const {atMs,hp,maxHp,incoming}=input;
 if(![atMs,hp,maxHp,incoming,input.baseHealing,input.healingBase,input.healingMultiplier,input.shieldBase,input.shieldMultiplier].every(Number.isFinite)||hp<=0||maxHp<=0||incoming<=0)return undefined;
 const before=Math.max(0,Math.min(1,hp/maxHp)),prospective=Math.max(0,(hp-incoming)/maxHp);
 for(const skill of [...(profile.support??[])].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))){
  if(atMs+1e-5<(readyAt[skill.id]??0))continue;
  if(skill.condition==='below50'&&prospective>=.5||skill.condition==='below80'&&prospective>=.8)continue;
  const spendScale=compactResourceSpendPreviewV2(input.resourceStacks??0,skill.resourceSpend,input.spendMultiplier).scale;
  const bonus=(e:CompactSupportEffectV2,fraction:number)=>1+(e.belowHpPct!==undefined&&fraction<e.belowHpPct?e.bonus??0:0);
  // Bound the shield grant in the compact HP model, independently of
  // how much of it is used by this first incoming strike.
  const shieldBudget=skill.effects.filter(e=>e.kind==='shield').reduce((n,e)=>n+Math.max(0,input.shieldBase)*e.coeff*bonus(e,before)*Math.max(0,input.shieldMultiplier),0);
  const granted=Math.min(maxHp*(input.nativeSupport?.shieldCapFraction??.35),shieldBudget*spendScale*(input.nativeSupport?.shieldScale??1)),blocked=Math.min(incoming,granted);
  const damage=incoming-blocked,after=hp-damage;
  const healBudget=skill.effects.filter(e=>e.kind==='heal').reduce((n,e)=>n+Math.max(0,input.healingBase)*e.coeff*bonus(e,Math.max(0,after/maxHp))*Math.max(0,input.healingMultiplier),0);
  // Base companion/other restoration is credited first. No revival, over-heal,
  // or healing from an attack that never happened.
  const attemptedHealing=after>0?Math.max(0,Math.min(maxHp*.35,healBudget*spendScale*(input.queuedHealScale??1)*(input.receivedHealScale??1)*(input.nativeSupport?.directHealScale??1))):0;
  const healing=after>0?Math.max(0,Math.min(maxHp-after-Math.max(0,input.baseHealing),attemptedHealing)):0;
  const hots=profile.timedSupport&&after>0&&after+Math.max(0,input.baseHealing)+healing<maxHp?skill.effects.flatMap((e,index)=>e.kind==='hot'?[{id:skill.id,name:skill.name,index,amount:Math.min(maxHp*.35,Math.max(0,input.healingBase)*e.coeff*Math.max(0,input.healingMultiplier)),nextAtMs:atMs+e.tickMs!,endAtMs:atMs+e.durationMs!,tickMs:e.tickMs!}]:[]).filter(e=>e.amount>0):[];
  if(blocked>1e-6||healing>1e-6||hots.length||input.nativeSupport?.allowOverheal&&attemptedHealing>0)return {skill,blocked,damage,healing,remainingShield:profile.timedSupport?granted-blocked:0,hots,readyAtMs:atMs+(skill.castTimeMs??0)+skill.cooldownMs,...(input.nativeSupport||input.captureAttemptedHealing?{attemptedHealing}: {})};
 }
 return undefined;
}

/** Complete a delayed story support cast against current HP and stacks, not
 * the hit that initiated it. A cast cannot retroactively absorb that hit. */
export function completeCompactSupportCastV2(skill:CompactSupportSkillV2,input:{atMs:number;hp:number;maxHp:number;healingBase:number;healingMultiplier:number;shieldBase:number;shieldMultiplier:number;spendScale:number;queuedHealScale?:number;receivedHealScale?:number;nativeSupport?:NativeSupportOutputV2;captureAttemptedHealing?:true}){
 const {atMs,hp,maxHp,spendScale}=input;
 const bonus=(e:CompactSupportEffectV2)=>1+(e.belowHpPct!==undefined&&hp/maxHp<e.belowHpPct?e.bonus??0:0);
 const budget=(kind:'heal'|'shield',base:number,multiplier:number)=>Math.max(0,base)*Math.max(0,multiplier)*spendScale*skill.effects.filter(e=>e.kind===kind).reduce((sum,e)=>sum+e.coeff*bonus(e),0);
 const attemptedHealing=hp>0?Math.max(0,Math.min(maxHp*.35,budget('heal',input.healingBase,input.healingMultiplier)*(input.queuedHealScale??1)*(input.receivedHealScale??1)*(input.nativeSupport?.directHealScale??1))):0;
 const healing=hp>0?Math.max(0,Math.min(maxHp-hp,attemptedHealing)):0;
 const remainingShield=hp>0?Math.min(maxHp*(input.nativeSupport?.shieldCapFraction??.35),budget('shield',input.shieldBase,input.shieldMultiplier)*(input.nativeSupport?.shieldScale??1)):0;
 const hots=hp>0?skill.effects.flatMap((e,index)=>e.kind==='hot'?[{id:skill.id,name:skill.name,index,amount:Math.min(maxHp*.35,Math.max(0,input.healingBase)*e.coeff*Math.max(0,input.healingMultiplier)),nextAtMs:atMs+e.tickMs!,endAtMs:atMs+e.durationMs!,tickMs:e.tickMs!}]:[]).filter(e=>e.amount>0):[];
 return {skill,blocked:0,damage:0,healing,remainingShield,hots,readyAtMs:atMs+skill.cooldownMs,...(input.nativeSupport||input.captureAttemptedHealing?{attemptedHealing}:{})};
}

/** Deterministic periodic queue. Recasts refresh the same authored effect
 * rather than multiplying copies; different effects retain distinct ticks.
 * Only caller-owned encounter state is mutated, never the saved snapshot. */
export type CompactPeriodicV2={id:string;name:string;index:number;amount:number;nextAtMs:number;endAtMs:number;tickMs:number;appliedAtMs?:number;ruptureCoeff?:number;extendedByWeave?:true};
export function compactApplyPeriodicV2(queue:CompactPeriodicV2[],entries:readonly CompactPeriodicV2[]){
 for(const e of entries){
  if(e.amount<=0)continue;
  const old=queue.findIndex(x=>x.id===e.id&&x.index===e.index);
  if(old>=0)queue.splice(old,1);
  queue.push({...e});
 }
}
export function compactNextTickAtV2(queue:readonly CompactPeriodicV2[]){
 return queue.reduce((min,e)=>e.nextAtMs<=e.endAtMs+1e-6?Math.min(min,e.nextAtMs):min,Infinity);
}
export function compactPopTickV2(queue:CompactPeriodicV2[],throughMs:number,retainUnexpired=false){
 const at=compactNextTickAtV2(queue);
 if(at>throughMs+1e-6)return undefined;
 const row=queue.filter(e=>e.nextAtMs===at&&e.nextAtMs<=e.endAtMs+1e-6).sort((a,b)=>a.id.localeCompare(b.id)||a.index-b.index)[0];
 if(!row)return undefined;
 const result={id:row.id,name:row.name,atMs:row.nextAtMs,amount:row.amount};
 row.nextAtMs+=row.tickMs;
 if(row.nextAtMs>row.endAtMs+1e-6&&(!retainUnexpired||at>=row.endAtMs))queue.splice(queue.indexOf(row),1);
 return result;
}
/** A new cast refreshes the old application and resets this one-extension
 * flag. Retain a live DoT even between its last planned tick and expiry:
 * an extension during that interval can legitimately schedule another tick. */
export function compactEndlessWeaveV2(state:CompactResourceStateV2|undefined,queue:CompactPeriodicV2[],atMs:number,skill:CompactSkillV2|undefined){
 if(!state?.offenseCapstoneTimeline||state.resource!=='threads'||state.capstoneId!=='v2:capstone:hexweaver:endless_weave'||skill?.damage.length!==1)return undefined;
 const count=state.procCounters.weave_hits=(state.procCounters.weave_hits??0)+1;
 if(count%4!==0)return undefined;
 const dot=queue.find(e=>e.endAtMs>atMs&&!e.extendedByWeave);
 if(!dot)return undefined;
 dot.endAtMs+=2000;dot.extendedByWeave=true;
 return {id:dot.id,index:dot.index,endsAtMs:dot.endAtMs};
}
export function compactDotEntriesV2(skill:CompactSkillV2,atMs:number,basicDamage:number,channels:TreeDamageChannelsV2|undefined,modifier=1,trackApplication=false,trackRupture=false):CompactPeriodicV2[]{
 return (skill.dots??[]).map((e,index)=>({id:skill.id,name:skill.name,index,amount:Math.max(0,basicDamage*e.coeff/.70*treeDamageMultiplierV2(channels,e.channel)*modifier),nextAtMs:atMs+e.tickMs,endAtMs:atMs+e.durationMs,tickMs:e.tickMs,...(trackApplication?{appliedAtMs:atMs}:{}),...(trackRupture?{ruptureCoeff:e.coeff}:{})}));
}
/** The compact DoT queue contains original player effects only. A successful
 * Rupture removes the first still-active authored DoT in application order.
 * Use its remaining tick count and original coefficient, not its scaled tick
 * damage, so critical strikes, gems and periodic damage bonuses do not
 * multiply the converted output a second time. No extra hit or resource event. */
export function compactConsumeOwnedDotV2(queue:CompactPeriodicV2[],atMs:number,skill:CompactSkillV2|undefined,boss=false){
 const fraction=skill?.consumeOwnedDotFraction;
 if(fraction===undefined||!Number.isFinite(fraction)||fraction<=0||fraction>.5||!Number.isFinite(atMs))return undefined;
 const i=queue.findIndex(e=>e.endAtMs>atMs&&e.nextAtMs>atMs&&e.nextAtMs<=e.endAtMs&&Number.isFinite(e.ruptureCoeff)&&e.ruptureCoeff!>0&&e.ruptureCoeff!<=10&&Number.isFinite(e.tickMs)&&e.tickMs>0);
 if(i<0)return undefined;
 const [dot]=queue.splice(i,1);
 const ticks=Math.max(0,Math.floor((dot.endAtMs-dot.nextAtMs)/dot.tickMs)+1);
 return {id:dot.id,index:dot.index,coefficient:Math.min(boss?.35:.65,dot.ruptureCoeff!*ticks*fraction),ticks};
}
export function compactRuptureDamageV2(basicDamage:number,coefficient:number,channel:TreeDamageChannelV2,channels:TreeDamageChannelsV2|undefined){
 return Math.max(0,basicDamage)*coefficient/.70*treeDamageMultiplierV2(channels,channel);
}
export type CompactTimedSupportStateV2={shields:{id:string;name:string;remaining:number}[];hots:CompactPeriodicV2[];resource?:CompactResourceStateV2;ironLastBastionAtMs?:number;pendingCast?:{id:string;startedAtMs:number;completesAtMs:number}};
export function compactTimedSupportStateV2(profile:CompactSkillProfileV2,raw:CompactTimedSupportStateV2|undefined,atMs:number):CompactTimedSupportStateV2{
 const initialResource=compactHuntResourceV2(profile,'support');
 if(raw===undefined)return {shields:[],hots:[],...(initialResource?{resource:initialResource}:{})};
 if(!raw||!Array.isArray(raw.shields)||!Array.isArray(raw.hots)||raw.shields.length>3||raw.hots.length>24)throw Error('invalid_compact_timed_support_state');
 // A capped absence, or an enemy that fell before its last support tick, saves
 // clocks the settlement has since moved past. Those ticks were never replayed:
 // drop them (no late heal) instead of refusing the hunt on every later command.
 raw={...raw,hots:raw.hots.filter(e=>!(Number.isFinite(e?.nextAtMs)&&e.nextAtMs<atMs-1)),...(raw.pendingCast&&raw.pendingCast.completesAtMs<atMs-1?{pendingCast:undefined}:{})};
 const ids=new Set<string>(),keys=new Set<string>();
 for(const s of raw.shields){
  const skill=profile.support?.find(x=>x.id===s.id),direct=compactGuardSupportTimelineV2(profile)?profile.direct.find(x=>x.id===s.id&&x.selfShieldCoeff):undefined;
  if(!(skill&&skill.name===s.name&&skill.effects.some(e=>e.kind==='shield')||direct&&direct.name===s.name)||ids.has(s.id)||!Number.isFinite(s.remaining)||s.remaining<=0)throw Error('invalid_compact_shield_state');
  ids.add(s.id);
 }
 for(const e of raw.hots){
  const skill=profile.support?.find(x=>x.id===e.id),effect=skill?.effects[e.index],key=e.id+':'+e.index;
  if(!skill||skill.name!==e.name||effect?.kind!=='hot'||e.tickMs!==effect.tickMs||!Number.isFinite(e.amount)||e.amount<=0||!Number.isFinite(e.nextAtMs)||!Number.isFinite(e.endAtMs)||e.nextAtMs<atMs-1||e.nextAtMs>e.endAtMs+1e-6||e.endAtMs>atMs+60001||keys.has(key))throw Error('invalid_compact_hot_state');
  keys.add(key);
 }
 if(raw.resource!==undefined){
  const r=raw.resource;
  if(!initialResource||!r||r.resource!==initialResource.resource||!Number.isSafeInteger(r.stacks)||r.stacks<0||r.stacks>RESOURCE_CAP_V2[r.resource]||!r.lastEarnedAt||typeof r.lastEarnedAt!=='object'||Array.isArray(r.lastEarnedAt))throw Error('invalid_compact_hunt_resource');
  const entries=Object.entries(r.lastEarnedAt);
  if(entries.length>32||entries.some(([key,value])=>!['effective_heal','shield_granted','shield_absorb'].some(t=>key.startsWith(t+':'))||!safeId(key.slice(key.indexOf(':')+1))||!Number.isFinite(value)||value<0||value>atMs+1))throw Error('invalid_compact_hunt_resource');
  initialResource.stacks=r.stacks;initialResource.lastEarnedAt={...r.lastEarnedAt};
 }
 if(raw.ironLastBastionAtMs!==undefined&&(!compactIronDefensiveHuntV2(profile)||!profile.passiveRanks?.['v2:passive:ironwarden:last_bastion']||!Number.isFinite(raw.ironLastBastionAtMs)||raw.ironLastBastionAtMs<0||raw.ironLastBastionAtMs>atMs+1))throw Error('invalid_compact_iron_defensive_state');
 if(raw.pendingCast!==undefined){
  const p=raw.pendingCast,s=profile.support?.find(x=>x.id===p?.id);
  if(!s||!s.castTimeMs||!Number.isFinite(p.startedAtMs)||p.startedAtMs<0||p.startedAtMs>atMs+1||!Number.isFinite(p.completesAtMs)||Math.abs(p.completesAtMs-p.startedAtMs-s.castTimeMs)>1e-6||p.completesAtMs<atMs-1||p.completesAtMs>atMs+5001)throw Error('invalid_compact_pending_support_cast');
 }
 return {shields:raw.shields.map(x=>({...x})),hots:raw.hots.map(x=>({...x})),...(initialResource?{resource:initialResource}:{}),...(raw.pendingCast?{pendingCast:{...raw.pendingCast}}:{}),...(raw.ironLastBastionAtMs!==undefined?{ironLastBastionAtMs:raw.ironLastBastionAtMs}:{})};
}
/** Only identity and absolute clock persist; coefficients are frozen in the profile. */
export function compactScheduleSupportCastV2(state:CompactTimedSupportStateV2,ready:CompactSupportCooldownsV2,skill:CompactSupportSkillV2,atMs:number){
 if(state.pendingCast||!skill.castTimeMs||atMs+1e-5<(ready[skill.id]??0))return false;
 state.pendingCast={id:skill.id,startedAtMs:atMs,completesAtMs:atMs+skill.castTimeMs};
 ready[skill.id]=atMs+skill.cooldownMs;
 return true;
}
/** Optional encounter-local gem hooks; no native output enters legacy calls. */
export type CompactGemSupportHooksV2={nextTick:()=>number;tick:(atMs:number,hp:number,maxHp:number)=>number;output:(atMs:number)=>NativeSupportOutputV2;storageCap:(atMs:number,maxHp:number)=>number;complete:(event:{atMs:number;attempted:number;actual:number;stored:number;periodic:boolean;defensive:boolean})=>void;onGemHeal?:(event:{atMs:number;amount:number})=>void};
/** Private diagnostic callback for actual delayed native support completions.
 * HoT ticks and gem renewals deliberately do not use it. */
export type CompactSupportCompletionObservationV2={atMs:number;id:string;hpBefore:number;hpAfter:number;attempted:number;actual:number;spent:number;resourceBefore:number};
 /** Drain completions and periodic effects in chronological order. */
export function compactAdvanceSupportV2(profile:CompactSkillProfileV2,state:CompactTimedSupportStateV2,throughMs:number,input:{hp:number;maxHp:number;healingBase:number;healingMultiplier:number;shieldBase:number;shieldMultiplier:number},onHeal?:(event:{atMs:number;id:string;name:string;amount:number})=>void,gem?:CompactGemSupportHooksV2,observeCompletion?:(event:CompactSupportCompletionObservationV2)=>void){
 let hp=input.hp,healing=0;
 while(hp>1){
  const tickAt=compactNextTickAtV2(state.hots),castAt=state.pendingCast?.completesAtMs??Infinity;
  const gemAt=gem?.nextTick()??Infinity;
  const atMs=Math.min(tickAt,castAt,gemAt);
  if(!Number.isFinite(atMs)||atMs>throughMs+1e-6)break;
  const restore=(id:string,name:string,budget:number)=>{
   const amount=Math.max(0,Math.min(input.maxHp-hp,budget));
   if(amount>0){hp+=amount;healing+=amount;compactGainResourceV2(state.resource,'effective_heal',atMs,id);onHeal?.({atMs,id,name,amount});}
  };
  if(gem&&gemAt<=tickAt&&gemAt<=castAt){const amount=gem.tick(atMs,hp,input.maxHp);hp+=amount;healing+=amount;if(amount>0)gem.onGemHeal?.({atMs,amount});}
  else if(tickAt<=castAt){
   const tick=compactPopTickV2(state.hots,atMs)!;
   restore(tick.id,tick.name,tick.amount);
  }else{
   const pending=state.pendingCast!;state.pendingCast=undefined;
   const skill=profile.support?.find(s=>s.id===pending.id);
   if(!skill)throw Error('invalid_compact_pending_support_cast');
   const resourceBefore=state.resource?.stacks??0;
   const spent=compactSpendResourceV2(state.resource,skill.resourceSpend);
   const completed=completeCompactSupportCastV2(skill,{...input,atMs,hp,spendScale:spent.scale,nativeSupport:gem?.output(atMs),...(observeCompletion?{captureAttemptedHealing:true as const}:{})});
   const stored=compactStoreSupportV2(state,completed,input.maxHp,gem?.storageCap(atMs,input.maxHp));
   if(stored>0)compactGainResourceV2(state.resource,'shield_granted',atMs,skill.id);
   const before=hp;restore(skill.id,skill.name,completed.healing);
   observeCompletion?.({atMs,id:skill.id,hpBefore:before,hpAfter:hp,attempted:completed.attemptedHealing??completed.healing,actual:hp-before,spent:spent.spent,resourceBefore});
   gem?.complete({atMs,attempted:completed.attemptedHealing??completed.healing,actual:hp-before,stored,periodic:completed.hots.length>0,defensive:skill.effects.some(e=>e.kind==='shield')});
  }
 }
 return {hp,healing};
}

/** Shields are credited only when damage is actually absorbed. Aggregate
 * unspent shield is capped at 35% of compact max HP, not multiplied by slots. */
export function compactAbsorbShieldsV2(state:CompactTimedSupportStateV2,incoming:number,maxHp:number,capFraction=.35){
 let remaining=Math.max(0,incoming),budget=Math.max(0,maxHp*capFraction);
 const blocked:{id:string;name:string;amount:number}[]=[];
 for(const shield of state.shields){
  shield.remaining=Math.min(shield.remaining,budget);budget-=shield.remaining;
  const amount=Math.min(remaining,shield.remaining);
  if(amount>0){blocked.push({id:shield.id,name:shield.name,amount});shield.remaining-=amount;remaining-=amount;}
 }
 state.shields=state.shields.filter(s=>s.remaining>1e-6);
 return {damage:remaining,blocked};
}
export function compactGrantShieldV2(state:CompactTimedSupportStateV2,skill:{id:string;name:string},budget:number,maxHp:number,capFraction=.35){
 const room=Math.max(0,maxHp*capFraction-state.shields.reduce((n,s)=>n+s.remaining,0)),amount=Math.min(room,Math.max(0,budget));
 const old=state.shields.find(s=>s.id===skill.id);
 if(amount>0){if(old)old.remaining+=amount;else state.shields.push({id:skill.id,name:skill.name,remaining:amount});}
 return amount;
}
export function compactStoreSupportV2(state:CompactTimedSupportStateV2,response:NonNullable<ReturnType<typeof resolveCompactSupportV2>>,maxHp:number,capFraction=.35){
 const storedShield=compactGrantShieldV2(state,response.skill,response.remainingShield,maxHp,capFraction);
 compactApplyPeriodicV2(state.hots,response.hots);
 return storedShield;
}
/** Reflect only actual absorption belonging to a fully reflective authored
 * layer. The compiler rejects mixed reflective/nonreflective shield grants. */
export function compactShieldReflectionV2(profile:CompactSkillProfileV2|undefined,skillId:string,absorbed:number){
 const shields=profile?.support?.find(s=>s.id===skillId)?.effects.filter(e=>e.kind==='shield')??[];
 const rate=shields[0]?.reflectPct;
 return rate&&shields.every(e=>e.reflectPct===rate)&&Number.isFinite(absorbed)?Math.max(0,absorbed)*rate:0;
}

/** Timed damage and critical-chance modifiers are translated in the compact lane.
 * Recast refreshes the same source and effect; distinct sources combine.
 * The per-lane cap is a compact balance guard, not a new global V2 policy. */
export type CompactActiveModifierV2=CompactModifierV2&{id:string;index:number;startsAtMs:number;endsAtMs:number};
export function compactApplyModifiersV2(active:CompactActiveModifierV2[],skill:CompactSkillV2,atMs:number,landed:boolean){
 for(let i=active.length-1;i>=0;i--)if(active[i].endsAtMs<=atMs)active.splice(i,1);
 for(const [index,e] of (skill.modifiers??[]).entries()){
  if(e.subject==='enemy'&&!landed)continue;
  const old=active.findIndex(m=>m.id===skill.id&&m.index===index);
  if(old>=0)active.splice(old,1);
  active.push({...e,id:skill.id,index,startsAtMs:atMs,endsAtMs:atMs+e.durationMs});
 }
}
/** Only an active player-authored enemy debuff counts. DoT queues and
 * critical vulnerability alone are not a canonical damage-taken mark. */
/** Support modifiers are committed only when the original cast completes.
 * They never affect a triggering hit retroactively. */
export function compactApplySupportModifiersV2(active:CompactActiveModifierV2[],skill:CompactSupportSkillV2,atMs:number){
 if(!skill.modifiers?.length)return;
 compactApplyModifiersV2(active,{id:skill.id,name:skill.name,priority:skill.priority,cooldownMs:skill.cooldownMs,damage:[],modifiers:skill.modifiers},atMs,true);
}
export function compactSelfModifierScaleV2(profile:CompactSkillProfileV2|undefined,active:readonly CompactActiveModifierV2[],atMs:number,tag:'healing_received'|'defense_pct'){
 if(!profile?.timedSupportModifiers)return 1;
 const scale=1+active.filter(m=>m.subject==='self'&&m.tag===tag&&m.startsAtMs<=atMs&&atMs<m.endsAtMs).reduce((n,m)=>n+m.value,0);
 return tag==='defense_pct'?Math.max(.7,Math.min(1.3,scale)):Math.max(0,scale);
}
export function compactTargetConditionsV2(active:readonly CompactActiveModifierV2[],atMs:number){
 const debuffs=active.filter(e=>e.authoredDebuff===true&&e.subject==='enemy'&&e.startsAtMs<=atMs&&atMs<e.endsAtMs);
 return {marked:debuffs.some(e=>e.tag==='damage_taken'),debuffed:debuffs.length>0};
}
/** Trail Sense is independent of Focus spending. Sample the same owned
 * mark at the incoming attack clock, not the previous outgoing cast. */
export function compactWayfinderIncomingV2(profile:CompactSkillProfileV2|undefined,active:readonly CompactActiveModifierV2[],atMs:number){
 const rank=profile?.classId==='WAYFINDER'&&profile.offenseCapstoneTimeline?profile.passiveRanks?.['v2:passive:wayfinder:trail_sense']??0:0;
 return Number.isSafeInteger(rank)&&rank>=1&&rank<=3&&compactTargetConditionsV2(active,atMs).marked?1-.02*rank:1;
}
export function compactDamageModifierSumV2(active:readonly CompactActiveModifierV2[],atMs:number,lane:'outgoing'|'incoming'){
 return active.filter(e=>e.startsAtMs<=atMs&&atMs<e.endsAtMs&&(lane==='outgoing'?(e.subject==='self'&&e.tag==='damage_done'||e.subject==='enemy'&&e.tag==='damage_taken'):(e.subject==='self'&&e.tag==='damage_taken'||e.subject==='enemy'&&e.tag==='damage_done'))) .reduce((n,e)=>n+e.value,0);
}
export function compactDamageModifierV2(active:readonly CompactActiveModifierV2[],atMs:number,lane:'outgoing'|'incoming'){
 return 1+Math.max(-.30,Math.min(.30,compactDamageModifierSumV2(active,atMs,lane)));
}
/** Critical chance uses percentage points, not a damage multiplier.
 * A mark on the enemy affects outgoing critical rolls; a mark on the
 * player affects incoming ones. Read the actual modifier clock. */
export function compactCriticalBonusV2(active:readonly CompactActiveModifierV2[],atMs:number,lane:'outgoing'|'incoming'){
 return active.filter(e=>e.startsAtMs<=atMs&&atMs<e.endsAtMs&&(lane==='outgoing'?(e.subject==='self'&&e.tag==='crit'||e.subject==='enemy'&&e.tag==='crit_taken'):(e.subject==='enemy'&&e.tag==='crit'||e.subject==='self'&&e.tag==='crit_taken'))).reduce((sum,e)=>sum+e.value,0);
}
/** Authored evasion ratings are converted once by the compiler using the
 * canonical 1400 accuracy scale. Only the active half-open buff interval
 * affects the next incoming hit roll. No permanent speed bonus is added. */
export function compactEvasionBonusV2(active:readonly CompactActiveModifierV2[],atMs:number){
 return Math.max(0,Math.min(.5,active.filter(e=>e.subject==='self'&&e.tag==='evasion'&&e.startsAtMs<=atMs&&atMs<e.endsAtMs).reduce((sum,e)=>sum+e.value,0)));
}
/** Mirror the canonical per-action temporary Haste multiplier. The buff is
 * sampled when the action/cooldown is scheduled, never applied retroactively. */
export function compactHasteScaleV2(active:readonly CompactActiveModifierV2[],atMs:number,state?:CompactResourceStateV2){
 const bonus=active.filter(e=>e.subject==='self'&&e.tag==='haste'&&e.startsAtMs<=atMs&&atMs<e.endsAtMs).reduce((sum,e)=>sum+e.value,0);
 const adrenaline=state?.offenseCapstoneTimeline&&state.resource==='fury'&&state.stacks>0?Math.min(.06,.02*compactRank(state,'Adrenaline')):0;
 return 1+Math.max(-.2,Math.min(.2,bonus+adrenaline));
}
/** Require a real authored casting window. Basic swings, phase transitions
 * and enrage cannot be interrupted. */
export function compactInterruptWindowV2(strike:{interruptible?:boolean;telegraphMs:number},strikeAtMs:number,atMs:number){
 return strike.interruptible===true&&strike.telegraphMs>0&&atMs>=strikeAtMs-strike.telegraphMs&&atMs<strikeAtMs;
}

/** Server-authored resource caps and trigger identities are shared with the
 * canonical engine. Compact encounter clocks reset at the next enemy.
 * Resource state is encounter-local and includes the validated passive/capstone
 * identity so the compact encounter can apply deterministic proc bonuses. */
export type CompactResourceStateV2={resource:CombatV2Resource;stacks:number;lastEarnedAt:Record<string,number>;spentTotal:number;pendingDamageBonus:number;pendingCritMultiplierBonus:number;pendingHealingBonus:number;procCounters:Record<string,number>;passiveRanks?:Readonly<Record<string,number>>;capstoneId?:string;offenseCapstoneTimeline?:true;dreadStoryTimeline?:true;bastionStoryTimeline?:true;supportStoryTimeline?:true};
export function compactResourceStateV2(profile:CompactSkillProfileV2|undefined):CompactResourceStateV2|undefined{
 return profile?.resource?{resource:profile.resource,stacks:0,lastEarnedAt:{},spentTotal:0,pendingDamageBonus:0,pendingCritMultiplierBonus:0,pendingHealingBonus:0,procCounters:{},...(profile.passiveRanks?{passiveRanks:profile.passiveRanks}:{}),...(profile.capstoneId?{capstoneId:profile.capstoneId}:{}),...(profile.offenseCapstoneTimeline?{offenseCapstoneTimeline:true as const}:{}),...(profile.dreadStoryTimeline?{dreadStoryTimeline:true as const}:{}),...(profile.bastionStoryTimeline?{bastionStoryTimeline:true as const}:{}),...(profile.supportStoryTimeline?{supportStoryTimeline:true as const}:{})}:undefined;
}
export function compactGainResourceV2(state:CompactResourceStateV2|undefined,trigger:ResourceTriggerV2,atMs:number,sourceId:string){
 if(!state||!TRIGGERS_V2[state.resource].includes(trigger)||!Number.isFinite(atMs)||atMs<0||!safeId(sourceId)||/^(GEM_|COMPANION_|V2_CAPSTONE|V2_PASSIVE|V2_TOTEM|V2_COUNTER|V2_MASTERY|MASTERY_)/.test(sourceId))return undefined;
 const key=trigger+':'+sourceId;
 if(state.lastEarnedAt[key]===atMs)return undefined;
 state.lastEarnedAt[key]=atMs;
 if(state.stacks>=RESOURCE_CAP_V2[state.resource])return undefined;
 const before=state.stacks;state.stacks++;
 return {before,after:state.stacks};
}
export function compactResourceSpendPreviewV2(stacks:number,config:CompactSpendV2|undefined,multiplier=1){
 const available=Math.max(0,Math.min(5,Math.floor(stacks)));
 const spent=config?Math.min(available,config.spend==='all'?available:config.spend):0;
 return {spent,scale:Math.min(1.6,(1+spent*(config?.bonusPerStack??0))*(spent?multiplier:1))};
}
export function compactSpendResourceV2(state:CompactResourceStateV2|undefined,config:CompactSpendV2|undefined){
 const result=compactResourceSpendPreviewV2(state?.stacks??0,config,compactSupportSpendMultiplierV2(state));
 if(!state||!result.spent)return {...result,change:undefined};
 const before=state.stacks;state.stacks-=result.spent;state.spentTotal+=result.spent;
 // The canonical spender scales direct damage/heal/shield only on a real spend.
 // Previously frozen compact receipts never retained this unsupported rank.
 const rank=state.offenseCapstoneTimeline?(state.resource==='threads'?state.passiveRanks?.['v2:passive:hexweaver:thread_focus']??0:state.resource==='fury'?state.passiveRanks?.['v2:passive:ravager:relentless']??0:0):0;
 const scale=Math.min(1.6,result.scale*(1+(Number.isSafeInteger(rank)&&rank>=1&&rank<=3?.04*rank:0)));
 return {...result,scale,change:{before,after:state.stacks}};
}

const compactRank=(state:CompactResourceStateV2|undefined,name:string)=>{
 if(!state)return 0;
 const key=name.toLowerCase().replace(/[^a-z0-9]+/g,'_');
 return Object.entries(state.passiveRanks??{}).find(([id])=>id.endsWith(':'+key))?.[1]??0;
};
/** Relentless Arrows is a fifth LANDED direct hit bonus, not a queued sixth
 * hit bonus. The compact lane only admits this talent for one-damage-effect
 * casts, where its hit accounting agrees with the full server engine. Misses,
 * periodic ticks, companions, gems and synthetic procs never call the recorder. */
export function compactWayfinderOutgoingV2(state:CompactResourceStateV2|undefined){
 if(state?.resource!=='focus')return 1;
 const rank=state.passiveRanks?.['v2:passive:wayfinder:relentless_arrows']??0;
 return rank>=1&&rank<=3&&Number.isSafeInteger(rank)&&((state.procCounters.relentless_arrows??0)+1)%5===0?1+.06*rank:1;
}
export function compactWayfinderRecordHitV2(state:CompactResourceStateV2|undefined){
 if(state?.resource==='focus'&&state.passiveRanks?.['v2:passive:wayfinder:relentless_arrows'])state.procCounters.relentless_arrows=(state.procCounters.relentless_arrows??0)+1;
}
/** Knife Dancer conditional damage uses the post-spend, pre-hit stack count.
 * Exit Wound primes on an actual evade and is consumed only by landed direct
 * damage, not by a miss, buff, companion or periodic tick. */
export function compactKnifeOutgoingV2(state:CompactResourceStateV2|undefined){
 if(state?.resource!=='rhythm')return 1;
 let scale=state.stacks>=4?1+.02*compactRank(state,'Endless Dance'):1;
 if(state.procCounters.exit_wound_ready){scale*=1+.04*compactRank(state,'Exit Wound');state.procCounters.exit_wound_ready=0;}
 return Math.min(1.30,scale);
}
export function compactKnifeEvadeV2(state:CompactResourceStateV2|undefined){
 if(state?.resource==='rhythm'&&compactRank(state,'Exit Wound'))state.procCounters.exit_wound_ready=1;
}
/** Evade-triggered attacks are separate authored procs, never ordinary strikes.
 * Capstone first, then talent; cooldown is spent even if the counter misses.
 * This function deliberately does not grant resources or prime further procs. */
export function compactKnifeCountersV2(state:CompactResourceStateV2|undefined,modifiers:CompactActiveModifierV2[],atMs:number){
 const actions:Array<{id:string;name:string;coeff:number}>=[];
 if(state?.resource!=='rhythm')return actions;
 const ready=(key:string,cooldown:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<cooldown)return false;state.procCounters[k]=atMs;return true;};
 if(state.capstoneId==='v2:capstone:knife_dancer:silent_answer'&&ready('silent_answer',10000)){
  const id='V2_CAPSTONE:silent_answer',name='Silent Answer';
  actions.push({id,name,coeff:.90});
  compactApplyModifiersV2(modifiers,{id,name,priority:0,cooldownMs:10000,damage:[],modifiers:[{subject:'self',tag:'damage_taken',value:-.03,durationMs:3000}]},atMs,true);
 }
 const rank=compactRank(state,'Countercraft');
 if(rank&&ready('countercraft',8000))actions.push({id:'V2_PASSIVE:countercraft',name:'Countercraft',coeff:.30*(1+.06*rank)});
 return actions;
}
export function compactKnifeCriticalV2(state:CompactResourceStateV2|undefined,modifiers:CompactActiveModifierV2[],atMs:number){
 const rank=state?.resource==='rhythm'?compactRank(state,'Critical Tempo'):0;
 if(rank)compactApplyModifiersV2(modifiers,{id:'V2_PASSIVE:critical_tempo',name:'Critical Tempo',priority:0,cooldownMs:3000,damage:[],modifiers:[{subject:'self',tag:'haste',value:.02*rank,durationMs:3000}]},atMs,true);
}
/** Ironwarden's story timeline shares the same resource and HP ledger.
 * Steady Guard only protects while an actual shield exists before the hit. */
/** HP-dependent wards are settled after real damage, never forecast from
 * a scheduled swing. Keep the last proc timestamp in the encounter receipt;
 * no separate offense Guard ledger or retroactive healing is needed. */
export function compactIronDefensiveHuntV2(profile:CompactSkillProfileV2|undefined){
 return !!profile&&(compactDirectGuardTimelineV2(profile)||compactGuardSupportTimelineV2(profile))&&!!(profile.passiveRanks?.['v2:passive:ironwarden:steady_guard']||profile.passiveRanks?.['v2:passive:ironwarden:last_bastion']);
}
export function compactIronHuntIncomingV2(profile:CompactSkillProfileV2|undefined,state:CompactTimedSupportStateV2|undefined,atMs:number,plannedWardSum:number){
 if(!state||!compactIronDefensiveHuntV2(profile))return 1;
 const ranks=profile!.passiveRanks??{};
 const base=1+Math.max(-.30,Math.min(.30,plannedWardSum));
 const last=state.ironLastBastionAtMs;
 const ward=last!==undefined&&last<=atMs&&atMs<last+5000 ? .04*(ranks['v2:passive:ironwarden:last_bastion']??0):0;
 const combined=1+Math.max(-.30,Math.min(.30,plannedWardSum-ward));
 const steady=state.shields.some(s=>s.remaining>0) ? .02*(ranks['v2:passive:ironwarden:steady_guard']??0):0;
 return combined/base*(1-steady);
}
export function compactIronHuntAfterDamageV2(profile:CompactSkillProfileV2|undefined,state:CompactTimedSupportStateV2|undefined,atMs:number,hpAfterDamage:number,maxHp:number,actualDamage:number){
 if(!state||!compactIronDefensiveHuntV2(profile)||!profile?.passiveRanks?.['v2:passive:ironwarden:last_bastion']||actualDamage<=0||hpAfterDamage<=0||hpAfterDamage/maxHp>=.35||atMs-(state.ironLastBastionAtMs??-Infinity)<30000)return false;
 state.ironLastBastionAtMs=atMs;return true;
}
export function compactIronIncomingV2(state:CompactResourceStateV2|undefined,hasShield:boolean){
 return state?.resource==='guard'&&hasShield?1-.02*compactRank(state,'Steady Guard'):1;
}
/** Dreadguard needs the real chronological story HP and resource ledger.
 * These helpers are deliberately not called by split-clock ordinary hunts. */
/** HP-dependent offense talents require the chronological story ledger.
 * A terminal recovery is returned to the caller; it cannot re-enter procs.
 * Calm Mind shares the canonical queued-damage slot with Void Surge. */
export function compactStoryDamageTakenProcV2(state:CompactResourceStateV2|undefined,atMs:number,input:{beforeHp:number;hp:number;maxHp:number;amount:number}){
 if(!state?.offenseCapstoneTimeline||![atMs,input.beforeHp,input.hp,input.maxHp,input.amount].every(Number.isFinite)||input.amount<=0||input.hp<=0||input.maxHp<=0)return 0;
 const ready=(key:string,ms:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<ms)return false;state.procCounters[k]=atMs;return true;};
 const rank=(id:string)=>{const n=state.passiveRanks?.[id]??0;return Number.isSafeInteger(n)&&n>=1&&n<=3?n:0;};
 const secondWind=state.resource==='focus'?rank('v2:passive:wayfinder:second_wind'):0;
 if(secondWind&&input.beforeHp/input.maxHp>=.35&&input.hp/input.maxHp<.35&&ready('second_wind',30000))return Math.min(input.maxHp-input.hp,input.maxHp*.02*secondWind);
 const calmMind=state.resource==='threads'?rank('v2:passive:hexweaver:calm_mind'):0;
 if(calmMind&&input.amount>=input.maxHp*.12&&ready('calm_mind',20000))state.pendingDamageBonus=Math.max(state.pendingDamageBonus,.02*calmMind);
 return 0;
}
/** The full engine starts every target's threat table empty. Positive
 * original damage, effective healing or taunt establishes threat; in a
 * single-target story encounter no competing actor removes it. Dark Presence
 * only scales the already compiled taunt coefficient, not damage or stacks. */
export function compactDreadRecordThreatV2(state:CompactResourceStateV2|undefined,amount:number){
 if(state?.resource==='dread'&&state.dreadStoryTimeline&&Number.isFinite(amount)&&amount>0)state.procCounters.dread_threat=1;
}
export function compactDreadOutgoingV2(state:CompactResourceStateV2|undefined){
 if(state?.resource!=='dread'||!state.dreadStoryTimeline||state.procCounters.dread_threat!==1)return 1;
 return 1+.03*compactRank(state,'Predator');
}
/** Bastion's shield capstones use actual original grants and the post-grant
 * Barrier stack count. A derived shield cannot award another grant stack. */
/** Support story mechanics share the actual heal/shield and resource ledger.
 * Party-only effects cannot choose the solo caster as a substitute ally/tank. */
export function compactSupportSpendMultiplierV2(state:CompactResourceStateV2|undefined){
 const rank=state?.supportStoryTimeline&&state.resource==='resonance'?compactRank(state,'Echo Flow'):0;
 return 1+(Number.isSafeInteger(rank)&&rank>=1&&rank<=3?.04*rank:0);
}
export function compactStoryHealScaleV2(state:CompactResourceStateV2|undefined,hasDirectHeal:boolean,consume=false){
 if(!hasDirectHeal||!state?.supportStoryTimeline||state.resource!=='radiance'||state.capstoneId!=='v2:capstone:dawnkeeper:dawn_renewal')return 1;
 const scale=1+state.pendingHealingBonus;
 if(consume)state.pendingHealingBonus=0;
 return scale;
}
export function compactSupportStoryProcV2(state:CompactResourceStateV2|undefined,mods:CompactActiveModifierV2[],atMs:number,trigger:'heal'|'spend'|'totem_expires',ctx:{amount?:number;spent?:number}={}){
 if(!state?.supportStoryTimeline)return;
 const ready=(key:string,ms:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<ms)return false;state.procCounters[k]=atMs;return true;};
 const haste=(id:string,name:string,value:number,durationMs:number)=>compactApplyModifiersV2(mods,{id,name,priority:0,cooldownMs:durationMs,damage:[],modifiers:[{subject:'self',tag:'haste',value,durationMs}]},atMs,true);
 if(trigger==='heal'&&state.resource==='radiance'&&state.capstoneId==='v2:capstone:dawnkeeper:dawn_renewal'&&(ctx.amount??0)>0){
  const count=state.procCounters.dawn_heals=(state.procCounters.dawn_heals??0)+1;
  if(count%5===0&&ready('dawn_renewal',15000))state.pendingHealingBonus=.20;
 }
 if(trigger==='spend'&&state.resource==='resonance'&&(ctx.spent??0)>=4){
  const rank=compactRank(state,'Harmonic Circle');
  if(Number.isSafeInteger(rank)&&rank>=1&&rank<=3&&ready('harmonic_circle',4000))haste('V2_PASSIVE:harmonic_circle','Harmonic Circle',.016*rank,4000);
 }
 if(trigger==='totem_expires'&&state.resource==='resonance'&&state.capstoneId==='v2:capstone:stonecaller:ritual_surge'&&ready('ritual_surge',16000))haste('V2_CAPSTONE:ritual_surge','Ritual Surge',.04,5000);
}
/** Totem pulses live outside the authored curse queue: no curse extension,
 * no gem damage proc, and no class resource gain. A recast replaces it. */
export function compactTotemEntriesV2(skill:CompactSkillV2|undefined,atMs:number,basicDamage:number,channels:TreeDamageChannelsV2|undefined,modifier=1):CompactPeriodicV2[]{
 if(!skill?.totem)return [];
 return [{id:'V2_TOTEM:'+skill.id,name:'Thunder Totem pulse',index:0,amount:Math.max(0,basicDamage*.18/.70*treeDamageMultiplierV2(channels,'nature')*modifier),nextAtMs:atMs+2000,endAtMs:atMs+6000,tickMs:2000}];
}
export function compactBastionIncomingV2(state:CompactResourceStateV2|undefined,hp:number,maxHp:number){
 return state?.bastionStoryTimeline&&state.resource==='barrier'&&maxHp>0&&hp/maxHp>.60?1-.014*compactRank(state,'Immovability'):1;
}
export function compactBastionProcV2(state:CompactResourceStateV2|undefined,modifiers:CompactActiveModifierV2[],atMs:number,trigger:'taunt'|'interrupt'|'shield',ctx:{amount?:number;maxHp?:number;partyShield?:boolean}={}){
 if(state?.resource!=='barrier'||!state.bastionStoryTimeline)return undefined;
 const ready=(key:string,ms:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<ms)return false;state.procCounters[k]=atMs;return true;};
 const mod=(id:string,name:string,subject:'self'|'enemy',tag:'damage_taken'|'damage_done',value:number,durationMs:number)=>compactApplyModifiersV2(modifiers,{id,name,priority:0,cooldownMs:durationMs,damage:[],modifiers:[{subject,tag,value,durationMs,...(subject==='enemy'?{authoredDebuff:true as const}:{})}]},atMs,true);
 const seismic=compactRank(state,'Seismic Guard'),line=compactRank(state,'Unbroken Line');
 if(trigger==='interrupt'&&seismic)mod('V2_PASSIVE:seismic_guard','Seismic Guard','enemy','damage_done',-.02*seismic,5000);
 if(trigger==='taunt'&&line)mod('V2_PASSIVE:unbroken_line','Unbroken Line','self','damage_taken',-.02*line,4000);
 if(trigger!=='shield'||!Number.isFinite(ctx.amount)||ctx.amount!<=0||!Number.isFinite(ctx.maxHp)||ctx.maxHp!<=0)return undefined;
 if(state.capstoneId==='v2:capstone:bastion:immovable'&&state.stacks===3&&ready('immovable',10000))return {id:'V2_CAPSTONE:immovable',name:'Immovable',budget:ctx.maxHp!*.08};
 if(state.capstoneId==='v2:capstone:bastion:sheltering_wall'&&ctx.partyShield&&ready('sheltering_wall',20000))return {id:'V2_CAPSTONE:sheltering_wall',name:'Sheltering Wall',budget:ctx.amount!*.15};
 return undefined;
}
export function compactDreadIncomingV2(state:CompactResourceStateV2|undefined,raw:number,hp:number,maxHp:number){
 if(state?.resource!=='dread'||!state.dreadStoryTimeline||maxHp<=0)return raw;
 const gaze=state.stacks>=4?.02*compactRank(state,'Oppressive Gaze'):0;
 const flat=hp/maxHp<.40?maxHp*.02*compactRank(state,'Scar Pact'):0;
 return Math.max(0,raw*(1-gaze)-flat);
}
export function compactDreadProcV2(state:CompactResourceStateV2|undefined,modifiers:CompactActiveModifierV2[],atMs:number,trigger:'gain'|'spend'|'damage_taken'|'interrupt',ctx:{spent?:number;amount?:number;hp:number;maxHp:number}){
 if(state?.resource!=='dread'||!state.dreadStoryTimeline||ctx.hp<=0||ctx.maxHp<=0)return 0;
 const ready=(key:string,ms:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<ms)return false;state.procCounters[k]=atMs;return true;};
 const mod=(id:string,name:string,subject:'self'|'enemy',tag:'damage_taken'|'damage_done',value:number,durationMs:number)=>compactApplyModifiersV2(modifiers,{id,name,priority:0,cooldownMs:durationMs,damage:[],modifiers:[{subject,tag,value,durationMs,...(subject==='enemy'?{authoredDebuff:true as const}:{})}]},atMs,true);
 const pain=compactRank(state,'Pain Dividend'),will=compactRank(state,'Unbroken Will');
 if(trigger==='damage_taken'&&pain&&(ctx.amount??0)>=ctx.maxHp*.12&&ready('pain_dividend',8000))mod('V2_PASSIVE:pain_dividend','Pain Dividend','self','damage_done',.02*pain,5000);
 if(trigger==='interrupt'&&will)mod('V2_PASSIVE:unbroken_will','Unbroken Will','self','damage_taken',-.02*will,5000);
 if(trigger==='gain'&&state.capstoneId==='v2:capstone:dreadguard:dread_dominion'&&state.stacks>=5&&ready('dread_dominion',12000))mod('V2_CAPSTONE:dread_dominion','Dread Dominion','enemy','damage_done',-.07,6000);
 if(trigger==='spend'&&state.capstoneId==='v2:capstone:dreadguard:blood_oath'&&(ctx.spent??0)>=3&&ready('blood_oath',15000))return Math.max(0,ctx.maxHp-ctx.hp)*.05;
 return 0;
}
export function compactIronProcV2(state:CompactResourceStateV2|undefined,modifiers:CompactActiveModifierV2[],atMs:number,trigger:'taunt'|'hit'|'damage_taken'|'spend'|'interrupt',ctx:{spent?:number;abilityName?:string;hpFraction?:number}={}){
 if(state?.resource!=='guard')return undefined;
 const rank=(name:string)=>compactRank(state,name);
 const ready=(key:string,ms:number)=>{const k='cooldown:'+key;if(atMs-(state.procCounters[k]??-Infinity)<ms)return false;state.procCounters[k]=atMs;return true;};
 const buff=(id:string,name:string,tag:'damage_taken'|'haste',value:number,durationMs:number)=>compactApplyModifiersV2(modifiers,{id,name,priority:0,cooldownMs:durationMs,damage:[],modifiers:[{subject:'self',tag,value,durationMs}]},atMs,true);
 if(trigger==='taunt'&&rank('Stand Together'))buff('V2_PASSIVE:stand_together','Stand Together','damage_taken',-.02*rank('Stand Together'),4000);
 if(trigger==='hit'&&ctx.abilityName==='Iron Riposte'&&rank('Vengeful Rhythm')){
  const count=state.procCounters.iron_riposte_hits=(state.procCounters.iron_riposte_hits??0)+1;
  if(count%3===0)buff('V2_PASSIVE:vengeful_rhythm','Vengeful Rhythm','haste',.02*rank('Vengeful Rhythm'),5000);
 }
 if(trigger==='damage_taken'&&rank('Last Bastion')&&(ctx.hpFraction??1)>0&&(ctx.hpFraction??1)<.35&&ready('last_bastion',30000))
  buff('V2_PASSIVE:last_bastion','Last Bastion','damage_taken',-.04*rank('Last Bastion'),5000);
 if(trigger==='spend'&&state.capstoneId==='v2:capstone:ironwarden:oathkeeper'){
  const milestone=Math.floor(state.spentTotal/3);
  if(milestone>(state.procCounters.oathkeeper??0)){
   state.procCounters.oathkeeper=milestone;buff('V2_CAPSTONE:oathkeeper','Oathkeeper','damage_taken',-.08,4000);
  }
 }
 if(state.capstoneId==='v2:capstone:ironwarden:runic_retribution'&&(trigger==='interrupt'||trigger==='spend'&&(ctx.spent??0)>=3)&&ready('runic_retribution',12000))
  return {id:'V2_CAPSTONE:runic_retribution',name:'Runic Retribution',coeff:1.30};
 return undefined;
}
/** Apply the server-authored proc identities that have a meaningful compact
 * equivalent. Permanent numerical talent effects are already in statBonus;
 * these are encounter-local bonuses only. */
export function compactTriggerSkillProcV2(state:CompactResourceStateV2|undefined,trigger:'hit'|'spend'|'damage_taken'|'gain',atMs:number,ctx:{spent?:number;modifiers?:CompactActiveModifierV2[]}={}){
 if(!state)return;
 const rank=(name:string)=>compactRank(state,name);
 const once=(key:string,ms:number)=>{
  const last=state.procCounters['cooldown:'+key]??-Infinity;
  if(atMs-last<ms)return false;state.procCounters['cooldown:'+key]=atMs;return true;
 };
 if(trigger==='hit'){
  if(state.offenseCapstoneTimeline){
   if(state.capstoneId==='v2:capstone:wayfinder:unbroken_trail'&&state.resource==='focus'){
    const count=state.procCounters.ranged_hits=(state.procCounters.ranged_hits??0)+1;
    if(count%5===0&&ctx.modifiers)compactApplyModifiersV2(ctx.modifiers,{id:'V2_CAPSTONE:unbroken_trail',name:'Unbroken Trail',priority:0,cooldownMs:6000,damage:[],modifiers:[{subject:'self',tag:'haste',value:.06,durationMs:6000}]},atMs,true);
   }
  }else if(state.capstoneId?.endsWith(':unbroken_trail')&&once('unbroken_trail',6000))state.procCounters.compact_haste_until=atMs+6000;
  if(state.capstoneId?.endsWith(':scarlet_crescendo')&&(state.procCounters.clean_hits??0)%5===4&&once('scarlet_crescendo',10000))state.pendingDamageBonus=Math.max(state.pendingDamageBonus,.22);
  state.procCounters.clean_hits=(state.procCounters.clean_hits??0)+1;
 }
 if(trigger==='spend'){
  if(state.offenseCapstoneTimeline){
   const memoryRank=state.resource==='threads'?state.passiveRanks?.['v2:passive:hexweaver:void_memory']??0:0;
   if(Number.isSafeInteger(memoryRank)&&memoryRank>=1&&memoryRank<=3&&(ctx.spent??0)>=3&&ctx.modifiers&&once('void_memory',5000))compactApplyModifiersV2(ctx.modifiers,{id:'V2_PASSIVE:void_memory',name:'Void Memory',priority:0,cooldownMs:5000,damage:[],modifiers:[{subject:'self',tag:'haste',value:.02*memoryRank,durationMs:5000}]},atMs,true);
   if(state.capstoneId==='v2:capstone:wayfinder:perfect_aim'&&state.resource==='focus'&&(ctx.spent??0)>=3&&once('perfect_aim',12000))state.pendingCritMultiplierBonus=.25;
   if(state.capstoneId==='v2:capstone:hexweaver:void_surge'&&state.resource==='threads'&&(ctx.spent??0)>=5&&once('void_surge',12000))state.pendingDamageBonus=.25;
  }else{
   if(state.capstoneId?.endsWith(':perfect_aim')&&once('perfect_aim',12000))state.pendingCritMultiplierBonus=.25;
   if(state.capstoneId?.endsWith(':void_surge')&&state.spentTotal>=5&&once('void_surge',12000))state.pendingDamageBonus=.25;
  }
 }
 if(trigger==='damage_taken'&&rank('Pain Dividend')&&once('pain_dividend',8000))state.pendingDamageBonus=Math.max(state.pendingDamageBonus,.02*rank('Pain Dividend'));
 if(trigger==='gain'&&state.offenseCapstoneTimeline&&state.resource==='fury'&&state.stacks>=5&&ctx.modifiers){
  if(state.capstoneId==='v2:capstone:ravager:unbound_fury'&&once('unbound_fury',6000))compactApplyModifiersV2(ctx.modifiers,{id:'V2_CAPSTONE:unbound_fury',name:'Unbound Fury',priority:0,cooldownMs:6000,damage:[],modifiers:[{subject:'self',tag:'haste',value:.07,durationMs:6000},{subject:'self',tag:'damage_taken',value:.03,durationMs:6000}]},atMs,true);
  const unchained=rank('Unchained');
  if(Number.isSafeInteger(unchained)&&unchained>=1&&unchained<=3&&once('unchained',5000))compactApplyModifiersV2(ctx.modifiers,{id:'V2_PASSIVE:unchained',name:'Unchained',priority:0,cooldownMs:5000,damage:[],modifiers:[{subject:'self',tag:'damage_done',value:.02*unchained,durationMs:5000}]},atMs,true);
 }else if(trigger==='gain'&&!state.offenseCapstoneTimeline&&rank('Unchained')&&state.stacks>=5&&once('unchained',5000))state.pendingDamageBonus=Math.max(state.pendingDamageBonus,.02*rank('Unchained'));
}
/** The next selected damaging cast consumes queued effects before its own
 * resource spend. Basic attacks and DoT-only casts cannot consume them;
 * misses consume them just as the authoritative ability compiler does. */
export function compactConsumeOffenseCapstoneV2(state:CompactResourceStateV2|undefined,skill:CompactSkillV2|undefined){
 if(!state?.offenseCapstoneTimeline||!skill?.damage.length)return {damageScale:1,critBonus:0};
 const damageScale=1+state.pendingDamageBonus,critBonus=state.pendingCritMultiplierBonus;
 state.pendingDamageBonus=0;state.pendingCritMultiplierBonus=0;
 return {damageScale,critBonus};
}
export function compactConsumePendingSkillBonusV2(state:CompactResourceStateV2|undefined,kind:'damage'|'heal'|'crit'){
 if(!state)return 1;
 const key=kind==='damage'?'pendingDamageBonus':kind==='heal'?'pendingHealingBonus':'pendingCritMultiplierBonus';
 const value=state[key];state[key]=0;return 1+value;
}

/** Every authored class resource is represented by the same encounter-local
 * state. The hunt loop supplies the actual trigger events it can observe. */
/** Taunts have a real effect on the sole ordinary-hunt enemy, even when
 * the damage component misses. Only enable this reviewed lane when there
 * is no shield ledger and no interruptible cast to share. */
export function compactDirectGuardTimelineV2(profile:CompactSkillProfileV2|undefined){
 return profile?.guardTauntTimeline===true&&!(profile.support?.length)&&!profile.direct.some(s=>s.selfShieldCoeff||s.interrupt);
}
/** Shield-only Guard state can be settled from actual absorbed damage.
 * Do not enable a second Guard state when any outgoing spender, taunt or
 * interrupt would require the same marks before the kill plan is built. */
export function compactGuardSupportTimelineV2(profile:CompactSkillProfileV2|undefined){
 return profile?.guardTauntTimeline===true&&profile.timedSupport===true&&!!(profile.support?.some(s=>s.effects.some(e=>e.kind==='shield'))||profile.direct.some(s=>s.selfShieldCoeff))&&!profile.direct.some(s=>s.resourceSpend||s.taunt||s.interrupt)&&!(profile.support??[]).some(s=>s.resourceSpend);
}
export function compactHuntResourceV2(profile:CompactSkillProfileV2|undefined,lane:'offense'|'support'){
 if(!profile?.resource)return undefined;
 // The offense planner resolves enemy strikes after its damage schedule. A
 // mixed incoming/outgoing source cannot be credited on that schedule.
 if(lane==='offense'&&profile.resource!=='focus'&&profile.resource!=='threads'&&!(profile.resource==='rhythm'&&profile.rhythmEvadeTimeline)&&!compactDirectGuardTimelineV2(profile))return undefined;
 if(lane==='support'&&!['barrier','radiance','resonance'].includes(profile.resource)&&!compactGuardSupportTimelineV2(profile))return undefined;
 return compactResourceStateV2(profile);
}
export function compactResetResourceV2(state:CompactResourceStateV2|undefined){
 if(state){state.stacks=0;state.lastEarnedAt={};state.spentTotal=0;state.pendingDamageBonus=0;state.pendingCritMultiplierBonus=0;state.pendingHealingBonus=0;state.procCounters={};}
}
