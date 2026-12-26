import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {localizedItemName} from '../i18n/starter-item-names';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketText} from '../i18n/market-text';
import {germanPercentSpacing,weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {SLOT_ICONS} from '../theme/slot-icons';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {CLASSES} from '../content/classes';
import {contentText} from '../i18n/content-text';
import {EquipmentArtwork} from '../components/EquipmentArtwork';
import {GoldIcon} from '../components/GoldIcon';
import {SocialActionButton} from '../components/SocialActionButton';
import {LoadingState} from '../components/LoadingState';
import {MarketPopup} from '../components/MarketPopup';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {ScreenHeadingV2,ScreenTitleV2,TabsV2} from '../components/GameUiV2';
import {equipmentMarketFilterColumns} from './market-filter-layout';
import {useAuthSession} from '../online/AuthSessionProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {weaponBonusConfig,weaponBonusRange,
 type WeaponBonusRollVersion} from '../core/weapon-bonus-rolls';
import {equipmentBonusConfig,equipmentBonusRange,
 type EquipmentBonusRollVersion} from '../core/equipment-bonus-rolls';
import {bonusRollQualityRarity} from '../core/bonus-roll-quality';
import {ROLL_QUALITY_CEILING,ROLL_QUALITY_FLOOR,isRollQuality,rollOutcomeMultiplier} from '../core/equipment-roll-outcome';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {itemDef} from '../content/items';
import {rarityMeta,rarityNameColor,type ItemRarity} from '../core/item-rarity';

/** Forge quality is authored 0..100 and graded on the same five-band scale as
 *  an affix so one full bar means one thing across the whole panel. */
const QUALITY_RANGE:readonly [number,number]=[0,100];
import {
 buyMarketGear,buyMarketGearV27,quoteMarketGearV27,cancelMarketOffer,listMarketGear,loadGearPriceGuide,loadMarketGear,type MarketTradeQuote,
 marketErrorMessage,marketRefused,
 type MarketGearBonus,type MarketGearListing,type MarketGearPage,
 type MarketGearSort,
 type MarketPriceGuide,
} from '../online/market';
import type {CraftedGearInstance,GameState,GearSlot,ItemStack,ClassId} from '../core/types';

/**
 * Player Market — Equipment.
 *
 * Gear is not materials with a quantity of one, and this screen is not the
 * material screen with a different icon. A material row collapses twenty
 * listings into "how many, from what price", because one unit of Copper Ore
 * is any other unit. Two listings of the same chestpiece are not
 * interchangeable: one is a Rare at Forge quality 83 with two enhancement
 * ranks on it, the other a Common at quality 12, and they are worth very
 * different Gold.
 *
 * So there is no depth row and no amount here. A buyer picks a COPY, and the
 * screen's whole job is to show enough of each copy to choose between them.
 *
 * That includes the three things the server's price corridor cannot price:
 * the per-copy stat roll, the weapon bonus rolls, and socketed gems. The
 * corridor bounds the price by item, rarity, quality and enhancement rank and
 * stops there -- deliberately, because a corridor exists to refuse a nonsense
 * price, not to decide a fair one. Whatever it cannot judge, the buyer has to,
 * which means this screen must not hide it.
 *
 * Filtering happens on the server. The slot and class chips travel as the
 * list of item ids they mean, so the screen asks for its own corner of the
 * Market instead of pulling every listing and sieving it on the device.
 */
type GearTab='buy'|'sell';
const EMPTY_PAGE:MarketGearPage={entries:[],total:0,limit:30,offset:0};
const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots',
 'gloves','cape','amulet','ring'];
const SLOT_LABEL:Readonly<Record<GearSlot,string>>={weapon:'Weapon',offhand:'Off-hand',
 helmet:'Helmet',chest:'Chest',legs:'Legs',boots:'Boots',gloves:'Gloves',cape:'Cape',
 amulet:'Amulet',ring:'Ring'};
const SORTS:readonly {id:MarketGearSort;label:string}[]=[
 {id:'price_desc',label:'Highest price'},{id:'price_asc',label:'Lowest price'},{id:'rarity_desc',label:'Highest rarity'},{id:'newest',label:'Newest listings'},{id:'oldest',label:'Oldest listings'}];

/** One copy the player holds and could list. */
interface SellableCopy{
 key:string;
 location:'inventory'|'bank'|'equipment_pouch';
 stackIndex:number;
 itemId:string;
 instanceId:string;
 instance:CraftedGearInstance;
}

/** Every Forge copy sitting in storage, matched to its receipt.
 *
 * A copy with no receipt is skipped rather than shown and then refused: the
 * server verifies the receipt against the snapshot before custody takes the
 * piece, so a stack the ledger does not know about can never be listed. */
