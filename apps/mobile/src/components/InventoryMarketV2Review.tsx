import {useState} from 'react';
import type {SimplifiedGemInspectionV2} from '../core/simplified-gem-inspection-v2';
import type {CharacterImpactV2} from '../core/equipment-crafting-v2-impact-preview';
import {ExactEquipmentInspectionV2} from './ExactEquipmentInspectionV2';
import {FIXTURE_INSPECTION_V2,type InspectionV2} from '../core/equipment-crafting-v2-inspection-preview';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GEAR_RARITIES} from '../core/item-rarity';
import {ItemArtwork} from './ItemArtwork';
import {GameButton} from './GameButton';
import {SectionV2,StatStripV2,TabsV2} from './GameUiV2';
import {MaterialSourceInspectorV2} from './MaterialSourceInspectorV2';
import {filterMarketPreviewItems,type MarketPreviewCategory,type MarketPreviewSort} from '../core/market-preview-filter';
import {STOCK_V2,OFFERS_V2,listingIssueV2,purchasePreviewV2,salePreviewV2,type StorageV2,type StockV2,type OfferV2} from '../core/inventory-market-ui-review-v2';
type Mode='storage'|'market';type MarketTab='browse'|'sell'|'deliveries';
const wallet=4500;
const fmt=(n:number)=>n.toLocaleString('en-US');
const stores:readonly {id:StorageV2;label:string}[]=[{id:'inventory',label:'Inventory'},{id:'bank',label:'Bank'},{id:'equipment',label:'Equipment'},{id:'gems',label:'Gems'}];
const sorts:readonly {id:MarketPreviewSort;label:string}[]=[{id:'unit',label:'Unit price ↑'},{id:'unit-desc',label:'Unit price ↓'},{id:'lot',label:'Lot total'},{id:'name',label:'Name'}];
export function InventoryMarketV2Review({initialMode='storage',onClose,inspection=FIXTURE_INSPECTION_V2,impact,gems}:{initialMode?:Mode;onClose:()=>void;inspection?:InspectionV2;impact?:CharacterImpactV2;gems?:readonly SimplifiedGemInspectionV2[]}){
 const C=useGameTheme(),{width,fontScale}=useWindowDimensions(),compact=width<360||fontScale>=1.25;
 const [mode,setMode]=useState<Mode>(initialMode),[store,setStore]=useState<StorageV2>('inventory'),[tab,setTab]=useState<MarketTab>('browse'),[category,setCategory]=useState<MarketPreviewCategory|'All'>('All'),[sort,setSort]=useState<MarketPreviewSort>('unit'),[query,setQuery]=useState('');
 const [stock,setStock]=useState<StockV2|null>(null),[offer,setOffer]=useState<OfferV2|null>(null),[inspect,setInspect]=useState<string|null>(null),[quantity,setQuantity]=useState('100'),[unit,setUnit]=useState('8'),[history,setHistory]=useState(false),[review,setReview]=useState(false);
 const rarity=(value?:string)=>GEAR_RARITIES.find(r=>r.id===value)?.color??C.text;
 const reset=()=>{setStock(null);setOffer(null);setInspect(null);setReview(false);};
 const changeMode=(next:Mode)=>{reset();setMode(next);setQuery('');};
 const selectStock=(item:StockV2)=>{setStock(item);setOffer(null);setQuantity(String(item.asset==='equipment'?1:Math.min(100,item.quantity)));setUnit('8');setReview(false);};
 const selectOffer=(item:OfferV2)=>{setOffer(item);setStock(null);setQuantity(String(item.asset==='resource'?item.minimum:item.amount));setReview(false);};
 const back=()=>{if(inspect)setInspect(null);else if(review)setReview(false);else if(stock||offer)reset();else onClose();};
 const buy=offer?purchasePreviewV2(offer,quantity,wallet):null,sell=stock?salePreviewV2(stock,quantity,unit):null;
 const needle=query.trim().toLowerCase();
 // Supplied inspection data is a bounded QA read, not a complete inventory.
 const reviewStock:readonly StockV2[]=inspection===FIXTURE_INSPECTION_V2?STOCK_V2:inspection.items.map(i=>({key:i.instanceId,itemId:i.itemId,name:i.name,asset:'equipment',location:i.location==='inventory'?'inventory':'equipment',quantity:1,rarity:i.rarity,quality:i.quality,instanceId:i.instanceId,sourceReviewed:false,protectedBy:i.location==='deferred'?'Deferred · no expiry':i.location==='equipped'?'Currently equipped':'Read-only exact copy'}));
 const owned=reviewStock.filter(i=>i.location===store&&[i.name,i.rarity??'',i.protectedBy??''].join(' ').toLowerCase().includes(needle));
 const listings=filterMarketPreviewItems(OFFERS_V2,category,query,sort).map(i=>OFFERS_V2.find(o=>o.id===i.id)!).filter(Boolean);
 const chip=(title:string,active:boolean,onPress:()=>void)=><Pressable key={title} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,{borderColor:active?C.selectionLine:C.line,backgroundColor:active?C.selection:C.panel}]}><Text style={[typography.body,{color:active?gameplayAccentV2(C,'inventory'):C.text}]}>{title}</Text></Pressable>;
 const text=(label:string,value:string,color=C.text)=><View style={s.row}><Text style={[typography.body,s.flex,{color:C.muted}]}>{label}</Text><Text style={[typography.bodyStrong,{color}]}>{value}</Text></View>;
 const field=(label:string,value:string,change:(v:string)=>void)=><View style={s.details}><Text style={[typography.caption,{color:C.muted}]}>{label}</Text><TextInput accessibilityLabel={label} keyboardType="number-pad" value={value} onChangeText={v=>{change(v);setReview(false)}} style={[s.input,{color:C.text,borderColor:C.lineStrong,backgroundColor:C.inputBg}]}/></View>;
 const itemRow=(item:StockV2)=><Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.name+', '+item.quantity+(item.quality===undefined?'':', quality '+item.quality)+(item.protectedBy?', '+item.protectedBy:'')} onPress={()=>selectStock(item)} style={[s.entry,{borderColor:C.line}]}><ItemArtwork itemId={item.itemId} size={40}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:rarity(item.rarity)}]}>{item.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{item.asset==='equipment'?(item.rarity??'Equipment')+(item.quality===undefined?'':' · Q'+item.quality):fmt(item.quantity)+' owned'}</Text>{item.protectedBy?<Text style={[typography.caption,{color:C.warning}]}>{item.protectedBy}</Text>:null}</View><Text style={{color:C.muted}}>›</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
  {inspect?<MaterialSourceInspectorV2 key={inspect} itemId={inspect} onClose={()=>setInspect(null)}/>:<>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,mode==='storage'?'inventory':'social')}]}>{stock||offer?'Item details':mode==='storage'?'Inventory':'Player Market'}</Text><GameButton compact tone="secondary" title="Back" onPress={back}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>{inspection===FIXTURE_INSPECTION_V2?'Private fixture · sample stock, offers and prices. No actual ownership.':'Private QA · selected exact copies only, not a complete inventory. Market remains sample data.'}</Text>
  {stock||offer?<><View style={[s.entry,{borderColor:C.line}]}><ItemArtwork itemId={(stock??offer)!.itemId} size={52}/><View style={s.flex}><Text style={[typography.title,{color:rarity((stock??offer)!.rarity)}]}>{(stock??offer)!.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{(stock??offer)!.asset==='equipment'?'Exact-copy fixture · '+((stock??offer)!.quality===undefined?'quality unavailable':'Q'+(stock??offer)!.quality):'Stack asset'}</Text></View></View>
   {stock?.asset==='equipment'&&stock.instanceId&&inspection.items.some(i=>i.instanceId===stock.instanceId)?<ExactEquipmentInspectionV2 key={stock.instanceId} payload={inspection} selectedId={stock.instanceId} impact={impact} gems={gems?.find(g=>g.instanceId===stock.instanceId)}/>:null}
   <GameButton compact tone="secondary" title="Inspect sources & uses" onPress={()=>setInspect((stock??offer)!.itemId)}/>
   {offer&&buy?<SectionV2 title="Purchase review" domain="social">
    {text('Unit price',fmt(offer.unit)+' Gold')}{text('Available',fmt(offer.amount))}
    {offer.asset==='resource'?<>{field('Quantity',quantity,setQuantity)}<View style={s.wrap}>{[100,1000,offer.amount].filter((v,i,a)=>v<=offer.amount&&a.indexOf(v)===i).map(n=>chip(n===offer.amount?'All':fmt(n),quantity===String(n),()=>{setQuantity(String(n));setReview(false)}))}</View>{text('Fixture minimum',fmt(offer.minimum))}</>:<Text style={[typography.body,{color:C.muted}]}>Whole lot only · {fmt(offer.amount)}</Text>}
    {text('Total cost',fmt(buy.total)+' Gold')}{text('Wallet (fixture)',fmt(wallet)+' Gold')}{buy.remainder!==null&&buy.remainder>=0?text('Remaining listing',fmt(buy.remainder)):null}
    {buy.issue?<Text accessibilityLiveRegion="polite" style={[typography.body,{color:C.warning}]}>{buy.issue}</Text>:null}
    {review?<Text style={[typography.body,{color:C.text}]}>Quote reviewed. A real purchase requires a fresh authenticated server offer and capacity-safe delivery. No Gold or items moved.</Text>:<GameButton title="Review purchase quote" disabled={!!buy.issue} onPress={()=>setReview(true)}/>}
   </SectionV2>:stock&&sell?<SectionV2 title={mode==='storage'?'Ownership & protection':'Listing review'} domain="inventory">
    {text('Storage',stores.find(s=>s.id===stock.location)?.label??stock.location)}{text('Owned quantity',fmt(stock.quantity))}
    {stock.protectedBy?<Text style={[typography.body,{color:C.warning}]}>{stock.protectedBy}</Text>:null}
    {listingIssueV2(stock)?<Text style={[typography.caption,{color:C.warning}]}>{listingIssueV2(stock)}</Text>:mode==='storage'?<GameButton tone="secondary" title="Preview listing" onPress={()=>{setMode('market');setTab('sell');setReview(false)}}/>:<>
     {field('Quantity',quantity,setQuantity)}{field('Gold per unit',unit,setUnit)}
     <View style={s.wrap}>{[100,1000,stock.quantity].filter((v,i,a)=>v<=stock.quantity&&a.indexOf(v)===i).map(n=>chip(n===stock.quantity?'All':fmt(n),quantity===String(n),()=>{setQuantity(String(n));setReview(false)}))}</View>
     {text('Gross',fmt(sell.gross)+' Gold')}{text('Estimated seller fee (5%)',fmt(sell.fee)+' Gold')}{text('Estimated proceeds',fmt(sell.net)+' Gold',C.good)}
     <Text style={[typography.caption,{color:C.muted}]}>Seven-day expiry; unsold stock returns through deliveries. Actual fee and listing limits are server controlled.</Text>
     {sell.issue?<Text style={[typography.body,{color:C.warning}]}>{sell.issue}</Text>:null}
     {review?<Text style={[typography.body,{color:C.text}]}>Listing quote reviewed. No offer published, stock reserved or Gold credited.</Text>:<GameButton title="Review listing quote" disabled={!!sell.issue} onPress={()=>setReview(true)}/>}
    </>}
   </SectionV2>:null}
  </>:<>
   <TabsV2<Mode> domain="inventory" active={mode} onChange={changeMode} options={[{id:'storage',label:'Storage',domain:'inventory'},{id:'market',label:'Market',domain:'social'}]}/>
   {mode==='storage'?<>
    <TabsV2<StorageV2> domain="inventory" active={store} onChange={v=>{setStore(v);setQuery('')}} options={stores}/>
    <StatStripV2 domain="inventory" items={[{label:inspection===FIXTURE_INSPECTION_V2?'Fixture stacks / copies':'Selected QA copies',value:String(reviewStock.filter(i=>i.location===store).length)},{label:'Protected',value:String(reviewStock.filter(i=>i.location===store&&i.protectedBy).length)}]}/>
    <TextInput accessibilityLabel="Find stored items" placeholder="Find stored items…" placeholderTextColor={C.muted} value={query} onChangeText={setQuery} style={[s.input,{color:C.text,borderColor:C.line,backgroundColor:C.inputBg}]}/>
    {owned.map(itemRow)}{!owned.length?<Text style={{color:C.muted}}>No matching items.</Text>:null}
   </>:<>
    <TabsV2<MarketTab> domain="social" active={tab} onChange={v=>{setTab(v);setQuery('')}} options={[{id:'browse',label:'Browse'},{id:'sell',label:'Sell'},{id:'deliveries',label:'Deliveries'}]}/>
    {tab==='browse'?<>
     <TextInput accessibilityLabel="Search market fixtures" placeholder="Search market…" placeholderTextColor={C.muted} value={query} onChangeText={setQuery} style={[s.input,{color:C.text,borderColor:C.line,backgroundColor:C.inputBg}]}/>
     <View style={s.wrap}>{(['All','Resources','Materials','Gems','Equipment'] as const).map(v=>chip(v,category===v,()=>setCategory(v)))}</View>
     <View style={s.wrap}>{sorts.map(v=>chip(v.label,sort===v.id,()=>setSort(v.id)))}</View>
     <Text style={[typography.caption,{color:C.muted}]}>{listings.length} sample offers · sort by price per unit or entire lot</Text>
     {listings.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.name+', '+o.amount+' units, '+o.unit+' Gold per unit'} onPress={()=>selectOffer(o)} style={[s.entry,compact&&s.wrap,{borderColor:C.line}]}><ItemArtwork itemId={o.itemId} size={40}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:rarity(o.rarity)}]}>{o.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{o.asset==='equipment'?(o.rarity??'Equipment')+' · Q'+o.quality:fmt(o.amount)+' available'}</Text></View><View style={s.price}><Text style={[typography.bodyStrong,{color:C.accent}]}>{fmt(o.unit)} Gold / unit</Text><Text style={[typography.caption,{color:C.muted}]}>{fmt(o.unit*o.amount)} whole lot</Text></View></Pressable>)}
     {!listings.length?<Text style={{color:C.muted}}>No matching sample offers.</Text>:null}
    </>:tab==='sell'?<SectionV2 title="Select stock" domain="inventory" summary="Account-wide listings"><Text style={[typography.caption,{color:C.muted}]}>20 active listing cap in upstream review · only approved sources and original verified EQ2 equipment copies. No listing can be published here.</Text>{STOCK_V2.filter(i=>[i.name,i.location].join(' ').toLowerCase().includes(needle)).map(i=><View key={i.key}>{itemRow(i)}{listingIssueV2(i)?<Text style={[typography.caption,{color:C.warning}]}>{listingIssueV2(i)}</Text>:null}</View>)}</SectionV2>:<SectionV2 title="Market deliveries" domain="social">
     <TabsV2<'pending'|'history'> domain="social" active={history?'history':'pending'} onChange={v=>setHistory(v==='history')} options={[{id:'pending',label:'To claim'},{id:'history',label:'Completed'}]}/>
     {history?<>{text('Sample completed sale','100 Copper Ore')}{text('Gold credited','760 Gold',C.good)}<Text style={[typography.caption,{color:C.muted}]}>Illustrative receipt · 800 gross, 40 fee.</Text></>:<><Text style={[typography.bodyStrong,{color:C.text}]}>Sample purchase · 100 Copper Ore</Text><Text style={[typography.caption,{color:C.muted}]}>Pending delivery, not inventory stock. A full destination leaves it pending.</Text><Text style={[typography.bodyStrong,{color:C.text}]}>Sample expired listing · 200 Greenwood Log</Text><Text style={[typography.caption,{color:C.muted}]}>Only unsold remainder returns. Claim to an eligible destination once verified.</Text></>}
     <Text style={[typography.caption,{color:C.muted}]}>Example receipt states only; claiming is unavailable in this preview.</Text>
    </SectionV2>}
   </>}
  </>}
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},details:{gap:spacing.xs},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,flexWrap:'wrap'},flex:{flex:1,minWidth:0},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},chip:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'},input:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,fontSize:14},entry:{minHeight:touchTargetMin,paddingVertical:spacing.sm,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm},price:{alignItems:'flex-end',flexShrink:1}});
