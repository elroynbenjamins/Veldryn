import {useMemo,useState,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {FilterChipV2,TabsV2} from '../components/GameUiV2';
import {GoldIcon} from '../components/GoldIcon';
import {LoadingState} from '../components/LoadingState';
import {GoldRange,MarketPopup} from '../components/MarketPopup';
import {ResourceIcon} from '../components/ResourceIcon';
import {SocialActionButton} from '../components/SocialActionButton';
import {mostMarketUnits,planMarketPurchase,type MarketPurchasePlan} from '../core/market-book';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketText} from '../i18n/market-text';
import type {Language} from '../i18n/languages';
import type {MarketMaterial} from '../online/market';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';

type BuyTab='simple'|'advanced'|'listings';
const digits=(text:string)=>text.replace(/[^0-9]/g,'').replace(/^0+/,'').slice(0,9);

/**
 * Buying one material, in as much detail as the player wants.
 *
 *   Simple    an amount and what it costs
 *   Advanced  the same, with the price range, the 30-day average and a highest price for one
 *   Listings  every listing with its seller; tapping one asks for that amount at no more than that price
 *
 * Whatever the tab, the cheapest listings are taken first. The listings came with the material, so nothing is asked while
 * the player types; the button carries the total and the server refuses to charge more.
 */
