import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketText} from '../i18n/market-text';
import {ResourceIcon} from '../components/ResourceIcon';
import {ItemArtwork} from '../components/ItemArtwork';
import {SocialActionButton} from '../components/SocialActionButton';
import {LoadingState} from '../components/LoadingState';
import {FilterChipV2,ScreenHeadingV2,ScreenTitleV2,TabsV2} from '../components/GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {
 buyMarketUnits,cancelMarketOffer,listMarketResource,loadMarketDepth,
 loadMarketMaterial,loadMarketStatus,loadMyMarketOffers,marketErrorMessage,quoteMarketUnits,
 MARKET_CLOSED_STATUS,MARKET_ERROR_COPY,
 type MarketDepthPage,type MarketFillRung,type MarketMaterial,type MarketQuote,
 type MarketSellerOffers,type MarketStatus,
} from '../online/market';
import type {GameState,ItemStack} from '../core/types';

/**
 * Player Market: buy, sell and collect.
 *
 * Buying is by MATERIAL, not by listing. Twenty stacks of the same ore are one
 * row — how many units are for sale and what the cheapest costs — because a
 * player choosing between near-identical stacks is doing the market's work for
 * it. Tapping a row opens the amounts that can actually be bought.
 *
 * The chips are the cumulative sums of the cheapest listings, from
 * market_material_v19. Any other amount can be typed: market_quote_units_v21
 * plans it with the function that also settles the purchase, taking part of the
 * last listing (V21). The screen never works out a price itself, so the total
 * on the button is the total settled.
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
type MarketTab='buy'|'sell';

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

/** Whole-lot amounts a seller can pick without typing: the minimum, useful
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

/** The seller's fee, rounded up, exactly as the server settles it. */
export function marketFeeGold(gross:number,basisPoints=500):number{
 if(!Number.isSafeInteger(gross)||gross<1)return 0;
 return Math.ceil(gross*basisPoints/10_000);
}

/**
 * The prices a seller can choose without thinking about the corridor: the
 * floor, the cheapest live listing (so they can undercut or match it), and the
 * ceiling. "Match lowest" is omitted when nothing is listed or when the lowest
 * sits on an edge, because a duplicate anchor is noise rather than a choice.
 */
export function sellPriceAnchors(material:MarketMaterial|null):Array<{id:string;label:string;unitGold:number}>{
 if(!material?.approved||!material.minUnitPrice||!material.maxUnitPrice)return [];
 const anchors:Array<{id:string;label:string;unitGold:number}>=[
  {id:'floor',label:'Floor',unitGold:material.minUnitPrice},
 ];
 const lowest=material.bestUnitGold;
 if(typeof lowest==='number'&&lowest>material.minUnitPrice&&lowest<material.maxUnitPrice){
  anchors.push({id:'match',label:'Match lowest',unitGold:lowest});
 }
 anchors.push({id:'ceiling',label:'Ceiling',unitGold:material.maxUnitPrice});
 return anchors;
}

