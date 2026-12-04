import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Image,ImageBackground,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSocialText,socialLabel} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {classIconArtwork} from '../theme/character-assets';
import {companionArtSource} from '../theme/companion-art';
import {guildRaidBossArtwork} from '../theme/guild-raid-art';
import {GameButton} from './GameButton';
import {GuildRaidTheater} from './GuildRaidTheater';
import {UiIcon} from './UiIcon';
import {guildPveActivitySummary,guildPvePresentation,guildPveView,type GuildPveEncounter} from '../core/guild-pve-encounters';
import {formatGameNumber} from '../core/number-format';
import {combatCompanionDef} from '../content/combat-companions';
import type {EventReward} from '../content/live-events';
import type {GameState} from '../core/types';
import {itemDef} from '../content/items';

const forestStage=require('../../assets/card-backgrounds/forest_sanctum_wide_v2.webp');
const ruinsStage=require('../../assets/card-backgrounds/veilbreak_wide_v2.webp');
const harvestStage=require('../../assets/card-backgrounds/harvestwake_wide_v2.webp');
const caravanStage=require('../../assets/card-backgrounds/guild_plaza_wide_v2.webp');
const frostfallStage=require('../../assets/card-backgrounds/frostfall_wide_v2.webp');

function RaidCountdown({resolvesAt}:{resolvesAt?:string|null}){
 const st=useSocialText();const [now,setNow]=useState(Date.now());
 useEffect(()=>{const tick=()=>{if(AppState.currentState==='active')setNow(Date.now())};tick();const timer=setInterval(tick,1000);const sub=AppState.addEventListener('change',tick);return()=>{clearInterval(timer);sub.remove()}},[resolvesAt]);
 const deadline=resolvesAt?Date.parse(resolvesAt):NaN;
 const remaining=Number.isFinite(deadline)?Math.max(0,Math.ceil((deadline-now)/1000)):0;
 return <>{remaining>0?st('Raid in progress · {time}',{time:`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`}):st('Resolving attempt…')}</>;
}
export function GuildPveEncounterCard({row,state,guildRewards=[],numberMode='abbreviated',busy=false,onClaim,onAttempt,onCombat,onRefresh}:{row:GuildPveEncounter;state?:GameState;guildRewards?:EventReward[];numberMode?:'abbreviated'|'exact';busy?:boolean;onClaim:(percent:number)=>unknown;onAttempt?:()=>unknown;onCombat?:()=>unknown;onRefresh?:()=>unknown}){
 const st=useSocialText(),language=useGameLanguage(),C=useGameTheme(),{width,fontScale}=useWindowDimensions();
 const [now,setNow]=useState(Date.now()),[summaryOpen,setSummaryOpen]=useState(false),[detailsOpen,setDetailsOpen]=useState(false),[showAllMilestones,setShowAllMilestones]=useState(false);
 const watchAfterStart=useRef(false),previousPending=useRef(false);
 // Keep the board clock coarse; only RaidCountdown paints every second.
 useEffect(()=>{const tick=()=>{if(AppState.currentState==='active')setNow(Date.now())};tick();const timer=setInterval(tick,30000);const sub=AppState.addEventListener('change',tick);return()=>{clearInterval(timer);sub.remove()}},[row.pendingAttempts,row.nextAttemptResolvesAt,row.damage,row.endsAt]);
 const view=guildPveView(row,now),presentation=guildPvePresentation(row),accent=row.kind==='event'?C.special:C.accent;
 const stage=presentation.visualKey==='treant'||presentation.visualKey==='forest_troll'||presentation.visualKey==='guild_granite_moss_troll'?forestStage:presentation.visualKey==='harvestwake'?harvestStage:presentation.visualKey==='merchant_guild'?caravanStage:presentation.visualKey==='frostfall'?frostfallStage:ruinsStage;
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
 return <View style={[s.encounter,{backgroundColor:C.panel,borderColor:C.line}]}>
  <ImageBackground source={stage} fadeDuration={0} resizeMode="cover" style={s.hero} imageStyle={s.backdrop}>
   <View style={s.heroShade}/><View style={s.heroTop}><Text style={[s.kicker,{color:'#e7dfce'}]}>{st(row.kind==='event'?'EVENT BOSS':'WEEKLY BOSS')}</Text><View style={s.duration}><Text style={s.durationText}>{st('3-minute attempt')}</Text></View></View>
   <Image accessible={false} source={guildRaidBossArtwork[presentation.visualKey]} fadeDuration={0} resizeMode="contain" style={s.bossArt}/>
   <View style={s.heroCopy}><Text style={s.bossTitle}>{presentation.bossTitle}</Text><Text accessibilityRole="header" style={s.bossName}>{presentation.bossName}</Text></View>
  </ImageBackground>
  <View style={s.body}>
   <View style={s.row}><Text style={[s.kicker,{color:accent}]}>{st(view.status)}</Text><Text style={[s.meta,{color:C.muted}]}>{st(view.open?'Ends {date}':'Claim by {date}',{date:endDate})}</Text></View>
   <View accessibilityRole="progressbar" accessibilityLabel={st('Boss health')} accessibilityValue={{min:0,max:100,now:Math.round(100-view.percent),text:`${n(view.remaining)} / ${n(row.maxHp)} HP`}} style={[s.track,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:`${100-view.percent}%`,backgroundColor:accent}}/></View>
   <View style={[s.row,compact&&s.stack]}><Text style={[s.meta,{color:C.text}]}>{n(view.remaining)} / {n(row.maxHp)} HP</Text><Text style={[s.meta,{color:C.muted}]}>{st('{count} contributors',{count:n(row.contributors)})} · {st(row.kind==='weekly'?'Guild progress: {percent}%':'Guild damage: {percent}%',{percent:Math.round(view.percent)})}</Text></View>
   <View style={[s.personal,{borderColor:C.line}]}><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{st('Your contribution')}</Text><Text style={[s.value,{color:C.text}]}>{n(row.personalDamage)}{view.eventDamageCap!==undefined?` / ${n(view.eventDamageCap)}`:''} <Text style={s.unit}>{st(row.kind==='weekly'?'Contribution':'Damage')}</Text></Text></View><View style={s.attempts}><Text style={[s.meta,{color:C.muted}]}>{st('Attempts remaining')}</Text><Text style={[s.value,{color:accent}]}>{view.attemptsRemaining} <Text style={[s.unit,{color:C.muted}]}>/ {view.attemptCap}</Text></Text></View></View>
   {presentation.focusRole?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:accent}]}><Text style={[s.partyName,{color:accent}]}>{st('{role} focus',{role:st(presentation.focusRole)})} · {st('65% general / 35% focus')}</Text><Text style={[s.detail,{color:C.muted}]}>{socialLabel(language,presentation.focusDescription??'')}</Text></View>:null}
   {pending?<View style={[s.pending,{backgroundColor:C.panel2}]}><ActivityIndicator size="small" color={accent}/><Text style={[s.detail,s.flex,{color:C.text}]}><RaidCountdown resolvesAt={row.nextAttemptResolvesAt}/></Text><GameButton compact tone="secondary" title={st('Watch')} onPress={openTheater}/></View>:null}
   {!pending?<GameButton title={actionLabel} loading={busy} disabled={busy||characterLocked||!view.canContribute||!onAttempt} onPress={beginAttempt}/>:null}
   <View style={s.row}>
    <Text style={[s.kicker,{color:accent}]}>{st('MILESTONE REWARDS')}</Text>
    <Text accessibilityLiveRegion="polite" style={[s.meta,{color:view.milestones.some(m=>m.ready)?C.good:C.muted}]}>{st(view.milestones.some(m=>m.ready)?'Reward unlocked':view.milestones.every(m=>m.claimed)?'Claimed':'Guild progress needed')}</Text>
   </View>
   <View style={s.milestoneStrip}>{view.milestones.map(m=><View key={m.percent} accessible accessibilityLabel={`${m.percent}% · ${st(m.claimed?'Claimed':m.ready?'Reward unlocked':view.percent>=m.percent?'Contribution needed':'Guild progress needed')}`} style={[s.milestoneChip,{backgroundColor:C.panel2,borderColor:m.claimed?C.muted:m.ready?C.good:C.line}]}><Text style={[s.partyName,{color:m.claimed?C.muted:m.ready?C.good:accent}]}>{m.claimed?'✓ ':''}{m.percent}%</Text><Text style={[s.meta,{color:C.muted}]}>{st(m.claimed?'Claimed':m.ready?'Reward unlocked':view.percent>=m.percent?'Contribution needed':'Guild progress needed')}</Text></View>)}</View>
   {view.milestones.filter(m=>m.ready||showAllMilestones).map(m=><View key={m.percent} style={[s.reward,compact&&s.stack,{borderColor:C.line}]}><View style={[s.medal,{backgroundColor:C.panel2}]}><Text style={[s.partyName,{color:m.claimed?C.muted:accent}]}>{m.claimed?'✓':`${m.percent}%`}</Text></View><View style={s.flex}><Text style={[s.partyName,{color:C.text}]} >{st('Guild Bank')} · {n(m.bank.gold)} {st('Gold')} · {n(m.bank.xp)} {st('Guild XP')}</Text><Text style={[s.meta,{color:C.info}]}>{Object.entries(m.bank.materials).map(([id,quantity])=>`${quantity} ${itemDef(id).name}`).join(' · ')}</Text>{m.gold>0?<Text style={[s.meta,{color:C.special}]}>{st('Personal')} · {n(m.gold)} {st('Gold')}{m.guildTokens>0?` · ${n(m.guildTokens)} ${st('Guild Tokens')}`:row.kind==='event'?` · ${n(m.eventCurrency)} ${st('Event currency')} · ${m.candy} ${st(m.candyKind)} ${st('Candy')}`:''}</Text>:null}<Text style={[s.meta,{color:C.muted}]}>{m.claimed?st('Claimed'):view.percent<m.percent?st('Guild progress needed'):row.personalDamage<1000?st('Contribution needed'):!m.ready?st(view.status):st('Reward unlocked')}</Text></View><GameButton compact title={m.claimed?st('Claimed'):st('Claim')} loading={busy&&m.ready} disabled={busy||!m.ready} onPress={()=>onClaim(m.percent)}/></View>)}
   {view.milestones.some(m=>!m.ready)?<Pressable accessibilityRole="button" accessibilityState={{expanded:showAllMilestones}} onPress={()=>setShowAllMilestones(value=>!value)} style={[s.disclosure,{borderColor:C.line}]}>
    <Text style={[s.sectionTitle,{color:accent}]}>{st(showAllMilestones?'Hide other milestone rewards':'View all milestone rewards')}</Text>
    <Text style={{color:C.muted,fontSize:18}}>{showAllMilestones?'▴':'▾'}</Text>
   </Pressable>:null}
   <Text style={[s.sectionTitle,{color:C.text}]}>{st('Your battle party')}</Text>
   <View style={s.party}><View style={[s.portrait,{backgroundColor:C.panel2,borderColor:C.line}]}>{state?.character?<Image accessible={false} source={classIconArtwork[state.character.classId]} style={s.portraitArt}/>:<UiIcon name="character" size={34}/>}</View><View style={[s.portrait,{backgroundColor:C.panel2,borderColor:C.line}]}>{companionArt?<Image accessible={false} source={companionArt} resizeMode="contain" style={s.portraitArt}/>:<UiIcon name="companions" size={30} muted/>}</View><View style={s.flex}><Text style={[s.partyName,{color:C.text}]}>{state?.character?.name??st('Your character')}</Text><Text style={[s.meta,{color:C.muted}]}>{companion?.name??st('No companion equipped')}</Text></View></View>
   {!onAttempt&&view.canContribute&&onCombat?<GameButton tone="secondary" title={st('Go hunting')} onPress={onCombat}/>:null}
   {!row.eligible?<Text style={[s.detail,{color:C.warning}]}>{row.kind==='event'?st('Join a guild to participate in the active festival boss.'):st('This encounter has a fixed roster. New members join the next encounter.')}</Text>:row.damage>=row.maxHp&&view.open&&row.personalDamage<1000?<Text style={[s.detail,{color:accent}]}>{st('Boss defeated! You can still contribute before the battle deadline to qualify for rewards.')}</Text>:null}
   {!pending&&row.lastAttemptDamage!=null?<Pressable accessibilityRole="button" accessibilityLabel={st('View attempt summary')} onPress={openTheater} style={({pressed})=>[s.lastAttempt,{backgroundColor:C.panel2},pressed&&s.pressed]}><View style={s.flex}><Text style={[s.meta,{color:C.muted}]}>{st('Last attempt')}</Text><Text style={[s.partyName,{color:C.text}]}>{n(row.lastAttemptDamage)} {st(row.kind==='weekly'?'Contribution':'Damage')}</Text></View><Text style={[s.meta,{color:accent}]}>{st('Summary')} ›</Text></Pressable>:null}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:detailsOpen}} onPress={()=>setDetailsOpen(!detailsOpen)} style={[s.disclosure,{borderColor:C.line}]}><Text style={[s.sectionTitle,{color:C.text}]}>{st('Encounter details')}</Text><Text style={{color:C.muted,fontSize:20}}>{detailsOpen?'−':'+'}</Text></Pressable>
   {detailsOpen?<View style={s.details}><Text style={[s.detail,{color:C.muted}]}>{presentation.summary}</Text>{presentation.mechanicName?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:accent}]}><Text style={[s.partyName,{color:C.text}]}>{presentation.mechanicName}</Text><Text style={[s.detail,{color:C.muted}]}>{presentation.mechanicSummary}</Text></View>:null}<Text style={[s.detail,{color:C.muted}]}>{guildPveActivitySummary(row.kind,row.startsAt)}</Text><Text style={[s.meta,{color:C.muted}]}>{st('Difficulty: {count}-member bracket',{count:row.rosterSize})}</Text></View>:null}
   {guildRewards.length?<View style={[s.mechanic,{backgroundColor:C.panel2,borderColor:C.special}]}><Text style={[s.kicker,{color:C.special}]}>{st('Guild event cosmetics')}</Text>{guildRewards.map(reward=><Text key={reward.id} style={[s.partyName,{color:C.text}]}>{reward.name}</Text>)}</View>:null}
  </View>
  {summaryOpen?<GuildRaidTheater row={row} state={state} language={language} numberMode={numberMode} stageArt={stage} bossArt={guildRaidBossArtwork[presentation.visualKey]} onClose={()=>setSummaryOpen(false)} onRefresh={onRefresh}/>:null}
 </View>;
}
const s=StyleSheet.create({
 theaterScene:{height:320,overflow:'hidden',alignItems:'center',justifyContent:'center',borderRadius:16},theaterSceneImage:{opacity:.8,borderRadius:16},theaterShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(5,8,13,.45)'},raidAura:{position:'absolute',width:245,height:245,borderRadius:125,borderWidth:5,backgroundColor:'rgba(8,13,25,.1)'},raidAuraInner:{position:'absolute',width:186,height:186,borderRadius:95,borderWidth:2},theaterBoss:{width:244,height:244},theaterMechanic:{fontSize:11,lineHeight:18,color:'#fff1d0',fontWeight:'800',paddingHorizontal:12,paddingVertical:3,textAlign:'center',backgroundColor:'rgba(5,8,13,.75)'},theaterBossName:{color:'#fff5dc',fontSize:19,lineHeight:26,fontWeight:'900',textAlign:'center',backgroundColor:'rgba(5,8,13,.75)',paddingHorizontal:12,paddingVertical:7},theaterParty:{padding:12,borderWidth:1,borderRadius:14,flexDirection:'row',alignItems:'center',gap:10},theaterStatus:{borderWidth:1,borderRadius:14,padding:16,gap:14},
 encounter:{borderWidth:1,borderRadius:18,overflow:'hidden'},hero:{minHeight:164,justifyContent:'space-between',overflow:'hidden'},backdrop:{opacity:.7,width:'100%',height:'100%'},heroShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(5,8,13,.45)'},heroTop:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8,padding:14},duration:{backgroundColor:'rgba(5,8,13,.8)',borderRadius:20,paddingHorizontal:10,paddingVertical:5},durationText:{fontSize:11,lineHeight:16,color:'#eee9df',fontWeight:'700'},bossArt:{position:'absolute',width:128,height:128,alignSelf:'center',top:9},heroCopy:{backgroundColor:'rgba(5,8,13,.76)',paddingHorizontal:16,paddingVertical:12,marginTop:66},bossTitle:{color:'#d0c5d8',fontSize:12,lineHeight:18},bossName:{color:'#faf5ec',fontSize:25,lineHeight:30,fontWeight:'800'},body:{padding:16,gap:12},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:6},stack:{flexDirection:'column',alignItems:'stretch'},kicker:{fontSize:11,lineHeight:16,fontWeight:'800',letterSpacing:1.1},meta:{fontSize:12,lineHeight:18},detail:{fontSize:13,lineHeight:20},track:{height:10,borderRadius:6,overflow:'hidden'},personal:{flexDirection:'row',flexWrap:'wrap',gap:12,borderBottomWidth:1,paddingBottom:14},flex:{flex:1,minWidth:0},attempts:{minWidth:110},value:{fontSize:23,lineHeight:30,fontWeight:'800',marginTop:3},unit:{fontSize:12,fontWeight:'500'},sectionTitle:{fontSize:15,lineHeight:21,fontWeight:'700'},party:{flexDirection:'row',alignItems:'center',gap:9},portrait:{width:46,height:46,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},portraitArt:{width:40,height:40},partyName:{fontSize:14,lineHeight:20,fontWeight:'700'},pending:{flexDirection:'row',alignItems:'center',padding:10,gap:10,borderRadius:10},hint:{fontSize:12,lineHeight:18,textAlign:'center'},lastAttempt:{minHeight:60,padding:12,borderRadius:12,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10},pressed:{opacity:.7},disclosure:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12,borderTopWidth:1,minHeight:48,paddingTop:6},details:{gap:10},mechanic:{gap:5,borderLeftWidth:3,padding:10,borderRadius:6},milestoneStrip:{flexDirection:'row',flexWrap:'wrap',gap:6},milestoneChip:{flexGrow:1,flexBasis:84,minHeight:48,borderRadius:8,borderWidth:1,padding:7,gap:2},reward:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:1,paddingVertical:12},medal:{minWidth:45,minHeight:45,borderRadius:12,alignItems:'center',justifyContent:'center',padding:5},summary:{gap:14,paddingTop:8},summaryTotal:{fontSize:28,fontWeight:'800',textAlign:'center'},summaryRow:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between',alignItems:'center',borderTopWidth:1,paddingTop:12},
});
