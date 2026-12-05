/** Procedural skill icon vocabulary for the 2.0 class skills.
 *
 * Icons are drawn from primitives at runtime (see components/SkillIconV2) so
 * every active skill and capstone has its own mark without shipping 72 raster
 * files. The shape family and colour come from the existing combat-effect
 * vocabulary in skill-effects-v2, so an icon reads as the same thing the
 * ability animation plays.
 *
 * This file carries no gameplay authority: no damage, cooldown, targeting or
 * unlock meaning. It only decides how a mark is drawn.
 */
import type {ClassId} from '../core/types';
import {SERVER_BASE_VISUAL_IDS_V2} from './server-skill-visual-identity-v2';
import {
 CAPSTONE_EFFECTS_V2,CLASS_EFFECT_COLORS_V2,EFFECT_ACCENT_COLORS_V2,
 SKILL_EFFECT_SHAPES_V2,SKILL_VARIANT_ACCENTS_V2,
 type EffectAccentV2,type SkillEffectShapeV2,
} from './skill-effects-v2';

/** Central mark. Each is drawn from plain Views; no SVG runtime is available. */
export type GlyphMotifV2='bar'|'blade'|'slash'|'spike'|'arrow'|'cross'|'chevron'
 |'ring'|'disc'|'bolt'|'wave'|'chain'|'star'|'wedge'|'eye'|'drop';
/** Outer plate. Derived from the effect shape so a family stays recognizable. */
export type GlyphFrameV2='disc'|'shield'|'diamond'|'tablet';
export type GlyphRingV2='none'|'thin'|'thick'|'dotted'|'split';
export type GlyphPipV2='none'|'top'|'triad'|'corners';
/** [motif, repeats, ring treatment, accent pips, motif rotation in degrees] */
export type GlyphSpecV2=readonly [GlyphMotifV2,1|2|3,GlyphRingV2,GlyphPipV2,number];

/** Plate shape per effect shape. Keeps icon and animation in the same family. */
export const GLYPH_FRAME_BY_SHAPE_V2:Readonly<Record<SkillEffectShapeV2,GlyphFrameV2>>={
 challenge:'shield',shield:'shield',impact:'diamond',slash:'diamond',burst:'disc',
 quake:'tablet',heal:'disc',chain:'tablet',arrow:'diamond',mark:'disc',volley:'diamond',
 aura:'disc',rune:'tablet',bolt:'diamond',dash:'tablet',flurry:'diamond',cleanse:'disc',
};

/** One mark per active skill. Distinct within every class; see the coverage test. */
export const SKILL_GLYPHS_V2={
 // Ironwarden — oathbound guard: layered walls, runic seals.
 'Rune Challenge':['chevron',2,'thick','top',0],'Oathwall':['bar',3,'thin','none',0],
 'Rune Bash':['star',1,'none','triad',0],'Iron Riposte':['blade',1,'split','none',-45],
 'Shieldline':['spike',3,'thin','corners',0],'Runic Judgment':['wedge',1,'thick','top',180],
 // Bastion — immovable foundation: stacked stone, spreading pulses.
 'Bastion Challenge':['chevron',1,'thick','top',0],'Layered Fortress':['bar',3,'thick','none',0],
 'Fortress Rebuff':['wedge',1,'none','none',90],'Stone Brace':['bar',2,'split','corners',0],
 'Bulwark Pulse':['ring',3,'thin','none',0],'Citadel Slam':['star',1,'none','triad',0],
 // Dreadguard — blood and chains.
 'Dread Challenge':['chevron',3,'dotted','top',0],'Grim Resolve':['drop',1,'split','none',0],
 'Binding Chain':['chain',2,'none','none',0],'Soul Rend':['blade',3,'none','none',-45],
 'Dark Mantle':['bar',2,'dotted','corners',0],'Harbinger Strike':['chain',1,'thick','triad',-45],
 // Wayfinder — shafts, marks and snares.
 'Perfect Quarry':['arrow',1,'thin','top',-45],'Windshot':['arrow',1,'none','none',0],
 'Hunter Mark':['eye',1,'dotted','triad',0],'Twin Arrows':['arrow',2,'none','none',-45],
 'Snare Shot':['ring',2,'dotted','none',0],'Heartseeker':['arrow',3,'split','top',-45],
 // Ravager — momentum and broken guards.
 'Crush Guard':['wedge',1,'none','corners',180],'Titan Swing':['slash',1,'none','none',-45],
 'Bloodrush':['ring',3,'thick','none',0],'Sunder Blow':['bolt',1,'none','triad',0],
 'Overpower':['slash',3,'none','top',-45],'War Cry':['wave',2,'thick','triad',0],
 // Hexweaver — threads, scripts and void.
 'Black Thread':['chain',3,'none','none',0],'Null Script':['cross',1,'split','corners',45],
 'Curse of Frailty':['eye',1,'dotted','none',0],'Arcane Needle':['spike',1,'none','top',0],
 'Hex Detonation':['star',1,'thick','triad',0],'Veil of Ash':['bar',3,'dotted','none',0],
 // Knife Dancer — tempo and edges.
 'Scarlet Loop':['slash',1,'thin','none',-45],'Feintstep':['chevron',2,'none','none',-90],
 'Blade Flurry':['blade',3,'none','none',-45],'Twin Fang':['blade',2,'none','triad',-45],
 'Shadow Veil':['ring',2,'dotted','none',0],'Final Dance':['star',1,'split','corners',0],
 // Dawnkeeper — light, mending and hymns.
 'Dawn Mend':['cross',1,'thin','none',0],'Sunthread':['drop',3,'none','none',0],
 'Sun Smite':['bolt',1,'none','top',0],'Beacon of Hope':['disc',1,'thick','triad',0],
 'Purifying Light':['cross',1,'split','corners',0],'Solar Hymn':['ring',3,'thin','triad',0],
 // Stonecaller — stone, water and storm.
 'Resonant Armor':['bar',2,'thick','none',0],'River Stone':['drop',1,'thin','none',0],
 'Thunder Totem':['bolt',1,'thin','top',0],'Earthen Grasp':['spike',3,'none','none',180],
 'Seismic Shelter':['wedge',1,'thick','corners',0],'Resonance Burst':['ring',3,'split','triad',0],
} as const satisfies Readonly<Record<string,GlyphSpecV2>>;

