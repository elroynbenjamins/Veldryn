import {unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {localizedItemName} from '../i18n/starter-item-names';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Image,ImageBackground,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSocialText,socialLabel} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {readableAccent,spacing} from '../theme/theme';
import {classIconArtwork} from '../theme/character-assets';
import {companionArtSource} from '../theme/companion-art';
import {guildRaidBossArtwork} from '../theme/guild-raid-art';
import {GameButton} from './GameButton';
import {GuildRaidTheater} from './GuildRaidTheater';
import {UiIcon} from './UiIcon';
import {guildPveActivitySummary,guildPveHardening,guildPvePresentation,guildPveView,type GuildPveEncounter} from '../core/guild-pve-encounters';
import {formatGameNumber} from '../core/number-format';
import {combatCompanionDef} from '../content/combat-companions';
import type {EventReward} from '../content/live-events';
import type {GameState} from '../core/types';
import {itemDef} from '../content/items';

const forestStage=require('../../assets/card-backgrounds/forest_sanctum_wide_v2.webp');
const ruinsStage=require('../../assets/card-backgrounds/veilbreak_wide_v2.webp');
const caravanStage=require('../../assets/card-backgrounds/guild_plaza_wide_v2.webp');
const frostfallStage=require('../../assets/card-backgrounds/frostfall_wide_v2.webp');

