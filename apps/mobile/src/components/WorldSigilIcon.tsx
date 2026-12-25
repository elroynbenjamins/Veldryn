import {Image} from 'react-native';

/**
 * World Sigils: the shared icon for the account-wide World Boss currency.
 * Same contract as ExpeditionMarkIcon: decorative, sized by `size`; the amount and
 * the word "Sigils" next to it carry the meaning.
 */
const SOURCE=require('../../assets/currency/world-sigils.webp');
export function WorldSigilIcon({size=28}:{size?:number}){
 return <Image source={SOURCE} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" fadeDuration={0} style={{width:size,height:size}}/>;
}
