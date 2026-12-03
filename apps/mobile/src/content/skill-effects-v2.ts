/** Private 2.0 base-skill visual vocabulary. No damage, targeting, proc or timing authority. */
import type {ClassId} from '../core/types';
export const SKILL_EFFECT_SHAPES_V2={"Rune Challenge":"challenge","Oathwall":"shield","Rune Bash":"impact","Iron Riposte":"slash","Shieldline":"shield","Runic Judgment":"burst","Bastion Challenge":"challenge","Layered Fortress":"shield","Fortress Rebuff":"impact","Stone Brace":"shield","Bulwark Pulse":"shield","Citadel Slam":"quake","Dread Challenge":"challenge","Grim Resolve":"heal","Binding Chain":"chain","Soul Rend":"slash","Dark Mantle":"shield","Harbinger Strike":"chain","Perfect Quarry":"arrow","Windshot":"arrow","Hunter Mark":"mark","Twin Arrows":"volley","Snare Shot":"arrow","Heartseeker":"arrow","Crush Guard":"impact","Titan Swing":"slash","Bloodrush":"aura","Sunder Blow":"impact","Overpower":"slash","War Cry":"aura","Black Thread":"chain","Null Script":"rune","Curse of Frailty":"mark","Arcane Needle":"bolt","Hex Detonation":"burst","Veil of Ash":"shield","Scarlet Loop":"slash","Feintstep":"dash","Blade Flurry":"flurry","Twin Fang":"flurry","Shadow Veil":"aura","Final Dance":"flurry","Dawn Mend":"heal","Sunthread":"heal","Sun Smite":"bolt","Beacon of Hope":"shield","Purifying Light":"cleanse","Solar Hymn":"aura","Resonant Armor":"shield","River Stone":"heal","Thunder Totem":"bolt","Earthen Grasp":"quake","Seismic Shelter":"shield","Resonance Burst":"burst"} as const;
export type SkillEffectShapeV2=typeof SKILL_EFFECT_SHAPES_V2[keyof typeof SKILL_EFFECT_SHAPES_V2];
export const CLASS_EFFECT_COLORS_V2={"IRONWARDEN":"#D9BF78","BASTION":"#B7CBDC","DREADGUARD":"#D46B8D","WAYFINDER":"#8ADCB3","RAVAGER":"#F3A36C","HEXWEAVER":"#BC9CFF","KNIFE_DANCER":"#F07891","DAWNKEEPER":"#FFE29A","STONECALLER":"#85D5CF"} as const;
export type EffectQualityV2='off'|'minimal'|'standard'|'enhanced';
export const EFFECT_BUDGET_V2={off:0,minimal:1,standard:5,enhanced:9} as const;
export const EFFECT_DURATION_V2={challenge:350,shield:480,impact:320,slash:330,burst:580,quake:520,heal:460,chain:420,arrow:300,mark:340,volley:420,aura:480,rune:420,bolt:340,dash:260,flurry:480,cleanse:500} as const;
export function skillVisualV2(classId:ClassId,name:string){
 if(!Object.prototype.hasOwnProperty.call(SKILL_EFFECT_SHAPES_V2,name))return undefined;
 const shape=SKILL_EFFECT_SHAPES_V2[name as keyof typeof SKILL_EFFECT_SHAPES_V2];
 return {shape,color:CLASS_EFFECT_COLORS_V2[classId],durationMs:EFFECT_DURATION_V2[shape]};
}