export function sellableCopies(state:GameState,tradable:ReadonlySet<string>):SellableCopy[]{
 const receipts=new Map((state.account?.craftedGearInstances??[])
  .map(instance=>[instance.id,instance] as const));
 const protectedIds=new Set([...(state.settings.favoriteItemIds??[]),
  ...(state.settings.lockedItemIds??[])]);
 const equipped=new Set<string|undefined>(Object.values(state.character?.equipmentInstanceIds??{}));
 // A copy a saved loadout names stays too, on any character of the account.
 for(const part of [state,...(state.otherCharacters??[])])
  for(const loadout of part.character?.savedLoadouts??[])
   for(const id of Object.values(loadout.equipmentInstanceIds??{}))equipped.add(id);
 const rows:SellableCopy[]=[];
 const collect=(stacks:readonly ItemStack[]|undefined,
  location:'inventory'|'bank'|'equipment_pouch')=>{
  (stacks??[]).forEach((stack,stackIndex)=>{
   const instanceId=stack.instanceId;
   if(!instanceId||stack.quantity!==1)return;
   if(!tradable.has(stack.itemId)||protectedIds.has(stack.itemId))return;
   const instance=receipts.get(instanceId);
   // Locked and equipped copies are refused by the server too; skipping them
   // here is what keeps the list honest rather than hopeful.
   if(!instance||instance.locked||equipped.has(instanceId))return;
   rows.push({key:location+':'+stackIndex,location,stackIndex,
    itemId:stack.itemId,instanceId,instance});
  });
 };
 collect(state.character?.equipmentPouch?.stacks,'equipment_pouch');
 collect(state.inventory?.stacks,'inventory');
 collect(state.bank?.stacks,'bank');
 return rows;
}

/** The matching allowlisted IDs; an empty restricted result must never query all. */
export function slotItemIds(tradable:readonly string[],slot:GearSlot|null,
 classId:string|null,tier:number|null=null):string[]{
 if(!slot&&!classId&&!tier)return [];
 return tradable.filter(itemId=>{
  let def;
  try{def=itemDef(itemId);}catch{return false;}
  if(def.type!=='gear')return false;
  if(slot&&def.slot!==slot)return false;
  if(tier&&(def.equipmentTier??Number(/(?:^|_)T(\d+)(?:_|$)/.exec(itemId)?.[1]))!==tier)return false;
  if(classId){
   const only=(def as {classRestriction?:string}).classRestriction;
   const list=(def as {classRestrictions?:readonly string[]}).classRestrictions;
   if(only&&only!==classId)return false;
   if(list&&!list.includes(classId))return false;
  }
  return true;
 });
}

