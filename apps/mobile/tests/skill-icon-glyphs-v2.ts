import {readFileSync} from 'node:fs';
import {CLASSES} from '../src/content/classes';
import {SKILLS_V2_CLASS_NAMES,SKILLS_V2_DESIGN_CATALOGUE,skillsV2PreviewFor} from '../src/content/skills-v2-preview';
import {classSelectionDetails} from '../src/core/class-selection';
import {SERVER_BASE_VISUAL_IDS_V2} from '../src/content/server-skill-visual-identity-v2';
import {
 CAPSTONE_GLYPHS_V2,GLYPH_FRAME_BY_SHAPE_V2,SKILL_GLYPHS_V2,
 abilityIconGlyphV2,skillIconGlyphV2,skillNameForAbilityIdV2,
} from '../src/content/skill-icon-glyphs-v2';
import {CAPSTONE_EFFECTS_V2,SKILL_EFFECT_SHAPES_V2,SKILL_VARIANT_ACCENTS_V2} from '../src/content/skill-effects-v2';
import type {ClassId} from '../src/core/types';

let checks=0;const ok=(v:unknown,m:string)=>{checks++;if(!v)throw new Error(m);};
const key=(g:{motif:string;count:number;ring:string;pip:string;rotate:number})=>[g.motif,g.count,g.ring,g.pip,g.rotate].join('/');

// Every active skill and capstone in the catalogue resolves to an icon, so no
// screen has to fall back to a shared per-class picture.
for(const cls of CLASSES){
 const id=cls.id as ClassId;
 const catalogue=SKILLS_V2_DESIGN_CATALOGUE[SKILLS_V2_CLASS_NAMES[id] as keyof typeof SKILLS_V2_DESIGN_CATALOGUE];
 ok(!!catalogue,'catalogue for '+id);
 const marks=new Map<string,string>();
 for(const [name,,variants] of catalogue.a){
  const glyph=skillIconGlyphV2(id,name);
  ok(!!glyph,'active skill has an icon: '+id+' '+name);
  ok(glyph!.frame===GLYPH_FRAME_BY_SHAPE_V2[SKILL_EFFECT_SHAPES_V2[name as keyof typeof SKILL_EFFECT_SHAPES_V2]],
   'icon plate follows the combat effect family: '+name);
  ok(glyph!.color.length===7&&glyph!.color.startsWith('#'),'icon takes the class colour: '+name);
  const seen=marks.get(key(glyph!));
  ok(seen===undefined,'skill icons are distinct inside a class: '+id+' '+name+' repeats '+seen);
  marks.set(key(glyph!),name);
  // A chosen variant only tints the accent pips; the mark itself must not move.
  for(const variant of variants){
   const tinted=skillIconGlyphV2(id,name,variant);
   ok(!!tinted&&key(tinted)===key(glyph!),'variant keeps the base mark: '+name+' / '+variant);
   ok(tinted!.accent===SKILL_VARIANT_ACCENTS_V2[name as keyof typeof SKILL_VARIANT_ACCENTS_V2][variant as never],
    'variant carries its own accent: '+name+' / '+variant);
  }
 }
 for(const [,capstone] of catalogue.s){
  const glyph=skillIconGlyphV2(id,capstone,undefined,true);
  ok(!!glyph&&glyph.capstone,'capstone has an icon: '+id+' '+capstone);
  const seen=marks.get(key(glyph!));
  ok(seen===undefined,'capstone icon is distinct inside a class: '+id+' '+capstone+' repeats '+seen);
  marks.set(key(glyph!),capstone);
 }
 // The six preview skills the screens iterate are the same six that have icons.
 for(const skill of skillsV2PreviewFor(id).skills)ok(!!skillIconGlyphV2(id,skill.name),'preview skill has an icon: '+skill.name);
 // Live character creation addresses abilities by server id, not by name.
 for(const ability of classSelectionDetails(id).abilities){
  ok(!!skillNameForAbilityIdV2(id,ability.id),'creation ability maps to a 2.0 name: '+id+' '+ability.id);
  ok(!!abilityIconGlyphV2(id,ability.id),'creation ability has an icon: '+id+' '+ability.id);
 }
 for(const abilityId of Object.keys(SERVER_BASE_VISUAL_IDS_V2[id]))ok(!!abilityIconGlyphV2(id,abilityId),'server ability id has an icon: '+id+' '+abilityId);
}

