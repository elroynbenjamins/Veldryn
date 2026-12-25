import {useState} from 'react';
import {ActivityIndicator,Image,Pressable,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {ItemArtwork} from '../ItemArtwork';
import {useGameTheme} from '../../theme/ThemeContext';
import type {PartySigilShopSnapshot} from '../../core/party-events-live';
import {PARTY_SIGIL_OFFER_COPY,PARTY_SIGIL_SHOP_SECTIONS} from '../../content/party-event-content';
import {partyEventNameStyle} from '../../content/party-event-name-styles';
import {partyEventPiecesOfTier} from '../../content/party-event-equipment';
import {partySigilArt,partySigilOfferArt} from '../../theme/party-event-art';
import {PARTY_SIGIL_CHEST_WEAR_LEVEL,PARTY_SIGIL_SHOP_CATALOG_V1,type PartySigilOfferV1 as PartySigilShopOffer} from '../../../../../backend/src/server/party/party-sigil-shop-v1';
import type {PartyEventShared,PartyEventStyles} from './party-event-styles';

/** A frame is a thin transparent outline, so it is shown over the background it matches. */
const FRAME_BACKING:Readonly<Record<string,string>>={psigil_caravan_border:'psigil_caravan_background',psigil_nightfall_border:'psigil_nightfall_background'};
const WIDE_OFFERS=new Set(['psigil_caravan_border','psigil_nightfall_border','psigil_caravan_background','psigil_nightfall_background']);

function OfferTile({offerId,styleId,s}:{offerId:string;styleId:string|null;s:PartyEventStyles}){
 const style=styleId?partyEventNameStyle(styleId):undefined;
 if(style)return <View style={s.swatch}><Text style={[s.swatchText,{color:style.colors[0]}]}>Aa</Text>
  {style.colors.length>1?<View style={s.swatchBars}>{style.colors.map(color=><View key={color} style={[s.swatchBar,{backgroundColor:color}]}/>)}</View>:null}</View>;
 if(WIDE_OFFERS.has(offerId)){const backing=FRAME_BACKING[offerId];
  return <View style={s.offerWide}>{backing?<Image source={partySigilOfferArt(backing)} resizeMode="cover" style={[s.offerFill,s.offerBacking]}/>:null}
   <Image source={partySigilOfferArt(offerId)} resizeMode={backing?'stretch':'cover'} style={s.offerFill}/></View>;}
 return <Image source={partySigilOfferArt(offerId)} resizeMode="contain" style={s.offerArt}/>;
}

/** The Sigil shop. Every price is asked for twice (tap the price, then confirm), a price the
 * player cannot afford says how many Sigils are missing, and a chest opens to show its drops.
 * A chest is locked until one of the account's characters is high enough to wear its gear. */
export function PartyEventShop({shop,busy,s,gl,n,onBuy,onUseStyle}:PartyEventShared&{shop:PartySigilShopSnapshot|null;busy:boolean;
 onBuy:(offer:PartySigilShopOffer)=>unknown;onUseStyle:(styleId:string)=>unknown}){
 const C=useGameTheme();
 const [open,setOpen]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null);
 if(!shop)return <ActivityIndicator color={C.accent}/>;
 const sigil=<Image source={partySigilArt} style={s.sigilSmall}/>;
 return <View style={s.body}>
  <Text style={s.copy}>{gl('Earn Party Sigils from every event reward. They never expire.')}</Text>
  {!shop.shopEnabled?<Text style={s.strong}>{gl('The Sigil shop opens soon. Your Sigils are safe until then.')}</Text>:null}
  {PARTY_SIGIL_SHOP_SECTIONS.map(section=>{
   // Party Event equipment comes later: a gear chest the server does not sell is left out instead of shown locked.
   const offers=PARTY_SIGIL_SHOP_CATALOG_V1.filter(offer=>PARTY_SIGIL_OFFER_COPY[offer.id]?.section===section
    &&(offer.grant.kind!=='gear_chest'||shop.offers.some(row=>row.offerId===offer.id&&row.available)));
   if(!offers.length)return null;
   return <View key={section} style={s.card}><Text style={s.cardTitle}>{gl(section)}</Text>{offers.map((offer,index)=>{
    const live=shop.offers.find(row=>row.offerId===offer.id),price=live?.price??offer.sigils,owned=shop.ownedOfferIds.includes(offer.id);
    const chestTier=offer.grant.kind==='gear_chest'?offer.grant.tier:null,wearLevel=chestTier?PARTY_SIGIL_CHEST_WEAR_LEVEL[chestTier]:0;
    // A chest whose gear none of the account's characters can wear yet cannot be bought.
    const levelLocked=wearLevel>shop.highestCharacterLevel;
    const available=shop.shopEnabled&&live?.available===true,short=Math.max(0,price-shop.sigils),can=available&&!owned&&!levelLocked&&short===0;
    const pieces=chestTier&&open===offer.id?partyEventPiecesOfTier(chestTier):[];
    const styleId=offer.grant.kind==='name_style'?offer.grant.styleId:null;
    const info=<><OfferTile offerId={offer.id} styleId={styleId} s={s}/>
     <View style={s.flex}><Text style={s.optionTitle}>{gl(offer.name)}</Text><Text style={s.meta}>{gl(PARTY_SIGIL_OFFER_COPY[offer.id]?.detail??'')}</Text>
      {chestTier?<Text style={s.link}>{gl(open===offer.id?'Hide contents':'See what is inside')}</Text>:null}
      {levelLocked?<Text style={s.warn}>{gl('Needs a level {level} character').replace('{level}',String(wearLevel))}</Text>:null}
      {!owned&&available&&!levelLocked&&short>0?<Text style={s.warn}>{gl('Need {amount} more Sigils').replace('{amount}',n(short))}</Text>:null}
      {!owned&&shop.shopEnabled&&!available?<Text style={s.warn}>{gl('Not available right now')}</Text>:null}
     </View></>;
    return <View key={offer.id} style={[s.offer,index===0&&s.offerFirst]}>
     <View style={s.offerRow}>
      {chestTier?<Pressable style={s.offerInfo} accessibilityRole="button" accessibilityState={{expanded:open===offer.id}}
        accessibilityLabel={gl(offer.name)+'. '+gl(open===offer.id?'Hide contents':'See what is inside')} onPress={()=>setOpen(open===offer.id?null:offer.id)}>{info}</Pressable>
       :<View style={s.offerInfo}>{info}</View>}
      {owned&&styleId?<GameButton compact tone="secondary" disabled={busy} title={gl('Use')} accessibilityLabel={gl('Use')+' '+gl(offer.name)} onPress={()=>onUseStyle(styleId)}/>
       :owned?<Text style={s.done}>{gl('Owned')}</Text>
       :<GameButton compact tone={can?'primary':'secondary'} disabled={!can||busy} title={n(price)} icon={sigil} iconLabel={n(price)}
         accessibilityLabel={gl('Buy {name} for {price} Party Sigils').replace('{name}',gl(offer.name)).replace('{price}',n(price))} onPress={()=>setConfirm(offer.id)}/>}
     </View>
     {pieces.length?<><Text style={s.meta}>{gl('{count} possible drops, each equally likely').replace('{count}',n(pieces.length))}</Text>
      <View style={s.contents}>{pieces.map(piece=><ItemArtwork key={piece.id} itemId={piece.id} size={40}/>)}</View></>:null}
     {confirm===offer.id&&can?<View style={s.confirm}>
      <Text style={[s.strong,s.flex]}>{gl('Spend {price} Sigils on {name}?').replace('{price}',n(price)).replace('{name}',gl(offer.name))}</Text>
      <GameButton compact tone="secondary" disabled={busy} title={gl('Cancel')} onPress={()=>setConfirm(null)}/>
      <GameButton compact loading={busy} disabled={busy} title={gl('Buy')} onPress={()=>{setConfirm(null);return onBuy(offer);}}/>
     </View>:null}
    </View>;})}</View>;})}
 </View>;
}
