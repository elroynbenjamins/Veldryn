import {useMemo,useRef,useState,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {AmountField} from '../components/AmountField';
import {TabsV2} from '../components/GameUiV2';
import {GoldIcon} from '../components/GoldIcon';
import {LoadingState} from '../components/LoadingState';
import {MarketOrderBook} from '../components/MarketOrderBook';
import {GoldRange,MarketPopup} from '../components/MarketPopup';
import {ResourceIcon} from '../components/ResourceIcon';
import {SocialActionButton} from '../components/SocialActionButton';
import {mostMarketOrder,mostMarketUnits,openMarketOffers,planMarketPurchase,type MarketPurchasePlan} from '../core/market-book';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketText} from '../i18n/market-text';
import type {Language} from '../i18n/languages';
import type {MarketMaterial,MarketTradeQuote} from '../online/market';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';

type BuyTab='simple'|'advanced'|'listings';
const digits=(text:string)=>text.replace(/[^0-9]/g,'').replace(/^0+/,'').slice(0,9);

/**
 * Buying one material, in as much detail as the player wants.
 *
 *   Simple    an amount and what it costs
 *   Advanced  the same, with the price range, the 30-day average and a highest price for one
 *   Listings  the order book, and every listing with its seller; tapping one asks for that amount at no more than that price
 *
 * With buy orders open, Advanced orders what is not on sale at the highest price: that Gold is set aside.
 *
 * Whatever the tab, the cheapest listings are taken first. The listings came with the material, so nothing is asked while
 * the player types; the button carries the total and the server refuses to charge more.
 */
