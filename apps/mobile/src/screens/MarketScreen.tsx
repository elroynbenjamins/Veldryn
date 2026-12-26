import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketText} from '../i18n/market-text';
import {ResourceIcon} from '../components/ResourceIcon';
import {ItemArtwork} from '../components/ItemArtwork';
import {SocialActionButton} from '../components/SocialActionButton';
import {LoadingState} from '../components/LoadingState';
import {AmountField} from '../components/AmountField';
import {GoldRange,MarketPopup} from '../components/MarketPopup';
import {MarketOrderBook} from '../components/MarketOrderBook';
import {ItemQuickInspect} from '../components/ItemQuickInspect';
import {MarketBuyPopup} from './MarketBuyPopup';
import {planMarketSale,type MarketPurchasePlan} from '../core/market-book';
import {ScreenHeadingV2,ScreenTitleV2,TabsV2} from '../components/GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {
 buyMarketUnits,cancelMarketOffer,cancelMarketOrder,listMarketResource,placeMarketOrder,sellMarketResource,loadMarketDepth,
 loadMarketMaterial,loadMarketStatus,loadMyMarketOffers,marketErrorMessage,marketRefused,quoteMarketUnitsV27,buyMarketUnitsV27,type MarketTradeQuote,
 MARKET_CLOSED_STATUS,MARKET_ERROR_COPY,
 type MarketDepthPage,type MarketMaterial,
 type MarketSellerOffers,type MarketStatus,
} from '../online/market';
import type {GameState,ItemStack} from '../core/types';

/**
 * Player Market: buy, sell and collect.
 *
 * Buying is by MATERIAL, not by listing. Twenty stacks of the same ore are one
 * row: how many units are for sale and from what to what price. Tapping a row
 * opens MarketBuyPopup, which goes as deep as the player wants. Selling opens
 * the same kind of popup.
 *
 * Deliberately graph-free. A price history chart was authored for this screen
 * and the owner cut it (2026-12-06): the corridor the server enforces, plus the
 * cheapest live listing and the depth behind it, tells a player everything a
 * median line would, without implying a trend that 27 tradable materials
 * cannot support. backend/tests/market-launch-surface-static.cjs fails the
 * build if any screen imports the chart again.
 *
 * The screen never decides what may be traded, what a price may be, or what a
 * player owns: every one of those answers comes from the authenticated V18/V19
 * wrappers, and a refusal is shown as plain copy rather than retried.
 */
type MarketTab='buy'|'sell'|'mine';

const EMPTY_DEPTH:MarketDepthPage={entries:[],total:0,offset:0,limit:30,hasMore:false};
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

/** The seller's fee, rounded up, exactly as the server settles it. */
export function marketFeeGold(gross:number,basisPoints=500):number{
 if(!Number.isSafeInteger(gross)||gross<1)return 0;
 return Math.ceil(gross*basisPoints/10_000);
}

