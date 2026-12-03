/** Private 2.0 base-skill visual vocabulary. No damage, targeting, proc or timing authority. */
import type {ClassId} from '../core/types';
import {SKILLS_V2_CLASS_NAMES,SKILLS_V2_DESIGN_CATALOGUE} from './skills-v2-preview';
export const SKILL_EFFECT_SHAPES_V2={"Rune Challenge":"challenge","Oathwall":"shield","Rune Bash":"impact","Iron Riposte":"slash","Shieldline":"shield","Runic Judgment":"burst","Bastion Challenge":"challenge","Layered Fortress":"shield","Fortress Rebuff":"impact","Stone Brace":"shield","Bulwark Pulse":"shield","Citadel Slam":"quake","Dread Challenge":"challenge","Grim Resolve":"heal","Binding Chain":"chain","Soul Rend":"slash","Dark Mantle":"shield","Harbinger Strike":"chain","Perfect Quarry":"arrow","Windshot":"arrow","Hunter Mark":"mark","Twin Arrows":"volley","Snare Shot":"arrow","Heartseeker":"arrow","Crush Guard":"impact","Titan Swing":"slash","Bloodrush":"aura","Sunder Blow":"impact","Overpower":"slash","War Cry":"aura","Black Thread":"chain","Null Script":"rune","Curse of Frailty":"mark","Arcane Needle":"bolt","Hex Detonation":"burst","Veil of Ash":"shield","Scarlet Loop":"slash","Feintstep":"dash","Blade Flurry":"flurry","Twin Fang":"flurry","Shadow Veil":"aura","Final Dance":"flurry","Dawn Mend":"heal","Sunthread":"heal","Sun Smite":"bolt","Beacon of Hope":"shield","Purifying Light":"cleanse","Solar Hymn":"aura","Resonant Armor":"shield","River Stone":"heal","Thunder Totem":"bolt","Earthen Grasp":"quake","Seismic Shelter":"shield","Resonance Burst":"burst"} as const;
export type SkillEffectShapeV2=typeof SKILL_EFFECT_SHAPES_V2[keyof typeof SKILL_EFFECT_SHAPES_V2];
export const CLASS_EFFECT_COLORS_V2={"IRONWARDEN":"#D9BF78","BASTION":"#B7CBDC","DREADGUARD":"#D46B8D","WAYFINDER":"#8ADCB3","RAVAGER":"#F3A36C","HEXWEAVER":"#BC9CFF","KNIFE_DANCER":"#F07891","DAWNKEEPER":"#FFE29A","STONECALLER":"#85D5CF"} as const;
export type EffectQualityV2='off'|'minimal'|'standard'|'enhanced';
export const EFFECT_BUDGET_V2={off:0,minimal:1,standard:5,enhanced:9} as const;
export const EFFECT_DURATION_V2={challenge:350,shield:480,impact:320,slash:330,burst:580,quake:520,heal:460,chain:420,arrow:300,mark:340,volley:420,aura:480,rune:420,bolt:340,dash:260,flurry:480,cleanse:500} as const;
/** Secondary visual accents, scoped to base skill + exact variant name. These
 * illustrate themes only; they never claim a hit, proc, heal or status occurred. */
