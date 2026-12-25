import {companionCombatAbilityName} from '../i18n/companion-combat-names-de';
import {useState,type ReactNode} from 'react';
import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGuildTokenShopUiText} from '../i18n/guild-token-shop-ui';
import {ActivityIndicator,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GuildTokenShopCard,GuildTokenShopSnapshot,GuildWeeklyRewardKind} from '../online/guild-token-shop';
import {useGameTheme} from '../theme/ThemeContext';
import {guildTokenIcon,guildTokenShopOfferArt} from '../theme/guild-token-shop-art';
import {GUILD_COMBAT_COMPANIONS} from '../content/guild-companions-v1';
import {groupShopOffers} from '../core/shop-sections';
import {ShopSectionHeading} from './ShopSectionHeading';
import {FilterChipV2,ProgressLineV2,SectionV2,StatStripV2,TabsV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';

type Section='Browse'|'Earn';
type Category='all'|'pet'|'companion'|'identity';
const CATEGORIES=[{id:'all',label:'All'},{id:'pet',label:'Pets'},{id:'companion',label:'Companions'},{id:'identity',label:'Identity'}] as const;
const SHOP_SECTIONS=['Pets','Companions','Emotes','Cosmetics'] as const;
function rewardSection(card:GuildTokenShopCard):typeof SHOP_SECTIONS[number]{return card.category==='pet'?'Pets':card.category==='companion'?'Companions':card.category==='emote_set'?'Emotes':'Cosmetics';}
const DETAILS:Record<string,{name:string;description:string}>={
 guild_pet_01:{name:'Stormwatch Fox',description:'A permanent guild pet. Equip it from your Pet collection.'},
 guild_pet_02:{name:'Oathwood Wyrmling',description:'A permanent guild pet. Equip it from your Pet collection.'},
 border_silver:{name:'Fellowship Silver',description:'A silver profile border. Equip it in profile customization.'},
 border_emerald:{name:'Verdant Covenant',description:'A verdant profile border. Equip it in profile customization.'},
 border_royal:{name:'Royal Concord',description:'A royal profile border. Equip it in profile customization.'},
 icon_guild:{name:'Guildmaster (Male)',description:'A permanent profile icon celebrating guild fellowship.'},
 icon_guild_female:{name:'Guildmaster (Female)',description:'A permanent profile icon celebrating guild fellowship.'},
 emotes_fellowship:{name:'Fellowship',description:'Five permanent emotes. Use them in the chat emote picker.'},
 emotes_adventure:{name:'Adventure',description:'Five permanent emotes. Use them in the chat emote picker.'},
 emotes_legends:{name:'Legends',description:'Five permanent emotes. Use them in the chat emote picker.'},
};
function details(card:GuildTokenShopCard){
 const ids:Record<string,string>={guild_companion_01:'GUILD_UNIT_001',guild_companion_02:'GUILD_UNIT_002',guild_companion_03:'GUILD_UNIT_003'};
 const companion=GUILD_COMBAT_COMPANIONS.find(row=>row.id===ids[card.id]);
 return companion?{name:companion.name,description:companion.description,kind:`Elite companion · ${companion.role.charAt(0).toUpperCase()+companion.role.slice(1)}`,ability:companion.activeAbility.name,companionId:companion.id}:{...(DETAILS[card.id]??{name:card.title,description:'Permanent account reward.'}),kind:{pet:'Pet',companion:'Companion',border:'Profile border',profile_icon:'Profile icon',emote_set:'5 emotes'}[card.category],ability:undefined,companionId:undefined};
}
/** Only matching fixed reward descriptions are localized. Companion-authored copy stays unchanged. */
const reviewedDescriptions=[
 'Permanent account reward.',
 'A permanent guild pet. Equip it from your Pet collection.',
 'A silver profile border. Equip it in profile customization.',
 'A verdant profile border. Equip it in profile customization.',
 'A royal profile border. Equip it in profile customization.',
 'A permanent profile icon celebrating guild fellowship.',
 'Five permanent emotes. Use them in the chat emote picker.',
] as const;

export interface GuildTokenShopViewProps{
 snapshot:GuildTokenShopSnapshot|null;loading:boolean;pending:string|null;error:string;notice:string;
 onRefresh:()=>Promise<unknown>;onBuy:(id:string)=>Promise<unknown>;
 onWeekly:(kind:GuildWeeklyRewardKind)=>Promise<unknown>;
 onEvent:(eventId:string,percent:number)=>Promise<unknown>;onRewardsChanged?:()=>void|Promise<unknown>;onOpenConstruction?:()=>void;
}
/** Presentation-only. The authenticated server settles every claim and purchase. */
export function GuildTokenShopView({snapshot,loading,pending,error,notice,onRefresh,onBuy,onWeekly,onEvent,onOpenConstruction}:GuildTokenShopViewProps){
 const language=useGameLanguage(),ui=useGuildTokenShopUiText(),C=useGameTheme(),social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests'),[section,setSection]=useState<Section>('Browse'),[category,setCategory]=useState<Category>('all');
 const translatedDescription=(source:string)=>{const match=reviewedDescriptions.find(text=>text===source);return match?ui(match):contentText(language,source);};
 const translatedKind=(kind:string|undefined)=>{
  if(!kind)return '';
  if(kind.startsWith('Elite companion · ')){
   const role=kind.slice('Elite companion · '.length);
   if(role==='Tank'||role==='Damage'||role==='Support')return ui('Elite companion · {role}',{role:ui(role)});
  }
  switch(kind){
   case 'Pet':return ui('Pet');
   case 'Companion':return ui('Companion');
   case 'Profile border':return ui('Profile border');
   case 'Profile icon':return ui('Profile icon');
   case '5 emotes':return ui('5 emotes');
   default:return kind;
  }
 };

 const [selected,setSelected]=useState<string|null>(null),[affordable,setAffordable]=useState(false),[hideOwned,setHideOwned]=useState(false);
 const refreshBusy=loading||pending!==null,busy=refreshBusy||!!error,spendBlocked=busy,capReached=!!snapshot&&snapshot.earnedThisWeek>=snapshot.weeklyCap;
 const eligible=(card:GuildTokenShopCard)=>card.released&&card.status==='eligible';
 const bonus=snapshot?.treasuryBonusBps??0;
 const boosted=(base:number)=>Math.ceil(base*(10000+bonus)/10000);
 const qualityLabel=(card:GuildTokenShopCard)=>ui(({standard:'Standard',rare:'Rare',epic:'Epic',prestige:'Prestige'} as const)[card.quality??'standard']);
 const categoryCards=snapshot?.cards.filter(card=>category==='all'||category==='identity'&&!['pet','companion'].includes(card.category)||card.category===category)??[];
 const visible=categoryCards.filter(card=>(!affordable||eligible(card))&&(!hideOwned||card.status!=='owned'));
 const groups=groupShopOffers(visible,rewardSection,SHOP_SECTIONS);
 const text={color:C.text},muted={color:C.muted};
 const earnedPct=snapshot?Math.min(100,snapshot.earnedThisWeek/Math.max(1,snapshot.weeklyCap)*100):0;
 const banner=(color:string,children:ReactNode)=><View style={[s.banner,{borderLeftColor:color,backgroundColor:C.panelRaised}]}>{children}</View>;
 return <View style={s.stack}>
  <View style={[s.wallet,{backgroundColor:C.panel}]}>
   <Image accessible={false} source={guildTokenIcon} style={s.token}/>
   <View style={s.flex}>
    <Text style={[s.walletAmount,{color:quest}]}>{snapshot?ui('{amount} Guild Tokens',{amount:snapshot.balance.toLocaleString()}):'—'}</Text>
    <Text style={[s.meta,muted]}>{snapshot?ui('{earned} / {cap} earned this week',{earned:snapshot.earnedThisWeek,cap:snapshot.weeklyCap})+(bonus?' · '+ui('Treasury +{percent}%',{percent:bonus/100}):''):ui('Permanent account rewards')}</Text>
    <View style={s.walletTrack}><ProgressLineV2 label={ui('{earned} / {cap} earned this week',{earned:snapshot?.earnedThisWeek??0,cap:snapshot?.weeklyCap??0})} current={earnedPct} max={100} domain="quests" complete={capReached}/></View>
   </View>
   {loading?<ActivityIndicator color={social}/>:<Pressable accessibilityRole="button" accessibilityLabel={ui("Refresh Guild Token Shop")} accessibilityState={{disabled:refreshBusy}} disabled={refreshBusy} onPress={()=>void onRefresh()} style={[s.refresh,{backgroundColor:C.panel2}]}><Text style={[s.refreshGlyph,{color:social}]}>↻</Text></Pressable>}
  </View>
  <View accessibilityLabel={ui("Guild Token Shop sections")}><TabsV2<Section> domain="social" options={(['Browse','Earn'] as const).map(id=>({id,label:ui(id)}))} active={section} onChange={value=>{setSection(value);setSelected(null)}}/></View>
  {!!notice&&banner(C.good,<Text accessibilityLiveRegion="polite" style={[s.copy,text]}>{notice}</Text>)}
  {!!error&&banner(C.bad,<><Text accessibilityRole="alert" style={[s.copy,text]}>{error}</Text><GameButton compact tone="secondary" title={ui("Retry refresh")} disabled={refreshBusy} onPress={onRefresh}/></>)}
  {!snapshot&&!loading&&!error?<Panel><Text style={[s.title,text]}>{ui('Join a guild to browse its rewards')}</Text><Text style={[s.copy,muted]}>{ui('Your Guild Tokens and purchased rewards stay with your account when you change guilds.')}</Text></Panel>:null}
  {section==='Browse'&&snapshot?<>
   <View accessibilityLabel={ui("Guild reward categories")} style={s.chips}>{CATEGORIES.map(item=><FilterChipV2 key={item.id} domain="quests" label={ui(item.label)} selected={category===item.id} onPress={()=>{setCategory(item.id);setSelected(null)}}/>)}</View>
   <View style={s.toolbar}><Text accessibilityLiveRegion="polite" style={[s.meta,muted]}>{ui('{count} rewards',{count:visible.length})}</Text><View style={s.toggles}>{([{label:'Can afford',value:affordable,toggle:()=>setAffordable(!affordable)},{label:'Hide owned',value:hideOwned,toggle:()=>setHideOwned(!hideOwned)}] as const).map(toggle=><Pressable key={toggle.label} accessibilityRole="checkbox" aria-checked={toggle.value} accessibilityState={{checked:toggle.value}} onPress={()=>{toggle.toggle();setSelected(null)}} style={[s.toggle,{borderColor:toggle.value?social:'transparent',backgroundColor:toggle.value?C.panelRaised:C.panel2}]}><View style={[s.check,{borderColor:toggle.value?social:C.lineStrong,backgroundColor:toggle.value?social:'transparent'}]}>{toggle.value?<Text style={[s.checkMark,{color:C.bg}]}>✓</Text>:null}</View><Text style={[s.toggleText,{color:toggle.value?social:C.muted}]}>{ui(toggle.label)}</Text></Pressable>)}</View></View>
   {groups.map(group=><View key={group.key} style={s.stack}><ShopSectionHeading title={ui(group.key)} count={group.items.length}/>{group.items.map(card=>{
    const source=details(card),reward={...source,name:contentText(language,source.name)},art=guildTokenShopOfferArt(card.id),expanded=selected===card.id,owned=card.status==='owned',shortfall=Math.max(0,card.price-snapshot.balance);
    const lock=owned?ui('Owned'):!card.released?ui('Coming soon'):card.status==='guild_level_locked'?ui('Guild Level {level} required',{level:card.requiredGuildLevel}):card.status==='guild_shop_quality_locked'?ui('Unlock {quality} offers through Guild Hall',{quality:qualityLabel(card)}):shortfall?ui('Need {amount} more Guild Tokens',{amount:shortfall.toLocaleString()}):null;
    const lockColor=owned?C.good:!card.released?C.muted:C.warning;
    return <View key={card.id} style={[s.offer,{backgroundColor:expanded?C.panelRaised:C.panel,borderColor:expanded?quest:'transparent'}]}>
     <Pressable accessibilityRole="button" accessibilityLabel={ui(expanded?'Close {name}':'Inspect {name}',{name:reward.name})} accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>setSelected(expanded?null:card.id)} style={({pressed})=>[s.rewardRow,pressed&&s.pressed]}>
      <ItemIdentityV2 name={reward.name} details={[translatedKind(reward.kind),qualityLabel(card),ui('Guild Lv {level}',{level:card.requiredGuildLevel})]}
       artwork={<View style={[s.art,{backgroundColor:C.panel2}]}>{art?<Image accessible={false} source={art} resizeMode="contain" style={s.rewardArt}/>:null}</View>}>
       <View style={s.price}><Image accessible={false} source={guildTokenIcon} style={s.coin}/><Text style={[s.priceText,{color:shortfall&&!owned?C.muted:quest}]}>{card.price.toLocaleString()}</Text>
        {!!lock&&<View style={s.status}><View style={[s.dot,{backgroundColor:lockColor}]}/><Text numberOfLines={1} style={[s.statusText,{color:lockColor}]}>{lock}{card.requiredGuildLevel>10&&!owned?' · '+ui('Future guild progression'):''}</Text></View>}
       </View>
      </ItemIdentityV2>
      <Text accessible={false} style={[s.chevron,muted]}>{expanded?'−':'›'}</Text>
     </Pressable>
     {expanded?<View style={[s.review,{borderTopColor:C.line}]}><Text style={[s.copy,text]}>{translatedDescription(reward.description)}</Text>{reward.ability?<Text style={[s.meta,{color:social}]}>{ui('Signature · {ability}',{ability:companionCombatAbilityName(language,reward.companionId??'',reward.ability)})}</Text>:null}<Text style={[s.meta,muted]}>{ui('Permanent account unlock · One purchase')}</Text>
      {!owned?<><StatStripV2 domain="quests" items={([{label:'Balance',amount:snapshot.balance},{label:'Cost',amount:card.price},{label:shortfall?'Missing':'After',amount:shortfall||snapshot.balance-card.price}] as const).map(item=>({label:ui(item.label),value:item.amount.toLocaleString()}))}/><GameButton title={pending===card.id?ui('Purchasing…'):lock??ui('Unlock for {amount} Guild Tokens',{amount:card.price.toLocaleString()})} disabled={spendBlocked||!eligible(card)} loading={pending===card.id} onPress={()=>onBuy(card.id)}/></>:<Text style={[s.copy,{color:C.good}]}>{ui('Unlocked for your account. No further purchase needed.')}</Text>}
     </View>:null}
    </View>;
   })}</View>)}
   {!visible.length?<Panel><Text style={[s.title,text]}>{ui('No matching rewards')}</Text><Text style={[s.copy,muted]}>{ui('Adjust the filters to plan your next unlock.')}</Text><GameButton title={ui("Reset filters")} tone="secondary" onPress={()=>{setAffordable(false);setHideOwned(false);setCategory('all')}}/></Panel>:null}
  </>:null}
  {section==='Earn'&&snapshot?<>
   <Text style={[s.meta,muted]}>{ui('Daily claims: Guild Home')}</Text>
   <SectionV2 domain="quests" title={ui('Earn together')} summary={ui('Daily and weekly rewards count toward your {cap}-token weekly earning cap.',{cap:snapshot.weeklyCap})}>{snapshot.weeklyRewards.map(reward=>{const tone=reward.claimed?C.good:reward.eligible?quest:C.muted;return <View key={reward.kind} style={[s.earningRow,{borderBottomColor:C.line}]}><View style={s.flex}><Text style={[s.title,text]}>{ui(reward.kind==='attendance'?'Four-day participation':reward.kind==='project'?'Guild Project contribution':reward.kind==='quest'?'Guild Quest completion':reward.kind==='project_bonus'?'Project completion bonus':'Guild Boss reward')}</Text><View style={s.status}><View style={[s.dot,{backgroundColor:tone}]}/><Text style={[s.meta,{color:tone}]}>{ui('+{amount} Guild Tokens · {status}',{amount:boosted(reward.tokens),status:ui(reward.claimed?'Claimed':reward.eligible?'Ready to claim':'In progress')})}</Text></View></View><GameButton compact tone={reward.eligible&&!reward.claimed&&!capReached?'primary':'secondary'} title={ui(reward.claimed?'Claimed':capReached?'Cap reached':'Claim')} loading={pending===`weekly:${reward.kind}`} disabled={busy||reward.claimed||!reward.eligible||capReached} onPress={()=>onWeekly(reward.kind)}/></View>;})}</SectionV2>
   {!!snapshot.eventBonuses.length&&<SectionV2 domain="social" title={ui('Event bonuses')} summary={ui('Earned community milestones award extra tokens outside the normal weekly cap.')}>{snapshot.eventBonuses.map(reward=><View key={`${reward.eventId}:${reward.milestonePercent}`} style={[s.earningRow,{borderBottomColor:C.line}]}><View style={s.flex}><Text style={[s.title,text]}>{contentText(language,reward.eventId.replace(/[_-]/g,' '))} · {reward.milestonePercent}%</Text><Text style={[s.meta,{color:quest}]}>{ui('{amount} Guild Tokens',{amount:'+'+reward.tokens})}</Text></View><GameButton compact tone="secondary" title={ui(reward.claimed?'Claimed':'Claim')} loading={pending===`event:${reward.eventId}:${reward.milestonePercent}`} disabled={busy||reward.claimed} onPress={()=>onEvent(reward.eventId,reward.milestonePercent)}/></View>)}</SectionV2>}
  </>:null}
 </View>;
}
const s=StyleSheet.create({stack:{gap:12},wallet:{flexDirection:'row',alignItems:'center',gap:12,padding:14,borderRadius:16},token:{width:36,height:36},flex:{flex:1,minWidth:0,gap:3},walletAmount:{fontSize:18,lineHeight:24,fontWeight:'800',fontVariant:['tabular-nums']},walletTrack:{marginTop:6},meta:{fontSize:12,lineHeight:17},refresh:{minHeight:44,minWidth:44,borderRadius:22,alignItems:'center',justifyContent:'center'},refreshGlyph:{fontSize:18,fontWeight:'800'},chips:{flexDirection:'row',flexWrap:'wrap',gap:8},toolbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8},toggles:{flexDirection:'row',flexWrap:'wrap',gap:8},toggle:{minHeight:44,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:12,borderRadius:22,borderWidth:1.5},check:{width:16,height:16,borderRadius:4,borderWidth:1.5,alignItems:'center',justifyContent:'center'},checkMark:{fontSize:11,lineHeight:13,fontWeight:'900'},toggleText:{fontSize:12,fontWeight:'700'},offer:{borderWidth:1.5,borderRadius:16,overflow:'hidden'},rewardRow:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:10,paddingHorizontal:12,minHeight:76},pressed:{opacity:.75},art:{width:52,height:52,borderRadius:12,alignItems:'center',justifyContent:'center'},rewardArt:{width:46,height:46},title:{fontSize:15,lineHeight:21,fontWeight:'700'},copy:{fontSize:13,lineHeight:19},price:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},coin:{width:16,height:16},priceText:{fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},status:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1,minWidth:0},dot:{width:7,height:7,borderRadius:4},statusText:{fontSize:12,fontWeight:'700',flexShrink:1},chevron:{fontSize:20,width:18,textAlign:'center'},review:{paddingHorizontal:14,paddingVertical:12,gap:12,borderTopWidth:StyleSheet.hairlineWidth},banner:{paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderRadius:12,gap:8},earningRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:60,paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth}});
