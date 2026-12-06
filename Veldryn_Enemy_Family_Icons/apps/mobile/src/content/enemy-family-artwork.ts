import type {ImageSourcePropType} from 'react-native';
import type {EnemyFamilyId} from './enemy-families';

export const ENEMY_FAMILY_ARTWORK: Readonly<Record<EnemyFamilyId, ImageSourcePropType>> = {
  UNDEAD: require('../../assets/enemy-families/UNDEAD.webp'),
  HUMAN: require('../../assets/enemy-families/HUMAN.webp'),
  ORC: require('../../assets/enemy-families/ORC.webp'),
  BEAST: require('../../assets/enemy-families/BEAST.webp'),
  VERMIN: require('../../assets/enemy-families/VERMIN.webp'),
  NATURE: require('../../assets/enemy-families/NATURE.webp'),
  CONSTRUCT: require('../../assets/enemy-families/CONSTRUCT.webp'),
  ELEMENTAL: require('../../assets/enemy-families/ELEMENTAL.webp'),
  SPIRIT: require('../../assets/enemy-families/SPIRIT.webp'),
  GIANT: require('../../assets/enemy-families/GIANT.webp'),
};
