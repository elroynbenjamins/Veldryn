import type {ImageSourcePropType} from 'react-native';

const CANDY_ART:ImageSourcePropType=require('../../assets/dungeon-shop/delver-candy.webp');

const CANDY_OFFER_IDS=new Set(['dshop_candy_combat_xp','dshop_candy_skill_xp','dshop_candy_gathering_speed']);

export function dungeonShopCandyOfferArt(offerId:string):ImageSourcePropType|undefined{
 return CANDY_OFFER_IDS.has(offerId)?CANDY_ART:undefined;
}
