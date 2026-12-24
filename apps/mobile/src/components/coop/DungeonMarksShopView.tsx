import {gameErrorText} from '../../i18n/game-error-text';
import {useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {type ThemeColors,radii,spacing,typography} from '../../theme/theme';
import {ExpeditionMarkIcon} from '../ExpeditionMarkIcon';
import {ResourceIcon} from '../ResourceIcon';
import {ItemArtwork} from '../ItemArtwork';
import {GEM_FAMILIES_V2,gemItemIdV2} from '../../content/gems-v2';
import {localizedItemName} from '../../i18n/starter-item-names';
import {UiIcon} from '../UiIcon';
import {ProfileFrameOverlay} from '../ProfileFrameOverlay';
import {RegionArtwork} from '../RegionArtwork';
import {groupShopOffers} from '../../core/shop-sections';
import {ShopSectionHeading} from '../ShopSectionHeading';
import {GameButton} from '../GameButton';
import {GameModalHeader,GameModalSurface} from '../GameModalSurface';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {formatLocalizedNumber} from '../../i18n/translator';
import {dungeonShopText,dungeonShopErrorText,dungeonShopOfferName,dungeonShopOfferSummary,dungeonShopOfferBonusDetails,dungeonShopBonusLabel,dungeonShopLockReason} from '../../i18n/dungeon-shop';

import type {DungeonMarksShopSnapshot,DungeonMarksShopCard} from '../../core/dungeon-marks-shop-types';
import type {UiIconName} from '../../theme/ui-icons';
import {dungeonShopPetOfferArt,dungeonShopPetOfferPortraitArt} from '../../theme/dungeon-shop-pet-art';
import {dungeonShopCosmeticOfferArt} from '../../theme/dungeon-shop-cosmetic-art';
import {regionalChestArt} from '../../theme/regional-chest-art';
import {RegionalChestEntry} from './RegionalChestPanel';
import {dungeonShopCandyOfferArt} from '../../theme/dungeon-shop-candy-art';
import type {ChestRegion} from '../../core/regional-chest-types';
export type {DungeonMarksShopSnapshot,DungeonMarksShopCard,DungeonMarksShopItemStatus} from '../../core/dungeon-marks-shop-types';

const SECTIONS=['Regional Chests','Dungeon Candy','Resources & Materials','Supplies','Companion Materials','Pets','Cosmetics'] as const;
function rewardSection(item:DungeonMarksShopCard):typeof SECTIONS[number]{
 return item.category==='chest'?'Regional Chests':item.category==='candy'?'Dungeon Candy':item.category==='material'?'Resources & Materials':item.category==='supply'?'Supplies':item.category==='companion'?'Companion Materials':item.category==='pet'?'Pets':item.category==='title'?'Cosmetics':'Cosmetics';
}
type Shelf='Supplies'|'Collections'|'Owned';

/** The server exposes offer SKUs, not material IDs. Map approved catalogue SKUs
 * to existing inventory/companion artwork instead of displaying a generic glyph.
 * Preview-only collectibles use category artwork until their bespoke art ships. */
const OFFER_RESOURCE_ART:Readonly<Record<string,string>>={};
const CATEGORY_PREVIEW_ART:Record<DungeonMarksShopCard['category'],UiIconName>={
 supply:'inventory',material:'inventory',companion:'companions',icon:'account',border:'character',background:'world',pet:'companions',chest:'inventory',candy:'inventory',title:'character',
};
const RARITY_COLORS:Record<string,string>={Rare:'#68a9ff',Epic:'#c481ff',Mythic:'#ff8b8b',Legendary:'#f7c55e'};
const NATIVE_EFFECT_CHEST_PREVIEW=GEM_FAMILIES_V2.filter(family=>family.kind==='effect').map(family=>gemItemIdV2(family.familyId,1));
const CHEST_REGION_MAP:Record<string,ChestRegion>={dshop_asterfall_chest:'Asterfall',dshop_sunscar_chest:'Sunscar',dshop_frostmarch_chest:'Frostmarch',dshop_effect_gem_chest:'EffectGem'};
function DungeonShopOfferIcon({item}:{item:DungeonMarksShopCard}){
 const chestRegion=CHEST_REGION_MAP[item.id];
 if(chestRegion){const art=regionalChestArt(chestRegion);if(art)return <Image source={art} resizeMode="contain" style={{width:44,height:44}}/>;}
 const candyArt=dungeonShopCandyOfferArt(item.id);
 if(candyArt)return <Image source={candyArt} resizeMode="contain" style={{width:44,height:44}}/>;
 const cosmeticArt=dungeonShopPetOfferArt(item.id)??dungeonShopCosmeticOfferArt(item.id);
 if(cosmeticArt)return <Image source={cosmeticArt} resizeMode="contain" style={{width:44,height:44}}/>;
 const resourceId=item.materialItemId??OFFER_RESOURCE_ART[item.id];
 return resourceId?<ResourceIcon resourceId={resourceId} size={42}/>:<UiIcon name={CATEGORY_PREVIEW_ART[item.category]} size={36}/>;
}

/**
 * Dungeon Marks Shop with the existing verified resource artwork and a compact
 * T1–T4 selector for x100 Bank-delivered equipment crafting materials.
 * The retired in-run dungeon Merchant remains outside this system.
 */
export function DungeonMarksShopView({snapshot,onPurchase,onRefresh,onRewardsChanged,busy=false}:{
 onRewardsChanged?:()=>void|Promise<unknown>;
 snapshot:DungeonMarksShopSnapshot|null;
 onPurchase?:(offerId:string)=>Promise<'purchased'|'already_owned'>;
 onRefresh?:()=>Promise<unknown>|void;
 busy?:boolean;
}){
 const C=useGameTheme(),s=makeStyles(C);
 const language=useGameLanguage();
 const t=(source:string,params:Record<string,string|number>={})=>dungeonShopText(language,source,params);
 const [shelf,setShelf]=useState<Shelf>('Supplies');
 const [chestRefresh,setChestRefresh]=useState(0);
 const [materialTier,setMaterialTier]=useState<1|2|3|4>(1);
 const [selected,setSelected]=useState<string|null>(null);
 const [pending,setPending]=useState<string|null>(null);
 const [refreshing,setRefreshing]=useState(false);
 const requestLock=useRef(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const {width,fontScale}=useWindowDimensions();
 const [contentWidth,setContentWidth]=useState(0);
 const twoColumns=(contentWidth||width)>=310&&fontScale<1.3;
 const refresh=async()=>{
  if(requestLock.current||!onRefresh||busy||pending||refreshing)return;
  requestLock.current=true;setRefreshing(true);setError('');
  try{await onRefresh()}
  catch{setError(t('Unable to refresh the Dungeon Shop. Please retry.'));}
  finally{requestLock.current=false;setRefreshing(false)}
 };
 const purchase=async(id:string,count=1)=>{
  if(requestLock.current||!snapshot?.shopEnabled||!onPurchase||pending||busy)return;
  requestLock.current=true;setPending(id);setError('');setNotice('');
  let purchased=0;
  const confirmedText=()=>t(purchased>1?'{count} purchases confirmed. Refresh to view your balance and rewards.':'Purchase confirmed. Refresh to view your balance and reward.',{count:purchased});
  try{
   for(let i=0;i<count;i++){
    if(await onPurchase(id)==='already_owned')break;
    purchased++;
   }
   setChestRefresh(value=>value+1);
   setNotice(purchased?confirmedText():t('Already owned. No Marks spent.'));
   setSelected(null);
   try{await onRefresh?.()}
   catch{setError(t('Purchase confirmed, but refresh failed. Reopen the shop to synchronize your account.'));}
  }catch(cause){
   setError(dungeonShopErrorText(language,cause)??gameErrorText(language,cause,'Unable to confirm purchase. Refresh before retrying.'));
   // Earlier purchases in this batch are real: report them and reload the balance.
   if(purchased){
    setChestRefresh(value=>value+1);setNotice(confirmedText());
    try{await onRefresh?.()}catch{/* The error above already asks for a refresh. */}
   }
  }finally{requestLock.current=false;setPending(null)}
 };
 const availableMaterialTiers=([1,2,3,4] as const).filter(tier=>snapshot?.offers.some(item=>item.category==='material'&&item.tier===tier));
 const items=(snapshot?.offers??[]).filter(item=>
  shelf==='Owned'?item.owned||item.status==='already_owned':
  shelf==='Supplies'?item.category==='chest'||item.category==='supply'||item.category==='companion'||item.category==='candy'||(item.category==='material'&&item.tier===materialTier):
  !['supply','material','companion','chest','candy'].includes(item.category)
 ).sort((a,b)=>Number(b.category==='material')-Number(a.category==='material'));
 const groups=groupShopOffers(items,rewardSection,SECTIONS);
 const selectedItem=snapshot?.offers.find(item=>item.id===selected)??null;
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} onLayout={event=>setContentWidth(event.nativeEvent.layout.width)}>
  <View style={s.wallet}>
   <ExpeditionMarkIcon size={34}/>
   <View style={s.fill}>
    <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} style={s.walletAmount}>{snapshot?formatLocalizedNumber(language,snapshot.balance):'—'} {t('Expedition Marks')}</Text>
    <Text style={s.meta}>{t(snapshot?'Permanent account currency':'Shop not available yet')}</Text>
   </View>
   {onRefresh?<GameButton compact title={t("Refresh")} tone="secondary" loading={refreshing} disabled={busy||pending!==null||refreshing} onPress={()=>void refresh()}/>:null}
  </View>
  <Text style={s.meta}>{t('Weekly supplies reset Monday 00:00 UTC. Permanent collectibles do not rotate.')}</Text>
  {snapshot?.shopEnabled&&onPurchase?<RegionalChestEntry refreshKey={chestRefresh} onRewardsChanged={onRewardsChanged}/>:null}
  <View accessibilityRole="tablist" style={s.tabs}>
   {(['Supplies','Collections','Owned'] as const).map(tab=><Pressable key={tab} accessibilityRole="tab"
    accessibilityState={{selected:shelf===tab,disabled:busy||!!pending||refreshing}} disabled={busy||!!pending||refreshing} onPress={()=>{setShelf(tab);setSelected(null)}}
    style={[s.tab,shelf===tab&&s.selectedTab]}><Text style={[s.tabLabel,shelf===tab&&s.activeLabel]}>{t(tab)}</Text></Pressable>)}
  </View>
  {shelf==='Supplies'&&availableMaterialTiers.length>0?<View style={s.materialPicker}>
   <Text style={s.title}>{t('Equipment crafting materials · 100 per bundle')}</Text>
   <Text style={s.meta}>{t('Choose a tier and resource. Purchases go directly to your shared Bank.')}</Text>
   <View style={s.tabs}>{availableMaterialTiers.map(tier=><Pressable key={tier} accessibilityRole="button"
    accessibilityState={{selected:materialTier===tier,disabled:busy||!!pending||refreshing}}
    disabled={busy||!!pending||refreshing} onPress={()=>{setMaterialTier(tier);setSelected(null)}}
    style={[s.tab,materialTier===tier&&s.selectedTab]}><Text style={[s.tabLabel,materialTier===tier&&s.activeLabel]}>T{tier}</Text></Pressable>)}</View>
  </View>:null}
  {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null}
  {!snapshot?<Text style={s.meta}>{t('The server has not supplied a verified Dungeon Shop catalogue.')}</Text>:null}
  {snapshot&&!snapshot.shopEnabled?<Text style={s.meta}>{t('Dungeon Shop is being prepared. Purchases are unavailable.')}</Text>:null}
  {groups.map(group=><View key={group.key} style={{gap:8}}><ShopSectionHeading title={t(group.key)} count={group.items.length}/><View style={[s.offers,twoColumns&&s.offersGrid]}>{group.items.map(item=>{
   const owned=!!item.owned||item.status==='already_owned';
   const offerEligible=!owned&&!!snapshot?.shopEnabled&&item.status==='eligible'&&!!onPurchase;
   const statusSource=pending===item.id?'Processing purchase':owned?'Owned'
    :!snapshot?.shopEnabled?'Not available yet':item.status==='eligible'?(onPurchase?'Available':'Preview only')
    :item.status==='insufficient_marks'?'Need more Marks':item.status==='region_locked'?'Region locked'
    :item.status==='weekly_limit'?'Weekly limit reached':'Coming soon';
   const offerStatus=t(statusSource);
   const localizedName=dungeonShopOfferName(language,item.id,item.name);
   const localizedMarks=formatLocalizedNumber(language,item.marks);
   const previewOnly=!owned&&(!snapshot?.shopEnabled||item.status==='unreleased');
   const statusBadgeSold=owned;
   const statusBadgePartial=!owned&&item.remainingThisUtcWeek!==undefined&&item.remainingThisUtcWeek!==null&&item.remainingThisUtcWeek>0;
   const statusBadgeLabel=statusBadgeSold?'✓ '+t('Owned'):statusBadgePartial?t('{count} available',{count:formatLocalizedNumber(language,item.remainingThisUtcWeek!)}):item.status==='insufficient_marks'?t('Need more Marks'):item.status==='weekly_limit'?t('Weekly limit reached'):null;
   return <View key={item.id} style={[s.card,twoColumns&&s.cardHalf,{borderColor:C.line}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('{name}, {marks} Expedition Marks, {status}',{name:localizedName,marks:localizedMarks,status:offerStatus})} accessibilityState={{disabled:busy||!!pending||refreshing}}
     disabled={busy||!!pending||refreshing} onPress={()=>setSelected(item.id)} style={[s.cardAction,twoColumns&&s.cardActionCompact]}>
     <View style={[s.itemHead,twoColumns&&s.itemHeadCompact]}>
      {item.category!=='title'?<View style={[s.art,{borderColor:RARITY_COLORS[item.rarity??'']??C.line}]} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><DungeonShopOfferIcon item={item}/></View>:null}
      <View style={[s.fill,twoColumns&&s.compactInfo]}>
       {item.rarity?<Text style={[s.eyebrow,{color:RARITY_COLORS[item.rarity]??C.muted}]}>{t(item.rarity).toLocaleUpperCase(language)}</Text>:null}
       <Text numberOfLines={2} style={[s.title,twoColumns&&s.compactTitle,item.category==='title'&&{color:RARITY_COLORS[item.rarity??'']??C.text},item.category==='title'&&s.titlePreview,item.category==='title'&&{backgroundColor:C.panel2}]}>{localizedName}</Text>
       <View style={s.price}><ExpeditionMarkIcon size={16}/><Text style={[s.priceText,twoColumns&&s.compactCost]}>{localizedMarks}</Text></View>
       <Text style={[s.meta,{color:C.muted}]}>{t('Details')}</Text>
      </View>
     </View>
     {statusBadgeLabel?<View style={[s.purchaseStatus,statusBadgeSold&&{backgroundColor:C.goodSurface,borderColor:C.good},statusBadgePartial&&{backgroundColor:C.selection,borderColor:C.selectionLine},item.status==='insufficient_marks'&&{backgroundColor:C.warningSurface,borderColor:C.warning}]}><Text style={[s.purchaseStatusText,{color:statusBadgeSold?C.good:statusBadgePartial?C.text:C.warning}]}>{statusBadgeLabel}</Text></View>:null}
    </Pressable>
   </View>;
  })}</View></View>)}
  {snapshot&&items.length===0?<Text style={s.meta}>{t('No offers in this category yet.')}</Text>:null}
  <GameModalSurface visible={!!selectedItem} presentation="sheet" onClose={()=>setSelected(null)}>
  {selectedItem?(()=>{
   const item=selectedItem;
   const owned=!!item.owned||item.status==='already_owned';
   const offerEligible=!owned&&!!snapshot?.shopEnabled&&item.status==='eligible'&&!!onPurchase;
   const localizedName=dungeonShopOfferName(language,item.id,item.name);
   const localizedMarks=formatLocalizedNumber(language,item.marks);
   const bonusDetails=dungeonShopOfferBonusDetails(language,item.summary);
   const previewOnly=!owned&&(!snapshot?.shopEnabled||item.status==='unreleased');
   const chestRegion=CHEST_REGION_MAP[item.id];
   const previewArt=dungeonShopCandyOfferArt(item.id)??dungeonShopPetOfferPortraitArt(item.id)??dungeonShopPetOfferArt(item.id)??dungeonShopCosmeticOfferArt(item.id)??(chestRegion?regionalChestArt(chestRegion):undefined);
   const canPurchase=offerEligible&&!busy&&!pending&&!refreshing;
   const balance=snapshot?.balance??0;
   const shortfall=Math.max(0,item.marks-balance);
   const weeklyLeft=item.remainingThisUtcWeek??0,batchCount=item.marks>0?Math.min(weeklyLeft,Math.floor(balance/item.marks)):weeklyLeft;
   return <View style={s.detailShell}><GameModalHeader domain="dungeons" eyebrow={[item.rarity,item.category].filter(Boolean).map(label=>t(label!)).join(' · ').toLocaleUpperCase(language)} title={localizedName} onClose={()=>setSelected(null)}/><ScrollView showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.modalBody}><View style={[s.detail,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
    {previewArt?<View style={s.cosmeticPreview}>{item.category==='border'
     ?<View style={s.widePreviewImage}><RegionArtwork regionId="KINGS_ROAD" muted/><ProfileFrameOverlay source={previewArt}/></View>
     :<Image source={previewArt} resizeMode="contain" style={item.category==='background'?s.widePreviewImage:item.category==='pet'?s.petPortraitPreviewImage:s.petPreviewImage}/>
    }</View>:null}
    {bonusDetails?<View style={s.bonusBlock}>
     <Text style={s.bonusName}>{bonusDetails.stat}</Text>
     <View style={s.bonusGrid}>
      <View style={s.bonusCell}><Text style={s.bonusAmount}>{bonusDetails.equipped}</Text><Text style={s.bonusCaption}>{dungeonShopBonusLabel(language,'equipped')}</Text></View>
      <View style={s.bonusCell}><Text style={s.bonusAmount}>{bonusDetails.owned}</Text><Text style={s.bonusCaption}>{dungeonShopBonusLabel(language,'owned')}</Text></View>
     </View>
    </View>:<Text style={s.description}>{dungeonShopOfferSummary(language,item.summary)}</Text>}
    {item.id==='dshop_effect_gem_chest'&&!previewOnly?<View style={s.gemPreview}>
     <Text style={s.bonusName}>{t('Possible rewards')}</Text>
     <Text style={s.meta}>{t('One guaranteed gem. Each family has the same chance.')}</Text>
     <View style={s.gemPreviewGrid}>{NATIVE_EFFECT_CHEST_PREVIEW.map(id=><View key={id} style={[s.gemPreviewRow,twoColumns&&s.gemPreviewHalf]}>
      <ItemArtwork itemId={id} size={30}/>
      <View style={s.fill}><Text style={s.gemPreviewName}>{localizedItemName(language,id)}</Text><Text style={s.meta}>{formatLocalizedNumber(language,100/NATIVE_EFFECT_CHEST_PREVIEW.length,{minimumFractionDigits:2,maximumFractionDigits:2})}%</Text></View>
     </View>)}</View>
    </View>:null}
    {item.remainingThisUtcWeek!==undefined&&item.remainingThisUtcWeek!==null?
     <Text style={s.meta}>{t('{count} purchases left this UTC week',{count:formatLocalizedNumber(language,item.remainingThisUtcWeek)})}</Text>:null}
    {owned?<Text style={s.owned}>{t('Owned permanently')}</Text>:null}
    {previewOnly?<Text style={s.previewNote}>{t('Not yet released — no Marks can be spent on this offer.')}</Text>
     :!owned&&item.lockReason?<Text style={s.meta}>{dungeonShopLockReason(language,item.lockReason)}</Text>:null}
    {!previewOnly&&!owned?<View style={[s.balanceReview,{backgroundColor:C.panel2}]}>
     <Text style={[s.meta,{color:C.muted}]}>{t('Expedition Marks')}</Text>
     <View style={s.balanceNumbers}>
      <View style={s.balanceFlex}><Text style={[s.meta,{color:C.muted}]}>{t('Balance')}</Text><Text style={[s.balanceAmount,{color:C.text}]}>{formatLocalizedNumber(language,balance)}</Text></View>
      <View style={s.balanceFlex}><Text style={[s.meta,{color:C.muted}]}>{t('Cost')}</Text><Text style={[s.balanceAmount,{color:C.text}]}>{localizedMarks}</Text></View>
      <View style={s.balanceFlex}><Text style={[s.meta,{color:C.muted}]}>{t(shortfall?'Missing':'After')}</Text><Text style={[s.balanceAmount,{color:shortfall?C.warning:C.good}]}>{formatLocalizedNumber(language,shortfall||balance-item.marks)}</Text></View>
     </View>
    </View>:null}
    {offerEligible&&item.category==='chest'&&batchCount>1?<View style={s.chestBuyRow}>
     <View style={s.chestBuyHalf}><GameButton title={pending===item.id?t('Processing…'):t('Buy 1 · {marks}',{marks:localizedMarks})} loading={pending===item.id} disabled={!canPurchase} onPress={()=>void purchase(item.id,1)}/></View>
     <View style={s.chestBuyHalf}><GameButton title={pending===item.id?t('Processing…'):t(batchCount===weeklyLeft?'Buy All ({count}) · {marks}':'Buy {count} · {marks}',{count:batchCount,marks:formatLocalizedNumber(language,item.marks*batchCount)})} loading={pending===item.id} disabled={!canPurchase} onPress={()=>void purchase(item.id,batchCount)}/></View>
    </View>:offerEligible?<GameButton title={pending===item.id?t('Processing…'):t('Confirm purchase · {marks} Marks',{marks:localizedMarks})} loading={pending===item.id} disabled={!canPurchase} onPress={()=>void purchase(item.id)}/>:null}
    {!canPurchase&&item.status==='insufficient_marks'?<Text style={s.meta}>{t('Not enough Expedition Marks.')}</Text>:null}
   </View></ScrollView></View>;
  })():null}
  </GameModalSurface>
 </ScrollView>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:10,padding:spacing.md,paddingBottom:100},
 wallet:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:radii.md,borderWidth:1,borderColor:C.selectionLine,backgroundColor:C.panelRaised},
 fill:{flex:1,minWidth:0},walletAmount:{...typography.bodyStrong,color:C.text,fontSize:16},meta:{...typography.caption,color:C.muted,lineHeight:17},
 materialPicker:{gap:7,padding:10,borderWidth:1,borderRadius:radii.md,borderColor:C.line,backgroundColor:C.panel},
 tabs:{flexDirection:'row',gap:6},tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',padding:6,borderWidth:1,borderRadius:9,borderColor:C.line,backgroundColor:C.panel},
 selectedTab:{borderColor:C.selectionLine,backgroundColor:C.selection},tabLabel:{...typography.caption,color:C.muted,fontWeight:'800'},activeLabel:{color:C.text},
 offers:{gap:8},offersGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},
 card:{borderWidth:1,borderRadius:radii.md,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},cardHalf:{width:'48.5%'},
 cardAction:{flex:1,justifyContent:'space-between'},cardActionCompact:{},
 itemHead:{minHeight:70,flexDirection:'row',alignItems:'center',gap:11,padding:10},
 itemHeadCompact:{flexDirection:'column',alignItems:'center',gap:4,padding:9,minHeight:0},
 compactInfo:{flex:0,width:'100%',alignItems:'center',gap:2},compactTitle:{fontSize:13,lineHeight:17,textAlign:'center'},compactCost:{fontWeight:'900',fontSize:15},
 art:{width:48,height:48,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panelRaised,alignItems:'center',justifyContent:'center'},
 title:{...typography.bodyStrong,color:C.text},titlePreview:{paddingHorizontal:6,paddingVertical:6,borderRadius:6,textAlign:'center'},
 price:{flexDirection:'row',alignItems:'center',gap:5,marginTop:5,flexWrap:'wrap'},priceText:{...typography.bodyStrong,color:C.accent},
 priceHint:{...typography.caption,color:C.muted,fontSize:11,marginRight:2},
 detail:{borderWidth:1,borderRadius:12,padding:12,gap:12},
 description:{...typography.body,color:C.text,lineHeight:22},
 gemPreview:{gap:7},gemPreviewGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},gemPreviewRow:{width:'100%',flexDirection:'row',alignItems:'center',gap:6,padding:6,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},gemPreviewHalf:{width:'48%'},gemPreviewName:{...typography.caption,color:C.text,fontWeight:'700'},
 bonusBlock:{gap:8},bonusName:{...typography.bodyStrong,color:C.text,fontSize:15},
 bonusGrid:{flexDirection:'row',gap:8},
 bonusCell:{flex:1,minWidth:0,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panelRaised,padding:10,gap:3},
 bonusAmount:{...typography.bodyStrong,color:C.good,fontSize:17},
 bonusCaption:{...typography.caption,color:C.muted,lineHeight:16},
 previewNote:{...typography.caption,color:C.muted,lineHeight:18},
 cosmeticPreview:{alignItems:'center',justifyContent:'center',minHeight:104,backgroundColor:C.panelRaised,borderRadius:8,paddingVertical:6},
 petPreviewImage:{width:96,height:96},petPortraitPreviewImage:{width:160,height:160,maxWidth:'100%'},widePreviewImage:{width:208,height:117,maxWidth:'100%',overflow:'hidden',borderRadius:5},
 eyebrow:{fontSize:10,lineHeight:15,fontWeight:'700',letterSpacing:.15},
 purchaseStatus:{alignSelf:'center',minHeight:23,justifyContent:'center',paddingHorizontal:9,borderWidth:1,borderColor:'transparent',borderRadius:7,marginHorizontal:7,marginBottom:8},
 purchaseStatusText:{fontWeight:'900',fontSize:10,lineHeight:14,letterSpacing:.2,textAlign:'center'},
 offerStatus:{...typography.caption,fontWeight:'800'},
 owned:{...typography.caption,color:C.good,fontWeight:'800'},
 error:{...typography.caption,color:C.bad},notice:{...typography.caption,color:C.good},
 detailShell:{flexShrink:1},modalBody:{gap:10,paddingTop:8,paddingBottom:20},
 chestBuyRow:{flexDirection:'row',gap:8},chestBuyHalf:{flex:1,minWidth:0},
 balanceReview:{padding:10,borderRadius:8,gap:7},balanceNumbers:{flexDirection:'row',gap:10},balanceFlex:{flex:1,minWidth:0,gap:3},balanceAmount:{fontSize:16,lineHeight:22,fontWeight:'600'},
});}