function RaidCountdown({resolvesAt}:{resolvesAt?:string|null}){
 const st=useSocialText();const [now,setNow]=useState(Date.now());
 useEffect(()=>{const tick=()=>{if(AppState.currentState==='active')setNow(Date.now())};tick();const timer=setInterval(tick,1000);const sub=AppState.addEventListener('change',tick);return()=>{clearInterval(timer);sub.remove()}},[resolvesAt]);
 const deadline=resolvesAt?Date.parse(resolvesAt):NaN;
 const remaining=Number.isFinite(deadline)?Math.max(0,Math.ceil((deadline-now)/1000)):0;
 return <>{remaining>0?st('Raid in progress · {time}',{time:`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`}):st('Resolving attempt…')}</>;
}
function ContributionScores({row,accent,n}:{row:GuildPveEncounter;accent:string;n:(value:number)=>string}){
 const st=useSocialText(),C=useGameTheme(),[open,setOpen]=useState(false);
 const scores=row.contributorScores;
 if(!scores?.length)return null;
 const unit=st(row.kind==='weekly'?'Contribution':'Damage'),top=scores.slice(0,3),rest=scores.slice(3);
 const medal=['#E7C35A','#C9D1D9','#C98A55'];
 const maxDamage=Math.max(1,...scores.map(entry=>entry.damage));
 const line=(entry:{name:string;damage:number;mine:boolean},rank:number)=><View key={rank+':'+entry.name} accessible accessibilityLabel={`${rank}. ${entry.name}${entry.mine?` (${st('You')})`:''} · ${n(entry.damage)} ${unit}`} style={[s.scoreRow,{borderColor:C.line},entry.mine&&{backgroundColor:C.panel2}]}>
  <Text style={[s.scoreRank,{color:rank<=3?readableAccent(C,medal[rank-1]):C.muted}]}>{rank}</Text>
  <Text numberOfLines={1} style={[s.partyName,s.flex,{color:entry.mine?accent:C.text}]}>{entry.name}{entry.mine?` · ${st('You')}`:''}</Text>
  <View accessible={false} style={[s.scoreBar,{backgroundColor:C.line}]}><View style={[s.scoreBarFill,{width:`${Math.round(Math.max(0,entry.damage)/maxDamage*100)}%`,backgroundColor:rank<=3?readableAccent(C,medal[rank-1]):C.muted}]}/></View>
  <Text style={[s.scoreValue,{color:C.text}]}>{n(entry.damage)}</Text>
 </View>;
 return <View style={s.scores}>
  <View style={[s.row,s.sectionHead]}><Text accessibilityRole="header" style={[s.sectionTitle,{color:accent}]}>{st('Contribution scores')}</Text><Text style={[s.meta,{color:C.muted}]}>{unit}</Text></View>
  {top.map((entry,index)=>line(entry,index+1))}
  {rest.length?<>
   {open?rest.map((entry,index)=>line(entry,index+4)):null}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(value=>!value)} style={[s.disclosure,{borderColor:C.line}]}>
    <Text style={[s.linkText,{color:C.info}]}>{open?st('Show top 3 only'):st('Show all {count} contributors',{count:scores.length})}</Text>
    <Text style={{color:C.muted,fontSize:18}}>{open?'▴':'▾'}</Text>
   </Pressable>
  </>:null}
 </View>;
}
export function GuildPveEncounterCard({row,state,guildRewards=[],numberMode='abbreviated',busy=false,onClaim,onAttempt,onCombat,onRefresh}:{row:GuildPveEncounter;state?:GameState;guildRewards?:EventReward[];numberMode?:'abbreviated'|'exact';busy?:boolean;onClaim:(percent:number)=>unknown;onAttempt?:()=>unknown;onCombat?:()=>unknown;onRefresh?:()=>unknown}){
 const st=useSocialText(),language=useGameLanguage(),C=useGameTheme(),{width,fontScale}=useWindowDimensions();
 const [now,setNow]=useState(Date.now()),[summaryOpen,setSummaryOpen]=useState(false),[detailsOpen,setDetailsOpen]=useState(false),[showAllMilestones,setShowAllMilestones]=useState(false);
 const watchAfterStart=useRef(false),previousPending=useRef(false);
 // Keep the board clock coarse; only RaidCountdown paints every second.
 useEffect(()=>{const tick=()=>{if(AppState.currentState==='active')setNow(Date.now())};tick();const timer=setInterval(tick,30000);const sub=AppState.addEventListener('change',tick);return()=>{clearInterval(timer);sub.remove()}},[row.pendingAttempts,row.nextAttemptResolvesAt,row.damage,row.endsAt]);
 const view=guildPveView(row,now),presentation=guildPvePresentation(row),accent=row.kind==='event'?C.special:C.accent;
 const hardened=guildPveHardening(row);
 const stage=presentation.visualKey==='treant'||presentation.visualKey==='forest_troll'||presentation.visualKey==='guild_granite_moss_troll'?forestStage:presentation.visualKey==='merchant_guild'?caravanStage:presentation.visualKey==='frostfall'?frostfallStage:ruinsStage;
 const compact=width<360||fontScale>=1.3,n=(value:number)=>formatGameNumber(value,numberMode,language);
 const endDate=new Date(view.open?row.endsAt:row.claimEndsAt).toLocaleDateString(language,{day:'numeric',month:'short'});
 const companionId=state?.character?.equippedCombatCompanionId,companion=companionId?combatCompanionDef(companionId):undefined,companionArt=companionId?companionArtSource(companionId):undefined;
 const pending=view.pendingAttempts>0,locked=view.guildLevel<view.requiredGuildLevel;
 const characterLocked=row.kind==='event'&&(state?.character?.level??view.characterLevel)<10;
 useEffect(()=>{
  if(pending&&!previousPending.current&&watchAfterStart.current){watchAfterStart.current=false;setSummaryOpen(true);}
  previousPending.current=pending;
 },[pending]);
 const beginAttempt=()=>{watchAfterStart.current=true;return onAttempt?.();};
 const openTheater=()=>{watchAfterStart.current=false;setSummaryOpen(true);};
 const actionLabel=busy?st('Please wait…'):pending?st('Watch'):locked?st('Requires Guild Level {level}',{level:view.requiredGuildLevel}):characterLocked?st('Requires level {level}',{level:10}):!row.eligible?st('Next encounter'):!view.open?st(view.status):view.damageCapReached?st('Contribution limit reached'):view.attemptsRemaining===0&&view.attemptCap>0?st('No attempts remaining'):st('Begin 3-minute attempt');
 // Stage stripes: 20 for boss health, one per attempt for today's allowance.
 const hpLeft=Math.max(0,100-view.percent),hpStripes=Math.round(hpLeft/5),attemptStripes=view.attemptCap>0?Array.from({length:Math.min(10,view.attemptCap)},(_,index)=>index<view.attemptsRemaining):[];
 return <View style={s.encounter}>
  <ImageBackground source={stage} fadeDuration={0} resizeMode="cover" style={[s.hero,compact&&s.heroCompact]} imageStyle={s.backdrop}>
   <View style={s.heroShade}/>
   <View style={s.heroTop}><Text style={s.heroKind}>{st(row.kind==='event'?'Event boss':'Weekly boss')}</Text><View style={s.heroPills}>{hardened?<View style={[s.duration,s.hardenedPill]}><Text style={s.durationText}>{st('Hardened +{percent}% HP',{percent:hardened.percent})}</Text></View>:null}<View style={s.duration}><Text style={s.durationText}>{st('3-minute attempt')}</Text></View></View></View>
   <Image accessible={false} source={guildRaidBossArtwork[presentation.visualKey]} fadeDuration={0} resizeMode="contain" style={[s.bossArt,compact&&s.bossArtCompact]}/>
   <View style={s.heroCopy}>
    <Text style={s.bossTitle}>{contentText(language,presentation.bossTitle)}</Text>
    <Text accessibilityRole="header" style={s.bossName}>{contentText(language,presentation.bossName)}</Text>
    <View accessibilityRole="progressbar" accessibilityLabel={st('Boss health')} accessibilityValue={{min:0,max:100,now:Math.round(hpLeft),text:`${n(view.remaining)} / ${n(row.maxHp)} ${unitLabel(language,'HP')}`}} style={s.hpStripes}>{Array.from({length:20},(_,index)=><View key={index} accessible={false} style={[s.hpStripe,{backgroundColor:index<hpStripes?accent:'rgba(255,255,255,.14)'}]}/>)}</View>
    <View style={[s.row,compact&&s.stack]}><Text style={s.heroMeta}><Text style={s.heroMetaStrong}>{st('{percent}% HP left',{percent:Math.round(hpLeft)})}</Text> · {n(view.remaining)} / {n(row.maxHp)} {unitLabel(language,'HP')}</Text><Text style={s.heroMeta}>{st('{count} contributors',{count:n(row.contributors)})}</Text></View>
   </View>
  </ImageBackground>
  <View style={s.body}>
   <View style={[s.actionBar,{backgroundColor:C.panelRaised},compact&&s.stack]}>
    <View style={s.flex}>
     <Text style={[s.meta,{color:C.muted}]}>{st('Attempts remaining')}</Text>
     <Text style={[s.value,{color:C.text}]}>{view.attemptsRemaining} <Text style={[s.unit,{color:C.muted}]}>/ {view.attemptCap}</Text></Text>
     {attemptStripes.length?<View accessible={false} style={s.attemptStripes}>{attemptStripes.map((left,index)=><View key={index} style={[s.attemptStripe,{backgroundColor:left?accent:C.panel2}]}/>)}</View>:null}
    </View>
    {pending?<View style={[s.pending,compact&&s.pendingStack]}><ActivityIndicator size="small" color={accent}/><Text style={[s.detail,s.flex,{color:C.text}]}><RaidCountdown resolvesAt={row.nextAttemptResolvesAt}/></Text><GameButton compact tone="secondary" title={st('Watch')} onPress={openTheater}/></View>
     :<View style={[s.fight,compact&&s.fightStack]}><GameButton title={actionLabel} loading={busy} disabled={busy||characterLocked||!view.canContribute||!onAttempt} onPress={beginAttempt}/></View>}
   </View>
   <View style={s.row}><Text style={[s.status,{color:accent}]}>{st(view.status)}</Text><Text style={[s.meta,{color:C.muted}]}>{st(view.open?'Ends {date}':'Claim by {date}',{date:endDate})}</Text></View>
   <View style={[s.personal,{borderColor:C.line}]}><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{st('Your contribution')}</Text><Text style={[s.contribution,{color:C.text}]}>{n(row.personalDamage)}{view.eventDamageCap!==undefined?` / ${n(view.eventDamageCap)}`:''} <Text style={s.unit}>{st(row.kind==='weekly'?'Contribution':'Damage')}</Text></Text></View><Text style={[s.meta,{color:C.muted}]}>{st(row.kind==='weekly'?'Guild progress: {percent}%':'Guild damage: {percent}%',{percent:Math.round(view.percent)})}</Text></View>
   {hardened?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:accent}]}><Text style={[s.partyName,{color:accent}]}>{st('Hardened threat')} · {st('Hardened +{percent}%',{percent:hardened.percent})}</Text><Text style={[s.detail,{color:C.muted}]}>{st('Your guild has been clearing this boss with attempts to spare, so this week it has {percent}% more health. Needing every attempt brings it back down.',{percent:hardened.percent})}</Text></View>:null}
   {presentation.focusRole?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:accent}]}><Text style={[s.partyName,{color:accent}]}>{st('{role} focus',{role:st(presentation.focusRole)})} · {st('65% general / 35% focus')}</Text><Text style={[s.detail,{color:C.muted}]}>{socialLabel(language,presentation.focusDescription??'')}</Text></View>:null}
   {!pending&&row.lastAttemptDamage!=null?<Pressable accessibilityRole="button" accessibilityLabel={st('View attempt summary')} onPress={openTheater} style={({pressed})=>[s.lastAttempt,{borderColor:C.line},pressed&&s.pressed]}><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{st('Last attempt')}</Text><Text style={[s.partyName,{color:C.text}]}>{n(row.lastAttemptDamage)} {st(row.kind==='weekly'?'Contribution':'Damage')}</Text></View><Text style={[s.meta,{color:accent,fontWeight:'700'}]}>{st('Summary')} ›</Text></Pressable>:null}
   <ContributionScores row={row} accent={accent} n={n}/>
   <View style={[s.row,s.sectionHead]}>
    <Text accessibilityRole="header" style={[s.sectionTitle,{color:accent}]}>{st('Milestone rewards')}</Text>
    <Text accessibilityLiveRegion="polite" style={[s.meta,{color:view.milestones.some(m=>m.ready)?C.good:C.muted}]}>{st(view.milestones.some(m=>m.ready)?'Reward unlocked':view.milestones.every(m=>m.claimed)?'Claimed':'Guild progress needed')}</Text>
   </View>
   <View style={s.milestoneStrip}>{view.milestones.map(m=>{const tone=m.claimed?C.muted:m.ready?C.good:view.percent>=m.percent?accent:C.lineStrong;return <View key={m.percent} accessible accessibilityLabel={`${m.percent}% · ${st(m.claimed?'Claimed':m.ready?'Reward unlocked':view.percent>=m.percent?'Contribution needed':'Guild progress needed')}`} style={s.milestoneStep}><View style={[s.milestoneBar,{backgroundColor:tone}]}/><Text style={[s.partyName,{color:m.claimed?C.muted:m.ready?C.good:C.text}]}>{m.claimed?'✓ ':''}{m.percent}%</Text></View>})}</View>
   {view.milestones.filter(m=>m.ready||showAllMilestones).map(m=><View key={m.percent} style={[s.reward,compact&&s.stack,{borderColor:C.line}]}><View style={[s.medal,{backgroundColor:C.panel2}]}><Text style={[s.partyName,{color:m.claimed?C.muted:accent}]}>{m.claimed?'✓':`${m.percent}%`}</Text></View><View style={s.flex}><Text style={[s.partyName,{color:C.text}]} >{st('Guild Bank')} · {n(m.bank.gold)} {st('Gold')} · {n(m.bank.xp)} {st('Guild XP')}</Text><Text style={[s.meta,{color:C.info}]}>{Object.entries(m.bank.materials).map(([id,quantity])=>`${quantity} ${localizedItemName(language,id)}`).join(' · ')}</Text>{m.gold>0?<Text style={[s.meta,{color:C.special}]}>{st('Personal')} · {n(m.gold)} {st('Gold')}{m.guildTokens>0?` · ${n(m.guildTokens)} ${st('Guild Tokens')}`:row.kind==='event'?` · ${n(m.eventCurrency)} ${st('Event currency')}${m.candy>0?` · ${m.candy} ${st(m.candyKind)} ${st('Candy')}`:''}`:''}</Text>:null}<Text style={[s.meta,{color:C.muted}]}>{m.claimed?st('Claimed'):!m.unlocked?st('Guild progress needed'):row.personalDamage<1000?st('Contribution needed'):!m.ready?st(view.status):st('Reward unlocked')}</Text></View><GameButton compact title={m.claimed?st('Claimed'):st('Claim')} loading={busy&&m.ready} disabled={busy||!m.ready} onPress={()=>onClaim(m.percent)}/></View>)}
   {view.milestones.some(m=>!m.ready)?<Pressable accessibilityRole="button" accessibilityState={{expanded:showAllMilestones}} onPress={()=>setShowAllMilestones(value=>!value)} style={[s.disclosure,{borderColor:C.line}]}>
    <Text style={[s.linkText,{color:C.info}]}>{st(showAllMilestones?'Hide other milestone rewards':'View all milestone rewards')}</Text>
    <Text style={{color:C.muted,fontSize:18}}>{showAllMilestones?'▴':'▾'}</Text>
   </Pressable>:null}
   <View style={[s.partySection,{borderColor:C.line}]}>
    <Text accessibilityRole="header" style={[s.sectionTitle,{color:C.text}]}>{st('Your battle party')}</Text>
    <View style={s.party}><View style={[s.portrait,{backgroundColor:C.panel2}]}>{state?.character?<Image accessible={false} source={classIconArtwork[state.character.classId]} style={s.portraitArt}/>:<UiIcon name="character" size={34}/>}</View><View style={[s.portrait,{backgroundColor:C.panel2}]}>{companionArt?<Image accessible={false} source={companionArt} resizeMode="contain" style={s.portraitArt}/>:<UiIcon name="companions" size={30} muted/>}</View><View style={s.flex}><Text style={[s.partyName,{color:C.text}]}>{state?.character?.name??st('Your character')}</Text><Text style={[s.meta,{color:C.muted}]}>{contentText(language,companion?.name)||st('No companion equipped')}</Text></View></View>
   </View>
   {!onAttempt&&view.canContribute&&onCombat?<GameButton tone="secondary" title={st('Go hunting')} onPress={onCombat}/>:null}
   {!row.eligible?<Text style={[s.detail,{color:C.warning}]}>{row.kind==='event'?st('Join a guild to participate in the active festival boss.'):st('This encounter has a fixed roster. New members join the next encounter.')}</Text>:row.damage>=row.maxHp&&view.open&&row.personalDamage<1000?<Text style={[s.detail,{color:accent}]}>{st('Boss defeated! You can still contribute before the battle deadline to qualify for rewards.')}</Text>:null}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:detailsOpen}} onPress={()=>setDetailsOpen(!detailsOpen)} style={[s.disclosure,{borderColor:C.line}]}><Text style={[s.sectionTitle,{color:C.text}]}>{st('Encounter details')}</Text><Text style={{color:C.muted,fontSize:20}}>{detailsOpen?'−':'+'}</Text></Pressable>
   {detailsOpen?<View style={s.details}><Text style={[s.detail,{color:C.muted}]}>{contentText(language,presentation.summary)}</Text>{presentation.mechanicName?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:accent}]}><Text style={[s.partyName,{color:C.text}]}>{contentText(language,presentation.mechanicName)}</Text><Text style={[s.detail,{color:C.muted}]}>{contentText(language,presentation.mechanicSummary)}</Text></View>:null}<Text style={[s.detail,{color:C.muted}]}>{guildPveActivitySummary(row.kind,row.startsAt,row.eventCycleWeekly)}</Text><Text style={[s.meta,{color:C.muted}]}>{st('Difficulty: {count}-member bracket',{count:row.rosterSize})}{hardened?` · ${st('Hardened +{percent}%',{percent:hardened.percent})}`:''}</Text>{hardened?<Text style={[s.detail,{color:C.muted}]}>{st('Clearing weeks with attempts to spare raises this boss’s health, up to 75%. Needing every attempt lowers it again.')}</Text>:null}</View>:null}
   {guildRewards.length?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:C.special}]}><Text style={[s.sectionTitle,{color:C.special}]}>{st('Guild event cosmetics')}</Text>{guildRewards.map(reward=><Text key={reward.id} style={[s.partyName,{color:C.text}]}>{contentText(language,reward.name)}</Text>)}</View>:null}
  </View>
  {summaryOpen?<GuildRaidTheater row={row} state={state} language={language} numberMode={numberMode} stageArt={stage} bossArt={guildRaidBossArtwork[presentation.visualKey]} onClose={()=>setSummaryOpen(false)} onRefresh={onRefresh}/>:null}
 </View>;
}
const s=StyleSheet.create({
 theaterScene:{height:320,overflow:'hidden',alignItems:'center',justifyContent:'center',borderRadius:16},theaterSceneImage:{opacity:.8,borderRadius:16},theaterShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(5,8,13,.45)'},theaterBoss:{width:244,height:244},theaterMechanic:{fontSize:11,lineHeight:18,color:'#fff1d0',fontWeight:'800',paddingHorizontal:12,paddingVertical:3,textAlign:'center',backgroundColor:'rgba(5,8,13,.75)'},theaterBossName:{color:'#fff5dc',fontSize:19,lineHeight:26,fontWeight:'900',textAlign:'center',backgroundColor:'rgba(5,8,13,.75)',paddingHorizontal:12,paddingVertical:7},theaterParty:{padding:12,borderWidth:1,borderRadius:14,flexDirection:'row',alignItems:'center',gap:10},theaterStatus:{borderWidth:1,borderRadius:14,padding:16,gap:14},
 // Stage: full-bleed scene that breaks out of the Guild scroll padding.
 encounter:{marginHorizontal:-spacing.md},hero:{minHeight:340,justifyContent:'space-between',overflow:'hidden'},heroCompact:{minHeight:300},backdrop:{opacity:.75,width:'100%',height:'100%'},heroShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(5,8,13,.38)'},
 heroTop:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:spacing.md,paddingTop:12},heroKind:{fontSize:13,lineHeight:18,fontWeight:'800',color:'#F3E6CF'},
 heroPills:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'flex-end',gap:6},hardenedPill:{borderWidth:1,borderColor:'#E7C35A'},
 duration:{backgroundColor:'rgba(5,8,13,.8)',borderRadius:20,paddingHorizontal:10,paddingVertical:5},durationText:{fontSize:11,lineHeight:16,color:'#eee9df',fontWeight:'700'},
 bossArt:{position:'absolute',width:208,height:208,alignSelf:'center',top:34},bossArtCompact:{width:172,height:172,top:36},
 heroCopy:{backgroundColor:'rgba(5,8,13,.8)',paddingHorizontal:spacing.md,paddingTop:10,paddingBottom:12,gap:6},
 bossTitle:{color:'#d0c5d8',fontSize:12,lineHeight:17},bossName:{color:'#faf5ec',fontSize:26,lineHeight:31,fontWeight:'800'},
 hpStripes:{flexDirection:'row',gap:2},hpStripe:{flex:1,height:11,borderRadius:2},
 heroMeta:{fontSize:12,lineHeight:17,color:'#D7DCE4'},heroMetaStrong:{color:'#FFFFFF',fontWeight:'800'},
 body:{paddingHorizontal:spacing.md,paddingTop:spacing.md,gap:14},
 actionBar:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:14},
 attemptStripes:{flexDirection:'row',gap:4,marginTop:6,maxWidth:140},attemptStripe:{flex:1,height:6,borderRadius:3},
 fight:{flexBasis:'52%',flexGrow:0,flexShrink:1},fightStack:{flexBasis:'auto',alignSelf:'stretch'},
 pending:{flexBasis:'55%',flexDirection:'row',alignItems:'center',gap:8},pendingStack:{flexBasis:'auto'},
 row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:6},stack:{flexDirection:'column',alignItems:'stretch'},
 status:{fontSize:13,lineHeight:18,fontWeight:'800'},meta:{fontSize:12,lineHeight:18},detail:{fontSize:13,lineHeight:20},
 personal:{flexDirection:'row',flexWrap:'wrap',alignItems:'flex-end',gap:12,borderBottomWidth:StyleSheet.hairlineWidth,paddingBottom:12},
 flex:{flex:1,minWidth:0},value:{fontSize:24,lineHeight:30,fontWeight:'800'},contribution:{fontSize:20,lineHeight:26,fontWeight:'800',marginTop:2},unit:{fontSize:12,fontWeight:'500'},
 sectionHead:{paddingTop:2},scores:{gap:4},scoreRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:40,paddingHorizontal:8,borderRadius:8,borderBottomWidth:StyleSheet.hairlineWidth},scoreRank:{width:22,textAlign:'center',fontSize:15,fontWeight:'800',fontVariant:['tabular-nums']},scoreBar:{width:48,height:6,borderRadius:3,overflow:'hidden'},scoreBarFill:{height:6,borderRadius:3},scoreValue:{minWidth:52,textAlign:'right',fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},sectionTitle:{fontSize:16,lineHeight:21,fontWeight:'800'},linkText:{fontSize:13,lineHeight:18,fontWeight:'700'},
 party:{flexDirection:'row',alignItems:'center',gap:9},partySection:{gap:8,borderTopWidth:StyleSheet.hairlineWidth,paddingTop:12},
 portrait:{width:46,height:46,borderRadius:12,alignItems:'center',justifyContent:'center'},portraitArt:{width:40,height:40},partyName:{fontSize:14,lineHeight:20,fontWeight:'700'},
 lastAttempt:{minHeight:56,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10,borderBottomWidth:StyleSheet.hairlineWidth,paddingBottom:10},pressed:{opacity:.7},
 disclosure:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12,borderTopWidth:StyleSheet.hairlineWidth,minHeight:48,paddingTop:6},details:{gap:10},
 mechanic:{gap:5,borderLeftWidth:3,padding:10,borderRadius:6},
 milestoneStrip:{flexDirection:'row',gap:6},milestoneStep:{flex:1,minWidth:0,gap:5,minHeight:44,justifyContent:'flex-start'},milestoneBar:{height:6,borderRadius:3},
 reward:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:StyleSheet.hairlineWidth,paddingVertical:12},medal:{minWidth:45,minHeight:45,borderRadius:12,alignItems:'center',justifyContent:'center',padding:5},
 summary:{gap:14,paddingTop:8},summaryTotal:{fontSize:28,fontWeight:'800',textAlign:'center'},summaryRow:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between',alignItems:'center',borderTopWidth:1,paddingTop:12},hint:{fontSize:12,lineHeight:18,textAlign:'center'},
});