/** One mark per level-50 capstone. Heavier ring and pip treatment than actives. */
export const CAPSTONE_GLYPHS_V2={
 Oathkeeper:['ring',2,'thick','corners',0],'Runic Retribution':['blade',3,'split','triad',-45],
 Immovable:['spike',2,'thick','corners',0],'Sheltering Wall':['wedge',1,'thick','top',0],
 'Blood Oath':['drop',2,'thick','triad',0],'Dread Dominion':['eye',1,'dotted','corners',0],
 'Perfect Aim':['eye',1,'thick','corners',0],'Unbroken Trail':['wave',3,'thin','triad',0],
 'Final Verdict':['blade',1,'thick','corners',-45],'Unbound Fury':['star',3,'thick','triad',0],
 'Endless Weave':['chain',3,'thick','corners',-45],'Void Surge':['disc',1,'split','triad',0],
 'Scarlet Crescendo':['blade',3,'thick','triad',0],'Silent Answer':['slash',1,'dotted','corners',-45],
 'Dawn Renewal':['cross',3,'thick','corners',45],'Solar Covenant':['star',1,'thick','corners',0],
 'Living Mountain':['wedge',3,'thick','corners',0],'Ritual Surge':['star',3,'split','triad',0],
} as const satisfies Readonly<Record<string,GlyphSpecV2>>;

export interface SkillIconGlyphV2{
 frame:GlyphFrameV2;motif:GlyphMotifV2;count:1|2|3;ring:GlyphRingV2;pip:GlyphPipV2;
 rotate:number;color:string;accent:EffectAccentV2|undefined;accentColor:string;
 shape:SkillEffectShapeV2;capstone:boolean;
}
const has=(table:object,key:string)=>Object.prototype.hasOwnProperty.call(table,key);

/** Resolve the icon for a base skill, a chosen variant, or a capstone.
 * Returns undefined for a name this vocabulary does not cover, so callers keep
 * their own placeholder rather than drawing a misleading mark. */
export function skillIconGlyphV2(classId:ClassId,name:string,variant?:string,capstone=false):SkillIconGlyphV2|undefined{
 if(!has(CLASS_EFFECT_COLORS_V2,classId))return undefined;
 const color=CLASS_EFFECT_COLORS_V2[classId];
 const table=capstone?CAPSTONE_GLYPHS_V2:SKILL_GLYPHS_V2;
 const shapes=capstone?CAPSTONE_EFFECTS_V2:SKILL_EFFECT_SHAPES_V2;
 if(!has(table,name)||!has(shapes,name))return undefined;
 const [motif,count,ring,pip,rotate]=table[name as keyof typeof table] as GlyphSpecV2;
 const shape=shapes[name as keyof typeof shapes] as SkillEffectShapeV2;
 const accents:Readonly<Record<string,EffectAccentV2>>|undefined=capstone?undefined
  :has(SKILL_VARIANT_ACCENTS_V2,name)?SKILL_VARIANT_ACCENTS_V2[name as keyof typeof SKILL_VARIANT_ACCENTS_V2]:undefined;
 const accent=variant&&accents&&has(accents,variant)?accents[variant]:undefined;
 return {
  frame:GLYPH_FRAME_BY_SHAPE_V2[shape],motif,count,ring,pip,rotate,color,
  accent,accentColor:accent?EFFECT_ACCENT_COLORS_V2[accent]:color,shape,capstone,
 };
}

/** Display name for a server/launch ability id (IW_TAUNT, SK2_SHIELDLINE, ...).
 * Lets the live screens, which address abilities by id, reach the same marks as
 * the 2.0 preview without duplicating the id table. */
export function skillNameForAbilityIdV2(classId:ClassId,abilityId:string):string|undefined{
 if(!has(SERVER_BASE_VISUAL_IDS_V2,classId))return undefined;
 const base:Readonly<Record<string,string>>=SERVER_BASE_VISUAL_IDS_V2[classId];
 return has(base,abilityId)?base[abilityId]:undefined;
}

/** Icon for a server/launch ability id. Undefined when the id is not mapped. */
export function abilityIconGlyphV2(classId:ClassId,abilityId:string,variant?:string):SkillIconGlyphV2|undefined{
 const name=skillNameForAbilityIdV2(classId,abilityId);
 return name===undefined?undefined:skillIconGlyphV2(classId,name,variant);
}
