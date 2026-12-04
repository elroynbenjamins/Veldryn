/** Visual identity bridge for server-compiled V2 ability IDs.
 * Launch abilities take precedence over additional skill definitions, matching
 * compileServerSkillBuildV2. No display-name guessing or gameplay authority.
 */
import type {ClassId} from '../core/types';
import {SKILLS_V2_CLASS_NAMES,SKILLS_V2_DESIGN_CATALOGUE} from './skills-v2-preview';
import {skillVisualV2} from './skill-effects-v2';
export const SERVER_BASE_VISUAL_IDS_V2={"IRONWARDEN":{"IW_TAUNT":"Rune Challenge","IW_WARD":"Oathwall","IW_BASH":"Rune Bash","SK2_IRON_RIPOSTE":"Iron Riposte","SK2_SHIELDLINE":"Shieldline","SK2_RUNIC_JUDGMENT":"Runic Judgment"},"BASTION":{"BT_CHALLENGE":"Bastion Challenge","BT_FORTRESS":"Layered Fortress","BT_REBUFF":"Fortress Rebuff","SK2_STONE_BRACE":"Stone Brace","SK2_BULWARK_PULSE":"Bulwark Pulse","SK2_CITADEL_SLAM":"Citadel Slam"},"DREADGUARD":{"DG_CHALLENGE":"Dread Challenge","DG_SUSTAIN":"Grim Resolve","DG_BIND":"Binding Chain","SK2_SOUL_REND":"Soul Rend","SK2_DARK_MANTLE":"Dark Mantle","SK2_HARBINGER_STRIKE":"Harbinger Strike"},"WAYFINDER":{"WF_QUARRY":"Perfect Quarry","WF_SHOT":"Windshot","SK2_HUNTER_MARK":"Hunter Mark","SK2_TWIN_ARROWS":"Twin Arrows","SK2_SNARE_SHOT":"Snare Shot","SK2_HEARTSEEKER":"Heartseeker"},"RAVAGER":{"RV_CRUSH":"Crush Guard","RV_SWING":"Titan Swing","SK2_BLOODRUSH":"Bloodrush","SK2_SUNDER_BLOW":"Sunder Blow","SK2_OVERPOWER":"Overpower","SK2_WAR_CRY":"War Cry"},"HEXWEAVER":{"HX_CURSE":"Black Thread","HX_NULL":"Null Script","SK2_CURSE_OF_FRAILTY":"Curse of Frailty","SK2_ARCANE_NEEDLE":"Arcane Needle","SK2_HEX_DETONATION":"Hex Detonation","SK2_VEIL_OF_ASH":"Veil of Ash"},"KNIFE_DANCER":{"KD_LOOP":"Scarlet Loop","KD_FEINT":"Feintstep","SK2_BLADE_FLURRY":"Blade Flurry","SK2_TWIN_FANG":"Twin Fang","SK2_SHADOW_VEIL":"Shadow Veil","SK2_FINAL_DANCE":"Final Dance"},"DAWNKEEPER":{"DK_HEAL":"Dawn Mend","DK_HOT":"Sunthread","DK_SMITE":"Sun Smite","SK2_BEACON_OF_HOPE":"Beacon of Hope","SK2_PURIFYING_LIGHT":"Purifying Light","SK2_SOLAR_HYMN":"Solar Hymn"},"STONECALLER":{"SC_SHIELD":"Resonant Armor","SC_HEAL":"River Stone","SC_THUNDER":"Thunder Totem","SK2_EARTHEN_GRASP":"Earthen Grasp","SK2_SEISMIC_SHELTER":"Seismic Shelter","SK2_RESONANCE_BURST":"Resonance Burst"}} as const;
const slug=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export function resolveServerVisualIdentityV2(classId:ClassId,abilityId:string){
 const className=SKILLS_V2_CLASS_NAMES[classId];
 const catalogue=SKILLS_V2_DESIGN_CATALOGUE[className as keyof typeof SKILLS_V2_DESIGN_CATALOGUE];
 const base:Readonly<Record<string,string>>=SERVER_BASE_VISUAL_IDS_V2[classId];
 if(!catalogue||!base||typeof abilityId!=='string')return undefined;
 const match=/^([A-Z0-9_]+):v2:([012])$/.exec(abilityId);
 if(match&&Object.prototype.hasOwnProperty.call(base,match[1])){
  const name=base[match[1]],row=catalogue.a.find(s=>s[0]===name);
  const variant=row?.[2][Number(match[2])];
  if(variant)return {kind:'skill' as const,name,variant,visual:skillVisualV2(classId,name,variant)};
 }
 const prefix='v2:capstone:'+slug(classId)+':';
 const capstone=catalogue.s.find(s=>abilityId===prefix+slug(s[1]));
 if(capstone)return {kind:'capstone' as const,name:capstone[1],visual:skillVisualV2(classId,capstone[1],undefined,true)};
 const passivePrefix='v2:passive:'+slug(classId)+':';
 for(const branch of catalogue.p)for(const name of branch){
  if(abilityId===passivePrefix+slug(name))return {kind:'passive' as const,name,visual:undefined};
 }
 return undefined;
}
