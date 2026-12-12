import type {ThemeColors} from './theme';
import type {StatIconKind} from '../components/StatIcon';

/** Identity colour, not feedback colour.
 *
 * A stat or a content category always wears the same colour, so the player
 * learns to find it by hue before reading the label: defence reads blue
 * wherever it appears, gathering reads green, crafting reads amber. This is
 * separate from `statColor`-style feedback, which colours a *delta* good or
 * bad and changes from moment to moment.
 *
 * The map resolves to the active theme's semantic colours rather than fixed
 * hex, so it holds up in every 1.x theme as well as the 2.0 palette, and it
 * inherits their contrast against panel surfaces.
 */
export function statIdentityColor(C:ThemeColors,kind:StatIconKind):string{
 switch(kind){
  case 'health':case 'currentHealth':return C.good;
  case 'attack':case 'penetration':case 'physical':case 'retaliation':return C.bad;
  case 'power':case 'potency':case 'critDamage':case 'fire':case 'ice':return C.warning;
  case 'defense':case 'armor':case 'tenacity':case 'ward':case 'resistance':case 'arcane':return C.info;
  case 'critChance':case 'accuracy':case 'readiness':case 'nature':return C.good;
  case 'evasion':case 'haste':case 'shadow':return C.special;
  // Gear and progression tools share the crafting accent.
  case 'enhance':case 'gems':case 'sets':case 'slots':case 'guide':return C.accent;
 }
}

/** The Skills navigator's category label, coloured by what the skill is for. */
export type ContentCategory='combat'|'gathering'|'crafting'|'other'|'companions';
export function contentCategoryColor(C:ThemeColors,category:ContentCategory):string{
 switch(category){
  case 'combat':return C.bad;
  case 'gathering':return C.good;
  case 'crafting':return C.warning;
  case 'companions':return C.special;
  case 'other':return C.muted;
 }
}
