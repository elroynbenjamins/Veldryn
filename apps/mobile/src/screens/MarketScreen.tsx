import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {itemDef} from '../content/items';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatLocalizedNumber} from '../i18n/translator';
import {recentScreenText} from '../i18n/recent-screens';
import {ResourceIcon} from '../components/ResourceIcon';
import {SocialActionButton} from '../components/SocialActionButton';
import {LoadingState} from '../components/LoadingState';
import {FilterChipV2,ScreenTitleV2,TabsV2} from '../components/GameUiV2';
import {MarketInboxPanel} from './MarketInboxPanel';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {
 browseMarket,buyMarketOffer,cancelMarketOffer,listMarketResource,
 loadMarketPriceGuide,loadMarketStatus,loadMyMarketOffers,marketErrorMessage,
 MARKET_CLOSED_STATUS,
 type MarketBrowsePage,type MarketOffer,type MarketPriceGuide,
 type MarketSellerOffers,type MarketSort,type MarketStatus,
} from '../online/market';
import type {GameState,ItemStack} from '../core/types';

/**
 * Player Market: buy, sell and collect.
 *
 * Deliberately graph-free. A price history chart was authored for this screen
 * and the owner cut it (2026-12-06): a corridor the server already enforces,
 * plus the cheapest listing on the Buy tab, tells a player everything a median
 * line would, in one line of text and without implying a trend that 27 tradable
 * materials cannot support. backend/tests/market-launch-surface-static.cjs
 * fails the build if any screen imports the chart again.
 *
 * The screen never decides what may be traded, what a price may be, or what a
 * player owns: every one of those answers comes from the authenticated V18
 * wrappers, and a refusal is shown as plain copy rather than retried.
 */
type MarketTab='buy'|'sell'|'deliveries';

const SORTS:Array<{id:MarketSort;label:string}>=[
 {id:'price_asc',label:'Cheapest'},
 {id:'price_desc',label:'Dearest'},
 {id:'newest',label:'Newest'},
];
const EMPTY_PAGE:MarketBrowsePage={entries:[],total:0,offset:0,limit:25,hasMore:false};
const EMPTY_OFFERS:MarketSellerOffers={entries:[],activeCount:0,total:0};

interface SellableStack{
 key:string;
 location:'inventory'|'bank';
 stackIndex:number;
 itemId:string;
 quantity:number;
}

function sellableStacks(state:GameState,tradable:readonly string[]):SellableStack[]{
 const allowed=new Set(tradable);
 const protectedIds=new Set([...(state.settings.favoriteItemIds??[]),...(state.settings.lockedItemIds??[])]);
 const rows:SellableStack[]=[];
 const collect=(stacks:readonly ItemStack[]|undefined,location:'inventory'|'bank')=>{
  (stacks??[]).forEach((stack,stackIndex)=>{
   if(!allowed.has(stack.itemId)||protectedIds.has(stack.itemId))return;
   if(stack.instanceId||!Number.isSafeInteger(stack.quantity)||stack.quantity<1)return;
   rows.push({key:location+':'+stackIndex,location,stackIndex,itemId:stack.itemId,quantity:stack.quantity});
  });
 };
 collect(state.inventory?.stacks,'inventory');
 collect(state.bank?.stacks,'bank');
 return rows;
}

/** Whole-lot amounts a player can pick without typing: the minimum, useful
 * multiples of it, and everything they hold. */
export function lotChoices(available:number,minimumLot:number):number[]{
 if(!Number.isSafeInteger(available)||available<minimumLot||minimumLot<1)return [];
 const choices=new Set<number>([minimumLot]);
 for(const multiple of [5,10,25]){
  const amount=minimumLot*multiple;
  if(amount<=available)choices.add(amount);
 }
 choices.add(available-available%minimumLot);
 return [...choices].filter(value=>value>=minimumLot&&value<=available).sort((a,b)=>a-b);
}

/** 5% of the gross, rounded up, exactly as the server settles it. */
export function marketFeeGold(gross:number,basisPoints=500):number{
 if(!Number.isSafeInteger(gross)||gross<1)return 0;
 return Math.ceil(gross*basisPoints/10_000);
}