export function MarketBuyPopup({language,itemId,name,material,gold,error,busy,online,reduceMotion,inspector,onBuy,onInspect,onClose}:{
 language:Language;itemId:string;name:string;material:MarketMaterial|null;gold:number;error:string;busy:boolean;online:boolean;
 reduceMotion?:boolean;/** The item window. It opens from inside this one, because iOS cannot swap two windows at once. */inspector:ReactNode;onBuy:(plan:MarketPurchasePlan,maxUnitGold:number)=>Promise<unknown>;onInspect:()=>void;onClose:()=>void;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const a=(text:string,params?:Record<string,string|number>)=>marketText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const [tab,setTab]=useState<BuyTab>('simple');
 const [amount,setAmount]=useState('1'),[highest,setHighest]=useState('');
 const offers=material?.offers??[];
 // The highest price only counts where the player can see it.
 const limit=tab==='advanced'?Number(highest)||0:0;
 const wanted=Number(amount)||0,most=mostMarketUnits(offers,gold,limit),plan=planMarketPurchase(offers,wanted,limit);
 const buyable=offers.some(offer=>!offer.mine),tooPoor=plan.totalGold>gold;
 const step=(by:number)=>setAmount(String(Math.min(Math.max(1,wanted+by),Math.max(1,most))));

 const amountField=<>
  <Text style={s.label}>{a('How many do you want to buy?')}</Text>
  <View style={s.line}>
   <TextInput accessibilityLabel={a('How many do you want to buy?')} keyboardType="number-pad" value={amount}
    onChangeText={text=>setAmount(digits(text))} selectTextOnFocus editable={!busy} style={[s.input,s.flex]}/>
   {([[-1,'−'],[1,'+']] as const).map(([by,sign])=>{const off=busy||(by<0?wanted<=1:wanted>=most);
    return <Pressable key={sign} accessibilityRole="button" accessibilityLabel={by<0?a('Less'):a('More')} accessibilityState={{disabled:off}}
     disabled={off} onPress={()=>step(by)} style={({pressed})=>[s.step,off&&s.off,pressed&&s.pressed]}><Text accessible={false} style={s.sign}>{sign}</Text></Pressable>;})}
  </View>
  <View style={s.chips}>
   {[10,100,1000].filter(value=>value<most).map(value=><FilterChipV2 key={value} domain="social" label={n(value)} selected={wanted===value} disabled={busy} onPress={()=>setAmount(String(value))}/>)}
   {most>1?<FilterChipV2 domain="social" label={a('Max')+' '+n(most)} selected={wanted===most} disabled={busy} onPress={()=>setAmount(String(most))}/>:null}
  </View>
 </>;
 const total=<View style={s.total}>
  <View style={s.line}><Text style={[s.label,s.flex]}>{a('Total')}</Text><GoldIcon size={20}/><Text style={[s.sum,tooPoor&&{color:C.warning}]}>{n(plan.totalGold)}</Text></View>
  <Text style={s.muted}>{a('You have {gold} Gold',{gold:n(gold)})}</Text>
  {plan.short&&wanted?<Text style={s.muted}>{plan.capped?a('One purchase takes from ten listings at most. This is the most you can buy at once.')
   :!plan.units?a('Nothing is for sale at this price.')
   :limit?a('Only {units} are for sale at this price.',{units:n(plan.units)}):a('Only {units} are for sale.',{units:n(plan.units)})}</Text>:null}
 </View>;
 const ready=material?.approved&&buyable;

 return <MarketPopup title={name} eyebrow={a('Buy')} icon={<ResourceIcon resourceId={itemId} size={40}/>} error={error?a(error):''} busy={busy}
  reduceMotion={reduceMotion} onClose={onClose} footer={<>
   {ready&&tab!=='listings'?<>
    <SocialActionButton primary busy={busy} disabled={!plan.units||tooPoor||busy||!online}
     label={plan.units?a('Buy {units} for {gold} Gold',{units:n(plan.units),gold:n(plan.totalGold)}):a('Buy')} onPress={()=>onBuy(plan,limit)}/>
    {tooPoor?<Text style={s.warn}>{a('You do not have enough Gold.')}</Text>:null}
   </>:null}
   <SocialActionButton label={a('Inspect item')} disabled={busy} onPress={onInspect}/>
  </>}>
  {!material&&!error?<LoadingState compact label={a('Checking what is for sale…')}/>:null}
  {material&&!material.approved?<Text style={s.muted}>{a('This material cannot be traded.')}</Text>:null}
  {material?.approved&&!buyable?<Text style={s.muted}>{offers.length?a('Only your own listings are up for this material.'):a('Nothing is listed for this material right now.')}</Text>:null}
  {ready?<>
   <TabsV2<BuyTab> domain="social" maxColumns={4} active={tab} onChange={setTab} options={[
    {id:'simple',label:a('Simple')},{id:'advanced',label:a('Advanced')},{id:'listings',label:a('Listings')}]}/>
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
      placeholder={n(material.highUnitGold??0)} placeholderTextColor={C.muted} editable={!busy} style={[s.input,s.flex]}/>
     <SocialActionButton label={a('Lowest price')} disabled={busy} onPress={()=>setHighest(String(offers.find(offer=>!offer.mine)?.unitGold??''))}/>
    </View>
    {total}
   </>:null}
   {tab==='listings'?<View>
    <Text style={s.muted}>{a('Tap a listing to buy it. The cheapest are always taken first.')}</Text>
    {offers.map((offer,index)=><Pressable key={index} accessibilityRole="button" disabled={offer.mine||busy}
     accessibilityLabel={a('{units} at {gold} Gold each, sold by {seller}',{units:n(offer.units),gold:n(offer.unitGold),seller:offer.mine?a('yours'):offer.seller})}
     onPress={()=>{setAmount(String(offer.units));setHighest(String(offer.unitGold));setTab('advanced');}}
     style={({pressed})=>[s.row,pressed&&s.pressed]}>
     <View style={s.flex}><Text style={s.rowTitle}>{n(offer.units)}×</Text>
      <Text numberOfLines={1} style={offer.mine?s.yours:s.muted}>{offer.mine?a('yours'):offer.seller}</Text></View>
     <GoldRange low={offer.unitGold} format={n}/>
     <Text accessible={false} style={s.chevron}>{offer.mine?' ':'›'}</Text>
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
 step:{width:touchTargetMin,height:touchTargetMin,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 sign:{...typography.title,color:C.text},off:{opacity:.4},pressed:{opacity:.7},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 total:{gap:2,borderTopWidth:1,borderTopColor:C.line,paddingTop:spacing.sm},
 sum:{...typography.hero,color:C.text,fontVariant:['tabular-nums']},
 tiles:{flexDirection:'row',gap:spacing.sm},
 tile:{flex:1,minWidth:0,gap:2,padding:spacing.sm,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tileText:{...typography.body,color:C.muted},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin,paddingVertical:spacing.xs,borderBottomWidth:1,borderBottomColor:C.line},
 rowTitle:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 chevron:{...typography.title,color:C.muted},
});}
