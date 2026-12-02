import type {ImageSourcePropType} from 'react-native';
import type {RemembranceKind} from '../content/remembrance-policy';
export const remembranceHero:ImageSourcePropType=require('../../assets/event_collectibles/remembrance/hero.webp');
export const remembranceHeroHasTitle=true;
export const remembranceTickets:Partial<Record<RemembranceKind|'chronicle',ImageSourcePropType>>={
 pet:require('../../assets/event_collectibles/remembrance/pet.webp'),
 companion:require('../../assets/event_collectibles/remembrance/companion.webp'),
 emote:require('../../assets/event_collectibles/remembrance/emote.webp'),
 chronicle:require('../../assets/event_collectibles/remembrance/chronicle.webp'),
};