export const SKILL_VARIANT_ACCENTS_V2={"Rune Challenge":{"Vow of Steel":"ward","Provocation":"link","War Cry":"power"},"Oathwall":{"Stone Oath":"power","Shared Oath":"link","Reflective Oath":"counter"},"Rune Bash":{"Silencing Rune":"control","Breaker Rune":"power","Guarding Rune":"ward"},"Iron Riposte":{"Unbroken":"ward","Punisher":"power","Rallying":"haste"},"Shieldline":{"Hold Fast":"power","Battle Line":"link","Bastion Link":"ward"},"Runic Judgment":{"Execution Seal":"power","Defiant Seal":"heal","Binding Seal":"control"},"Bastion Challenge":{"Anchor":"ward","Defender":"link","Iron Threat":"power"},"Layered Fortress":{"Granite":"power","Shelter":"link","Reinforced":"rune"},"Fortress Rebuff":{"Heavy Rebuff":"power","Sentry Rebuff":"ward","Crushing Rebuff":"control"},"Stone Brace":{"Enduring Brace":"power","Shared Brace":"link","Iron Counter":"counter"},"Bulwark Pulse":{"Deep Foundation":"power","Wide Rampart":"link","Renewing Stone":"heal"},"Citadel Slam":{"Quake":"control","Unyielding":"heal","Siegebreak":"power"},"Dread Challenge":{"Grim Call":"control","Blood Call":"heal","Terror Call":"power"},"Grim Resolve":{"Sanguine":"power","Defiance":"ward","Cruel Recovery":"counter"},"Binding Chain":{"Severing Chain":"control","Barbed Chain":"bleed","Iron Chain":"ward"},"Soul Rend":{"Blood Rend":"heal","Terror Rend":"control","Savage Rend":"power"},"Dark Mantle":{"Graveguard":"power","Oppressive":"control","Bloodveil":"heal"},"Harbinger Strike":{"Execution Chain":"power","Unnerving":"control","Reaper Guard":"ward"},"Perfect Quarry":{"Sniper":"power","Reliable":"mark","Hunting Party":"link"},"Windshot":{"Gale":"multi","Piercing":"pierce","Swift":"haste"},"Hunter Mark":{"Weak Point":"power","Trapper":"ward","Coordinated":"link"},"Twin Arrows":{"Volley":"multi","Twin Fang":"power","Defensive Fire":"haste"},"Snare Shot":{"Binding":"control","Predator":"power","Escape":"haste"},"Heartseeker":{"Execution":"power","Hawkeye":"pierce","Steady Hand":"rune"},"Crush Guard":{"Shatter":"control","Maul":"power","Rallybreak":"link"},"Titan Swing":{"Brutal":"power","Wild":"multi","Guarded":"ward"},"Bloodrush":{"Reckless":"haste","Measured":"ward","Predatory":"heal"},"Sunder Blow":{"Armor Break":"pierce","Bonebreak":"control","Seismic":"power"},"Overpower":{"Finisher":"power","Warpath":"haste","Skullguard":"ward"},"War Cry":{"Slaughter":"power","Iron Will":"ward","Shared Roar":"link"},"Black Thread":{"Wither":"control","Rupture":"power","Deep Hex":"dot"},"Null Script":{"Silence Script":"control","Erase Script":"power","Siphon Script":"ward"},"Curse of Frailty":{"Withering":"control","Exposed":"mark","Safeguard":"ward"},"Arcane Needle":{"Forked":"multi","Focused":"power","Lingering":"dot"},"Hex Detonation":{"Voidburst":"power","Soul Rend":"heal","Corruption":"dot"},"Veil of Ash":{"Twilight":"power","Cinder Veil":"counter","Spell Echo":"rune"},"Scarlet Loop":{"Flurry":"multi","Red Edge":"power","Shadow Arc":"haste"},"Feintstep":{"Ghoststep":"haste","Lunge":"power","Counterstep":"counter"},"Blade Flurry":{"Rapid":"multi","Precise":"power","Shadow":"haste"},"Twin Fang":{"Venom":"bleed","Finisher":"power","Safe Cut":"heal"},"Shadow Veil":{"Untouchable":"haste","Assassin":"power","Smoke Screen":"link"},"Final Dance":{"Blood Waltz":"heal","Perfect Finale":"power","Flow State":"rune"},"Dawn Mend":{"Mercy":"power","Steady Dawn":"dot","Battle Dawn":"link"},"Sunthread":{"Golden Thread":"power","Shared Thread":"link","Vital Thread":"ward"},"Sun Smite":{"Searing":"power","Merciful":"heal","Dazzling":"control"},"Beacon of Hope":{"Bastion Sun":"power","Shared Light":"link","Renewal":"heal"},"Purifying Light":{"Cleanse":"control","Restoration":"heal","Shielded Purity":"ward"},"Solar Hymn":{"Sanctuary":"heal","War Hymn":"power","Enduring Hymn":"dot"},"Resonant Armor":{"Granite":"power","Conduit":"link","Electric":"counter"},"River Stone":{"Spring":"power","Cleansing Stream":"cleanse","Mender":"dot"},"Thunder Totem":{"Storm Drum":"power","Runic Totem":"haste","Earth Totem":"ward"},"Earthen Grasp":{"Quake":"control","Stormbind":"power","Safeguard":"ward"},"Seismic Shelter":{"Deep Roots":"power","Wide Roots":"link","Living Stone":"heal"},"Resonance Burst":{"Earth Song":"ward","Storm Song":"haste","River Song":"heal"}} as const;
export type EffectAccentV2='ward'|'link'|'power'|'counter'|'control'|'haste'|'heal'|'rune'|'bleed'|'multi'|'pierce'|'mark'|'dot'|'cleanse';
export const CAPSTONE_EFFECTS_V2={"Oathkeeper":"shield","Runic Retribution":"slash","Immovable":"shield","Sheltering Wall":"shield","Blood Oath":"heal","Dread Dominion":"mark","Perfect Aim":"arrow","Unbroken Trail":"aura","Final Verdict":"slash","Unbound Fury":"aura","Endless Weave":"chain","Void Surge":"burst","Scarlet Crescendo":"flurry","Silent Answer":"slash","Dawn Renewal":"heal","Solar Covenant":"aura","Living Mountain":"shield","Ritual Surge":"aura"} as const;
export const EFFECT_ACCENT_COLORS_V2:Record<EffectAccentV2,string>={ward:'#92C9FF',link:'#B4E6F5',power:'#FFF0AD',counter:'#F5B597',control:'#D1B4F7',haste:'#99E4EA',heal:'#8CE4A8',rune:'#D1B4F7',bleed:'#F57D92',multi:'#FDE5BC',pierce:'#F6F2DB',mark:'#E3BA79',dot:'#D1B4F7',cleanse:'#C5F5E9'};
export function skillVisualV2(classId:ClassId,name:string,variant?:string,capstone=false){
 const catalogue=SKILLS_V2_DESIGN_CATALOGUE[SKILLS_V2_CLASS_NAMES[classId] as keyof typeof SKILLS_V2_DESIGN_CATALOGUE];
 if(!catalogue)return undefined;
 if(capstone){
  if(!catalogue.s.some(spec=>spec[1]===name))return undefined;
  if(!Object.prototype.hasOwnProperty.call(CAPSTONE_EFFECTS_V2,name))return undefined;
  const shape=CAPSTONE_EFFECTS_V2[name as keyof typeof CAPSTONE_EFFECTS_V2];
  return {shape,color:CLASS_EFFECT_COLORS_V2[classId],durationMs:650,accent:'rune' as EffectAccentV2};
 }
 if(!catalogue.a.some(skill=>skill[0]===name)||!Object.prototype.hasOwnProperty.call(SKILL_EFFECT_SHAPES_V2,name))return undefined;
 const shape=SKILL_EFFECT_SHAPES_V2[name as keyof typeof SKILL_EFFECT_SHAPES_V2];
 const entries:Readonly<Record<string,EffectAccentV2>>=SKILL_VARIANT_ACCENTS_V2[name as keyof typeof SKILL_VARIANT_ACCENTS_V2];
 const accent=variant&&Object.prototype.hasOwnProperty.call(entries,variant)?entries[variant]:undefined;
 return {shape,color:CLASS_EFFECT_COLORS_V2[classId],durationMs:EFFECT_DURATION_V2[shape],accent};
}

