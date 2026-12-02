import type {ImageSourcePropType} from 'react-native';
import type {RemembranceKind} from '../content/remembrance-policy';
// The reviewed pixel-art pack replaces this module with bundled static imports.
// Keep a buildable fallback until the binary assets have been added to the branch.
export const remembranceHero:ImageSourcePropType=require('../../assets/card-backgrounds/cosmic_gate_wide_v2.webp');
export const remembranceHeroHasTitle:boolean=false;
export const remembranceTickets:Partial<Record<RemembranceKind|'chronicle',ImageSourcePropType>>={};
