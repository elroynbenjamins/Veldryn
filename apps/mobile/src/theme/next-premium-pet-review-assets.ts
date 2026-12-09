import type {ImageSourcePropType} from 'react-native';
type PetArt=Readonly<{portrait:ImageSourcePropType;icon:ImageSourcePropType;showcase:ImageSourcePropType;atlas:ImageSourcePropType}>;
/** Deluxe pet assets retired. Legacy review callers receive no art. */
export function getNextPremiumReviewPet(_id:string|undefined):PetArt|undefined{return undefined;}