export function MarketScreen({state,online,onRefresh}:{
 state:GameState;online:boolean;onRefresh:()=>Promise<unknown>;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>recentScreenText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const name=(itemId:string)=>localizedItemName(language,itemId);

 const [tab,setTab]=useState<MarketTab>('buy');
 const [status,setStatus]=useState<MarketStatus>(MARKET_CLOSED_STATUS);
 const [ready,setReady]=useState(false);
 const [search,setSearch]=useState(''),[sort,setSort]=useState<MarketSort>('price_asc');
 const [page,setPage]=useState<MarketBrowsePage>(EMPTY_PAGE);
 const [offers,setOffers]=useState<MarketSellerOffers>(EMPTY_OFFERS);
 const [selected,setSelected]=useState<SellableStack|null>(null);
 const [guide,setGuide]=useState<MarketPriceGuide|null>(null);
 const [quantity,setQuantity]=useState(0),[price,setPrice]=useState('');
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const running=useRef(false),generation=useRef(0);

 const tradable=status.tradableItemIds??[];
 const stacks=useMemo(()=>sellableStacks(state,tradable),
  [state.inventory,state.bank,state.settings,tradable.join(',')]);

 const refreshStatus=useCallback(async()=>{
  const next=await loadMarketStatus();
  setStatus(next);setReady(true);
  return next;
 },[]);
 useEffect(()=>{void refreshStatus();},[online,refreshStatus]);

 const loadBuy=useCallback(async(append=false)=>{
  if(!status.enabled)return;
  const token=++generation.current;
  setLoading(true);
  try{
   const next=await browseMarket(search,sort,append?page.entries.length:0);
   if(token!==generation.current)return;
   setPage(previous=>({...next,entries:append?[...previous.entries,...next.entries]:next.entries}));
   setError('');
  }catch(e){if(token===generation.current)setError(marketErrorMessage(e));}
  finally{if(token===generation.current)setLoading(false);}
 },[status.enabled,search,sort,page.entries.length]);

 const loadSell=useCallback(async()=>{
  if(!status.enabled)return;
  try{setOffers(await loadMyMarketOffers(false,0));setError('');}
  catch(e){setError(marketErrorMessage(e));}
 },[status.enabled]);

 useEffect(()=>{
  if(tab==='buy')void loadBuy();
  if(tab==='sell')void loadSell();
  return()=>{generation.current++;};
 },[tab,sort,status.enabled]);

 const choose=async(stack:SellableStack|null)=>{
  setSelected(stack);setGuide(null);setQuantity(0);setPrice('');setError('');setNotice('');
  if(!stack)return;
  try{
   const next=await loadMarketPriceGuide(stack.itemId);
   setGuide(next);
   if(next.approved&&next.minimumLot){
    const choices=lotChoices(stack.quantity,next.minimumLot);
    setQuantity(choices[0]??0);
    setPrice(String(next.minUnitPrice??''));
   }
  }catch(e){setError(marketErrorMessage(e));}
 };

 const guard=async(action:()=>Promise<void>)=>{
  if(running.current)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{await action();}
  catch(e){setError(marketErrorMessage(e));}
  finally{running.current=false;setBusy(false);}
 };

 const unitGold=Number(price.replace(/[^0-9]/g,''))||0;
 const gross=unitGold*quantity;
 const fee=marketFeeGold(gross,status.feeBasisPoints);
 const priceInRange=!!guide?.approved&&!!guide.minUnitPrice&&!!guide.maxUnitPrice
  &&unitGold>=guide.minUnitPrice&&unitGold<=guide.maxUnitPrice;
 const canList=!!selected&&!!guide?.approved&&quantity>0&&priceInRange
  &&status.activeOffers<status.maxActiveOffers&&online;

 const submitListing=()=>guard(async()=>{
  if(!selected||!canList)return;
  await listMarketResource({
   location:selected.location,
   characterId:state.character?.id??null,
   stackIndex:selected.stackIndex,
   itemId:selected.itemId,
   quantity,
   unitGold,
  });
  setNotice(a('Listed. It stays up for {days} days, or until it sells.',{days:status.listingDays}));
  await onRefresh();await refreshStatus();await choose(null);await loadSell();
 });

 const buy=(offer:MarketOffer)=>guard(async()=>{
  await buyMarketOffer(offer);
  setNotice(a('Bought. Collect it in Deliveries.'));
  await onRefresh();await loadBuy();
 });

 const cancel=(offerId:string)=>guard(async()=>{
  await cancelMarketOffer(offerId);
  setNotice(a('Listing cancelled. Collect the items in Deliveries.'));
  await refreshStatus();await loadSell();
 });

 if(!ready)return <View style={s.root}><LoadingState compact label={a('Opening the Market…')}/></View>;
 if(!status.enabled)return <View style={s.root}>
  <ScreenTitleV2 title={a('Market')} domain="social"
   summary={a('The Market is closed right now. Your items and Gold are safe.')}/>
 </View>;

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false}>
  <ScreenTitleV2 title={a('Market')} domain="social"
   summary={a('Trade materials with other players. Sellers pay a {percent}% fee when an item sells.',
    {percent:status.feeBasisPoints/100})}/>
  <TabsV2<MarketTab> domain="social" active={tab} onChange={setTab} options={[
   {id:'buy',label:a('Buy')},
   {id:'sell',label:a('Sell'),badge:status.activeOffers?String(status.activeOffers):undefined},
   {id:'deliveries',label:a('Deliveries')},
  ]}/>
  {!online?<Text style={s.muted}>{a('Sign in to buy and sell.')}</Text>:null}
  {!!error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
  {!!notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}

  {tab==='buy'?<View style={s.block}>
   <TextInput accessibilityLabel={a('Search listings')} placeholder={a('Search materials')}
    placeholderTextColor={C.muted} value={search} onChangeText={setSearch}
    onSubmitEditing={()=>void loadBuy()} returnKeyType="search" style={s.input}/>
   <View style={s.chips}>
    {SORTS.map(option=><FilterChipV2 key={option.id} domain="social" label={a(option.label)}
     selected={sort===option.id} disabled={busy} onPress={()=>setSort(option.id)}/>)}
   </View>
   {page.entries.map(offer=>{
    const known=(()=>{try{itemDef(offer.itemId);return true;}catch{return false;}})();
    return <View key={offer.offerId} style={s.row}>
     <ResourceIcon resourceId={offer.itemId} size={34}/>
     <View style={s.flex}>
      <Text numberOfLines={1} style={s.rowTitle}>
       {known?name(offer.itemId):offer.itemId} ×{n(offer.quantity)}</Text>
      <Text style={s.rowMeta}>{a('{unit} Gold each · {total} Gold total',
       {unit:n(offer.unitGold),total:n(offer.totalGold)})}</Text>
     </View>
     {offer.mine
      ?<Text style={s.ownTag}>{a('Your listing')}</Text>
      :<SocialActionButton primary label={a('Buy')} busy={busy}
        disabled={busy||!online} onPress={()=>void buy(offer)}/>}
    </View>;
   })}
   {loading?<LoadingState compact label={a('Loading listings…')}/>:null}
   {!loading&&!page.entries.length?<Text style={s.empty}>
    {a('Nothing is listed yet. Be the first to sell.')}</Text>:null}
   {page.hasMore?<SocialActionButton label={a('Load more')} busy={loading}
    disabled={loading||busy} onPress={()=>void loadBuy(true)}/>:null}
  </View>:null}

  {tab==='sell'?<View style={s.block}>
   <Text style={s.muted}>{a('{used} of {cap} listings used · {days} days each',
    {used:n(status.activeOffers),cap:n(status.maxActiveOffers),days:n(status.listingDays)})}</Text>
   {!selected?<>
    {stacks.length?<Text style={s.label}>{a('Choose what to sell')}</Text>:null}
    {stacks.map(stack=><Pressable key={stack.key} accessibilityRole="button"
      disabled={busy} onPress={()=>void choose(stack)} style={s.row}>
     <ResourceIcon resourceId={stack.itemId} size={34}/>
     <View style={s.flex}>
      <Text numberOfLines={1} style={s.rowTitle}>{name(stack.itemId)}</Text>
      <Text style={s.rowMeta}>{a('{count} in {where}',{count:n(stack.quantity),
       where:stack.location==='bank'?a('Bank'):a('Inventory')})}</Text>
     </View>
     <Text accessible={false} style={s.chevron}>›</Text>
    </Pressable>)}
    {!stacks.length?<Text style={s.empty}>
     {a('None of your materials can be listed yet. Gather or craft tradable materials first.')}</Text>:null}
   </>:<View style={s.form}>
    <View style={s.row}>
     <ResourceIcon resourceId={selected.itemId} size={34}/>
     <View style={s.flex}>
      <Text style={s.rowTitle}>{name(selected.itemId)}</Text>
      <Text style={s.rowMeta}>{a('{count} available',{count:n(selected.quantity)})}</Text>
     </View>
     <SocialActionButton label={a('Back')} disabled={busy} onPress={()=>void choose(null)}/>
    </View>
    {guide&&!guide.approved?<Text style={s.muted}>{a('This material cannot be listed.')}</Text>:null}
    {guide?.approved?<>
     <Text style={s.label}>{a('Amount')}</Text>
     <View style={s.chips}>
      {lotChoices(selected.quantity,guide.minimumLot??1).map(value=>
       <FilterChipV2 key={value} domain="social" label={n(value)} selected={quantity===value}
        disabled={busy} onPress={()=>setQuantity(value)}/>)}
     </View>
     <Text style={s.muted}>{a('Sold in lots of {lot}.',{lot:n(guide.minimumLot??1)})}</Text>
     <Text style={s.label}>{a('Price for one')}</Text>
     <TextInput accessibilityLabel={a('Price for one')} keyboardType="number-pad"
      value={price} onChangeText={text=>setPrice(text.replace(/[^0-9]/g,'').slice(0,9))}
      placeholder={String(guide.minUnitPrice??'')} placeholderTextColor={C.muted} style={s.input}/>
     <Text style={priceInRange||!unitGold?s.muted:s.error}>
      {a('Allowed: {min}–{max} Gold each',{min:n(guide.minUnitPrice??0),max:n(guide.maxUnitPrice??0)})}</Text>
     <View style={s.summary}>
      <Text style={s.summaryLine}>{a('Buyer pays {gross} Gold',{gross:n(gross)})}</Text>
      <Text style={s.summaryLine}>{a('Fee {fee} Gold',{fee:n(fee)})}</Text>
      <Text style={s.summaryTotal}>{a('You receive {net} Gold',{net:n(Math.max(0,gross-fee))})}</Text>
     </View>
     {status.activeOffers>=status.maxActiveOffers?<Text style={s.error}>
      {a('You already have {cap} listings. Cancel one first.',{cap:n(status.maxActiveOffers)})}</Text>:null}
     <SocialActionButton primary label={a('List it')} busy={busy}
      disabled={!canList||busy} onPress={submitListing}/>
    </>:null}
   </View>}
   {offers.entries.length?<Text style={s.label}>{a('Your listings')}</Text>:null}
   {offers.entries.map(offer=><View key={offer.id} style={s.row}>
    <ResourceIcon resourceId={offer.itemId} size={34}/>
    <View style={s.flex}>
     <Text numberOfLines={1} style={s.rowTitle}>{name(offer.itemId)} ×{n(offer.quantity)}</Text>
     <Text style={s.rowMeta}>{offer.displayStatus==='expired'
      ?a('Expired · collect it in Deliveries')
      :a('{unit} Gold each',{unit:n(offer.unitPrice)})}</Text>
    </View>
    {offer.displayStatus==='active'?<SocialActionButton label={a('Cancel')} busy={busy}
     disabled={busy||!online} onPress={()=>void cancel(offer.id)}/>:null}
   </View>)}
  </View>:null}

  {tab==='deliveries'?<MarketInboxPanel state={state} online={online} onRefresh={onRefresh}/>:null}
 </ScrollView>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.md,paddingBottom:spacing.xl},
 block:{gap:spacing.sm},
 flex:{flex:1,minWidth:0},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin,
  paddingVertical:spacing.xs,borderBottomWidth:1,borderBottomColor:C.line},
 rowTitle:{...typography.bodyStrong,color:C.text},
 rowMeta:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 ownTag:{...typography.caption,color:C.muted},
 chevron:{...typography.title,color:C.muted},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 label:{...typography.bodyStrong,color:C.text},
 input:{minHeight:touchTargetMin,borderWidth:1,borderColor:C.line,borderRadius:8,
  paddingHorizontal:spacing.sm,color:C.text,backgroundColor:C.panel2},
 form:{gap:spacing.sm},
 summary:{gap:2,paddingVertical:spacing.xs},
 summaryLine:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 summaryTotal:{...typography.bodyStrong,color:C.good,fontVariant:['tabular-nums']},
 muted:{...typography.caption,color:C.muted},
 error:{...typography.caption,color:C.warning},
 success:{...typography.caption,color:C.good},
 empty:{...typography.body,color:C.muted,textAlign:'center',paddingVertical:spacing.lg},
});}