/** Visual-only reference samples. Duration is animation length, never status uptime. */
export const STATUS_EFFECT_VISUALS_V2={
 burn:{shape:'aura',color:'#FCA15C',accent:'dot'},
 poison:{shape:'aura',color:'#A8D86D',accent:'dot'},
 frost:{shape:'mark',color:'#8DDCFF',accent:'control'},
 bleed:{shape:'slash',color:'#F07891',accent:'bleed'},
 barrier:{shape:'shield',color:'#8AC7FF',accent:'ward'},
 healing:{shape:'heal',color:'#94E6B1',accent:'heal'},
 ward:{shape:'rune',color:'#BBA3FA',accent:'ward'},
 stun:{shape:'impact',color:'#F9D77F',accent:'control'},
 hex:{shape:'mark',color:'#BB92ED',accent:'control'},
 haste:{shape:'aura',color:'#9EE7E6',accent:'haste'},
 cleanse:{shape:'cleanse',color:'#D2F5EF',accent:'cleanse'}
} as const;
export type StatusVisualIdV2=keyof typeof STATUS_EFFECT_VISUALS_V2;
export function statusVisualV2(id:StatusVisualIdV2){
 const value=STATUS_EFFECT_VISUALS_V2[id];
 return value?{...value,durationMs:EFFECT_DURATION_V2[value.shape]}:undefined;
}