export function MarketScreen({state,online,onRefresh,onBack,initialStatus,preview,initialTab='buy',tradesOnly=false,onOpenDeliveries}:{
 state:GameState;online:boolean;onRefresh:()=>Promise<unknown>;
 /** Set when the Market hub opened this counter, so it can go back to it. */
 onBack?:()=>void;
 /** What the hub just learned, so opening the counter does not ask again. */
 initialStatus?:MarketStatus;initialTab?:MarketTab;tradesOnly?:boolean;onOpenDeliveries?:()=>void;
 /** Sample board of the development previews: nothing is asked from the server and every action does nothing. */
 preview?:{status:MarketStatus;depth:MarketDepthPage;material?:(itemId:string)=>MarketMaterial};
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>marketText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const name=(itemId:string)=>localizedItemName(language,itemId);

 const [tab,setTab]=useState<MarketTab>(initialTab);
 const [status,setStatus]=useState<MarketStatus>(preview?.status??initialStatus??MARKET_CLOSED_STATUS);
 const [ready,setReady]=useState(!!(preview||initialStatus));
 const [search,setSearch]=useState('');
 const [resourceFilter,setResourceFilter]=useState<'all'|'stock'|'owned'>('all'),[resourceSort,setResourceSort]=useState<'default'|'name'|'price'>('default');
 const [tradeHistory,setTradeHistory]=useState(false),[tradeLoading,setTradeLoading]=useState(false);
 const tradeGeneration=useRef(0);
 const [depth,setDepth]=useState<MarketDepthPage>(preview?.depth??EMPTY_DEPTH);
 const [offers,setOffers]=useState<MarketSellerOffers>(EMPTY_OFFERS);
 const [buyingId,setBuyingId]=useState<string|null>(null);
 const [material,setMaterial]=useState<MarketMaterial|null>(null);
 const [inspecting,setInspecting]=useState(false);
 const [selected,setSelected]=useState<SellableStack|null>(null);
 const [guide,setGuide]=useState<MarketMaterial|null>(null);
 const [amount,setAmount]=useState(''),[price,setPrice]=useState('');
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const running=useRef(false),generation=useRef(0);
 // Counts the popups opened and closed: an answer for an earlier one is dropped.
 const popup=useRef(0);

 const tradable=status.tradableItemIds??[];
 const stacks=useMemo(()=>sellableStacks(state,tradable),
  [state.inventory,state.bank,state.settings,tradable.join(',')]);

 const refreshStatus=useCallback(async()=>{
  if(preview)return preview.status;
  const next=await loadMarketStatus();
  setStatus(next);setReady(true);
  return next;
 },[preview]);
 useEffect(()=>{if(!initialStatus)void refreshStatus();},[online,refreshStatus]);

 const loadDepth=useCallback(async()=>{
  if(preview||!online)return;
  if(!status.enabled)return;
  const token=++generation.current;
  setLoading(true);
  try{
   const next=await loadMarketDepth();
   if(token!==generation.current)return;
   setDepth(next);setError('');
  }catch(e){if(token===generation.current)setError(marketErrorMessage(e));}
  finally{if(token===generation.current)setLoading(false);}
 },[status.enabled,preview,online]);

 // Whoever still has listings after the Market closed can take them back here.
 const mayManage=status.enabled||!!status.openListings||!!status.openOrders;
 const loadSell=useCallback(async(known?:MarketStatus,append=false)=>{
  if(preview||!online)return;
  if(known?!known.enabled&&!known.openListings&&!known.openOrders:!mayManage){setOffers({...EMPTY_OFFERS});return;}
  const token=++tradeGeneration.current;
  setTradeLoading(true);
  try{
   const next=await loadMyMarketOffers(tradeHistory,append?offers.entries.length:0);
   if(token!==tradeGeneration.current)return;
   setOffers(current=>append?{...next,entries:[...current.entries,...next.entries.filter(row=>!current.entries.some(existing=>existing.id===row.id))]}:next);setError('');
  }catch(e){if(token===tradeGeneration.current)setError(marketErrorMessage(e));}
  finally{if(token===tradeGeneration.current)setTradeLoading(false);}
 },[mayManage,preview,online,tradeHistory,offers.entries.length]);

 useEffect(()=>{
  if(tab==='buy'&&!tradesOnly)void loadDepth();
  if(tab==='mine'||(ready&&!status.enabled)){setOffers(EMPTY_OFFERS);void loadSell();}
  return()=>{generation.current++;tradeGeneration.current++;};
 },[tab,status.enabled,ready,tradeHistory,tradesOnly]);

 const readMaterial=async(itemId:string)=>preview?.material?preview.material(itemId):loadMarketMaterial(itemId);
 /** Open or close the buy popup of one material. */
 const openMaterial=async(itemId:string|null)=>{
  setBuyingId(itemId);setMaterial(null);setInspecting(false);setError('');setNotice('');
  const mine=++popup.current;
  if(!itemId)return;
  try{
   const next=await readMaterial(itemId);
   if(mine===popup.current)setMaterial(next);
  }catch(e){if(mine===popup.current)setError(marketErrorMessage(e));}
 };

 const choose=async(stack:SellableStack|null)=>{
  setSelected(stack);setGuide(null);setAmount('');setPrice('');setError('');setNotice('');
  const mine=++popup.current;
  if(!stack)return;
  try{
   const next=await readMaterial(stack.itemId);
   if(mine!==popup.current)return;
   setGuide(next);
   if(next.approved&&next.minimumLot){
    setAmount(stack.quantity<next.minimumLot?'':String(next.minimumLot));
    // What sells at once, when somebody wants it; otherwise the lowest price allowed.
    setPrice(String(next.orders?.find(row=>!row.mine)?.unitGold??next.minUnitPrice??''));
   }
  }catch(e){if(mine===popup.current)setError(marketErrorMessage(e));}
 };

 const guard=async(action:()=>Promise<void>)=>{
  if(running.current||preview)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{await action();return true;}
  catch(e){
   // It may have gone through all the same: show the Gold and goods there are now.
   if(!marketRefused(e))await Promise.resolve(onRefresh()).catch(()=>undefined);
   setError(marketErrorMessage(e));return marketRefused(e)?false:undefined;
  }
  finally{running.current=false;setBusy(false);}
 };

 const term=search.trim().toLocaleLowerCase(language);
 const ownedIds=new Set([...(state.inventory?.stacks??[]),...(state.bank?.stacks??[])].filter(row=>row.quantity>0).map(row=>row.itemId));
 const board=depth!==EMPTY_DEPTH?[...depth.entries].sort((x,y)=>Number(!x.listings)-Number(!y.listings)).concat(tradable.filter(id=>!depth.entries.some(row=>row.itemId===id))
  .map(itemId=>({itemId,units:0,listings:0,bestUnitGold:null,highUnitGold:null,mineUnits:0,mineListings:0}))):depth.entries;
 const found=board.filter(row=>(!term||name(row.itemId).toLocaleLowerCase(language).includes(term))&&(resourceFilter==='all'||(resourceFilter==='stock'?row.listings>0:ownedIds.has(row.itemId)))).sort((x,y)=>
  Number(!x.listings)-Number(!y.listings)||(resourceSort==='name'?name(x.itemId).localeCompare(name(y.itemId),language):resourceSort==='price'?(x.bestUnitGold??Infinity)-(y.bestUnitGold??Infinity):0));
 const orders=offers.orders??[];

 const unitGold=Number(price.replace(/[^0-9]/g,''))||0;
 const quantity=Number(amount)||0,lot=guide?.minimumLot??1,feeRate=guide?.feeBasisPoints??status.feeBasisPoints;
 // Waiting orders at this price or more take their part at once; the rest is listed.
 const sale=planMarketSale(status.tradeTaxVersion!==27&&status.ordersEnabled?guide?.orders??[]:[],quantity,unitGold,feeRate),kept=sale.more?quantity-sale.units:0,rest=quantity-sale.units-kept;
 const gross=unitGold*rest;
 const fee=marketFeeGold(gross,feeRate);
 const priceInRange=!!guide?.approved&&!!guide.minUnitPrice&&!!guide.maxUnitPrice
  &&unitGold>=guide.minUnitPrice&&unitGold<=guide.maxUnitPrice;
 const canList=!!selected&&!!guide?.approved&&quantity>=lot&&quantity<=(selected?.quantity??0)&&priceInRange
  &&status.activeOffers<status.maxActiveOffers&&online;

 const submitListing=()=>guard(async()=>{
  if(!selected||!canList)return;
  const input={location:selected.location,characterId:state.character?.id??null,stackIndex:selected.stackIndex,itemId:selected.itemId,quantity,unitGold};
  let done:{sold:number;goldReceived:number;listed:number;kept?:number}={sold:0,goldReceived:0,listed:quantity};
  // Buyers who left meanwhile: show the new book and let the player decide again.
  try{if(status.tradeTaxVersion!==27&&status.ordersEnabled)done=await sellMarketResource({...input,nowGold:sale.gold});else await listMarketResource(input);}
  catch(e){if(status.ordersEnabled&&marketRefused(e))await loadMarketMaterial(selected.itemId).then(setGuide,()=>undefined);throw e;}
  await onRefresh();await refreshStatus();await choose(null);
  setNotice([done.sold?a('Sold {units} for {gold} Gold.',{units:n(done.sold),gold:n(done.goldReceived)}):'',
   done.listed?a('Listed. It stays up for {days} days, or until it sells.',{days:status.listingDays}):'',
   done.kept?a('{units} stay with you. Sell again for the next buyers.',{units:n(done.kept)}):''].filter(Boolean).join(' '));
 });

 /** Buys what the popup showed. A listing bought out from under the player is
  * refused rather than charged, and the popup then shows what is left. After a
  * lost answer it stays as it was: the same purchase sent again brings the first
  * answer, another total would buy a second time. */
 const buyUnits=(plan:MarketPurchasePlan,maxUnitGold:number,quote?:MarketTradeQuote)=>guard(async()=>{
  if(!buyingId||!plan.units)return;
  let bought;
  try{
   if(status.tradeTaxVersion===27){if(!quote)throw new Error('market_fill_price_changed');bought=await buyMarketUnitsV27({itemId:buyingId,units:plan.units,maxUnitGold,quote});}
   else{if(quote)throw new Error('market_fill_price_changed');bought=await buyMarketUnits({itemId:buyingId,units:plan.units,totalGold:plan.totalGold,maxUnitGold});}
  }
  catch(e){if(marketRefused(e))await loadMarketMaterial(buyingId).then(setMaterial,()=>undefined);throw e;}
  await onRefresh();await openMaterial(null);await loadDepth();
  setNotice(a('Bought {units} for {gold} Gold. Collect it in Deliveries.',
   {units:n(Number(bought.units)||plan.units),gold:n(Number(bought.goldSpent)||plan.totalGold)}));
 });

 /** Buys what is on sale at this price and orders the rest. */
 const placeOrder=(units:number,unit:number,totalGold:number)=>guard(async()=>{
  if(!buyingId||status.tradeTaxVersion===27)return;
  let placed;
  try{placed=await placeMarketOrder({itemId:buyingId,units,unitGold:unit,totalGold});}
  catch(e){if(marketRefused(e))await loadMarketMaterial(buyingId).then(setMaterial,()=>undefined);throw e;}
  await onRefresh();await openMaterial(null);await refreshStatus();await loadDepth();
  setNotice([placed.bought?a('Bought {units} for {gold} Gold. Collect it in Deliveries.',{units:n(placed.bought),gold:n(placed.goldSpent)}):'',
   placed.ordered?a('Ordered {units}. You find the order in My trades.',{units:n(placed.ordered)}):''].filter(Boolean).join(' '));
 });
 const cancelOrder=(orderId:string)=>guard(async()=>{
  let ended;
  // Somebody sold to it meanwhile: show the list as it is now, next to the reason.
  try{ended=await cancelMarketOrder(orderId);}
  catch(e){if(marketRefused(e))await loadSell(await refreshStatus());throw e;}
  await onRefresh();await loadSell(await refreshStatus());
  setNotice(a('Order cancelled. {gold} Gold is back.',{gold:n(ended.goldReturned)}));
 });

 const cancel=(offerId:string)=>guard(async()=>{
  await cancelMarketOffer(offerId);
  await loadSell(await refreshStatus());
  setNotice(a('Listing cancelled. Collect the items in Deliveries.'));
 });

 if(!ready)return <View style={s.root}><LoadingState compact label={a('Opening the Market…')}/></View>;
 const moreTrades=offers.entries.length<offers.total;
 const listings=<>
   {mayManage?<View style={s.line}><Pressable accessibilityRole="button" accessibilityState={{selected:!tradeHistory}} disabled={busy||tradeLoading} onPress={()=>setTradeHistory(false)} style={[s.filterChip,!tradeHistory&&s.filterSelected]}><Text style={s.rowMeta}>{a('Active')}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{selected:tradeHistory}} disabled={busy||tradeLoading} onPress={()=>setTradeHistory(true)} style={[s.filterChip,tradeHistory&&s.filterSelected]}><Text style={s.rowMeta}>{a('Completed history')}</Text></Pressable></View>:null}
   {orders.some(order=>tradeHistory?order.status!=='open':order.status==='open')?<Text style={s.label}>{a('Your buy orders')}</Text>:null}
   {orders.filter(order=>tradeHistory?order.status!=='open':order.status==='open').map(order=><View key={order.id} style={s.row}>
    <ResourceIcon resourceId={order.itemId} size={34}/>
    <View style={s.flex}>
     <Text numberOfLines={2} style={s.rowTitle}>{name(order.itemId)+' ×'+n(order.quantity)}</Text>
     <Text style={s.rowMeta}>{order.status==='filled'?a('Complete · collect it in Deliveries')
      :order.status==='expired'?a('Expired · the Gold for the rest comes back')
      :a('{units} still wanted · {unit} Gold each',{units:n(order.remaining),unit:n(order.unitGold)})}</Text>
    </View>
    {order.status==='open'?<SocialActionButton label={a('Cancel')} busy={busy}
     disabled={busy||!online||status.paused} onPress={()=>void cancelOrder(order.id)}/>:null}
   </View>)}
   {offers.entries.length?<Text style={s.label}>{a('Your listings')}</Text>:!tradeLoading?<Text style={s.muted}>{a('No matching trades')}</Text>:null}
   {offers.entries.map(offer=><View key={offer.id} style={s.row}>
    {offer.assetKind==='equipment'?<ItemArtwork itemId={offer.itemId} size={34}/>:<ResourceIcon resourceId={offer.itemId} size={34}/>}
    <View style={s.flex}>
     <Text numberOfLines={2} style={s.rowTitle}>{name(offer.itemId)}{offer.assetKind==='equipment'?'':' ×'+n(offer.quantity)}</Text>
     <Text style={s.rowMeta}>{offer.displayStatus==='expired'
      ?a('Expired · on its way to Deliveries')
      :offer.assetKind==='equipment'?a('{gold} Gold',{gold:n(offer.unitPrice)})
      :a('{unit} Gold each',{unit:n(offer.unitPrice)})}</Text>
     {offer.assetKind==='resource'&&offer.displayStatus==='active'?<Text style={s.rowMeta}>{a('{units} units remaining',{units:n(offer.quantity)})}</Text>:null}
     {offer.displayStatus==='active'&&Number.isFinite(Date.parse(offer.expiresAt))?<Text style={s.rowMeta}>{a('Expires {date}',{date:new Date(offer.expiresAt).toLocaleString(language)})}</Text>:null}
    </View>
    {offer.displayStatus==='active'?<SocialActionButton label={a('Cancel')} busy={busy}
     disabled={busy||!online||status.paused} onPress={()=>void cancel(offer.id)}/>:null}
   </View>)}
   {tradeLoading&&!moreTrades?<LoadingState compact label={a('Loading the Market…')}/>:null}
   {moreTrades?<SocialActionButton label={a('Load more')} busy={tradeLoading} disabled={busy||tradeLoading} onPress={()=>loadSell(undefined,true)}/>:null}
   {onOpenDeliveries?<SocialActionButton label={a('Deliveries')} disabled={busy||status.paused} onPress={onOpenDeliveries}/>:null}
  </>;
 if(!status.enabled||tradesOnly)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {onBack?<ScreenHeadingV2 domain="social" title={a('My trades')} onBack={onBack} backLabel={a('Back to the Market')}/>
   :<ScreenTitleV2 title={a('Resources')} domain="social"/>}
  {!status.enabled?<Text style={s.muted}>{a(status.unreachable?MARKET_ERROR_COPY.market_unavailable:MARKET_ERROR_COPY.market_disabled)}</Text>:null}
  {!!error?<Text accessibilityRole="alert" style={s.error}>{a(error)}</Text>:null}
  {!!notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}
  <View style={s.block}>{listings}</View>
 </ScrollView>;

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {onBack?<>
   <ScreenHeadingV2 domain="social" title={a('Resources')} onBack={onBack}
    backLabel={a('Back to the Market')}/>
   <Text style={s.muted}>{a('Sellers pay a {percent}% fee when an item sells.',
    {percent:status.feeBasisPoints/100})}</Text>
  </>:<ScreenTitleV2 title={a('Resources')} domain="social"
   summary={a('Trade materials with other players. Sellers pay a {percent}% fee when an item sells.',
    {percent:status.feeBasisPoints/100})}/>}
  <TabsV2<MarketTab> domain="social" active={tab} onChange={setTab} options={[
   {id:'buy',label:a('Buy')},
   {id:'sell',label:a('Sell')},
   {id:'mine',label:a('My trades'),badge:status.activeOffers+(status.openOrders??0)?String(status.activeOffers+(status.openOrders??0)):undefined},
  ]}/>
  {!online?<Text style={s.muted}>{a('Sign in to buy and sell.')}</Text>:null}
  {!!error?<Text accessibilityRole="alert" style={s.error}>{a(error)}</Text>:null}
  {!!notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}

  {tab==='buy'?<View style={s.block}>
   <TextInput accessibilityLabel={a('Search materials')} placeholder={a('Search materials')}
    placeholderTextColor={C.muted} value={search} onChangeText={setSearch}
    returnKeyType="search" style={s.input}/>
   <View style={s.line}>{(['all','stock','owned'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:resourceFilter===value}} style={[s.filterChip,resourceFilter===value&&s.filterSelected]} onPress={()=>setResourceFilter(value)}><Text style={s.rowMeta}>{a(value==='all'?'All':value==='stock'?'In stock':'Owned')}</Text></Pressable>)}</View>
   <Pressable accessibilityRole="button" onPress={()=>setResourceSort(resourceSort==='default'?'name':resourceSort==='name'?'price':'default')}><Text style={s.rowMeta}>{a('Sort')}: {a(resourceSort==='name'?'Name':resourceSort==='price'?'Lowest price':'Availability')} ↻</Text></Pressable>
   {found.map(row=><Pressable key={row.itemId} accessibilityRole="button"
     disabled={busy||!online} onPress={()=>void openMaterial(row.itemId)} style={s.row}>
    <ResourceIcon resourceId={row.itemId} size={34}/>
    <View style={s.flex}>
     <Text numberOfLines={2} style={s.rowTitle}>{name(row.itemId)}</Text>
     <Text style={s.rowMeta}>{!row.listings?row.wantedUnits?a('Not for sale · {units} wanted for up to {gold} Gold each',{units:n(row.wantedUnits),gold:n(row.wantedUnitGold??0)}):a('Not for sale right now')
      :row.mineListings
      ?a('{units} for sale · {mine} of them yours',{units:n(row.units),mine:n(row.mineUnits)})
      :row.listings===1
       ?a('{units} for sale · 1 listing',{units:n(row.units)})
       :a('{units} for sale · {listings} listings',
         {units:n(row.units),listings:n(row.listings)})}</Text>
    </View>
    <GoldRange low={row.bestUnitGold} high={row.highUnitGold} format={n}/>
   </Pressable>)}
   {loading?<LoadingState compact label={a('Loading the Market…')}/>:null}
   {!loading&&!!error&&!depth.entries.length?<SocialActionButton label={a('Try again')} onPress={()=>loadDepth()}/>:null}
   {!loading&&!error&&!found.length?<Text style={s.empty}>
    {board.length
     ?a('No material matches that. Try another name.')
     :a('Nothing is listed yet. Be the first to sell.')}</Text>:null}
  </View>:null}

  {buyingId?<MarketBuyPopup key={buyingId} language={language} itemId={buyingId} name={name(buyingId)} material={material}
   gold={state.character?.gold??0} error={error} busy={busy} online={online} reduceMotion={state.settings.reduceMotion}
   onBuy={buyUnits} onQuote={status.tradeTaxVersion===27?(units,maxUnitGold)=>quoteMarketUnitsV27({itemId:buyingId,units,maxUnitGold}):undefined} ordersEnabled={status.tradeTaxVersion!==27&&status.ordersEnabled} orderDays={status.listingDays} onOrder={placeOrder} onInspect={()=>setInspecting(true)} onClose={()=>void openMaterial(null)}
   inspector={<ItemQuickInspect state={state} itemId={inspecting?buyingId:null} onClose={()=>setInspecting(false)}/>}/>:null}

  {tab==='mine'?<View style={s.block}>{listings}
   {offers===EMPTY_OFFERS&&!preview&&!error?<LoadingState compact label={a('Loading the Market…')}/>:!orders.length&&!offers.entries.length&&!error?<Text style={s.empty}>{a('What you put up for sale or order shows up here.')}</Text>:null}</View>:null}

  {tab==='sell'?<View style={s.block}>
   <Text style={s.muted}>{a('{used} of {cap} listings used · {days} days each',
    {used:n(status.activeOffers),cap:n(status.maxActiveOffers),days:n(status.listingDays)})}</Text>
    {stacks.length?<Text style={s.label}>{a('Choose what to sell')}</Text>:null}
    {stacks.map(stack=><Pressable key={stack.key} accessibilityRole="button"
      disabled={busy} onPress={()=>void choose(stack)} style={s.row}>
     <ResourceIcon resourceId={stack.itemId} size={34}/>
     <View style={s.flex}>
      <Text numberOfLines={2} style={s.rowTitle}>{name(stack.itemId)}</Text>
      <Text style={s.rowMeta}>{a('{count} in {where}',{count:n(stack.quantity),
       where:stack.location==='bank'?a('Bank'):a('Inventory')})}</Text>
     </View>
     <Text accessible={false} style={s.chevron}>›</Text>
    </Pressable>)}
    {!stacks.length?<Text style={s.empty}>
     {a('None of your materials can be listed yet. Gather or craft tradable materials first.')}</Text>:null}
   {selected?<MarketPopup title={name(selected.itemId)} eyebrow={a('Sell')} icon={<ResourceIcon resourceId={selected.itemId} size={40}/>}
     error={error?a(error):''} busy={busy} reduceMotion={state.settings.reduceMotion} onClose={()=>void choose(null)}
     footer={guide?.approved?<SocialActionButton primary label={sale.units?rest?a('Sell {now}, list {rest}',{now:n(sale.units),rest:n(rest)}):kept?a('Sell {now}',{now:n(sale.units)}):a('Sell now'):a('List it')} busy={busy}
      disabled={!canList||busy} onPress={submitListing}/>:undefined}>
    <Text style={quantity>selected.quantity?s.error:s.muted}>{a('{count} available',{count:n(selected.quantity)})}</Text>
    {!guide&&!error?<LoadingState compact label={a('Checking the price range…')}/>:null}
    {guide&&!guide.approved?<Text style={s.muted}>{a('This material cannot be listed.')}</Text>:null}
    {guide?.approved?<>
     <Text style={s.label}>{a('Amount')}</Text>
     <AmountField label={a('Amount')} value={amount} onChange={setAmount} max={selected.quantity} min={lot} disabled={busy} less={a('Less')} more={a('More')}/>
     {lot>1?<Text style={quantity&&quantity<lot?s.error:s.muted}>{a('At least {lot}.',{lot:n(lot)})}</Text>:null}
     <Text style={s.label}>{a('Price for one')}</Text>
     <View style={s.line}>
      <TextInput accessibilityLabel={a('Price for one')} keyboardType="number-pad"
       value={price} onChangeText={text=>setPrice(text.replace(/[^0-9]/g,'').slice(0,9))}
       placeholder={String(guide.minUnitPrice??'')} placeholderTextColor={C.muted} style={[s.input,s.flex]}/>
      {!status.ordersEnabled&&guide.bestUnitGold?<SocialActionButton label={a('Lowest price')} disabled={busy} onPress={()=>setPrice(String(guide.bestUnitGold))}/>:null}
     </View>
     <Text style={priceInRange||!unitGold?s.muted:s.error}>
      {a('Allowed: {min}–{max} Gold each',{min:n(guide.minUnitPrice??0),max:n(guide.maxUnitPrice??0)})}</Text>
     <View style={s.summary}><Text style={s.summaryLine}>{a('Best asking price')}: {typeof guide.bestUnitGold==='number'?n(guide.bestUnitGold)+' '+a('Gold'):a('Not for sale right now')}</Text><Text style={s.summaryLine}>{a('30-day average')}: {typeof guide.averageUnitGold==='number'?n(guide.averageUnitGold)+' '+a('Gold'):a('No sales yet')}</Text><Text style={s.muted}>{a('Asking prices are not appraisals.')}</Text></View>
     {status.ordersEnabled?<MarketOrderBook most={3} orders={guide.orders??[]} offers={(guide.offers??[]).filter(offer=>!offer.closed)} disabled={busy} format={n}
      labels={{buyers:a('Buyers'),sellers:a('Sellers'),nobody:a('Nobody right now'),level:(units,gold)=>a('{units} at {gold} Gold each',{units,gold})}}
      onBuyPrice={unit=>setPrice(String(unit))} onSellPrice={unit=>setPrice(String(unit))}/>:null}
     <View style={s.summary}>
      {sale.units?<><Text style={s.summaryLine}>{a('{units} sell at once for {gold} Gold',{units:n(sale.units),gold:n(sale.gold)})}</Text>
       {kept?<Text style={s.summaryLine}>{a('One sale serves ten buyers at most. {units} stay with you: sell again for the next.',{units:n(kept)})}</Text>:null}
       {rest?<Text style={s.summaryLine}>{a('{units} are listed at {gold} Gold each',{units:n(rest),gold:n(unitGold)})}</Text>:null}</>
       :<Text style={s.summaryLine}>{a(status.tradeTaxVersion===27?'Gross sale {gross} Gold':'Buyer pays {gross} Gold',{gross:n(gross)})}</Text>}
      <Text style={s.summaryLine}>{a('Fee {fee} Gold',{fee:n(sale.gold-sale.net+fee)})}</Text>
      <Text style={s.summaryTotal}>{sale.units&&rest?a('You receive {now} Gold now and {later} Gold when the rest sells',{now:n(sale.net),later:n(Math.max(0,gross-fee))})
       :a('You receive {net} Gold',{net:n(sale.net+Math.max(0,gross-fee))})}</Text>
     </View>
     {status.activeOffers>=status.maxActiveOffers?<Text style={s.error}>
      {a('You already have {cap} listings. Cancel one first.',{cap:n(status.maxActiveOffers)})}</Text>:null}
    </>:null}
   </MarketPopup>:null}
  </View>:null}
 </ScrollView>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.md,paddingHorizontal:spacing.lg,paddingTop:spacing.md,paddingBottom:spacing.xl},
 block:{gap:spacing.sm},
 flex:{flex:1,minWidth:0},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin,
  paddingVertical:spacing.xs,borderBottomWidth:1,borderBottomColor:C.line},
 rowTitle:{...typography.bodyStrong,color:C.text},
 rowMeta:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 chevron:{...typography.title,color:C.muted},
 line:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 filterChip:{minHeight:48,paddingHorizontal:10,justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},filterSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 label:{...typography.bodyStrong,color:C.text},
 input:{minHeight:touchTargetMin,borderWidth:1,borderColor:C.line,borderRadius:8,
  paddingHorizontal:spacing.sm,color:C.text,backgroundColor:C.panel2},
 summary:{gap:2,paddingVertical:spacing.xs},
 summaryLine:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 summaryTotal:{...typography.bodyStrong,color:C.good,fontVariant:['tabular-nums']},
 muted:{...typography.caption,color:C.muted},
 error:{...typography.caption,color:C.warning},
 success:{...typography.caption,color:C.good},
 empty:{...typography.body,color:C.muted,textAlign:'center',paddingVertical:spacing.lg},
});}
