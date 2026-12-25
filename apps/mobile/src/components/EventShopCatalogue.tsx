import {contentText} from '../i18n/content-text';
import {useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {EventReward,EventShopOffer,LiveEventDef} from '../content/live-events';
import {eventCandies} from '../content/live-events';
import {COLLECTIBLES,COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {EVENT_PET_COLLECTIBLES,FROSTFALL_PETS,FROSTFALL_PROFILE_COLLECTIBLES} from '../content/event-collectible-content-active';
import {companionLabel,companionTranslator} from '../i18n/companions';
import type {GameState} from '../core/types';
import {eventOfferPurchaseCount} from '../core/live-events';
import {eventRewardDurationLabel,eventShopPurchaseStatus,eventShopSection,EVENT_SHOP_SECTIONS} from '../core/event-shop-presentation';
import {equipmentShopTierUnlocked,equipmentShopTierLockReason} from '../core/equipment-shop-tier-unlock';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {groupShopOffers} from '../core/shop-sections';
import {ShopSectionHeading} from './ShopSectionHeading';
import {TabsV2} from './GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {RewardArt,eventRewardRarity} from './EventRewardArt';
import {ProfileScenePreview} from './ProfileScenePreview';

const FILTERS=[{id:'all',label:'All'},{id:'collectibles',label:'Collectibles'},{id:'supplies',label:'Supplies'}] as const;
type Filter=typeof FILTERS[number]['id'];
const supply=(reward:EventReward)=>['candy','gold','companion_essence','bondstones','crafting_material'].includes(reward.kind);
function kindLabel(reward:EventReward){
 const names:Record<EventReward['kind'],string>={pet:'Pet',companion:'Companion',emote:'Emote',title:'Title',candy:'Consumable',gold:'Gold',companion_essence:'Companion Essence',bondstones:'Bondstone',crafting_material:'Equipment resource',profile_icon:'Profile icon',background:'Personal profile background',border:'Border',guild_name_color:'Guild name color',guild_frame:'Guild frame',guild_banner:'Guild banner'};
 return names[reward.kind];
}
function description(reward:EventReward,definition:LiveEventDef){
 if(reward.kind==='candy')return eventCandies(definition).find(row=>row.id===reward.id)?.description??'Event consumable.';
 if(reward.kind==='gold')return `Adds ${(reward.quantity??0).toLocaleString()} Gold to this character.`;
 if(reward.kind==='companion_essence')return `Adds ${(reward.quantity??0).toLocaleString()} Companion Essence to your account.`;
 if(reward.kind==='bondstones')return `Adds ${(reward.quantity??0).toLocaleString()} Bondstone to your account.`;
 if(reward.kind==='crafting_material')return `Adds ${reward.quantity??100} ${reward.name.replace(/ ×100$/,'')} to the shared Bank. Requires unlocked Tier ${reward.tier} equipment crafting; one bundle per UTC week.`;
 if(reward.kind==='background')return 'Permanent background for your personal profile card. Equip it from Character → Customize → Backgrounds after unlocking.';
 return `Permanent ${kindLabel(reward).toLowerCase()} · Account unlock`;
}
export function EventShopCatalogue({state,definition,offers,currency,prestige,busy,pendingId,onBuy,previewOnly=false}:{state:GameState;definition:LiveEventDef;offers:EventShopOffer[];currency:number;prestige:number;busy:boolean;pendingId:string|null;previewOnly?:boolean;onBuy:(offer:EventShopOffer,quantity?:number)=>Promise<void>}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(text:string)=>localizeGameplay(language,text),[filter,setFilter]=useState<Filter>('all'),[selected,setSelected]=useState<string|null>(null),[affordableOnly,setAffordableOnly]=useState(false),visuals=liveEventVisuals(definition.visualKey);
 const {width,fontScale}=useWindowDimensions(),[contentWidth,setContentWidth]=useState(0),twoColumns=(contentWidth||width)>=310&&fontScale<1.3;
 const t=companionTranslator(language),pct=(bps:number)=>(bps/100).toLocaleString(language,{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
 const entries=offers.map(offer=>{
  const count=eventOfferPurchaseCount(state,definition.id,offer.id),purchase=eventShopPurchaseStatus(offer,count),tierLocked=offer.reward.kind==='crafting_material'&&(!offer.reward.tier||!equipmentShopTierUnlocked(state,offer.reward.tier)),locked=tierLocked||(state.character?.level??0)<(offer.minLevel??1),sold=purchase.complete,balance=offer.currency==='common'?currency:prestige,shortfall=Math.max(0,offer.cost-balance);
  return {offer,purchase,locked,tierLocked,sold,balance,shortfall,oneTime:!supply(offer.reward)&&offer.limit===1,owned:sold&&!supply(offer.reward)&&offer.limit===1,canBuy:!previewOnly&&!locked&&!sold&&shortfall===0};
 });
 const categoryEntries=entries.filter(({offer})=>filter==='all'||supply(offer.reward)===(filter==='supplies'));
 const available=categoryEntries.filter(row=>row.canBuy).length;
 const visible=categoryEntries.filter(row=>previewOnly||!affordableOnly||row.canBuy);
 const sections=groupShopOffers(visible,row=>eventShopSection(row.offer.reward),EVENT_SHOP_SECTIONS);
 return <View style={s.stack} onLayout={event=>setContentWidth(event.nativeEvent.layout.width)}>
  <View style={s.toolbar}><View style={s.categories}><View accessibilityLabel={gl('Shop categories')}><TabsV2 domain="events" options={FILTERS.map(row=>({id:row.id,label:gl(row.label)}))} active={filter} onChange={next=>{setFilter(next);setSelected(null)}}/></View></View>{!previewOnly?<Pressable accessibilityRole="checkbox" aria-checked={affordableOnly} accessibilityState={{checked:affordableOnly}} accessibilityLabel={gl(`Show offers I can afford · ${available} available`)} onPress={()=>{setAffordableOnly(value=>!value);setSelected(null)}} style={({pressed})=>[s.affordable,{borderColor:affordableOnly?C.selectionLine:C.line,backgroundColor:affordableOnly?C.selection:C.panel},pressed&&s.pressed]}><Text style={[s.meta,{color:affordableOnly?C.text:C.muted}]}>{affordableOnly?'✓ ':''}{gl('Can afford')}</Text></Pressable>:null}</View>
  <Text accessibilityLiveRegion="polite" style={[s.meta,{color:C.muted}]}>{gl(`${visible.length} offers${affordableOnly?' · affordable':''}`)}</Text>
  {sections.map(section=><View key={section.key} style={s.stack}><ShopSectionHeading title={gl(section.key)} count={section.items.length}/><View style={[s.offers,twoColumns&&s.offersGrid]}>{section.items.map(({offer,purchase,locked,tierLocked,sold,shortfall,oneTime})=>{
   const name=gl(offer.currency==='common'?definition.currencyName:definition.prestigeCurrencyName),icon=offer.currency==='common'?visuals.commonCurrencyIcon:visuals.prestigeCurrencyIcon,expanded=selected===offer.id;
   const unavailable=sold?purchase.detail:tierLocked?contentText(language,equipmentShopTierLockReason(offer.reward.tier??1)):locked?contentText(language,'Level {level}+ required',{level:offer.minLevel??1}):shortfall?`${gl('Missing')} ${shortfall.toLocaleString(language)}`:null;
   return <View key={offer.id} style={[s.offer,twoColumns&&s.offerHalf,{borderColor:expanded?C.selectionLine:C.line,backgroundColor:C.panel}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${gl(expanded?'Close':'Inspect')} ${gl(offer.reward.name)} · ${gl(offer.reward.rarity)} ${gl(kindLabel(offer.reward))}${eventRewardDurationLabel(offer.reward,definition,language)?' · '+eventRewardDurationLabel(offer.reward,definition,language):''} · ${offer.cost.toLocaleString(language)} ${name}${unavailable&&!previewOnly?' · '+(shortfall&&!sold&&!locked?contentText(language,'Need {count} more {item}',{count:shortfall.toLocaleString(language),item:name}):unavailable):''}`} aria-expanded={expanded} accessibilityState={{expanded}} onPress={()=>setSelected(expanded?null:offer.id)} style={({pressed})=>[s.cardAction,pressed&&s.pressed]}><View style={[s.row,twoColumns&&s.rowCompact]}>
     {offer.reward.kind!=='title'?<RewardArt reward={offer.reward} definition={definition} size={44}/>:null}
     <View style={[s.flex,twoColumns&&s.compactInfo]}><Text style={[s.eyebrow,{color:eventRewardRarity[offer.reward.rarity]}]}>{gl(offer.reward.rarity)} {gl(kindLabel(offer.reward))}{eventRewardDurationLabel(offer.reward,definition,language)?' · '+eventRewardDurationLabel(offer.reward,definition,language):''}</Text><Text style={[s.title,twoColumns&&s.compactTitle,{color:offer.reward.kind==='title'?eventRewardRarity[offer.reward.rarity]:C.text},offer.reward.kind==='title'&&s.titlePreview,offer.reward.kind==='title'&&{backgroundColor:C.panel2}]}>{gl(offer.reward.name)}</Text><View style={s.price}>{icon?<Image accessible={false} source={icon} style={s.currency}/>:null}<Text style={[s.copy,twoColumns&&s.compactCost,{color:sold?C.muted:C.text,flexShrink:1}]}>{offer.cost.toLocaleString(language)}{twoColumns&&icon?'':' '+name}</Text></View></View>
    </View>
    {(!oneTime||sold)?<View style={[s.purchaseStatus,sold&&{backgroundColor:C.goodSurface,borderColor:C.good},!sold&&purchase.bought>0&&{backgroundColor:C.selection,borderColor:C.selectionLine}]}><Text style={[s.purchaseStatusText,{color:sold?C.good:purchase.bought?C.text:C.muted}]}>{gl(purchase.label)}</Text></View>:null}
    {!previewOnly&&unavailable&&!sold?<Text style={[s.availability,{color:C.warning}]}>{shortfall&&!locked?unavailable:gl(unavailable)}</Text>:null}
    </Pressable>
   </View>;
  })}</View></View>)}
  <GameModalSurface visible={entries.some(row=>row.offer.id===selected)} presentation="sheet" reduceMotion={state.settings.reduceMotion} onClose={()=>setSelected(null)}>
  {selected?entries.filter(({offer})=>offer.id===selected).map(({offer,purchase,locked,tierLocked,sold,balance,shortfall,owned})=>{
   const name=gl(offer.currency==='common'?definition.currencyName:definition.prestigeCurrencyName);
   const cosmetic=offer.reward.kind==='background'||offer.reward.kind==='border';
   const collectible=[...FROSTFALL_PETS,...FROSTFALL_PROFILE_COLLECTIBLES,...EVENT_PET_COLLECTIBLES,...COLLECTIBLES].find(row=>row.kind===offer.reward.kind&&row.id===offer.reward.id);
   const christmas=definition.id==='EVT_ANNUAL_012_2026'&&offer.currency==='common'&&offer.limit===100&&(offer.id==='frostmint_skill'||offer.id==='frostmint_battle');
   const maxBuy=christmas?Math.max(0,Math.min(purchase.remaining,Math.floor(balance/offer.cost))):0;
   const unavailable=sold?purchase.detail:tierLocked?contentText(language,equipmentShopTierLockReason(offer.reward.tier??1)):locked?contentText(language,'Level {level}+ required',{level:offer.minLevel??1}):shortfall?contentText(language,'Need {count} more {item}',{count:shortfall.toLocaleString(language),item:name}):null;
   return <View key={offer.id} style={s.detailShell}><GameModalHeader domain="events" eyebrow={gl(kindLabel(offer.reward))} title={gl(offer.reward.name)} onClose={()=>setSelected(null)}/><ScrollView showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.modalBody}><View style={[s.detail,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
     {offer.reward.kind==='background'&&state.character?<ProfileScenePreview state={state} backgroundId={offer.reward.id}/>:null}
     <View style={s.preview}>{offer.reward.kind==='title'?<Text style={[s.title,s.titlePreview,{color:eventRewardRarity[offer.reward.rarity],backgroundColor:C.panel2}]}>{gl(offer.reward.name)}</Text>:offer.reward.kind!=='background'?<RewardArt reward={offer.reward} definition={definition} size={92}/>:null}<View style={s.flex}><Text style={[s.eyebrow,{color:gameplayAccentV2(C,'events')}]}>{gl(offer.reward.rarity)} · {gl(kindLabel(offer.reward))}{eventRewardDurationLabel(offer.reward,definition,language)?' · '+eventRewardDurationLabel(offer.reward,definition,language):''}</Text><Text style={[s.copy,{color:C.text}]}>{gl(description(offer.reward,definition))}</Text></View></View>
     {collectible?<View style={[s.balanceReview,{backgroundColor:C.panel2}]}><Text style={[s.title,{color:C.text}]}>{companionLabel(language,COLLECTIBLE_TARGET_LABELS[collectible.target])}</Text><Text style={[s.copy,{color:gameplayAccentV2(C,'events')}]}>{t('+{value0} owned passive',{value0:pct(collectible.ownedBps)})}</Text><Text style={[s.copy,{color:C.good}]}>{t('+{value0} active',{value0:pct(collectible.activeBps)})}</Text></View>:cosmetic?<Text style={[s.copy,{color:C.muted}]}>{gl('Cosmetic only · No gameplay bonus')}</Text>:null}
     <Text accessibilityLiveRegion="polite" style={[s.copy,{color:sold?C.good:C.muted}]}>{gl(purchase.detail)}</Text>
     {previewOnly||owned?null:<View style={[s.balanceReview,{backgroundColor:C.panel2}]}><Text style={[s.meta,{color:C.muted}]}>{name}</Text><View style={s.balanceNumbers}><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{gl('Balance')}</Text><Text style={[s.amount,{color:C.text}]}>{balance.toLocaleString(language)}</Text></View><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{gl('Cost')}</Text><Text style={[s.amount,{color:C.text}]}>{offer.cost.toLocaleString(language)}</Text></View><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{gl(shortfall?'Missing':'After')}</Text><Text style={[s.amount,{color:shortfall?C.warning:C.good}]}>{(shortfall||balance-offer.cost).toLocaleString(language)}</Text></View></View></View>}
     {previewOnly?<GameButton title={gl('Preview only')} disabled onPress={()=>{}}/>:<GameButton title={pendingId===offer.id?gl('Purchasing…'):sold?gl(owned?'Owned ✓':'Purchase limit reached'):tierLocked?gl(contentText(language,equipmentShopTierLockReason(offer.reward.tier??1))):locked?gl(contentText(language,'Level {level}+ required',{level:offer.minLevel??1})):`${gl('Buy')} · ${offer.cost.toLocaleString(language)} ${name}`} disabled={busy||!!unavailable} loading={pendingId===offer.id} onPress={()=>onBuy(offer)}/>}
     {!previewOnly&&christmas?<><Text style={[s.copy,{color:C.good}]}>{gl('Christmas candy sale')} · −50 {name}</Text>{maxBuy>1?<View style={{gap:6}}>{[10,25,maxBuy].filter((n,i,a)=>n>1&&n<=maxBuy&&a.indexOf(n)===i).map(n=><GameButton key={n} compact tone="secondary" title={gl('Buy')+' '+n.toLocaleString(language)+' · '+(n*offer.cost).toLocaleString(language)+' '+name} disabled={busy||locked||sold} onPress={()=>onBuy(offer,n)}/>)}</View>:null}</>:null}
    </View></ScrollView></View>;
  }):null}
  </GameModalSurface>
  {!visible.length?<View style={[s.empty,{borderColor:C.line,backgroundColor:C.panel}]}><Text style={[s.title,{color:C.text}]}>{gl(affordableOnly?'No affordable offers':'No offers in this category')}</Text><Text style={[s.copy,{color:C.muted}]}>{gl(affordableOnly?'Earn more event currency or browse all offers to plan your next unlock.':'Try another category.')}</Text>{affordableOnly?<GameButton title={gl('Show all offers')} tone="secondary" onPress={()=>setAffordableOnly(false)}/>:null}</View>:null}
 </View>;
}
const s=StyleSheet.create({cardAction:{flex:1,justifyContent:'space-between'},titlePreview:{paddingHorizontal:6,paddingVertical:6,borderRadius:6,textAlign:'center'},purchaseStatus:{alignSelf:'center',minHeight:23,justifyContent:'center',paddingHorizontal:9,borderWidth:1,borderColor:'transparent',borderRadius:7,marginHorizontal:7,marginBottom:8},purchaseStatusText:{fontWeight:'900',fontSize:11,lineHeight:14,letterSpacing:.2,textAlign:'center'},offers:{gap:8},offersGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},offerHalf:{width:'48.5%'},rowCompact:{flexDirection:'column',alignItems:'center',gap:4,padding:9,minHeight:0},inspectCompact:{alignSelf:'center',width:'auto'},toolbar:{flexDirection:'row',alignItems:'stretch',flexWrap:'wrap',gap:6},categories:{flex:1,minWidth:180},affordable:{minHeight:44,paddingHorizontal:8,justifyContent:'center',borderWidth:1,borderRadius:8},balanceReview:{padding:10,borderRadius:8,gap:7},balanceNumbers:{flexDirection:'row',gap:10},amount:{fontSize:16,lineHeight:22,fontWeight:'600'},empty:{padding:16,gap:10,borderWidth:1,borderRadius:10},stack:{gap:8},offer:{borderWidth:1,borderRadius:10,overflow:'hidden'},row:{flexDirection:'row',alignItems:'center',gap:8,padding:9,minHeight:60},flex:{flex:1,minWidth:0,gap:3},art:{width:58,height:58,flexShrink:0,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center',overflow:'hidden'},title:{fontSize:15,lineHeight:20,fontWeight:'700'},copy:{fontSize:13,lineHeight:19},meta:{fontSize:12,lineHeight:17},price:{flexDirection:'row',alignItems:'center',gap:5,marginTop:3,flexWrap:'wrap'},currency:{width:18,height:18},inspect:{fontSize:12,lineHeight:17,width:44,textAlign:'center',fontWeight:'600'},availability:{fontSize:12,lineHeight:18,paddingHorizontal:8,paddingBottom:8,textAlign:'center'},compactInfo:{flex:0,width:'100%',alignItems:'center',gap:2},compactTitle:{fontSize:13,lineHeight:17,textAlign:'center'},compactCost:{fontWeight:'900',fontSize:15},modalBody:{gap:10,paddingTop:8,paddingBottom:20},detailShell:{flexShrink:1},detail:{borderWidth:1,borderRadius:12,padding:12,gap:12},preview:{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'},eyebrow:{fontSize:11,lineHeight:15,fontWeight:'700',letterSpacing:.15},pressed:{opacity:.76}});
