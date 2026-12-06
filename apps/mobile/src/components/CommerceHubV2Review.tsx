/** Private 2.0 commerce and wardrobe review. Only synthetic account data; no writes or purchases. */
import {useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {ScreenHeadingV2,SectionV2,TabsV2,StatStripV2,ProgressLineV2} from './GameUiV2';
import {createCharacter,newGame} from '../core/game';
import {LIVE_EVENT_CATALOG,type EventReward} from '../content/live-events';
import {eventLifecycle,eventShopOffers,eventOfferPurchaseCount,eventRewardOwned,eventCurrencyBalance,eventPrestigeBalance} from '../core/live-events';
import {eventRewardDurationLabel,eventShopPurchaseStatus} from '../core/event-shop-presentation';
import {equipmentShopTierUnlocked,equipmentShopTierLockReason} from '../core/equipment-shop-tier-unlock';
import {RewardArt,eventRewardRarity} from './EventRewardArt';
import {PROFILE_COSMETIC_STORE_COLLECTIONS,profileCosmeticCollectionOwnership} from '../content/profile-cosmetic-store';
import {profileWardrobe,wardrobeProgress,wardrobeEquipped,type WardrobeRow,type WardrobeKind,type WardrobeAssets} from '../core/profile-wardrobe';
import {wardrobeVisualTier} from './profile/wardrobe-visual-tiers';
import {BASE_PROFILE_BACKGROUNDS} from '../core/profile-cosmetics';
import {PROFILE_BACKGROUND_PREVIEWS,profileBackgroundPreviewById} from '../theme/profile-background-assets';
import {profileBorderSourceById} from '../theme/profile-border-assets';
import {PROFILE_ALL_EFFECTS} from '../core/profile-effects';
import {ProfileIcon} from './ProfileIcon';
import {petArtSource} from '../theme/pet-art';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
type Mode='shops'|'collections';
type ShopTab='event'|'sets'|'other';
type Category='all'|'emotes'|'titles'|'allies'|'appearance'|'supplies';
type Filter='all'|'owned'|'locked';
const fmt=(n:number)=>n.toLocaleString('en-US');
const rewardKinds:Record<EventReward['kind'],string>={pet:'Pet',companion:'Companion',emote:'Emote',title:'Title',candy:'Consumable',gold:'Gold',companion_essence:'Companion Essence',bondstones:'Bondstones',crafting_material:'Crafting resource',profile_icon:'Profile icon',background:'Scene',border:'Frame',guild_name_color:'Guild name color',guild_frame:'Guild frame',guild_banner:'Guild banner'};
function categoryFor(kind:EventReward['kind']):Exclude<Category,'all'>{
 if(kind==='emote')return 'emotes';if(kind==='title')return 'titles';
 if(kind==='pet'||kind==='companion')return 'allies';
 if(['candy','gold','companion_essence','bondstones','crafting_material'].includes(kind))return 'supplies';
 return 'appearance';
}
const assets:WardrobeAssets={scenes:[...BASE_PROFILE_BACKGROUNDS.map(r=>({id:r.id,name:r.name})),...PROFILE_BACKGROUND_PREVIEWS.map(r=>({id:r.id,name:r.name}))],frames:[...new Set([...profileBorderSourceById.keys(),...PROFILE_ALL_EFFECTS.map(r=>r.borderId)])],effects:PROFILE_ALL_EFFECTS.map(r=>({id:r.id,name:r.name}))};
function fixture(now:number,phase:'active'|'claiming'){
 const s=createCharacter(newGame(now),'IRONWARDEN','Commerce Review','female'),def=LIVE_EVENT_CATALOG.find(d=>d.visualKey==='frostfall');
 if(!def)return s;
 return {...s,character:{...s.character!,level:25},account:{...s.account,liveEvent:{eventId:def.id,enabled:true,startsAtMs:now-86400000,endsAtMs:phase==='claiming'?now-43200000:now+86400000,graceEndsAtMs:now+2*86400000},eventCurrencyBalanceById:{[def.id]:1200},eventPrestigeBalanceById:{[def.id]:30}}};
}
export function CommerceHubV2Review({mode,onClose,onOpenSource,eventPhase='active'}:{mode:Mode;eventPhase?:'active'|'claiming';onClose:()=>void;onOpenSource:(target:'events'|'guild'|'dungeons'|'collections'|'shops'|'companions')=>void}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'events');
 const [now]=useState(()=>Date.now()),[state]=useState(()=>fixture(now,eventPhase));
 const [shop,setShop]=useState<ShopTab>('event'),[category,setCategory]=useState<Category>('all'),[currency,setCurrency]=useState<'all'|'common'|'prestige'>('all'),[affordable,setAffordable]=useState(false),[selected,setSelected]=useState<string|null>(null),[query,setQuery]=useState('');
 const [kind,setKind]=useState<WardrobeKind>('icon'),[filter,setFilter]=useState<Filter>('owned');
 const event=eventLifecycle(state,now),offers=eventShopOffers(state,now);
 const wardrobe=useMemo(()=>profileWardrobe(state,assets,{nowMs:now}),[state,now]),progress=wardrobeProgress(wardrobe),equipped=wardrobeEquipped(state);
 const current=wardrobe.find(r=>r.kind===kind)??wardrobe[0];
 const needle=query.trim().toLowerCase();
 const reset=()=>{setSelected(null);setQuery('')};
 const note=(v:string)=><Text style={[typography.caption,{color:C.muted}]}>{v}</Text>;
 const body=(v:string)=><Text style={[typography.body,{color:C.text}]}>{v}</Text>;
 const nav=(label:string,target:Parameters<typeof onOpenSource>[0])=><Pressable accessibilityRole="button" onPress={()=>onOpenSource(target)} style={[s.row,{borderColor:C.line}]}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{label}</Text><Text accessible={false} style={{color:accent}}>›</Text></Pressable>;
 const search=<TextInput value={query} onChangeText={v=>{setQuery(v);setSelected(null)}} accessibilityLabel="Search catalogue" placeholder="Search catalogue…" placeholderTextColor={C.muted} style={[s.search,{color:C.text,borderColor:C.line,backgroundColor:C.panel}]}/>;
 const thumb=(r:WardrobeRow)=>{
  const source=r.kind==='scene'?profileBackgroundPreviewById.get(r.id)?.source:r.kind==='frame'?profileBorderSourceById.get(r.id):r.kind==='pet'?petArtSource(r.id):undefined;
  return <View style={[s.thumb,{borderColor:C.line,backgroundColor:C.panel2}]}>{r.kind==='icon'?<ProfileIcon id={r.id} classId={state.character?.classId??'IRONWARDEN'} size={42}/>:source?<Image accessible={false} source={source} resizeMode="contain" style={s.art}/>:<Text accessible={false} style={{color:C.muted}}>{r.clear?'—':r.kind==='title'?'✦':r.kind==='effect'?'✧':'◇'}</Text>}</View>;
 };
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}>
  <ScreenHeadingV2 title={mode==='shops'?'Shops':'Collections & wardrobe'} domain="events" onBack={onClose} backLabel="Back to Account"/>
  {note('Private review · example account · no purchases or equip writes')}
  {mode==='shops'?<>
   <TabsV2<ShopTab> domain="events" active={shop} onChange={v=>{setShop(v);reset()}} options={[{id:'event',label:'Event'},{id:'sets',label:'Cosmetic sets'},{id:'other',label:'Other shops'}]}/>
   {shop==='event'&&event?<>{event.phase==='claiming'?note('Reward claim window · earning activities ended'):null}<StatStripV2 domain="events" items={[{label:event.definition.currencyName,value:fmt(eventCurrencyBalance(state,event.definition.id))},{label:event.definition.prestigeCurrencyName,value:fmt(eventPrestigeBalance(state,event.definition.id))}]}/>
    <TabsV2<'all'|'common'|'prestige'> domain="events" active={currency} onChange={v=>{setCurrency(v);setSelected(null)}} options={[{id:'all',label:'All currencies'},{id:'common',label:'Event'},{id:'prestige',label:'Prestige'}]}/>
    <TabsV2<Category> domain="events" active={category} onChange={v=>{setCategory(v);setSelected(null)}} options={[{id:'all',label:'All'},{id:'emotes',label:'Emotes'},{id:'titles',label:'Titles'},{id:'allies',label:'Pets & allies'},{id:'appearance',label:'Appearance'},{id:'supplies',label:'Resources'}]}/>
    <View style={s.row}>{<View style={s.flex}>{search}</View>}<Pressable accessibilityRole="checkbox" accessibilityState={{checked:affordable}} onPress={()=>{setAffordable(v=>!v);setSelected(null)}} style={[s.toggle,{borderColor:C.line}]}><Text style={[typography.caption,{color:affordable?accent:C.text}]}>{affordable?'✓ Affordable':'Affordable'}</Text></Pressable></View>
    {(()=>{const rows=offers.map(o=>{
      const purchase=eventShopPurchaseStatus(o,eventOfferPurchaseCount(state,event.definition.id,o.id,now)),owned=eventRewardOwned(state,o.reward),balance=o.currency==='common'?eventCurrencyBalance(state,event.definition.id):eventPrestigeBalance(state,event.definition.id);
      const tierLocked=o.reward.kind==='crafting_material'&&(!o.reward.tier||!equipmentShopTierUnlocked(state,o.reward.tier)),levelLocked=(state.character?.level??0)<(o.minLevel??1),shortfall=Math.max(0,o.cost-balance);
      const status=owned?'Owned':purchase.complete?'Limit reached':tierLocked||levelLocked?'Locked':shortfall?'Need currency':'Affordable';
      return {o,purchase,owned,status,shortfall,tierLocked,levelLocked};
     }).filter(r=>(currency==='all'||r.o.currency===currency)&&(category==='all'||categoryFor(r.o.reward.kind)===category)&&(!affordable||r.status==='Affordable')&&(!needle||(r.o.reward.name+' '+rewardKinds[r.o.reward.kind]).toLowerCase().includes(needle)));
     return <SectionV2 title={event.definition.name+' shop'} domain="events" summary={rows.length+' offers'}>{rows.map(({o,purchase,status,shortfall,tierLocked,levelLocked})=><View key={o.id}><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===o.id}} accessibilityLabel={o.reward.name+', '+o.reward.rarity+' '+rewardKinds[o.reward.kind]+(eventRewardDurationLabel(o.reward,event.definition)?', '+eventRewardDurationLabel(o.reward,event.definition):'')+', '+o.cost+' '+(o.currency==='common'?event.definition.currencyName:event.definition.prestigeCurrencyName)+', '+status} onPress={()=>setSelected(v=>v===o.id?null:o.id)} style={[s.row,{borderColor:C.line}]}><RewardArt reward={o.reward} definition={event.definition} size={44}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{o.reward.name}</Text><Text style={[typography.caption,{color:eventRewardRarity[o.reward.rarity]}]}>{o.reward.rarity+' '+rewardKinds[o.reward.kind]+(eventRewardDurationLabel(o.reward,event.definition)?' · '+eventRewardDurationLabel(o.reward,event.definition):'')}</Text>{note(status)}</View><View style={s.price}><Text style={[typography.bodyStrong,{color:accent,fontVariant:['tabular-nums']}]}>{fmt(o.cost)}</Text>{note(o.currency==='common'?event.definition.currencyName:event.definition.prestigeCurrencyName)}</View><Text accessible={false} style={{color:C.muted}}>{selected===o.id?'−':'+'}</Text></Pressable>{selected===o.id?<View style={[s.details,{backgroundColor:C.panel2}]}>{body(purchase.remaining+' remaining'+(o.perUtcWeek?' this UTC week':''))}{tierLocked?note(equipmentShopTierLockReason(o.reward.tier??1)):levelLocked?note('Requires character level '+o.minLevel):shortfall?note('Missing '+fmt(shortfall)+' currency'):null}{note('Purchase requires live server validation. No checkout in this review.')}</View>:null}</View>)}{!rows.length?note('No offers match these filters.'):null}</SectionV2>;
    })()}
   </>:shop==='event'?note('No current event shop.'):shop==='sets'?<SectionV2 title="Standard cosmetic sets" domain="events">{search}{PROFILE_COSMETIC_STORE_COLLECTIONS.filter(c=>!needle||c.name.toLowerCase().includes(needle)).map(c=>{const owned=profileCosmeticCollectionOwnership(state,c);return <View key={c.id}><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===c.id}} onPress={()=>setSelected(v=>v===c.id?null:c.id)} style={[s.row,{borderColor:C.line}]}><ProfileIcon id={c.portraits[0].id} classId="IRONWARDEN" size={44}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{c.name}</Text>{note(owned.ownedPieces+'/4 owned · complete set')}</View><Text style={{color:C.muted}}>{selected===c.id?'−':'+'}</Text></Pressable>{selected===c.id?<View style={s.details}>{body(c.description)}{note(c.border.name+' · '+c.effect.name)}{c.portraits.map((p,i)=><Text key={p.id} style={[typography.caption,{color:C.muted}]}>{p.name+' · '+(owned.portraitsOwned[i]?'Owned':'Included')}</Text>)}{note('Checkout disabled in authored catalogue. No price registered.')}</View>:null}</View>})}</SectionV2>:<SectionV2 title="Other shop destinations" domain="events">{nav('Guild token shop','guild')}{nav('Dungeon Marks shop','dungeons')}{nav('Expedition progression & shop','companions')}{note('Membership and real-money prices are not included in this local review.')}</SectionV2>}
  </>:<>
   <StatStripV2 domain="events" items={[{label:'Collection',value:progress.owned+'/'+progress.total},{label:'Completion',value:progress.percent+'%'}]}/>
   <ProgressLineV2 label="Wardrobe completion" current={progress.owned} max={progress.total} domain="events"/>
   <SectionV2 title="Equipped appearance" domain="events"><View style={s.row}><ProfileIcon id={equipped.icon} classId={state.character?.classId??'IRONWARDEN'} size={52}/><View style={s.flex}>{body(equipped.title)}{note('Per-character appearance · account-owned collection')}</View></View></SectionV2>
   <TabsV2<WardrobeKind> domain="events" active={current.kind} onChange={v=>{setKind(v);reset()}} options={wardrobe.map(c=>({id:c.kind,label:c.label+' '+c.owned+'/'+c.total}))}/>
   <TabsV2<Filter> domain="events" active={filter} onChange={v=>{setFilter(v);setSelected(null)}} options={[{id:'owned',label:'Owned'},{id:'all',label:'All'},{id:'locked',label:'Locked'}]}/>
   {search}
   <SectionV2 title={current.label} domain="events">{(()=>{const rows=current.rows.filter(r=>(filter==='all'||(filter==='owned'?r.unlocked:!r.unlocked))&&(!needle||(r.name+' '+r.group).toLowerCase().includes(needle)));return <>{rows.map(r=><View key={r.kind+':'+r.id}><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===r.kind+':'+r.id}} onPress={()=>setSelected(v=>v===r.kind+':'+r.id?null:r.kind+':'+r.id)} style={[s.row,{borderColor:C.line}]}>{thumb(r)}<View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{r.name}</Text>{note(r.group+' · '+wardrobeVisualTier(r))}</View><Text style={[typography.caption,{color:r.equipped?C.good:C.muted}]}>{r.equipped?'Equipped':r.unlocked?'Owned':'Locked'}</Text><Text accessible={false} style={{color:C.muted}}>{selected===r.kind+':'+r.id?'−':'+'}</Text></Pressable>{selected===r.kind+':'+r.id?<View style={s.details}>{note(r.unlocked?'Owned · equipment changes require live integration':r.sourceDetail??r.sourceLabel??'Acquisition source unavailable')}{!r.unlocked&&r.destination==='Events'?nav('Open seasonal events','events'):!r.unlocked&&r.destination==='Guild'?nav('Open Guild','guild'):!r.unlocked&&r.destination==='Store'?nav('Open shops','shops'):null}</View>:null}</View>)}{!rows.length?note('No cosmetics match these filters.'):null}</>})()}</SectionV2>
   {nav('Browse shops','shops')}{note('Identity, badges, bio, showcase, audience privacy and verified full-set equipment retain their existing live screens.')}
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},row:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs,borderBottomWidth:1},flex:{flex:1,minWidth:0,gap:spacing.xs},price:{maxWidth:'30%',alignItems:'flex-end'},thumb:{width:44,height:44,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center',flexShrink:0},art:{width:40,height:40},details:{padding:spacing.sm,gap:spacing.xs},search:{minHeight:touchTargetMin,borderWidth:1,borderRadius:6,paddingHorizontal:spacing.sm,fontSize:14},toggle:{minHeight:touchTargetMin,justifyContent:'center',paddingHorizontal:spacing.xs,borderWidth:1,borderRadius:6}});