export function MarketScreen({state,online,onRefresh,onBack,initialStatus,preview}:{
 state:GameState;online:boolean;onRefresh:()=>Promise<unknown>;
 /** Set when the Market hub opened this counter, so it can go back to it. */
 onBack?:()=>void;
 /** What the hub just learned, so opening the counter does not ask again. */
 initialStatus?:MarketStatus;
 /** Design-review fixture: renders this board instead of calling the server,
  *  as RewardsInboxScreen does. Never set in the app. */
 preview?:{status:MarketStatus;depth:MarketDepthPage};
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=state.settings.language;
 const a=(text:string,params?:Record<string,string|number>)=>marketText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const name=(itemId:string)=>localizedItemName(language,itemId);

 const [tab,setTab]=useState<MarketTab>('buy');
 const [status,setStatus]=useState<MarketStatus>(preview?.status??initialStatus??MARKET_CLOSED_STATUS);
 const [ready,setReady]=useState(!!(preview||initialStatus));
 const [search,setSearch]=useState('');
 const [depth,setDepth]=useState<MarketDepthPage>(preview?.depth??EMPTY_DEPTH);
 const [offers,setOffers]=useState<MarketSellerOffers>(EMPTY_OFFERS);
 const [buyingId,setBuyingId]=useState<string|null>(null);
 const [material,setMaterial]=useState<MarketMaterial|null>(null);
 const [rung,setRung]=useState(0);
 const [amount,setAmount]=useState(''),[quote,setQuote]=useState<MarketQuote|null>(null);
 const [selected,setSelected]=useState<SellableStack|null>(null);
 const [guide,setGuide]=useState<MarketMaterial|null>(null);
 const [quantity,setQuantity]=useState(0),[price,setPrice]=useState('');
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const running=useRef(false),generation=useRef(0);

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
  if(preview)return;
  if(!status.enabled)return;
  const token=++generation.current;
  setLoading(true);
  try{
   const next=await loadMarketDepth();
   if(token!==generation.current)return;
   setDepth(next);setError('');
  }catch(e){if(token===generation.current)setError(marketErrorMessage(e));}
  finally{if(token===generation.current)setLoading(false);}
 },[status.enabled,preview]);

 // Whoever still has listings after the Market closed can take them back here.
 const mayManage=status.enabled||!!status.openListings;
 const loadSell=useCallback(async()=>{
  if(preview||!mayManage)return;
  try{setOffers(await loadMyMarketOffers(false,0));setError('');}
  catch(e){setError(marketErrorMessage(e));}
 },[mayManage,preview]);

 useEffect(()=>{
  if(tab==='buy')void loadDepth();
  if(tab==='sell'||(ready&&!status.enabled))void loadSell();
  return()=>{generation.current++;};
 },[tab,status.enabled,ready]);

 /** Open or close the amount sheet for one material. */
 const openMaterial=async(itemId:string|null)=>{
  setBuyingId(itemId);setMaterial(null);setRung(0);setAmount('');setQuote(null);setError('');setNotice('');
  if(!itemId)return;
  try{
   const next=await loadMarketMaterial(itemId);
   setMaterial(next);
   setRung(next.ladder?.length?0:-1);
  }catch(e){setError(marketErrorMessage(e));}
 };

 const choose=async(stack:SellableStack|null)=>{
  setSelected(stack);setGuide(null);setQuantity(0);setPrice('');setError('');setNotice('');
  if(!stack)return;
  try{
   const next=await loadMarketMaterial(stack.itemId);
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

 const term=search.trim().toLocaleLowerCase(language);
 const found=term?depth.entries.filter(row=>name(row.itemId).toLocaleLowerCase(language).includes(term)):depth.entries;

 const unitGold=Number(price.replace(/[^0-9]/g,''))||0;
 const gross=unitGold*quantity;
 const fee=marketFeeGold(gross,status.feeBasisPoints);
 const anchors=sellPriceAnchors(guide);
 const priceInRange=!!guide?.approved&&!!guide.minUnitPrice&&!!guide.maxUnitPrice
  &&unitGold>=guide.minUnitPrice&&unitGold<=guide.maxUnitPrice;
 const canList=!!selected&&!!guide?.approved&&quantity>0&&priceInRange
  &&status.activeOffers<status.maxActiveOffers&&online;

 const ladder:MarketFillRung[]=material?.ladder??[];
 const typed=Number(amount)||0;
 const chosen:MarketFillRung|null=typed?(quote?.requested===typed&&quote.units>0?quote:null)
  :rung>=0&&rung<ladder.length?ladder[rung]:null;
 // A typed amount is priced by the server once the player stops typing.
 useEffect(()=>{
  if(!buyingId||!typed||!online||preview)return;
  let live=true;
  const timer=setTimeout(()=>{quoteMarketUnits(buyingId,typed)
   .then(next=>{if(live){setQuote(next);setError('');}},e=>{if(live)setError(marketErrorMessage(e));});},350);
  return()=>{live=false;clearTimeout(timer);};
 },[buyingId,typed,online,preview]);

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
  await onRefresh();await refreshStatus();await choose(null);await loadSell();
  setNotice(a('Listed. It stays up for {days} days, or until it sells.',{days:status.listingDays}));
 });

 /** Buy one rung of the ladder. The total shown is sent back, so a listing
  * bought out from under the player is refused rather than charged. */
 const buyRung=()=>guard(async()=>{
  if(!buyingId||!chosen)return;
  const bought=await buyMarketUnits({
   itemId:buyingId,units:chosen.units,totalGold:chosen.totalGold});
  await onRefresh();await openMaterial(null);await loadDepth();
  setNotice(a('Bought {units} for {gold} Gold. Collect it in Deliveries.',
   {units:n(Number(bought.units)||chosen.units),gold:n(Number(bought.goldSpent)||chosen.totalGold)}));
 });

 const cancel=(offerId:string)=>guard(async()=>{
  await cancelMarketOffer(offerId);
  await refreshStatus();await loadSell();
  setNotice(a('Listing cancelled. Collect the items in Deliveries.'));
 });

 if(!ready)return <View style={s.root}><LoadingState compact label={a('Opening the Market…')}/></View>;
 const listings=<>
   {offers.entries.length&&status.enabled?<Text style={s.label}>{a('Your listings')}</Text>:null}
   {offers.entries.map(offer=><View key={offer.id} style={s.row}>
    {offer.assetKind==='equipment'?<ItemArtwork itemId={offer.itemId} size={34}/>:<ResourceIcon resourceId={offer.itemId} size={34}/>}
    <View style={s.flex}>
     <Text numberOfLines={2} style={s.rowTitle}>{name(offer.itemId)}{offer.assetKind==='equipment'?'':' ×'+n(offer.quantity)}</Text>
     <Text style={s.rowMeta}>{offer.displayStatus==='expired'
      ?a('Expired · on its way to Deliveries')
      :offer.assetKind==='equipment'?a('{gold} Gold',{gold:n(offer.unitPrice)})
      :a('{unit} Gold each',{unit:n(offer.unitPrice)})}</Text>
    </View>
    {offer.displayStatus==='active'?<SocialActionButton label={a('Cancel')} busy={busy}
     disabled={busy||!online||status.paused} onPress={()=>void cancel(offer.id)}/>:null}
   </View>)}
  </>;
 if(!status.enabled)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {onBack?<ScreenHeadingV2 domain="social" title={a('Your listings')} onBack={onBack} backLabel={a('Back to the Market')}/>
   :<ScreenTitleV2 title={a('Resources')} domain="social"/>}
  <Text style={s.muted}>{a(status.unreachable?MARKET_ERROR_COPY.market_unavailable:MARKET_ERROR_COPY.market_disabled)}</Text>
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
   {id:'sell',label:a('Sell'),badge:status.activeOffers?String(status.activeOffers):undefined},
  ]}/>
  {!online?<Text style={s.muted}>{a('Sign in to buy and sell.')}</Text>:null}
  {!!error?<Text accessibilityRole="alert" style={s.error}>{a(error)}</Text>:null}
  {!!notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}

  {tab==='buy'&&!buyingId?<View style={s.block}>
   <TextInput accessibilityLabel={a('Search materials')} placeholder={a('Search materials')}
    placeholderTextColor={C.muted} value={search} onChangeText={setSearch}
    returnKeyType="search" style={s.input}/>
   {found.map(row=><Pressable key={row.itemId} accessibilityRole="button"
     disabled={busy||!online} onPress={()=>void openMaterial(row.itemId)} style={s.row}>
    <ResourceIcon resourceId={row.itemId} size={34}/>
    <View style={s.flex}>
     <Text numberOfLines={2} style={s.rowTitle}>{name(row.itemId)}</Text>
     <Text style={s.rowMeta}>{row.mineListings
      ?a('{units} for sale · {mine} of them yours',{units:n(row.units),mine:n(row.mineUnits)})
      :row.listings===1
       ?a('{units} for sale · 1 listing',{units:n(row.units)})
       :a('{units} for sale · {listings} listings',
         {units:n(row.units),listings:n(row.listings)})}</Text>
    </View>
    <View style={s.priceColumn}>
     <Text style={s.price}>{row.bestUnitGold===null?a('—')
      :a('{gold} Gold',{gold:n(row.bestUnitGold)})}</Text>
     <Text style={s.priceCaption}>{a('cheapest')}</Text>
    </View>
   </Pressable>)}
   {loading?<LoadingState compact label={a('Loading the Market…')}/>:null}
   {!loading&&!!error&&!depth.entries.length?<SocialActionButton label={a('Try again')} onPress={()=>void loadDepth()}/>:null}
   {!loading&&!error&&!found.length?<Text style={s.empty}>
    {depth.entries.length
     ?a('No material matches that. Try another name.')
     :a('Nothing is listed yet. Be the first to sell.')}</Text>:null}
  </View>:null}

  {tab==='buy'&&buyingId?<View style={s.block}>
   <View style={s.row}>
    <ResourceIcon resourceId={buyingId} size={34}/>
    <View style={s.flex}>
     <Text style={s.rowTitle}>{name(buyingId)}</Text>
     {material?.approved?<Text style={s.rowMeta}>{a('{units} for sale · from {gold} Gold each',
      {units:n(Number(material.units??0)),gold:n(Number(material.bestUnitGold??0))})}</Text>:null}
    </View>
    <SocialActionButton label={a('Back')} disabled={busy} onPress={()=>void openMaterial(null)}/>
   </View>
   {!material&&!error?<LoadingState compact label={a('Checking what is for sale…')}/>:null}
   {material&&!material.approved?<Text style={s.muted}>
    {a('This material cannot be traded.')}</Text>:null}
   {material?.approved?<>
    <Text style={s.muted}>{a('Allowed: {min}–{max} Gold each',
     {min:n(Number(material.minUnitPrice??0)),max:n(Number(material.maxUnitPrice??0))})}</Text>
    {ladder.length?<>
     <Text style={s.label}>{a('How many')}</Text>
     <View style={s.chips}>
      {ladder.map((option,index)=><FilterChipV2 key={option.units} domain="social"
       label={n(option.units)} selected={!typed&&rung===index} disabled={busy}
       onPress={()=>{setAmount('');setQuote(null);setRung(index);}}/>)}
     </View>
     <TextInput accessibilityLabel={a('Another amount')} keyboardType="number-pad" value={amount}
      onChangeText={text=>{setQuote(null);setAmount(text.replace(/[^0-9]/g,'').replace(/^0+/,'').slice(0,9));}}
      placeholder={a('Another amount')} placeholderTextColor={C.muted} style={s.input}/>
     {typed&&quote?.requested===typed&&quote.short?<Text style={s.muted}>{quote.capped
      ?a('One purchase takes from ten listings at most. This is the most you can buy at once.')
      :a('Only {units} are for sale.',{units:n(quote.units)})}</Text>:null}
     {chosen?<View style={s.summary}>
      <Text style={s.summaryLine}>{chosen.listings===1
       ?a('1 listing · {gold} Gold each',{gold:n(chosen.unitGoldHigh)})
       :a('{listings} listings · up to {gold} Gold each',
         {listings:n(chosen.listings),gold:n(chosen.unitGoldHigh)})}</Text>
      <Text style={s.summaryTotal}>{a('{units} for {gold} Gold',
       {units:n(chosen.units),gold:n(chosen.totalGold)})}</Text>
     </View>:null}
     <SocialActionButton primary busy={busy} disabled={!chosen||busy||!online}
      label={chosen?a('Buy {units} for {gold} Gold',
       {units:n(chosen.units),gold:n(chosen.totalGold)}):a('Buy')}
      onPress={buyRung}/>
     <Text style={s.muted}>{a('The cheapest listings are taken first.')}</Text>
    </>:<Text style={s.empty}>{Number(material.mineUnits??0)>0
     ?a('Only your own listings are up for this material.')
     :a('Nothing is listed for this material right now.')}</Text>}
   </>:null}
  </View>:null}

  {tab==='sell'?<View style={s.block}>
   <Text style={s.muted}>{a('{used} of {cap} listings used · {days} days each',
    {used:n(status.activeOffers),cap:n(status.maxActiveOffers),days:n(status.listingDays)})}</Text>
   {!selected?<>
    {listings}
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
   </>:<View style={s.form}>
    <View style={s.row}>
     <ResourceIcon resourceId={selected.itemId} size={34}/>
     <View style={s.flex}>
      <Text style={s.rowTitle}>{name(selected.itemId)}</Text>
      <Text style={s.rowMeta}>{a('{count} available',{count:n(selected.quantity)})}</Text>
     </View>
     <SocialActionButton label={a('Back')} disabled={busy} onPress={()=>void choose(null)}/>
    </View>
    {!guide&&!error?<LoadingState compact label={a('Checking the price range…')}/>:null}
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
     <View style={s.chips}>
      {anchors.map(anchor=><FilterChipV2 key={anchor.id} domain="social"
       label={a(anchor.label)+' '+n(anchor.unitGold)} selected={unitGold===anchor.unitGold}
       disabled={busy} onPress={()=>setPrice(String(anchor.unitGold))}/>)}
     </View>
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
 priceColumn:{alignItems:'flex-end'},
 price:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 priceCaption:{...typography.caption,color:C.muted},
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