export function MarketBuyPopup({language,itemId,name,material,gold,error,busy,online,reduceMotion,ordersEnabled=false,orderDays=7,inspector,onBuy,onQuote,onOrder,onInspect,onClose}:{
 language:Language;itemId:string;name:string;material:MarketMaterial|null;gold:number;error:string;busy:boolean;online:boolean;
 reduceMotion?:boolean;ordersEnabled?:boolean;orderDays?:number;onOrder?:(units:number,unitGold:number,totalGold:number)=>Promise<unknown>;/** The item window. It opens from inside this one, because iOS cannot swap two windows at once. */inspector:ReactNode;onBuy:(plan:MarketPurchasePlan,maxUnitGold:number,quote?:MarketTradeQuote)=>Promise<unknown>;onQuote?:(units:number,maxUnitGold:number)=>Promise<MarketTradeQuote>;onInspect:()=>void;onClose:()=>void;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const a=(text:string,params?:Record<string,string|number>)=>marketText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const [chosen,setTab]=useState<BuyTab|null>(null);
 const [typed,setAmount]=useState<string|null>(null),[highest,setHighest]=useState('');
 const [quoted,setQuoted]=useState<{key:string;value:MarketTradeQuote}|null>(null),[quoting,setQuoting]=useState(false),[quoteError,setQuoteError]=useState(false);const quoteGeneration=useRef(0);
 const offers=material?.offers??[],buyable=openMarketOffers(offers).length>0;
 // An order has a smallest amount, a purchase has none.
 const lot=ordersEnabled?material?.minimumLot??1:1,amount=typed??String(buyable?1:lot);
 // Without anything on sale there is still an order to place.
 const tab=chosen??(ordersEnabled&&material&&!buyable?'advanced':'simple');
 // The highest price only counts where the player can see it.
 const limit=tab==='advanced'?Number(highest)||0:0;
 const wanted=Number(amount)||0,plan=planMarketPurchase(offers,wanted,limit);
 const priced=ordersEnabled&&!!material?.approved&&limit>=(material.minUnitPrice??1)&&limit<=(material.maxUnitPrice??0);
 const rest=priced&&!plan.capped&&wanted>=lot?wanted-plan.units:0,set=rest*limit,totalGold=plan.totalGold+set;
 const most=priced?Math.min(999_999_999,mostMarketOrder(offers,gold,limit)):mostMarketUnits(offers,gold,limit),tooPoor=totalGold>gold;
 const quoteKey=JSON.stringify([itemId,wanted,limit,material]);
 const currentQuoteKey=useRef(quoteKey);currentQuoteKey.current=quoteKey;
 const confirmed=quoted?.key===quoteKey?quoted.value:undefined;
 const quoteTooPoor=!!confirmed&&confirmed.buyerTotalGold>gold;
 const quoteReady=!!plan.units&&!plan.short&&wanted===plan.units&&!rest;
 const askQuote=async()=>{if(!onQuote||quoting||!quoteReady)return;const token=++quoteGeneration.current;setQuoting(true);setQuoteError(false);
  try{const value=await onQuote(wanted,limit);if(token===quoteGeneration.current&&currentQuoteKey.current===quoteKey)setQuoted({key:quoteKey,value});}
  catch{if(token===quoteGeneration.current){setQuoted(null);setQuoteError(true);}}
  finally{if(token===quoteGeneration.current)setQuoting(false);}
 };
 const amountField=<>
  <Text style={s.label}>{a('How many do you want to buy?')}</Text>
  <AmountField label={a('How many do you want to buy?')} value={amount} onChange={setAmount} max={most} min={buyable?1:lot} disabled={busy} less={a('Less')} more={a('More')}/>
 </>;
 const total=<View style={s.total}>
  {onQuote?<><View style={s.line}><Text style={[s.label,s.flex]}>{a('Buyer base')}</Text><Text style={s.sum}>{a('{gold} Gold',{gold:n(confirmed?.grossGold??plan.totalGold)})}</Text></View>
   {confirmed?<><Text style={s.muted}>{a('Buyer fee {fee} Gold',{fee:n(confirmed.buyerFeeGold)})}</Text><View style={s.line}><Text style={[s.label,s.flex]}>{a('Buyer total')}</Text><GoldIcon size={20}/><Text style={[s.sum,quoteTooPoor&&{color:C.warning}]}>{n(confirmed.buyerTotalGold)}</Text></View></>:<Text style={s.muted}>{a('Review the current fee before confirming.')}</Text>}
   {quoteError?<Text style={s.warn}>{a('Quote changed or unavailable. Review again.')}</Text>:null}</>:<>
  <View style={s.line}><Text style={[s.label,s.flex]}>{a('Total')}</Text><GoldIcon size={20}/><Text style={[s.sum,tooPoor&&{color:C.warning}]}>{n(totalGold)}</Text></View>
  </>}
  <Text style={s.muted}>{a('You have {gold} Gold',{gold:n(gold)})}</Text>
  {rest?<Text style={s.muted}>{(plan.units?a('Now: {units} for {gold} Gold',{units:n(plan.units),gold:n(plan.totalGold)})+'\n':'')
   +a('Order: {units} at {gold} Gold each',{units:n(rest),gold:n(limit)})+'\n'
   +a('The Gold for the order is set aside until someone sells to you, for up to {days} days. You can cancel any time.',{days:orderDays})}</Text>:null}
  {priced&&plan.short&&wanted&&wanted<lot?<Text style={s.warn}>{a('At least {lot}.',{lot:n(lot)})}</Text>
   :!rest&&plan.short&&wanted&&buyable?<Text style={s.muted}>{plan.capped?a('One purchase takes from ten listings at most. This is the most you can buy at once.')
   :!plan.units?a('Nothing is for sale at this price.')
   :limit?a('Only {units} are for sale at this price.',{units:n(plan.units)}):a('Only {units} are for sale.',{units:n(plan.units)})}</Text>:null}
 </View>;
 const ready=material?.approved&&(buyable||ordersEnabled);

 return <MarketPopup title={name} eyebrow={a('Buy')} icon={<ResourceIcon resourceId={itemId} size={40}/>} error={error?a(error):''} busy={busy}
  reduceMotion={reduceMotion} onClose={onClose} footer={<>
   {ready&&tab!=='listings'?<>
    {onQuote?<SocialActionButton primary busy={busy||quoting} disabled={busy||quoting||!online||!quoteReady||quoteTooPoor} label={confirmed?a('Confirm purchase for {gold} Gold',{gold:n(confirmed.buyerTotalGold)}):a('Review purchase')} onPress={()=>confirmed?void onBuy(plan,limit,confirmed).then(result=>{if(result===false)setQuoted(null)}):void askQuote()}/>:<SocialActionButton primary busy={busy} disabled={!plan.units&&!rest||tooPoor||busy||!online}
     label={rest?plan.units?a('Buy {now} and order {rest}',{now:n(plan.units),rest:n(rest)}):a('Order {units} for {gold} Gold',{units:n(rest),gold:n(set)}):plan.units?a('Buy {units} for {gold} Gold',{units:n(plan.units),gold:n(plan.totalGold)}):a('Buy')} onPress={()=>rest?onOrder?.(wanted,limit,totalGold):onBuy(plan,limit)}/>}
    {(onQuote?quoteTooPoor:tooPoor)?<Text style={s.warn}>{a('You do not have enough Gold.')}</Text>:null}
   </>:null}
   <SocialActionButton label={a('Inspect item')} disabled={busy} onPress={onInspect}/>
  </>}>
  {!material&&!error?<LoadingState compact label={a('Checking what is for sale…')}/>:null}
  {material&&!material.approved?<Text style={s.muted}>{a('This material cannot be traded.')}</Text>:null}
  {material?.approved&&!buyable?<Text style={s.muted}>{offers.some(offer=>offer.closed)?a('You have reached a daily Market limit. Try again later.'):offers.length?a('Only your own listings are up for this material.'):a('Nothing is listed for this material right now.')}</Text>:null}
  {ready?<>
   <TabsV2<BuyTab> domain="social" maxColumns={4} active={tab} onChange={setTab} options={[
    {id:'simple',label:a('Simple')},{id:'advanced',label:a('Advanced')},{id:'listings',label:ordersEnabled?a('Order book'):a('Listings')}]}/>
   {tab==='simple'?<>
    <View style={s.line}><GoldRange low={material.bestUnitGold} high={material.highUnitGold} format={n}/>
     <Text style={[s.muted,s.flex,s.right]}>{material.listings===1?a('{units} for sale · 1 listing',{units:n(material.units??0)})
      :a('{units} for sale · {listings} listings',{units:n(material.units??0),listings:n(material.listings??0)})}</Text></View>
    {amountField}{total}
   </>:null}
   {tab==='advanced'?<>
    <View style={s.tiles}>
     <View style={s.tile}><Text style={s.muted}>{a('Price range')}</Text><GoldRange low={material.bestUnitGold} high={material.highUnitGold} format={n}/></View>
     <View style={s.tile}><Text style={s.muted}>{a('30-day average')}</Text>{typeof material.averageUnitGold==='number'?<GoldRange low={material.averageUnitGold} format={n}/>
      :<Text style={s.tileText}>{a('No sales yet')}</Text>}</View>
    </View>
    {amountField}
    <Text style={s.label}>{a('Highest price for one')}</Text>
    <View style={s.line}>
     <TextInput accessibilityLabel={a('Highest price for one')} keyboardType="number-pad" value={highest} onChangeText={text=>setHighest(digits(text))}
      placeholder={n(material.highUnitGold??material.minUnitPrice??0)} placeholderTextColor={C.muted} editable={!busy} style={[s.input,s.flex]}/>
     {buyable?<SocialActionButton label={a('Lowest price')} disabled={busy} onPress={()=>setHighest(String(openMarketOffers(offers)[0]?.unitGold??''))}/>:null}
    </View>
    {ordersEnabled?<Text style={limit&&!priced?s.warn:s.muted}>{a('Allowed: {min}–{max} Gold each',{min:n(material.minUnitPrice??0),max:n(material.maxUnitPrice??0)})}</Text>:null}
    {total}
   </>:null}
   {tab==='listings'?<View>
    {ordersEnabled?<View style={s.book}><MarketOrderBook orders={material.orders??[]} offers={offers.filter(offer=>!offer.closed)} disabled={busy} format={n} labels={{buyers:a('Buyers'),sellers:a('Sellers'),nobody:a('Nobody right now'),
     level:(units,gold)=>a('{units} at {gold} Gold each',{units,gold})}} onBuyPrice={unit=>{setHighest(String(unit));setTab('advanced');}} onSellPrice={unit=>{setHighest(String(unit));setTab('advanced');}}/></View>:null}
    {offers.length?<Text style={s.muted}>{a('Tap a listing to buy it. The cheapest are always taken first.')}</Text>:null}
    {offers.map((offer,index)=><Pressable key={index} accessibilityRole="button" disabled={offer.mine||offer.closed||busy}
     accessibilityLabel={a('{units} at {gold} Gold each, sold by {seller}',{units:n(offer.units),gold:n(offer.unitGold),seller:offer.mine?a('yours'):offer.seller})}
     onPress={()=>{setAmount(String(offer.units));setHighest(String(offer.unitGold));setTab('advanced');}}
     style={({pressed})=>[s.row,pressed&&s.pressed]}>
     <View style={s.flex}><Text style={s.rowTitle}>{n(offer.units)}×</Text>
      <Text numberOfLines={1} style={offer.mine?s.yours:s.muted}>{offer.mine?a('yours'):offer.closed?a('{seller} · daily limit reached',{seller:offer.seller}):offer.seller}</Text></View>
     <GoldRange low={offer.unitGold} format={n}/>
     <Text accessible={false} style={s.chevron}>{offer.mine||offer.closed?' ':'›'}</Text>
    </Pressable>)}
   </View>:null}
  </>:null}
  {inspector}
 </MarketPopup>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},right:{textAlign:'right'},
 line:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 label:{...typography.bodyStrong,color:C.text},
 muted:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 warn:{...typography.caption,color:C.warning,textAlign:'center'},
 yours:{...typography.caption,color:C.accent},
 input:{minHeight:touchTargetMin,borderWidth:1,borderColor:C.line,borderRadius:8,paddingHorizontal:spacing.sm,color:C.text,backgroundColor:C.panel2,fontVariant:['tabular-nums']},
 pressed:{opacity:.7},book:{marginBottom:spacing.sm},
 total:{gap:2,borderTopWidth:1,borderTopColor:C.line,paddingTop:spacing.sm},
 sum:{...typography.hero,color:C.text,fontVariant:['tabular-nums']},
 tiles:{flexDirection:'row',gap:spacing.sm},
 tile:{flex:1,minWidth:0,gap:2,padding:spacing.sm,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tileText:{...typography.body,color:C.muted},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin,paddingVertical:spacing.xs,borderBottomWidth:1,borderBottomColor:C.line},
 rowTitle:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 chevron:{...typography.title,color:C.muted},
});}
