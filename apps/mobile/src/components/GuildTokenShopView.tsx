import {useState} from 'react';
import {useGuildTokenShopUiText} from '../i18n/guild-token-shop-ui';
import {ActivityIndicator,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GuildTokenShopCard,GuildTokenShopSnapshot,GuildWeeklyRewardKind} from '../online/guild-token-shop';
import {useGameTheme} from '../theme/ThemeContext';
import {guildTokenIcon,guildTokenShopOfferArt} from '../theme/guild-token-shop-art';
import {GUILD_COMBAT_COMPANIONS} from '../content/guild-companions-v1';
import {groupShopOffers} from '../core/shop-sections';
import {ShopSectionHeading} from './ShopSectionHeading';
import {BoardTabs} from './BoardTabs';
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
 icon_guild:{name:'Stormwatch Crest',description:'A permanent profile icon celebrating guild fellowship.'},
 emotes_fellowship:{name:'Fellowship',description:'Five permanent emotes. Use them in the chat emote picker.'},
 emotes_adventure:{name:'Adventure',description:'Five permanent emotes. Use them in the chat emote picker.'},
 emotes_legends:{name:'Legends',description:'Five permanent emotes. Use them in the chat emote picker.'},
};
function details(card:GuildTokenShopCard){
 const ids:Record<string,string>={guild_companion_01:'GUILD_UNIT_001',guild_companion_02:'GUILD_UNIT_002',guild_companion_03:'GUILD_UNIT_003'};
 const companion=GUILD_COMBAT_COMPANIONS.find(row=>row.id===ids[card.id]);
 return companion?{name:companion.name,description:companion.description,kind:`Elite companion · ${companion.role.charAt(0).toUpperCase()+companion.role.slice(1)}`,ability:companion.activeAbility.name}:{...(DETAILS[card.id]??{name:card.title,description:'Permanent account reward.'}),kind:{pet:'Pet',companion:'Companion',border:'Profile border',profile_icon:'Profile icon',emote_set:'5 emotes'}[card.category],ability:undefined};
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
 const ui=useGuildTokenShopUiText(),C=useGameTheme(),social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests'),[section,setSection]=useState<Section>('Browse'),[category,setCategory]=useState<Category>('all');
 const translatedDescription=(source:string)=>{const match=reviewedDescriptions.find(text=>text===source);return match?ui(match):source;};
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
 return <View style={s.stack}>
  <View style={[s.wallet,{backgroundColor:C.panel,borderColor:'transparent'}]}>
   <Image accessible={false} source={guildTokenIcon} style={s.token}/>
   <View style={s.flex}><Text style={[s.walletAmount,text]}>{snapshot?ui('{amount} Guild Tokens',{amount:snapshot.balance.toLocaleString()}):'—'}</Text><Text style={[s.meta,muted]}>{snapshot?ui('{earned} / {cap} earned this week',{earned:snapshot.earnedThisWeek,cap:snapshot.weeklyCap})+(bonus?' · '+ui('Treasury +{percent}%',{percent:bonus/100}):''):ui('Permanent account rewards')}</Text><View style={[s.track,{backgroundColor:C.panel2}]}><View style={{height:4,width:`${snapshot?Math.min(100,snapshot.earnedThisWeek/Math.max(1,snapshot.weeklyCap)*100):0}%`,backgroundColor:C.good}}/></View></View>
   {loading?<ActivityIndicator color={C.accent}/>:<Pressable accessibilityRole="button" accessibilityLabel={ui("Refresh Guild Token Shop")} accessibilityState={{disabled:refreshBusy}} disabled={refreshBusy} onPress={()=>void onRefresh()} style={s.refresh}><Text style={[s.copy,{color:C.accent}]}>↻</Text></Pressable>}
  </View>
  <BoardTabs variant="underline" accent={social} label={ui("Guild Token Shop sections")} items={(['Browse','Earn'] as const).map(id=>({id,label:ui(id)}))} value={section} onChange={value=>{setSection(value);setSelected(null)}}/>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={[s.feedback,{color:C.good,backgroundColor:C.goodSurface}]}>{notice}</Text>}
  {!!error&&<View style={[s.feedback,{backgroundColor:C.badSurface}]}><Text accessibilityRole="alert" style={[s.copy,{color:C.bad}]}>{error}</Text><GameButton compact tone="secondary" title={ui("Retry refresh")} disabled={refreshBusy} onPress={onRefresh}/></View>}
  {!snapshot&&!loading&&!error?<Panel><Text style={[s.title,text]}>{ui('Join a guild to browse its rewards')}</Text><Text style={[s.copy,muted]}>{ui('Your Guild Tokens and purchased rewards stay with your account when you change guilds.')}</Text></Panel>:null}
  {section==='Browse'&&snapshot?<>
   <BoardTabs variant="underline" accent={quest} label={ui("Guild reward categories")} items={CATEGORIES.map(item=>({...item,label:ui(item.label)}))} value={category} onChange={value=>{setCategory(value);setSelected(null)}}/>
   <View style={s.toolbar}><Text accessibilityLiveRegion="polite" style={[s.meta,muted]}>{ui('{count} rewards',{count:visible.length})}</Text><View style={s.toggles}>{([{label:'Can afford',value:affordable,toggle:()=>setAffordable(!affordable)},{label:'Hide owned',value:hideOwned,toggle:()=>setHideOwned(!hideOwned)}] as const).map(toggle=><Pressable key={toggle.label} accessibilityRole="checkbox" aria-checked={toggle.value} accessibilityState={{checked:toggle.value}} onPress={()=>{toggle.toggle();setSelected(null)}} style={[s.toggle,{borderColor:toggle.value?C.selectionLine:C.line,backgroundColor:toggle.value?C.selection:C.panel}]}><Text style={[s.meta,toggle.value?text:muted]}>{toggle.value?'✓ ':''}{ui(toggle.label)}</Text></Pressable>)}</View></View>
   {groups.map(group=><View key={group.key} style={s.stack}><ShopSectionHeading title={ui(group.key)} count={group.items.length}/>{group.items.map(card=>{
    const reward=details(card),art=guildTokenShopOfferArt(card.id),expanded=selected===card.id,owned=card.status==='owned',shortfall=Math.max(0,card.price-snapshot.balance);
    const lock=owned?ui('Owned'):!card.released?ui('Coming soon'):card.status==='guild_level_locked'?ui('Guild Level {level} required',{level:card.requiredGuildLevel}):card.status==='guild_shop_quality_locked'?ui('Unlock {quality} offers through Guild Hall',{quality:qualityLabel(card)}):shortfall?ui('Need {amount} more Guild Tokens',{amount:shortfall.toLocaleString()}):null;
    return <View key={card.id} style={[s.offer,{backgroundColor:expanded?C.panelRaised:C.panel,borderColor:expanded?quest:'transparent'}]}>
     <Pressable accessibilityRole="button" accessibilityLabel={ui(expanded?'Close {name}':'Inspect {name}',{name:reward.name})} accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>setSelected(expanded?null:card.id)} style={s.rewardRow}>
      <View style={[s.art,{backgroundColor:C.panel2,borderColor:'transparent'}]}>{art?<Image accessible={false} source={art} resizeMode="contain" style={s.rewardArt}/>:null}</View><View style={s.flex}><Text style={[s.title,text]}>{reward.name}</Text><Text style={[s.meta,muted]}>{translatedKind(reward.kind)} · {qualityLabel(card)} · {ui('Guild Lv {level}',{level:card.requiredGuildLevel})}</Text><View style={s.price}><Image accessible={false} source={guildTokenIcon} style={s.coin}/><Text style={[s.copy,text]}>{ui('{amount} Guild Tokens',{amount:card.price.toLocaleString()})}</Text></View></View><Text accessible={false} style={[s.chevron,muted]}>{expanded?'−':'›'}</Text>
     </Pressable>
     {!!lock&&<Text style={[s.availability,{color:owned?C.good:C.warning}]}>{owned?'✓ ':''}{lock}{card.requiredGuildLevel>10&&!owned?' · '+ui('Future guild progression'):''}</Text>}
     {expanded?<View style={[s.review,{borderTopColor:C.line}]}><Text style={[s.copy,text]}>{translatedDescription(reward.description)}</Text>{reward.ability?<Text style={[s.meta,{color:C.info}]}>{ui('Signature · {ability}',{ability:reward.ability})}</Text>:null}<Text style={[s.meta,muted]}>{ui('Permanent account unlock · One purchase')}</Text>
      {!owned?<><View style={[s.numbers,{backgroundColor:C.panel2}]}>{([{label:'Balance',amount:snapshot.balance},{label:'Cost',amount:card.price},{label:shortfall?'Missing':'After',amount:shortfall||snapshot.balance-card.price}] as const).map((item,index)=><View key={item.label} style={s.flex}><Text style={[s.meta,muted]}>{ui(item.label)}</Text><Text style={[s.amount,{color:index===2?(shortfall?C.warning:C.good):C.text}]}>{item.amount.toLocaleString()}</Text></View>)}</View><GameButton title={pending===card.id?ui('Purchasing…'):lock??ui('Unlock for {amount} Guild Tokens',{amount:card.price.toLocaleString()})} disabled={spendBlocked||!eligible(card)} loading={pending===card.id} onPress={()=>onBuy(card.id)}/></>:<Text style={[s.copy,{color:C.good}]}>{ui('Unlocked for your account. No further purchase needed.')}</Text>}
     </View>:null}
    </View>;
   })}</View>)}
   {!visible.length?<Panel><Text style={[s.title,text]}>{ui('No matching rewards')}</Text><Text style={[s.copy,muted]}>{ui('Adjust the filters to plan your next unlock.')}</Text><GameButton title={ui("Reset filters")} tone="secondary" onPress={()=>{setAffordable(false);setHideOwned(false);setCategory('all')}}/></Panel>:null}
  </>:null}
  {section==='Earn'&&snapshot?<>
   <Text style={[s.meta,muted]}>{ui('Daily claims: Guild Home')}</Text>
   <Panel><Text style={[s.title,text]}>{ui('Earn together')}</Text><Text style={[s.copy,muted]}>{ui('Daily and weekly rewards count toward your {cap}-token weekly earning cap.',{cap:snapshot.weeklyCap})}</Text>{snapshot.weeklyRewards.map(reward=><View key={reward.kind} style={[s.earningRow,{borderTopColor:C.line}]}><View style={s.flex}><Text style={[s.title,text]}>{ui(reward.kind==='attendance'?'Four-day participation':reward.kind==='project'?'Guild Project contribution':reward.kind==='quest'?'Guild Quest completion':reward.kind==='project_bonus'?'Project completion bonus':'Guild Boss reward')}</Text><Text style={[s.meta,muted]}>{ui('+{amount} Guild Tokens · {status}',{amount:boosted(reward.tokens),status:ui(reward.claimed?'Claimed':reward.eligible?'Ready to claim':'In progress')})}</Text></View><GameButton compact tone="secondary" title={ui(reward.claimed?'Claimed':capReached?'Cap reached':'Claim')} loading={pending===`weekly:${reward.kind}`} disabled={busy||reward.claimed||!reward.eligible||capReached} onPress={()=>onWeekly(reward.kind)}/></View>)}</Panel>
   {!!snapshot.eventBonuses.length&&<Panel><Text style={[s.title,text]}>{ui('Event bonuses')}</Text><Text style={[s.copy,muted]}>{ui('Earned community milestones award extra tokens outside the normal weekly cap.')}</Text>{snapshot.eventBonuses.map(reward=><View key={`${reward.eventId}:${reward.milestonePercent}`} style={[s.earningRow,{borderTopColor:C.line}]}><View style={s.flex}><Text style={[s.title,text]}>{reward.eventId.replace(/[_-]/g,' ')} · {reward.milestonePercent}%</Text><Text style={[s.meta,muted]}>{ui('{amount} Guild Tokens',{amount:'+'+reward.tokens})}</Text></View><GameButton compact tone="secondary" title={ui(reward.claimed?'Claimed':'Claim')} loading={pending===`event:${reward.eventId}:${reward.milestonePercent}`} disabled={busy||reward.claimed} onPress={()=>onEvent(reward.eventId,reward.milestonePercent)}/></View>)}</Panel>}
  </>:null}
 </View>;
}
const s=StyleSheet.create({stack:{gap:10},wallet:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:14,borderWidth:1},token:{width:32,height:32},flex:{flex:1,minWidth:0,gap:3},walletAmount:{fontSize:16,lineHeight:22,fontWeight:'700'},meta:{fontSize:12,lineHeight:17},track:{height:4,overflow:'hidden',borderRadius:3,marginTop:5},refresh:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'},toolbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},toggles:{flexDirection:'row',flexWrap:'wrap',gap:6},toggle:{minHeight:44,paddingHorizontal:9,borderRadius:8,borderWidth:1,justifyContent:'center'},offer:{borderWidth:1.5,borderRadius:14,overflow:'hidden'},rewardRow:{flexDirection:'row',alignItems:'center',gap:8,padding:9,minHeight:72},art:{width:48,height:48,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},rewardArt:{width:44,height:44},title:{fontSize:15,lineHeight:21,fontWeight:'700'},copy:{fontSize:13,lineHeight:19},price:{flexDirection:'row',alignItems:'center',gap:4},coin:{width:17,height:17},chevron:{fontSize:20,width:18,textAlign:'center'},availability:{fontSize:12,lineHeight:18,paddingHorizontal:12,paddingBottom:10},review:{padding:12,gap:12,borderTopWidth:1},preview:{flexDirection:'row',alignItems:'center',gap:10},previewArt:{width:72,height:72},numbers:{flexDirection:'row',gap:8,padding:10,borderRadius:8},amount:{fontSize:17,lineHeight:24,fontWeight:'600'},feedback:{padding:10,borderRadius:8,gap:8,fontSize:13,lineHeight:19},earningRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:12,borderTopWidth:1}});
