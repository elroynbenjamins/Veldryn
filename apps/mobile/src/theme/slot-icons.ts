import type {ImageSourcePropType} from 'react-native';
import type {GearSlot} from '../core/types';

// White-on-transparent silhouettes from scripts/generate-slot-icons.mjs; tint them where drawn.
export const SLOT_ICONS:Record<GearSlot,ImageSourcePropType>={
 helmet:require('../../assets/slot-icons-v1/helmet.png'),
 chest:require('../../assets/slot-icons-v1/chest.png'),
 legs:require('../../assets/slot-icons-v1/legs.png'),
 gloves:require('../../assets/slot-icons-v1/gloves.png'),
 boots:require('../../assets/slot-icons-v1/boots.png'),
 weapon:require('../../assets/slot-icons-v1/weapon.png'),
 offhand:require('../../assets/slot-icons-v1/offhand.png'),
 cape:require('../../assets/slot-icons-v1/cape.png'),
 amulet:require('../../assets/slot-icons-v1/amulet.png'),
 ring:require('../../assets/slot-icons-v1/ring.png'),
};