// The tables cover exactly the catalogue, with nothing stale left behind.
ok(Object.keys(SKILL_GLYPHS_V2).length===Object.keys(SKILL_EFFECT_SHAPES_V2).length,'one icon per active skill, no extras');
ok(Object.keys(CAPSTONE_GLYPHS_V2).length===Object.keys(CAPSTONE_EFFECTS_V2).length,'one icon per capstone, no extras');
for(const name of Object.keys(SKILL_GLYPHS_V2))ok(name in SKILL_EFFECT_SHAPES_V2,'icon table has no unknown skill: '+name);
for(const name of Object.keys(CAPSTONE_GLYPHS_V2))ok(name in CAPSTONE_EFFECTS_V2,'capstone icon table has no unknown capstone: '+name);

// Unknown input must stay undefined so callers keep their own placeholder
// instead of drawing a mark that means something else.
ok(skillIconGlyphV2('IRONWARDEN','Not A Skill')===undefined,'unknown skill has no icon');
ok(skillIconGlyphV2('IRONWARDEN','Oathkeeper')===undefined,'a capstone is not served as a base skill');
ok(skillIconGlyphV2('IRONWARDEN','Rune Bash',undefined,true)===undefined,'a base skill is not served as a capstone');
ok(abilityIconGlyphV2('IRONWARDEN','BT_CHALLENGE')===undefined,"another class's ability id has no icon");
ok(skillIconGlyphV2('IRONWARDEN','Rune Bash','Not A Variant')?.accent===undefined,'unknown variant falls back to no accent');

// Emissive finish contracts. Both of these broke the icons in review once.
const icon=readFileSync('src/components/SkillIconV2.tsx','utf8');
// The gradient's inner stops are translucent, so without an opaque base the
// light theme shows through and the bright mark disappears.
ok(icon.includes('backgroundColor:PLATE_EDGE'),'the plate keeps an opaque dark base under the gradient');
ok(icon.includes('colorStops:[')&&icon.includes('radial-gradient'),'the plate is lit by a radial class-colour gradient');
// A clipping root would cut the bloom and the halo off at the icon bounds.
ok(!icon.includes("position:'relative',overflow:'hidden'"),'the icon root does not clip the glow');
ok(icon.includes("clip:{position:'absolute'")&&icon.includes("overflow:'hidden'"),'a dedicated square clip still shapes the diamond plate');
ok(icon.includes('dropShadow'),'the mark carries its own bloom');

// Painted art replaces the drawn mark per file, so coverage may be partial but
// the registry must only ever name real 2.0 skills.
const registry=readFileSync('src/theme/skill-icon-art.generated.ts','utf8');
ok(registry.includes('Generated by tools/generate-skill-icon-art-registry.mjs'),'the art registry stays generated, not hand-edited');
const total=Number.parseInt(registry.split('SKILL_ICON_ART_TOTAL=')[1]??'',10);
ok(total===72,'the art registry tracks all 54 actives and 18 capstones, saw '+total);
const everyName=new Set<string>();
for(const cls of CLASSES){
 const entry=SKILLS_V2_DESIGN_CATALOGUE[SKILLS_V2_CLASS_NAMES[cls.id as ClassId] as keyof typeof SKILLS_V2_DESIGN_CATALOGUE];
 for(const [skillName] of entry.a)everyName.add(skillName);
 for(const [,capstone] of entry.s)everyName.add(capstone);
}
for(const key of [...registry.matchAll(/^  "([^"]+)":/gm)].map(m=>m[1]))ok(everyName.has(key),'art registry names a real skill: '+key);
ok(icon.includes('skillIconArtSource(name)'),'the icon prefers painted art when it exists');
ok(icon.includes('lockedArt'),'painted art has its own locked treatment');

console.log('skill icon glyphs v2 ok ('+checks+' checks)');
