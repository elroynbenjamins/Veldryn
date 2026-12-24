import {contentText} from '../i18n/content-text';
import {unitLabel} from '../i18n/unit-labels';
import {memo,useEffect,useRef,useState} from 'react';
import {useMusicOverride} from '../storage/audio';
import {AccessibilityInfo,ActivityIndicator,Animated,AppState,Easing,Image,ImageBackground,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import type {GuildPveEncounter} from '../core/guild-pve-encounters';
import {guildPvePresentation,guildPveView} from '../core/guild-pve-encounters';
import type {GameState} from '../core/types';
import type {Language} from '../i18n/languages';
import {useSocialText} from '../i18n/social';
import {classIconArtwork} from '../theme/character-assets';
import {companionArtSource} from '../theme/companion-art';
import {combatCompanionDef} from '../content/combat-companions';
import {dungeonCombatClassFx,type DungeonCombatActorMotion,type DungeonCombatFxAccent} from '../core/dungeon-combat-fx';
import {formatGameNumber} from '../core/number-format';
import {useGameTheme} from '../theme/ThemeContext';
import {CombatTheaterModal} from './CombatTheaterModal';
import {CombatAttackSprite} from './CombatAttackSprite';
import {CombatImpactBurst} from './CombatImpactBurst';
import {UiIcon} from './UiIcon';

// The cosmetic effect layer only repaints when its animation cue changes, not on each countdown tick.
const RaidStrikeEffects=memo(function RaidStrikeEffects({encounterId,pulse,companionTurn,motion,accent}:{encounterId:string;pulse:number;companionTurn:boolean;motion:DungeonCombatActorMotion;accent:DungeonCombatFxAccent}){
 return <View pointerEvents="none" style={s.effects}><CombatAttackSprite eventId={`${encounterId}:${pulse}:attack`} motion={companionTurn?'projectile':motion} accent={companionTurn?'violet':accent} actionKind="damage" reduceMotion={false}/><CombatImpactBurst eventId={`${encounterId}:${pulse}:impact`} kind="damage" size={companionTurn?48:68} reduceMotion={false}/></View>;
});

export function GuildRaidTheater({row,state,language,numberMode,stageArt,bossArt,onClose,onRefresh}:{
 row:GuildPveEncounter;state?:GameState;language:Language;numberMode:'abbreviated'|'exact';
 stageArt:ImageSourcePropType;bossArt:ImageSourcePropType;onClose:()=>void;onRefresh?:()=>unknown;
}){
 const st=useSocialText(),C=useGameTheme(),{width,height,fontScale}=useWindowDimensions();
 useMusicOverride('boss');
 const [now,setNow]=useState(Date.now()),[pulse,setPulse]=useState(0),[foreground,setForeground]=useState(AppState.currentState==='active'),[systemReduceMotion,setSystemReduceMotion]=useState(false);
 useEffect(()=>{const sub=AppState.addEventListener('change',status=>{setForeground(status==='active');if(status==='active')setNow(Date.now())});return()=>sub.remove()},[]);
 useEffect(()=>{let mounted=true;void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(mounted)setSystemReduceMotion(value)}).catch(()=>{});const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setSystemReduceMotion);return()=>{mounted=false;sub.remove()}},[]);
 const currentRefresh=useRef(onRefresh);currentRefresh.current=onRefresh;
 const pending=(row.pendingAttempts??0)>0;
 useEffect(()=>{
  if(!pending||!foreground)return;
  const interval=setInterval(()=>setNow(Date.now()),1000);
  return()=>clearInterval(interval);
 },[pending,foreground]);
 const deadline=row.nextAttemptResolvesAt?Date.parse(row.nextAttemptResolvesAt):NaN;
 const remaining=Number.isFinite(deadline)?Math.max(0,Math.ceil((deadline-now)/1000)):0;
 const overdue=pending&&remaining===0;
 useEffect(()=>{
  if(!overdue||!foreground)return;
  // One immediate fallback request; OnlineGuildPve owns recurring settlement polling.
  void Promise.resolve().then(()=>currentRefresh.current?.()).catch(()=>{/* board polling retries settlement */});
 },[overdue,row.id,foreground]);
 const reduceMotion=Boolean(state?.settings?.reduceMotion)||systemReduceMotion;
 const animating=pending&&!overdue&&foreground&&!reduceMotion;
 const recoil=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  recoil.stopAnimation();recoil.setValue(0);
  if(!animating)return;
  Animated.sequence([
   Animated.timing(recoil,{toValue:1,duration:85,easing:Easing.out(Easing.quad),useNativeDriver:true}),
   Animated.timing(recoil,{toValue:0,duration:230,easing:Easing.out(Easing.cubic),useNativeDriver:true}),
  ]).start();
  return()=>recoil.stopAnimation();
 },[pulse,animating,recoil]);
 useEffect(()=>{
  if(!animating)return;
  const timer=setInterval(()=>setPulse(value=>value+1),1800);
  return()=>clearInterval(timer);
 },[animating]);
 const view=guildPveView(row,now),present=guildPvePresentation(row),accent=row.kind==='event'?C.special:C.accent;
 const n=(value:number)=>formatGameNumber(value,numberMode,language);
 const fx=dungeonCombatClassFx(state?.character?.classId);
 const companionId=(pending?state?.character?.equippedCombatCompanionId:row.lastAttemptCompanionId??state?.character?.equippedCombatCompanionId)??undefined,companion=companionId?combatCompanionDef(companionId):undefined;
 const companionArt=companionId?companionArtSource(companionId):undefined;
 const companionTurn=Boolean(companionArt)&&pulse%3===2;
 const characterArt=state?.character?classIconArtwork[state.character.classId]:undefined;
 const characterName=state?.character?.name??st('Your character'),companionName=companion?.name??st('No companion equipped');
 const outcomeUnit=st(row.kind==='weekly'?'Contribution':'Damage');
 // The arena owns the screen like the dungeon stage: one character, so the boss gets the room.
 const arenaHeight=Math.max(190,Math.min(330,width-40,height*.4));
 const bossSize=Math.min(260,arenaHeight-30);
 const arenaTint=present.visualKey==='frostfall'?'#a5dfff':present.visualKey==='guild_granite_moss_troll'?'#a5c887':present.visualKey==='guild_veilbound_revenant'||present.visualKey==='veilbreak'?'#c5a5ff':present.visualKey==='guild_fallen_oathbreaker'?'#e2b477':accent;
 const countDown=`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
 const clock=(seconds:number)=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
 const elapsed=Math.max(0,Math.min(180,180-remaining));
 const ability=present.mechanicName??st('Crushing blow');
 const bossCasting=animating&&pulse%5===4;
 // Hits are settled on the server at the end of the attempt, so the live feed narrates
 // the fight without numbers; real totals replace it once the attempt resolves.
 const [feed,setFeed]=useState<Array<{key:number;time:string;text:string;tone:'hero'|'companion'|'boss'|'done'}>>([]);
 useEffect(()=>{
  if(!animating||pulse===0)return;
  const line=pulse%5===4?{tone:'boss' as const,text:st('{boss} uses {ability}',{boss:contentText(language,present.bossName),ability})}
   :companionTurn?{tone:'companion' as const,text:st('{name} attacks',{name:contentText(language,companionName)})}
   :{tone:'hero' as const,text:st('{name} attacks',{name:characterName})};
  // Returning from the background re-runs this effect for the same pulse; a
  // second line would repeat its key and the narration.
  setFeed(lines=>lines[0]?.key===pulse?lines:[{key:pulse,time:clock(elapsed),...line},...lines].slice(0,6));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[pulse,animating]);
 useEffect(()=>{if(!pending)setFeed([]);},[pending]);
 const characterDamage=row.lastAttemptDamage!=null?row.lastAttemptCharacterDamage??Math.max(0,row.lastAttemptDamage-(row.lastAttemptCompanionDamage??0)):null;
 const recap=!pending&&row.lastAttemptDamage!=null?[
  {key:1,time:'3:00',tone:'hero' as const,text:st('{name} dealt {amount}',{name:characterName,amount:n(characterDamage??0)})},
  ...(row.lastAttemptCompanionDamage?[{key:2,time:'3:00',tone:'companion' as const,text:st('{name} dealt {amount}',{name:row.lastAttemptCompanionId?contentText(language,combatCompanionDef(row.lastAttemptCompanionId)?.name)||contentText(language,companionName):contentText(language,companionName),amount:n(row.lastAttemptCompanionDamage)})}]:[]),
  {key:3,time:'3:00',tone:'done' as const,text:st('Attempt resolved')},
 ]:[];
 const lines=pending?feed:recap;
 const toneColor={hero:C.text,companion:C.info,boss:C.bad,done:accent};
 const stacked=fontScale>=1.4||width<420;
 const hpLeft=Math.max(0,Math.min(100,100-view.percent));
 return <CombatTheaterModal visible onClose={onClose} eyebrow={st(row.kind==='event'?'EVENT BOSS':'WEEKLY BOSS')} title={contentText(language,present.bossName)} compactHeader closeLabel={st('Minimize battle')} tone={row.kind==='event'?'event':'guild'} reduceMotion={reduceMotion||!foreground}
  footer={<View style={s.footerRow}>
   <View style={[s.timer,{backgroundColor:C.panel2}]} accessible accessibilityLabel={pending?(remaining>0?st('Raid in progress · {time}',{time:countDown}):st('Resolving attempt…')):st('Battle recap')}>
    {pending?<ActivityIndicator color={accent} size="small"/>:null}
    <Text style={[s.timerText,{color:C.text}]}>{pending?(remaining>0?countDown:st('Resolving attempt…')):st('Attempt resolved')}</Text>
   </View>
   <View style={s.flex}><Text style={[s.meta,{color:C.muted,textAlign:'right'}]}>{st('This attempt')}</Text><Text style={[s.attemptTotal,{color:accent}]} numberOfLines={1}>{pending?'—':row.lastAttemptDamage!=null?`${n(row.lastAttemptDamage)}`:'—'}</Text></View>
  </View>}>
  <View style={s.content}>
   <View style={s.sectionHead}><Text style={[s.section,{color:C.muted}]}>{st('ENEMIES')}</Text><Text style={[s.meta,{color:C.text,fontWeight:'700'}]}>{n(view.remaining)} / {n(row.maxHp)} {unitLabel(language,'HP')}</Text></View>
   <View accessibilityRole="progressbar" accessibilityLabel={st('Boss health')} accessibilityValue={{min:0,max:100,now:Math.round(hpLeft),text:`${n(view.remaining)} / ${n(row.maxHp)} ${unitLabel(language,'HP')}`}} style={[s.hpTrack,{backgroundColor:C.panel2}]}>
    <View style={{height:'100%',width:`${hpLeft}%` as `${number}%`,backgroundColor:C.bad}}/>
   </View>
   <ImageBackground source={stageArt} fadeDuration={0} resizeMode="cover" style={[s.arena,{height:arenaHeight,borderColor:arenaTint}]} imageStyle={s.arenaArt}>
    <View style={s.shade}/>
    <Animated.Image source={bossArt} fadeDuration={0} resizeMode="contain" style={[s.bossArt,{width:bossSize,height:bossSize},{transform:[{translateX:recoil.interpolate({inputRange:[0,1],outputRange:[0,4]})},{scale:recoil.interpolate({inputRange:[0,1],outputRange:[1,.98]})}]}]} accessible={false}/>
    {animating?<RaidStrikeEffects encounterId={row.id} pulse={pulse} companionTurn={companionTurn} motion={fx?.damageMotion??'lunge'} accent={fx?.damageAccent??'gold'}/>:null}
    {bossCasting?<View style={[s.cast,{borderColor:C.bad}]} accessibilityLiveRegion="polite"><Text style={s.castText} numberOfLines={1}>{st('{boss} uses {ability}',{boss:contentText(language,present.bossName),ability})}</Text></View>:null}
   </ImageBackground>
   <View style={[s.log,pending&&s.logLive,{backgroundColor:C.panel,borderColor:C.line}]} accessibilityLabel={st('Combat log')}>
    <Text style={[s.section,{color:C.muted}]}>{st(pending?'Combat log':'Battle recap')}</Text>
    {lines.length?lines.map(line=><View key={line.key} style={s.logLine}><Text style={[s.logTime,{color:C.muted}]}>{line.time}</Text><Text style={[s.logText,{color:toneColor[line.tone]}]}>{line.text}</Text></View>)
     :<Text style={[s.meta,{color:C.muted}]}>{st(pending?'Totals appear when the attempt resolves.':'No attempt yet')}</Text>}
   </View>
   <Text style={[s.section,{color:C.muted}]}>{st('YOUR PARTY')}</Text>
   <View style={[s.party,stacked&&s.partyStack]}>
    <View style={[s.member,stacked&&s.memberStacked,{backgroundColor:C.panel,borderColor:C.lineStrong}]}>
     <View style={[s.portrait,{backgroundColor:C.panel2,borderColor:C.line}]}>{characterArt?<Image source={characterArt} style={s.portraitArt} accessible={false}/>:<UiIcon name="character" size={30}/>}</View>
     <View style={s.flex}><Text style={[s.name,{color:C.text}]} numberOfLines={1}>{characterName}</Text><Text style={[s.meta,{color:C.muted}]} numberOfLines={1}>{state?.character?st('Level {level}',{level:state.character.level}):''}</Text>{characterDamage!=null&&!pending?<Text style={[s.memberValue,{color:C.text}]}>{n(characterDamage)}</Text>:null}</View>
    </View>
    <View style={[s.member,stacked&&s.memberStacked,{backgroundColor:C.panel,borderColor:C.line}]}>
     <View style={[s.portrait,{backgroundColor:C.panel2,borderColor:C.line}]}>{companionArt?<Image source={companionArt} resizeMode="contain" style={s.portraitArt} accessible={false}/>:<UiIcon name="companions" size={30} muted/>}</View>
     <View style={s.flex}><Text style={[s.name,{color:C.text}]} numberOfLines={1}>{contentText(language,companionName)}</Text><Text style={[s.meta,{color:C.muted}]} numberOfLines={1}>{st('Companion damage')}</Text>{!pending&&row.lastAttemptDamage!=null?<Text style={[s.memberValue,{color:C.text}]}>{n(row.lastAttemptCompanionDamage??0)}</Text>:null}</View>
    </View>
   </View>
   {!pending&&row.lastAttemptDamage!=null?<View style={s.result}>
    <View style={[s.resultRow,{borderColor:C.line}]}><Text style={[s.meta,{color:C.muted}]}>{st('Last attempt')}</Text><Text style={[s.name,{color:accent}]}>{n(row.lastAttemptDamage)} {outcomeUnit}</Text></View>
    <View style={[s.resultRow,{borderColor:C.line}]}><Text style={[s.meta,{color:C.muted}]}>{st('Your contribution')}</Text><Text style={[s.name,{color:C.text}]}>{n(row.personalDamage)}</Text></View>
    <View style={[s.resultRow,{borderColor:C.line}]}><Text style={[s.meta,{color:C.muted}]}>{st('Attempts remaining')}</Text><Text style={[s.name,{color:C.text}]}>{view.attemptsRemaining} / {view.attemptCap}</Text></View>
    {view.milestones.some(m=>m.ready)?<View style={[s.rewardNotice,{backgroundColor:C.panel2,borderColor:C.good}]}><Text style={[s.name,{color:C.good}]}>{st('Reward unlocked')}</Text><Text style={[s.meta,{color:C.text}]}>{view.milestones.filter(m=>m.ready).map(m=>`${m.percent}%`).join(' · ')}</Text></View>:null}
   </View>:null}
  </View>
 </CombatTheaterModal>;
}
const s=StyleSheet.create({
 content:{gap:10,paddingBottom:12},
 sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline',gap:8},
 section:{fontSize:11,lineHeight:15,fontWeight:'900',letterSpacing:1.1},
 arena:{borderWidth:1,alignItems:'center',justifyContent:'center',borderRadius:16,overflow:'hidden'},
 arenaArt:{opacity:.75},
 shade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(5,8,13,.38)'},
 bossArt:{width:260,height:260},
 effects:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center'},
 cast:{position:'absolute',left:14,right:14,bottom:10,borderWidth:1,borderRadius:10,paddingHorizontal:10,paddingVertical:7,backgroundColor:'rgba(27,20,18,.92)'},
 castText:{color:'#F6D6CF',fontSize:12,fontWeight:'800'},
 log:{borderWidth:1,borderRadius:12,padding:10,gap:4},logLive:{minHeight:132},
 logLine:{flexDirection:'row',gap:8},logTime:{width:36,fontSize:12,lineHeight:17,fontVariant:['tabular-nums']},logText:{flex:1,fontSize:12,lineHeight:17},
 party:{flexDirection:'row',gap:8},partyStack:{flexDirection:'column'},memberStacked:{flexBasis:'auto'},
 member:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderRadius:14,padding:10},
 memberValue:{fontSize:15,fontWeight:'900',marginTop:2,fontVariant:['tabular-nums']},
 portrait:{width:46,height:46,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},
 portraitArt:{width:40,height:40},
 flex:{flex:1,minWidth:0},name:{fontSize:14,fontWeight:'800'},meta:{fontSize:12,lineHeight:17},
 hpTrack:{height:12,borderRadius:7,overflow:'hidden'},
 footerRow:{flexDirection:'row',alignItems:'center',gap:12},
 timer:{minHeight:44,paddingHorizontal:12,borderRadius:11,flexDirection:'row',alignItems:'center',gap:8},
 timerText:{fontSize:15,fontWeight:'800',fontVariant:['tabular-nums']},
 attemptTotal:{fontSize:20,fontWeight:'900',textAlign:'right',fontVariant:['tabular-nums']},
 result:{gap:8},
 resultRow:{borderTopWidth:1,paddingTop:9,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:10},
 rewardNotice:{borderWidth:1,borderRadius:10,padding:10,gap:3},
});