export function MarketGearScreen({state,online,tradableGearIds,onRefresh,onBack,preview,tradeTaxVersion}:{
 state:GameState;
 online:boolean;
 /** The server's own list of listable GEAR ids -- status.tradableEquipmentIds,
  *  never tradableItemIds, which is resources and would match no slot. */
 tradableGearIds:readonly string[];tradeTaxVersion?:number;
 onRefresh:()=>Promise<void>|void;
 /** Set when the Market hub opened this counter, so it can go back to it. */
 onBack?:()=>void;
 /** Design-review fixture: renders this board instead of calling the server,
  *  as RewardsInboxScreen does. Never set in the app. */
 preview?:MarketGearPage;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=state.settings.language;
 const {width,fontScale}=useWindowDimensions();
 const [filterWidth,setFilterWidth]=useState(0);
 const accountId=useAuthSession().session?.user.id??'';
 const a=(text:string,params?:Record<string,string|number>)=>
  marketText(language,text,params);
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const name=(itemId:string)=>localizedItemName(language,itemId);

 const [tab,setTab]=useState<GearTab>('buy');
 const [slot,setSlot]=useState<GearSlot|null>(null);
 const [classId,setClassId]=useState<ClassId|null>(null),[tier,setTier]=useState<number|null>(null);
 const [filterOpen,setFilterOpen]=useState<'slot'|'tier'|'class'|'sort'|null>(null);
 const [sort,setSort]=useState<MarketGearSort>('price_asc');
 const filterControls=[
  {id:'slot',title:a('Slot'),value:a(slot?SLOT_LABEL[slot]:'All slots'),active:!!slot},
  {id:'tier',title:a('Tier'),value:tier?'T'+tier:a('All tiers'),active:!!tier},
  {id:'class',title:a('Class'),value:classId?contentText(language,CLASSES.find(row=>row.id===classId)?.name??classId):a('All classes'),active:!!classId},
  {id:'sort',title:a('Sort'),value:a(SORTS.find(row=>row.id===sort)?.label??'Lowest price'),active:sort!=='price_asc'},
 ] as const;
 const filterColumns=equipmentMarketFilterColumns(filterWidth||Math.max(0,width-2*spacing.lg),Math.max(fontScale,state.settings.textScale??1),filterControls.map(control=>control.title));
 const [page,setPage]=useState<MarketGearPage>(preview??EMPTY_PAGE);
 const [pageKey,setPageKey]=useState(''),pageRef=useRef<MarketGearPage>(preview??EMPTY_PAGE),browseGeneration=useRef(0),browseBusy=useRef(false);
 const [loading,setLoading]=useState(false);
 const [openOffer,setOpenOffer]=useState<MarketGearListing|null>(null);
 const [buyerQuote,setBuyerQuote]=useState<MarketTradeQuote|null>(null),[quoting,setQuoting]=useState(false);const quoteGeneration=useRef(0);
 const [selling,setSelling]=useState<SellableCopy|null>(null);
 const [guide,setGuide]=useState<MarketPriceGuide|null>(null);
 const [comparables,setComparables]=useState<readonly MarketGearListing[]|null>(null);
 const [price,setPrice]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const running=useRef(false);

 const tradableSet=useMemo(()=>new Set(tradableGearIds),[tradableGearIds]);
 
 const copies=useMemo(()=>sellableCopies(state,tradableSet),[state,tradableSet]);
 const filterIds=useMemo(()=>slotItemIds(tradableGearIds,slot,classId,tier),
  [tradableGearIds,slot,classId,tier]);
 const restricted=!!slot||!!classId||!!tier;
 const filterIsEmpty=restricted&&!filterIds.length;
 useEffect(()=>{setOpenOffer(null);setBuyerQuote(null);quoteGeneration.current++;setQuoting(false);},[accountId]);
 const queryKey=JSON.stringify([accountId,slot,tier,classId,sort,tradableGearIds]);
 const currentQuery=useRef(queryKey);currentQuery.current=queryKey;
 const tiers=useMemo(()=>Array.from(new Set(tradableGearIds.flatMap(id=>{try{const def=itemDef(id),t=def.equipmentTier??Number(/(?:^|_)T(\d+)(?:_|$)/.exec(id)?.[1]);return Number.isSafeInteger(t)&&t>0?[t]:[];}catch{return []}}))).sort((a,b)=>a-b),[tradableGearIds]);

 const load=useCallback(async(append=false)=>{
  if(preview||!online)return;
  if(append&&browseBusy.current)return;
  const token=++browseGeneration.current,mine=queryKey;
  if(filterIsEmpty){pageRef.current=EMPTY_PAGE;setPage(EMPTY_PAGE);setPageKey(mine);setError('');setLoading(false);browseBusy.current=false;return;}
  if(append&&pageRef.current.entries.length>=pageRef.current.total)return;
  browseBusy.current=true;setLoading(true);
  if(!append){pageRef.current=EMPTY_PAGE;setPage(EMPTY_PAGE);setPageKey(mine);}
  const current=pageRef.current,offset=append?current.entries.length:0;
  try{
   const next=await loadMarketGear({itemIds:restricted?filterIds:null,sort,limit:30,offset});
   if(token!==browseGeneration.current||mine!==currentQuery.current)return;
   // Replace inconsistent pages rather than displaying duplicate or shifted rows.
   const seen=new Set(current.entries.map(row=>row.offerId));
   if(append&&(next.offset!==offset||next.total!==current.total||next.entries.some(row=>seen.has(row.offerId)))){
    const first=await loadMarketGear({itemIds:restricted?filterIds:null,sort,limit:30,offset:0});
    if(token!==browseGeneration.current||mine!==currentQuery.current)return;
    pageRef.current=first;setPage(first);setNotice(a('Market changed. Showing fresh listings.'));
   }else{
    const combined=append?{...next,offset:0,entries:[...current.entries,...next.entries]}:next;
    pageRef.current=combined;setPage(combined);
   }
   setPageKey(mine);setError('');
  }catch(e){if(token===browseGeneration.current&&mine===currentQuery.current)setError(marketErrorMessage(e));}
  finally{if(token===browseGeneration.current&&mine===currentQuery.current){browseBusy.current=false;setLoading(false);}}
 },[online,filterIds,sort,preview,queryKey,restricted,filterIsEmpty]);
 useEffect(()=>{browseBusy.current=false;void load();return()=>{browseGeneration.current++;browseBusy.current=false;};},[load]);
 const displayedPage=preview?page:pageKey===queryKey?page:EMPTY_PAGE;
 const moreGear=!filterIsEmpty&&displayedPage.entries.length<Number(displayedPage.total);

 // An answer for a copy that is no longer open is dropped.
 const opened=useRef(0);
 const openCopy=useCallback(async(copy:SellableCopy|null)=>{
  setSelling(copy);setGuide(null);setComparables(null);setPrice('');setError('');setNotice('');
  const mine=++opened.current;
  if(!copy)return;
  try{
   const next=preview?{itemId:copy.itemId,approved:true,minUnitPrice:900,maxUnitPrice:24000,feeBasisPoints:1000}:await loadGearPriceGuide(copy.itemId,{
    rarity:copy.instance.rarity,
    quality:copy.instance.quality??50,
    enhancementRank:copy.instance.enhancement?.rank??0});
   if(mine===opened.current)setGuide(next);
   if(!preview&&next.approved){void loadMarketGear({itemIds:[copy.itemId],sort:'price_asc',limit:3}).then(result=>{if(mine===opened.current)setComparables(result.entries.filter(row=>!row.mine))}).catch(()=>{/* Optional context never blocks listing. */});}
  }catch(e){if(mine===opened.current)setError(marketErrorMessage(e));}
 },[preview]);

 const unitGold=Number(price||'0');
 const floor=Number(guide?.minUnitPrice??0),ceiling=Number(guide?.maxUnitPrice??0);
 const inRange=!!guide?.approved&&Number.isSafeInteger(unitGold)&&unitGold>0&&floor>0&&unitGold>=floor&&unitGold<=ceiling;
 const feeBp=Number(guide?.feeBasisPoints??1000);
 const fee=unitGold?Math.ceil(unitGold*feeBp/10000):0;

 const submitListing=async()=>{
  if(!selling||running.current||!inRange||preview)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{
   await listMarketGear({location:selling.location,
    characterId:selling.location==='bank'?null:(state.character?.id??null),
    stackIndex:selling.stackIndex,itemId:selling.itemId,
    instanceId:selling.instanceId,unitGold});
   await openCopy(null);
   await onRefresh();
   await load();
   setNotice(a('Listed for {gold} Gold.',{gold:n(unitGold)}));
  }catch(e){setError(marketErrorMessage(e));}
  finally{running.current=false;setBusy(false);}
 };

 const askGearQuote=async(listing:MarketGearListing)=>{
  if(quoting||preview||!online)return;const token=++quoteGeneration.current;setQuoting(true);setBuyerQuote(null);
  try{const quote=await quoteMarketGearV27(listing.offerId);if(token===quoteGeneration.current)setBuyerQuote(quote);}
  catch(e){if(token===quoteGeneration.current)setError(marketErrorMessage(e));}
  finally{if(token===quoteGeneration.current)setQuoting(false);}
 };
 const buy=async(listing:MarketGearListing)=>{
  if(running.current||preview)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(tradeTaxVersion===27){if(!buyerQuote||buyerQuote.offerId!==listing.offerId)throw new Error('market_fill_price_changed');await buyMarketGearV27(listing.offerId,buyerQuote);}
   else{if(buyerQuote)throw new Error('market_fill_price_changed');await buyMarketGear({offerId:listing.offerId,unitGold:listing.unitGold});}
   setNotice(a('Bought. Collect it from Deliveries.'));
   setOpenOffer(null);setBuyerQuote(null);
   await onRefresh();
   await load();
  }catch(e){if(marketRefused(e))setBuyerQuote(null);setError(marketErrorMessage(e));}
  finally{running.current=false;setBusy(false);}
 };

 const cancel=async(listing:MarketGearListing)=>{
  if(running.current||preview)return;
  running.current=true;setBusy(true);setError('');setNotice('');
  try{
   await cancelMarketOffer(listing.offerId);
   setNotice(a('Listing cancelled. The piece returns to Deliveries.'));
   setOpenOffer(null);
   await onRefresh();
   await load();
  }catch(e){setError(marketErrorMessage(e));}
  finally{running.current=false;setBusy(false);}
 };

 /** Rarity, quality and rank: what the corridor already knows about a copy. */
 const copyLine=(rarity:ItemRarity,quality:number,rank:number)=>{
  const parts=[a(rarityMeta(rarity).label),a('Quality {quality}',{quality:n(quality)})];
  if(rank>0)parts.push('+'+n(rank));
  return parts.join(' · ');
 };

 /** What no corridor prices. Shown because the buyer is what judges it. */
 /** The rolled affixes a copy carries. Weapons roll one list and armour the
  *  other; a piece has whichever its slot mints, so they concatenate rather
  *  than compete. */
 const bonusesOf=(listing:Pick<MarketGearListing,'weaponBonuses'|'equipmentBonuses'>)=>
  [...(listing.weaponBonuses??[]),...(listing.equipmentBonuses??[])];
 const bonusRange=(listing:MarketGearListing,bonus:MarketGearBonus)=>{
  const weapon=listing.weaponBonuses?.some(b=>b===bonus);
  const version=weapon?listing.weaponBonusRollVersion:listing.equipmentBonusRollVersion;
  if(typeof version!=='number')return undefined;
  if(weapon){
   const cfg=weaponBonusConfig(listing.itemId,listing.rarity,
    version as WeaponBonusRollVersion);
   return cfg&&weaponBonusRange(cfg.tier,bonus.stat,
    version as WeaponBonusRollVersion,listing.rarity);
  }
  const cfg=equipmentBonusConfig(listing.itemId,listing.rarity,
   version as EquipmentBonusRollVersion);
  return cfg&&equipmentBonusRange(cfg.tier,bonus.stat,cfg.slot,listing.rarity,
   version as EquipmentBonusRollVersion);
 };
 const percent=(basisPoints:number)=>germanPercentSpacing(language,'+'+(basisPoints/100).toFixed(1)+'%');
 const bonusText=(bonus:MarketGearBonus)=>
  percent(bonus.basisPoints)+' '+weaponBonusStatText(language,bonus.stat);
 /** What this copy's base stats really are, as a percentage of standard:
  *  rarity times quality, the same multiplier the item sheet and combat use,
  *  inside what its rarity can roll. The stored statRoll scales no stat, so a
  *  buyer must never be shown it as if it did. */
 const baseStatRoll=(listing:Pick<MarketGearListing,'itemId'|'rarity'|'quality'>)=>{
  if(!isRollQuality(listing.quality))return undefined;
  const at=(quality:number)=>Math.round(rollOutcomeMultiplier(listing.itemId,listing.rarity,quality)*100);
  try{return {percent:at(listing.quality),range:[at(ROLL_QUALITY_FLOOR),at(ROLL_QUALITY_CEILING)] as const};}
  catch{return undefined;} // An item this build does not know yet.
 };

 // The row leads with what separates two copies of the same piece: its
 // affixes. Gems follow, and the full list is in the
 // detail panel.
 const extrasLine=(listing:Pick<MarketGearListing,'weaponBonuses'
  |'equipmentBonuses'|'gems'>)=>{
  const parts:string[]=[];
  for(const bonus of bonusesOf(listing).slice(0,2))parts.push(bonusText(bonus));
  const more=bonusesOf(listing).length-2;
  if(more>0)parts.push(a('+{count} more',{count:n(more)}));
  if(!bonusesOf(listing).length)parts.push(a('No rolled bonuses'));
  if(listing.gems?.length)parts.push(listing.gems.length===1?a('1 gem')
   :a('{count} gems',{count:n(listing.gems.length)}));
  return parts.join(' · ');
 };

 const detail=openOffer;

 return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {onBack?<>
   <ScreenHeadingV2 domain="social" title={a('Equipment')} onBack={onBack}
    backLabel={a('Back to the Market')}/>
   <Text style={s.muted}>{a('Every listing is one copy. Check it before you buy.')}</Text>
  </>:<ScreenTitleV2 domain="social" title={a('Equipment')}
   summary={a('Every listing is one copy. Check it before you buy.')}/>}
  <TabsV2<GearTab> domain="social" active={tab} onChange={value=>{setTab(value);
   setError('');setNotice('');setOpenOffer(null);quoteGeneration.current++;setBuyerQuote(null);setQuoting(false);void openCopy(null);}}
   options={[{id:'buy',label:a('Buy')},
    {id:'sell',label:a('Sell'),badge:copies.length?n(copies.length):undefined}]}/>

  {error?<Text accessibilityRole="alert" style={s.error}>{a(error)}</Text>:null}
  {notice?<Text accessibilityRole="alert" style={s.success}>{notice}</Text>:null}
  {!online?<Text style={s.muted}>{a('You are offline. The Market needs a connection.')}</Text>:null}

  {tab==='buy'?<View style={s.block}>
    <View onLayout={event=>setFilterWidth(event.nativeEvent.layout.width)} style={[s.filterRow,filterColumns!==4&&s.filterRowWrap]}>
     {filterControls.map(control=><Pressable key={control.id} accessibilityRole="button" accessibilityLabel={control.title+': '+control.value}
       accessibilityState={{selected:control.active,expanded:filterOpen===control.id}} onPress={()=>setFilterOpen(filterOpen===control.id?null:control.id)}
       style={[s.filterControl,filterColumns===4?s.filterControlFour:filterColumns===2?s.filterControlTwo:s.filterControlOne,(control.active||filterOpen===control.id)&&s.filterSelected]}>
       <Text style={[s.filterTitle,(control.active||filterOpen===control.id)&&s.filterTitleActive]}>{control.title} ▾</Text>
       <Text numberOfLines={filterColumns===4?1:undefined} ellipsizeMode="tail" style={s.filterValue}>{control.value}</Text>
     </Pressable>)}
    </View>
    <GameModalSurface visible={filterOpen!==null} presentation="dialog" onClose={()=>setFilterOpen(null)} reduceMotion={state.settings.reduceMotion} backdropLabel={a('Close filters')}>
    <GameModalHeader domain="social" title={a(filterOpen==='slot'?'Equipment slot':filterOpen==='tier'?'Equipment tier':filterOpen==='class'?'Class':'Sort')} onClose={()=>setFilterOpen(null)}/>
    <ScrollView style={s.filterScroll} contentContainerStyle={s.filterScrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {filterOpen==='slot'?<View accessibilityRole="radiogroup" style={s.filterGrid}>
     {[null,...SLOTS].map(value=><Pressable key={value??'all'} accessibilityRole="radio" accessibilityState={{checked:slot===value}} onPress={()=>{setSlot(value);setFilterOpen(null)}} style={[s.filterOption,slot===value&&s.filterSelected]}>
      {value?<Image source={SLOT_ICONS[value]} style={s.filterIcon}/>:null}<Text style={s.rowMeta}>{a(value?SLOT_LABEL[value]:'All slots')}</Text>
     </Pressable>)}
    </View>:null}
    {filterOpen==='tier'?<View accessibilityRole="radiogroup" style={s.filterGrid}>
     {[null,...tiers].map(value=><Pressable key={value??'all'} accessibilityRole="radio" accessibilityState={{checked:tier===value}} onPress={()=>{setTier(value);setFilterOpen(null)}} style={[s.filterOption,tier===value&&s.filterSelected]}><Text style={s.rowMeta}>{value?'T'+value:a('All tiers')}</Text></Pressable>)}
    </View>:null}
    {filterOpen==='class'?<View accessibilityRole="radiogroup" style={s.classGrid}>
     <Pressable accessibilityRole="radio" accessibilityLabel={a('All classes')} accessibilityState={{checked:classId===null}} onPress={()=>{setClassId(null);setFilterOpen(null)}} style={[s.filterOption,s.allClasses,classId===null&&s.filterSelected]}><Text style={s.rowMeta}>{a('All classes')}</Text></Pressable>
     {[CLASSES.slice(0,3),CLASSES.slice(3,6),CLASSES.slice(6,9)].map((rows,index)=><View key={index} style={s.classRow}>{rows.map(row=><Pressable key={row.id} accessibilityRole="radio" accessibilityLabel={contentText(language,row.name)} accessibilityState={{checked:classId===row.id}} onPress={()=>{setClassId(row.id);setFilterOpen(null)}} style={[s.filterOption,s.classOption,classId===row.id&&s.filterSelected]}><Image source={classEmblemIconArtwork[row.id]} style={s.classIcon}/><Text style={[s.rowMeta,s.className]}>{contentText(language,row.name)}</Text></Pressable>)}</View>)}
    </View>:null}
    {filterOpen==='sort'?<View accessibilityRole="radiogroup" style={s.sortList}>{SORTS.map(row=><Pressable accessibilityRole="radio" accessibilityLabel={a(row.label)} accessibilityState={{checked:row.id===sort}} key={row.id} onPress={()=>{setSort(row.id);setFilterOpen(null)}} style={[s.filterOption,s.sortOption,row.id===sort&&s.filterSelected]}><Text style={s.rowMeta}>{a(row.label)}</Text>{row.id===sort?<Text accessibilityElementsHidden style={s.rowExtras}>✓</Text>:null}</Pressable>)}</View>:null}
    </ScrollView>
    </GameModalSurface>
   {displayedPage.entries.map(listing=><Pressable key={listing.offerId} style={s.row}
    accessibilityRole="button"
    accessibilityLabel={name(listing.itemId)+', '+copyLine(listing.rarity,
     listing.quality,listing.enhancementRank)+', '+a('{gold} Gold',{gold:n(listing.unitGold)})}
    onPress={()=>{quoteGeneration.current++;setBuyerQuote(null);setQuoting(false);setOpenOffer(listing)}}>
    <GearThumb itemId={listing.itemId} rarity={listing.rarity}/>
    <View style={s.flex}>
     <Text numberOfLines={2} style={[s.rowTitle,
      {color:rarityNameColor(listing.rarity,C.dark,C.text)}]}>{name(listing.itemId)}</Text>
     <Text style={s.rowMeta}>{copyLine(listing.rarity,listing.quality,
      listing.enhancementRank)}</Text>
     {extrasLine(listing)?<Text style={s.rowExtras}>{extrasLine(listing)}</Text>:null}
    </View>
    <View style={s.priceColumn}>
     <View style={s.goldLine}><GoldIcon size={13}/>
      <Text style={s.price}>{n(listing.unitGold)}</Text></View>
     {listing.mine?<Text style={s.yours}>{a('yours')}</Text>:null}
    </View>
    <Text accessible={false} style={s.chevron}>›</Text>
   </Pressable>)}

   {loading&&!moreGear?<LoadingState compact label={a('Loading gear…')}/>:null}
   {!loading&&!!error&&!displayedPage.entries.length?<SocialActionButton label={a('Try again')} onPress={()=>load()}/>:null}
   {!loading&&!error&&!displayedPage.entries.length?<Text style={s.empty}>
    {filterIsEmpty
     ?a('No tradable gear matches that filter yet.')
     :restricted
      ?a('Nothing matching that is listed. Try another slot.')
      :a('No gear is listed yet. Be the first to sell.')}</Text>:null}
   {moreGear?<>
    <Text style={s.muted}>{a('Showing {shown} of {total}',{shown:n(displayedPage.entries.length),total:n(Number(displayedPage.total))})}</Text>
    <SocialActionButton label={a('Load more')} busy={loading} disabled={busy||loading||!!preview} onPress={()=>load(true)}/>
   </>:null}
  </View>:null}

  {tab==='buy'&&detail?<MarketPopup title={name(detail.itemId)} titleColor={rarityNameColor(detail.rarity,C.dark,C.text)}
    icon={<GearThumb itemId={detail.itemId} rarity={detail.rarity} size={48}/>} error={error?a(error):''} busy={busy}
    reduceMotion={state.settings.reduceMotion} onClose={()=>{quoteGeneration.current++;setBuyerQuote(null);setQuoting(false);setOpenOffer(null);setError('');}} footer={detail.mine
    ?<SocialActionButton label={a('Cancel listing')} busy={busy}
      disabled={busy||!online} onPress={()=>void cancel(detail)}/>
    :<SocialActionButton primary label={tradeTaxVersion===27?(buyerQuote?a('Confirm purchase for {gold} Gold',{gold:n(buyerQuote.buyerTotalGold)}):a('Review purchase')):a('Buy for {gold} Gold',{gold:n(detail.unitGold)})}
      busy={busy||quoting} disabled={busy||quoting||!online||(tradeTaxVersion===27&&!!buyerQuote&&buyerQuote.buyerTotalGold>(state.character?.gold??0))} onPress={()=>tradeTaxVersion===27&&!buyerQuote?void askGearQuote(detail):void buy(detail)}/>}>
   <Text style={s.rowMeta}>{copyLine(detail.rarity,detail.quality,detail.enhancementRank)}</Text>
   <Text style={s.label}>{a('This copy')}</Text>
   <View style={s.facts}>
    <Fact s={s} label={a('Rarity')} value={a(rarityMeta(detail.rarity).label)}/>
    <Fact s={s} label={a('Enhancement')}
     value={detail.enhancementRank>0?'+'+n(detail.enhancementRank):a('None')}/>
    {/* Everything a buyer weighs is a number inside a known range, so each
        one is a meter: where it landed, and the grade that position earns.
        Quality and base stats use the same five-band scale as the affixes so
        a full bar means the same thing wherever it appears. */}
    <Meter a={a} s={s} C={C} label={a('Forge quality')}
     value={n(detail.quality)+' / 100'} at={detail.quality} range={QUALITY_RANGE}
     grade={bonusRollQualityRarity(detail.quality,QUALITY_RANGE)}/>
    {(()=>{
     const base=baseStatRoll(detail);
     return base?<Meter a={a} s={s} C={C} label={a('Base stats')}
      value={germanPercentSpacing(language,base.percent+'%')}
      at={base.percent} range={base.range}
      grade={bonusRollQualityRarity(detail.quality,QUALITY_RANGE)}
      note={a('{min}–{max}% of standard',
       {min:n(base.range[0]),max:n(base.range[1])})}/>:null;
    })()}
    {bonusesOf(detail).map(bonus=>{
     const range=bonusRange(detail,bonus);
     const value=percent(bonus.basisPoints);
     // A roll with no known range, or outside it, is listed plainly rather than
     // graded against a range that is not the one it was minted under.
     return range&&bonus.basisPoints>=range[0]&&bonus.basisPoints<=range[1]?<Meter key={bonus.stat+bonus.basisPoints} a={a} s={s} C={C}
       label={weaponBonusStatText(language,bonus.stat)} value={value}
       at={bonus.basisPoints} range={range}
       grade={bonusRollQualityRarity(bonus.basisPoints,range)}
       note={percent(range[0])+' – '+percent(range[1])}/>
      :<Fact key={bonus.stat+bonus.basisPoints} s={s}
       label={weaponBonusStatText(language,bonus.stat)} value={value}/>;
    })}
    {!bonusesOf(detail).length
     ?<Fact s={s} label={a('Rolled bonuses')} value={a('None')}/>:null}
    {detail.gems?.length
     ?<Fact s={s} label={a('Socketed gems')} value={n(detail.gems.length)}/>:null}
   </View>
   {/* The honest caveat, on the screen rather than in a design note: the
       server's corridor does not price the rolled bonuses and gems, so the price is the
       seller's opinion of them and the buyer's to accept. */}
   <Text style={s.muted}>
    {a('Rolled bonuses and gems are not priced by the Market. Judge them yourself.')}</Text>

   {tradeTaxVersion===27&&!detail.mine?<View style={s.summary}><Text style={s.summaryLine}>{a('Buyer base')}: {a('{gold} Gold',{gold:n(buyerQuote?.grossGold??detail.unitGold)})}</Text>{buyerQuote?<><Text style={s.summaryLine}>{a('Buyer fee {fee} Gold',{fee:n(buyerQuote.buyerFeeGold)})}</Text><Text style={s.summaryTotal}>{a('Buyer total')}: {a('{gold} Gold',{gold:n(buyerQuote.buyerTotalGold)})}</Text></>:<Text style={s.muted}>{a('Review the current fee before confirming.')}</Text>}</View>:<View style={s.summary}>
    <View style={s.goldLine}><GoldIcon size={15}/>
     <Text style={s.summaryTotal}>{a('{gold} Gold',{gold:n(detail.unitGold)})}</Text></View>
   </View>}
  </MarketPopup>:null}

  {tab==='sell'?<View style={s.block}>
   {copies.map(copy=><Pressable key={copy.key} style={s.row} accessibilityRole="button"
    onPress={()=>void openCopy(copy)}>
    <GearThumb itemId={copy.itemId} rarity={copy.instance.rarity}/>
    <View style={s.flex}>
     <Text numberOfLines={2} style={[s.rowTitle,
      {color:rarityNameColor(copy.instance.rarity,C.dark,C.text)}]}>{name(copy.itemId)}</Text>
     <Text style={s.rowMeta}>{copyLine(copy.instance.rarity,copy.instance.quality??50,
      copy.instance.enhancement?.rank??0)}</Text>
     <Text style={s.rowExtras}>{copy.location==='bank'?a('Bank')
      :copy.location==='inventory'?a('Inventory'):a('Gear pouch')}</Text>
    </View>
    <Text accessible={false} style={s.chevron}>›</Text>
   </Pressable>)}
   {!copies.length?<Text style={s.empty}>
    {a('None of your gear can be listed. Unequip a copy, or unlock it, first.')}</Text>:null}
  </View>:null}

  {tab==='sell'&&selling?<MarketPopup title={name(selling.itemId)} titleColor={rarityNameColor(selling.instance.rarity,C.dark,C.text)}
    icon={<GearThumb itemId={selling.itemId} rarity={selling.instance.rarity} size={48}/>} error={error?a(error):''} busy={busy}
    reduceMotion={state.settings.reduceMotion} onClose={()=>void openCopy(null)} footer={guide?.approved?<SocialActionButton primary
     label={a('List it')} busy={busy} disabled={busy||!online||!inRange} onPress={()=>void submitListing()}/>:undefined}>
   <Text style={s.rowMeta}>{copyLine(selling.instance.rarity,
    selling.instance.quality??50,selling.instance.enhancement?.rank??0)}</Text>
   {!guide&&!error?<LoadingState compact label={a('Checking the price range…')}/>:null}
   {guide&&!guide.approved?<Text style={s.muted}>
    {a('This piece cannot be listed.')}</Text>:null}
   {guide?.approved?<>
    <Text style={s.muted}>
     {a('Sellers pay a {percent}% fee when it sells.',{percent:n(feeBp/100)})}</Text>
    <Text style={s.label}>{a('Price')}</Text>
    <TextInput accessibilityLabel={a('Price')} keyboardType="number-pad"
     value={price} onChangeText={text=>setPrice(text.replace(/[^0-9]/g,'').slice(0,9))}
     placeholder={String(floor)} placeholderTextColor={C.muted} style={s.input}/>
    <Text style={inRange||!unitGold?s.muted:s.error}>
     {a('Allowed: {min}–{max} Gold',{min:n(floor),max:n(ceiling)})}</Text>
    {/* The range is this copy's, not the item's: a Rare at quality 80 quotes
        higher than a Common at quality 10 of the same piece. */}
    <Text style={s.muted}>
     {a('This range is for this copy, scaled by its rarity, quality and enhancement.')}</Text>
    {comparables?<View style={s.summary}><Text style={s.label}>{a('Comparable asking listings')}</Text>{comparables.length?comparables.map(row=><Text key={row.offerId} style={s.rowMeta}>{copyLine(row.rarity,row.quality,row.enhancementRank)} · {a('{gold} Gold',{gold:n(row.unitGold)})}</Text>):<Text style={s.muted}>{a('No comparable listings found')}</Text>}<Text style={s.muted}>{a('Asking prices are not appraisals.')}</Text></View>:null}
    <View style={s.summary}>
     <Text style={s.summaryLine}>{a(guide.taxVersion===27?'Gross sale {gross} Gold':'Buyer pays {gross} Gold',{gross:n(unitGold)})}</Text>
     <Text style={s.summaryLine}>{a('Market fee {fee} Gold',{fee:n(fee)})}</Text>
     <Text style={s.summaryTotal}>{a('You receive {net} Gold',{net:n(Math.max(0,unitGold-fee))})}</Text>
    </View>
   </>:null}
  </MarketPopup>:null}
 </ScrollView>;
}

function Meter({a,s,C,label,value,at,range,grade,note}:{
 a:(text:string)=>string;s:ReturnType<typeof styles>;C:ThemeColors;label:string;value:string;
 at:number;range:readonly [number,number];grade:ItemRarity|undefined;note?:string;
}){
 const span=range[1]-range[0];
 const filled=span<=0?1:Math.min(1,Math.max(0,(at-range[0])/span));
 const color=grade?rarityMeta(grade).color:C.muted;
 return <View style={s.meter} accessible
  accessibilityLabel={label+' '+value+(grade?', '+a(rarityMeta(grade).label):'')
   +(note?', '+note:'')}>
  <View style={s.meterHead}>
   <Text style={s.factLabel}>{label}</Text>
   <Text style={[s.meterValue,{color}]}>{value}</Text>
  </View>
  <View style={s.meterTrack}>
   <View style={[s.meterFill,{width:Math.max(3,filled*100)+'%',backgroundColor:color}]}/>
  </View>
  {note||grade?<Text style={s.meterNote}>
   {note}{note&&grade?' · ':''}
   {grade?<Text style={{color,fontWeight:'700'}}>{a(rarityMeta(grade).label)}</Text>:null}
  </Text>:null}
 </View>;
}

function Fact({s,label,value}:{s:ReturnType<typeof styles>;label:string;value:string}){
 return <View style={s.fact}>
  <Text style={s.factLabel}>{label}</Text>
  <Text style={s.factValue}>{value}</Text>
 </View>;
}

/** The real gear art, in its rarity frame. A listing the player cannot
 *  recognise at a glance is a listing they will not buy. */
function GearThumb({itemId,rarity,size=38}:{itemId:string;rarity:ItemRarity;size?:number}){
 let def;
 try{def=itemDef(itemId);}catch{return null;}
 return <EquipmentArtwork item={def} rarity={rarity} size={size}/>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.md,paddingHorizontal:spacing.lg,paddingTop:spacing.md,
  paddingBottom:spacing.xl},
 block:{gap:spacing.sm},
 flex:{flex:1,minWidth:0},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin,
  paddingVertical:spacing.xs,borderBottomWidth:1,borderBottomColor:C.line},
 rowTitle:{...typography.bodyStrong,color:C.text},
 rowMeta:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
 rowExtras:{...typography.caption,color:C.accent,fontVariant:['tabular-nums']},
 priceColumn:{alignItems:'flex-end'},
 goldLine:{flexDirection:'row',alignItems:'center',gap:4},
 price:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 yours:{...typography.caption,color:C.muted},
 chevron:{...typography.title,color:C.muted},
 rail:{gap:spacing.xs},
 filterRow:{flexDirection:'row',flexWrap:'nowrap',alignItems:'stretch',gap:6},filterRowWrap:{flexWrap:'wrap'},filterControl:{minHeight:48,minWidth:48,justifyContent:'center',paddingHorizontal:4,paddingVertical:4,gap:1,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},filterControlFour:{flex:1,flexBasis:0},filterControlTwo:{flexGrow:1,flexBasis:'46%'},filterControlOne:{flexBasis:'100%'},filterTitle:{...typography.bodyStrong,color:C.text,textAlign:'center'},filterTitleActive:{color:gameplayAccentV2(C,'social')},filterValue:{...typography.caption,color:C.muted,textAlign:'center'},filterGrid:{flexDirection:'row',flexWrap:'wrap',gap:6,padding:8,borderRadius:8,borderWidth:1,borderColor:C.line},filterOption:{minHeight:48,flexBasis:'30%',flexGrow:1,flexDirection:'row',alignItems:'center',gap:5,padding:6,borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},filterSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},filterIcon:{width:24,height:24},filterScroll:{flexGrow:0,flexShrink:1,minHeight:0},filterScrollContent:{paddingVertical:6},classGrid:{gap:6},allClasses:{flexBasis:'auto',flexGrow:0,minHeight:48,justifyContent:'center'},classRow:{flexDirection:'row',gap:6},classOption:{flex:1,minWidth:0,flexBasis:0,minHeight:72,flexDirection:'column',justifyContent:'center'},classIcon:{width:32,height:32},className:{textAlign:'center',flexShrink:1},sortList:{gap:6},sortOption:{flexBasis:'auto',flexGrow:0,justifyContent:'space-between'},
 label:{...typography.bodyStrong,color:C.text},
 facts:{gap:2,paddingVertical:spacing.xs},
 fact:{flexDirection:'row',justifyContent:'space-between',gap:spacing.sm,
  paddingVertical:2},
 factLabel:{...typography.caption,color:C.muted},
 factValue:{...typography.caption,color:C.text,fontVariant:['tabular-nums']},
 meter:{gap:3,paddingVertical:spacing.xs},
 meterHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline',
  gap:spacing.sm},
 meterValue:{...typography.bodyStrong,fontVariant:['tabular-nums'],flexShrink:0},
 meterTrack:{height:6,borderRadius:3,backgroundColor:C.line,overflow:'hidden'},
 meterFill:{height:6,borderRadius:3},
 meterNote:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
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