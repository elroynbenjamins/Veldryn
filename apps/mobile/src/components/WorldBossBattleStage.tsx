import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {worldBossArt} from '../theme/world-boss-art';
import {Animated,AppState,Easing,Image,Modal,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import type {ClassId} from '../core/types';
import type {Language} from '../i18n/languages';
import {formatLocalizedNumber} from '../i18n/translator';
import {worldBossAbilityName,worldBossBattleText,type WorldBossBattleKey} from '../i18n/world-boss-battle';
import {worldBossEventText,type WorldBossEventKey} from '../i18n/world-boss-event';
import {worldBossPresentationFor} from '../core/world-boss-presentation';
import {WORLD_BOSS_REPLAY_POLICY,worldBossReplayCues,worldBossReplayFormation,worldBossReplayRole,worldBossReplayVisuals,worldBossReplayStats,type WorldBossReplayBeat,type WorldBossReplayInput,
 type WorldBossReplayPartyMember,type WorldBossHonor} from '../core/world-boss-replay-presentation';
import {playHaptic} from '../storage/haptics';
import {playSound,useMusicOverride} from '../storage/audio';
import {worldBossMusicFor} from '../core/encounter-music';
import {useGameTheme} from '../theme/ThemeContext';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {companionArtSource} from '../theme/companion-art';
import {worldBossLiveText} from '../i18n/world-boss-live';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {radii,spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {CombatImpactBurst} from './CombatImpactBurst';
import {GameButton} from './GameButton';

export interface WorldBossBattlePartyMember extends WorldBossReplayPartyMember{maxHp:number;}
export interface WorldBossBattleInput extends Omit<WorldBossReplayInput,'party'|'reduceMotion'>{
 party:readonly WorldBossBattlePartyMember[];
}

const HONOR_LABEL:Record<WorldBossHonor,WorldBossBattleKey>={vanguard:'Vanguard',bulwark:'Bulwark',lifebinder:'Lifebinder',spellbreaker:'Spellbreaker',purifier:'Purifier'};
const PHASE_LABEL:Record<WorldBossReplayInput['phase'],WorldBossBattleKey>={armored:'Armored',exposed:'Exposed',enraged:'Enraged'};

/**
 * Hidden World Boss fight screen. Plays the committed server replay as a set-piece,
 * following WORLD_BOSS_REPLAY_POLICY: no skip, no speed control, no timer or round
 * count, pauses in the background, results only after the finale. `bossArt` is the
 * slot for the commissioned boss sprite; until then a framed placeholder is shown.
 */
export function WorldBossBattleStage({input,language,reduceMotion,bossArt,onClose}:{
 input:WorldBossBattleInput;language:Language;reduceMotion:boolean;bossArt?:ImageSourcePropType;onClose:()=>void;
}){
 const art=worldBossArt(input.bossId);
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const {fontScale,height,width}=useWindowDimensions();
 const formation=useMemo(()=>worldBossReplayFormation(input.party),[input.party]);
 const w=(key:WorldBossBattleKey,params?:Record<string,string|number>)=>worldBossBattleText(language,key,params);
 const n=(value:number)=>formatLocalizedNumber(language,Math.round(value));
 const cues=useMemo(()=>worldBossReplayCues({...input,reduceMotion}),[input,reduceMotion]);
 const boss=worldBossPresentationFor(input.bossId)!;
 const [index,setIndex]=useState(0);
 useMusicOverride('world_boss',worldBossMusicFor(input.bossId));
 const [foreground,setForeground]=useState(AppState.currentState==='active');
 useEffect(()=>{const sub=AppState.addEventListener('change',next=>setForeground(next==='active'));return()=>sub.remove();},[]);
 // Advance one beat at a time. Backgrounding pauses the fight so nothing is missed.
 useEffect(()=>{
  if(!foreground||index>=cues.length-1)return;
  const timer=setTimeout(()=>setIndex(i=>Math.min(cues.length-1,i+1)),cues[index].holdMs);
  return()=>clearTimeout(timer);
 },[index,foreground,cues]);
 const cue=cues[index],beat=cue.beat;

 // Party HP follows the real log: boss hits, damage ticks, heals and downs.
 const hp=useMemo(()=>{
  const map=new Map(input.party.map(m=>[m.characterId,m.maxHp]));
  const max=new Map(input.party.map(m=>[m.characterId,m.maxHp]));
  const change=(id:string|undefined,delta:number)=>{if(!id||!map.has(id))return;map.set(id,Math.max(0,Math.min(max.get(id)!,map.get(id)!+delta)));};
  for(let i=0;i<=index;i++){
   const b=cues[i].beat;
   if(b.kind==='boss_attack')for(const hit of b.hits)change(hit.targetId,-hit.amount);
   if(b.kind==='boss_state'&&b.hpLoss)change(b.targetId,-b.hpLoss);
   if(b.kind==='party_action'&&b.action==='heal')change(b.targetId,b.amount);
   if(b.kind==='down'&&map.has(b.targetId))map.set(b.targetId,0);
  }
  return map;
 },[cues,index,input.party]);

 // Shake, flash and haptics on the beats the model marks as big.
 const shake=useRef(new Animated.Value(0)).current,flash=useRef(new Animated.Value(0)).current;
 const worldBar=useRef(new Animated.Value(input.world.maxHp>0?input.world.hpBefore/input.world.maxHp:0)).current;
 useEffect(()=>{
  if(cue.shake){
   Animated.sequence([-8,8,-5,5,0].map(toValue=>Animated.timing(shake,{toValue,duration:55,useNativeDriver:true}))).start();
   playHaptic('heavy');
  }else if(beat.kind==='down')playHaptic('warning');
  if(cue.flash){flash.setValue(.55);Animated.timing(flash,{toValue:0,duration:420,useNativeDriver:true}).start();}
  // Beat sounds. Ordinary hits, heals and shields come from CombatImpactBurst.
  if(beat.kind==='entrance')playSound('boss_entrance');
  else if(beat.kind==='tonic')playSound('tonic');
  else if(beat.kind==='telegraph')playSound('boss_telegraph');
  else if(beat.kind==='boss_attack'&&beat.special)playSound('boss_special');
  else if(beat.kind==='boss_state'&&beat.state==='guard_break')playSound('guard_break');
  else if(beat.kind==='role_moment')playSound('role_moment');
  else if(beat.kind==='finale')playSound(beat.killingBlow?'killing_blow':beat.residualEcho?'ui_confirm':'world_hp_drop');
  else if(beat.kind==='results'&&beat.honors.length)playSound('honor');
  if(beat.kind==='finale'){
   const to=input.world.maxHp>0?beat.worldHpAfter/input.world.maxHp:0;
   Animated.timing(worldBar,{toValue:to,duration:reduceMotion?0:1800,easing:Easing.out(Easing.cubic),useNativeDriver:false}).start();
   if(beat.killingBlow)playHaptic('success');
  }
 },[index]); // eslint-disable-line react-hooks/exhaustive-deps

 // The boss shows its phase; a telegraphed ability shows its wind-up, and a special its impact, on the same canvas.
 const bossFrame=(beat.kind==='telegraph'?art?.windup[beat.abilityId]:beat.kind==='boss_attack'&&beat.special?art?.impact[beat.abilityId]:undefined)??art?.phase[input.phase]??bossArt??art?.master;
 const banner=bannerFor(beat,w);
 const visuals=worldBossReplayVisuals(beat);
 const stats=useMemo(()=>worldBossReplayStats({...input,reduceMotion},cues,index),[input,reduceMotion,cues,index]);
 const climax='act' in beat&&beat.act==='climax';
 const worldWidth=worldBar.interpolate({inputRange:[0,1],outputRange:['0%','100%']});
 const results=beat.kind==='results'?beat:undefined;
 const shownWorldHp=results||beat.kind==='finale'?Math.max(0,input.world.hpBefore-input.world.creditedHp):input.world.hpBefore;
 const partyDamage=(input.ledger??[]).reduce((sum,row)=>sum+Math.max(0,row.damageDone??row.bossHpDamage),0);

 return <Modal visible transparent={false} animationType={reduceMotion?'none':'fade'}
  // Leaving mid-fight would be a skip; the system back gesture only closes the results.
  onRequestClose={()=>{if(results)onClose();}}>
  <View style={s.root}>
   <View style={[s.shade,climax&&s.shadeClimax]} pointerEvents="none"/>
   <ScrollView contentContainerStyle={s.stageScroll} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.worldHeader} accessible accessibilityLabel={w('WORLD HP')+' '+n(shownWorldHp)+' / '+n(input.world.maxHp)}>
    <View style={s.worldTextRow}><Text style={s.worldLabel}>{w('WORLD HP')}</Text><Text style={s.worldLabel}>{n(shownWorldHp)} / {n(input.world.maxHp)}</Text></View>
    <View style={s.worldTrack}><Animated.View style={[s.worldFill,{width:worldWidth}]}/></View>
   </View>
   <View style={s.bossArea}>
    <Text style={s.bossMotif}>{worldBossEventText(language,boss.motif as WorldBossEventKey)}</Text>
    <Text style={s.bossName} accessibilityRole="header">{contentText(language,boss.name)}</Text>
    <Text style={s.phaseChip}>{w(PHASE_LABEL[input.phase])}</Text>
    <Animated.View style={[s.bossFrame,{height:Math.min(width*.68,Math.max(100,height*(formation.length>1?.25:.35)/Math.max(1,fontScale)))},climax&&s.bossFrameClimax,{transform:[{translateX:reduceMotion?0:shake}]}]}>
     {bossFrame?<Image source={bossFrame} fadeDuration={0} resizeMode="contain" style={s.bossArt}/>:<Text style={s.bossGlyph} accessible={false}>✦</Text>}
     {visuals.boss?<CombatImpactBurst eventId={'b'+index} kind={visuals.boss} reduceMotion={reduceMotion} size={120}/>:null}
    </Animated.View>
   </View>
   <View style={[s.bannerArea,{height:Math.ceil(84*Math.max(1,fontScale))}]} accessibilityLiveRegion="polite">
    {banner?<Text numberOfLines={2} style={[s.banner,banner.tone==='danger'&&s.bannerDanger,banner.tone==='hero'&&s.bannerHero]}>{banner.text}</Text>:null}
    {banner?.detail?<Text numberOfLines={1} style={s.bannerDetail}>{banner.detail}</Text>:null}
   </View>
   <View style={s.party}>
    <Text style={s.partyLabel}>{w('YOUR PARTY')}</Text>
    {formation.map((row,rowIndex)=><View key={rowIndex} style={s.partyRow}>
     {row.map(member=>{
      const current=hp.get(member.characterId)??0,fraction=member.maxHp>0?current/member.maxHp:0;
      const targetImpact=visuals.targets.get(member.characterId),casting=visuals.casterId===member.characterId,details=stats.get(member.characterId);
      const accent=CLASS_ICON_ACCENT[member.classId as ClassId]??'#F4E3BB';
      const role=worldBossReplayRole(member);
      const companion=member.companionId?companionArtSource(member.companionId):undefined;
      const metric=(label:string,value:number|undefined)=><View style={s.metric}><Text style={s.metricLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8}>{label}</Text><Text style={s.metricValue}>{value===undefined?'–':n(value)}</Text></View>;
      return <View key={member.characterId} style={[s.member,{borderColor:targetImpact==='heal'?'#91D4B8':targetImpact==='shield'?'#70BDFA':targetImpact?'#FF9A7A':accent},casting&&s.memberCasting,current<=0&&s.memberDown]} testID={'world-boss-member-'+member.characterId}>
       <View style={s.memberAvatar}><Image source={classEmblemIconArtwork[member.classId as ClassId]} style={s.emblem} accessible={false}/>
       {targetImpact?<CombatImpactBurst eventId={'p'+index+member.characterId} kind={targetImpact} reduceMotion={reduceMotion} size={56}/>:null}</View>
       <Text style={[s.memberName,{color:accent}]} numberOfLines={1}>{member.name}</Text>
       {role?<Text style={s.roleLabel}>{worldBossEventText(language,role==='tank'?'Tank':role==='damage'?'Damage':'Support')}</Text>:null}
       <View style={s.hpTrack}><View style={[s.hpFill,{width:`${Math.round(fraction*100)}%`},fraction<.3&&s.hpLow]}/></View>
       <View style={s.memberMetrics}>
        <View style={s.metricGrid}>{metric(worldBossEventText(language,'Damage'),details?.damage)}{metric(worldBossLiveText(language,'Damage taken'),details?.damageTaken)}{metric(worldBossLiveText(language,'Healing'),details?.healing)}{metric(worldBossLiveText(language,'Shield granted'),details?.shieldGranted)}</View>
        {companion?<Image source={companion} style={s.companionArt} resizeMode="contain" accessible={false}/>:null}
       </View>
      </View>;
     })}
    </View>)}
   </View>
   </ScrollView>
   <Animated.View pointerEvents="none" style={[s.flash,{opacity:flash}]}/>
   {results?<View style={s.results}>
    <Text style={s.resultsTitle} accessibilityRole="header">{w('BATTLE RESULTS')}</Text>
    <ScrollView contentContainerStyle={s.resultScroll} style={{flexShrink:1}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.resultRow}><Text style={s.resultLabel}>{w('World HP credit')}</Text><Text style={s.resultValue}>{n(input.world.creditedHp)}</Text></View>
    <View style={s.resultRow}><Text style={s.resultLabel}>{w('Party damage')}</Text><Text style={s.resultValue}>{n(partyDamage)}</Text></View>
    {input.party.map(member=>{const values=stats.get(member.characterId),accent=CLASS_ICON_ACCENT[member.classId as ClassId]??C.accent;
     const contribution=input.ledger?.find(row=>row.characterId===member.characterId)?.companionContribution,companion=member.companionId?companionArtSource(member.companionId):undefined;
     return <View key={member.characterId} style={s.resultMember}>
      <View style={s.resultRow}><Text style={[s.resultValue,{color:accent}]}>{member.name}</Text>{companion?<Image source={companion} style={s.companionArt} resizeMode="contain" accessible={false}/>:null}</View>
      {([[worldBossEventText(language,'Damage'),values?.damage],[worldBossLiveText(language,'Damage taken'),values?.damageTaken],[worldBossLiveText(language,'Healing'),values?.healing],[worldBossLiveText(language,'Shield granted'),values?.shieldGranted],[worldBossLiveText(language,'Shield absorbed'),values?.shieldAbsorbed]] as readonly [string,number|undefined][]).map(([label,value])=>value===undefined?null:<View key={label} style={s.resultRow}><Text style={s.resultLabel}>{label}</Text><Text style={s.resultValue}>{n(value)}</Text></View>)}
     {member.companionId?<View style={s.companionBreakdown}>
       <Text style={s.resultValue}>{worldBossLiveText(language,'Companion contribution')}</Text>
       {contribution?<>{([[worldBossEventText(language,'Damage'),contribution.damage],[worldBossLiveText(language,'Healing'),contribution.healing],[worldBossLiveText(language,'Shield granted'),contribution.shieldGranted]] as readonly [string,number][]).map(([label,value])=><View key={label} style={s.resultRow}><Text style={s.resultLabel}>{label}</Text><Text style={s.resultValue}>{n(value)}</Text></View>)}</>:<Text style={s.resultLabel}>{worldBossLiveText(language,'Companion contribution was not separately recorded for this replay.')}</Text>}
      </View>:null}
     </View>;})}
    {input.ledger?.some(row=>row.companionContribution)?<Text style={s.resultLabel}>{worldBossLiveText(language,'Recorded active assists, included in the fighter totals. Passive bonuses and pooled shield absorption are not separated.')}</Text>:null}
    {!input.ledger?.length||input.ledger.some(row=>row.damageTaken===undefined)?<Text style={s.resultLabel}>{worldBossLiveText(language,'Older replays show recorded combat events where totals are unavailable.')}</Text>:null}
    {results.honors.length?<>
     <Text style={s.honorsTitle}>{w('PARTY HONORS')}</Text>
     {results.honors.map(h=><View key={h.honor} style={s.resultRow}><Text style={s.honorName}>{w(HONOR_LABEL[h.honor])}</Text><Text style={s.resultValue}>{h.name} · {n(h.value)}</Text></View>)}
    </>:null}
    </ScrollView>
    <GameButton title={w('Continue')} onPress={onClose}/>
   </View>:null}
  </View>
 </Modal>;

 function bannerFor(b:WorldBossReplayBeat,t:typeof w):{text:string;detail?:string;tone:'normal'|'danger'|'hero'}|undefined{
  switch(b.kind){
   case 'entrance':return {text:boss.name,detail:boss.region,tone:'hero'};
   case 'tonic':return {text:t('Tonic active'),tone:'hero'};
   case 'telegraph':return {text:t('Incoming: {ability}',{ability:worldBossAbilityName(language,b.abilityId)}),detail:b.targetNames.join(' · '),tone:'danger'};
   case 'boss_attack':return b.special?{text:worldBossAbilityName(language,b.abilityId),detail:n(b.hits.reduce((x,h)=>x+h.amount,0)),tone:'danger'}:undefined;
   case 'party_action':return b.source==='party'?{text:worldBossAbilityName(language,b.abilityId),detail:[b.actorName,b.targetName,b.amount?n(b.amount):undefined].filter(Boolean).join(' · '),tone:b.action==='heal'||b.action==='shield'?'hero':'normal'}:undefined;
   case 'role_moment':{
    const key:WorldBossBattleKey=b.moment==='guarded'?'Guarded!':b.moment==='cleansed'?'Cleansed!':'Interrupted!';
    return {text:t(key),detail:[b.actorName,b.targetName].filter(Boolean).join(' → '),tone:'hero'};
   }
   case 'boss_state':
    if(b.state==='guard_break')return {text:t('Guard broken!'),tone:'hero'};
    if(b.state==='exposed')return {text:t('Weak point exposed!'),tone:'hero'};
    if(b.state==='special_cancelled')return {text:t('Special cancelled'),tone:'hero'};
    return undefined;
   case 'down':return {text:t('{name} has fallen',{name:b.targetName}),tone:'danger'};
   case 'finale':
    if(b.residualEcho)return {text:t('Residual Echo: no world HP damage'),tone:'normal'};
    if(b.killingBlow)return {text:t('Final blow!'),detail:n(b.creditedHp),tone:'hero'};
    if(b.thresholdsCrossed.length)return {text:t('World HP below {percent}%',{percent:Math.round(b.thresholdsCrossed[b.thresholdsCrossed.length-1]*100)}),detail:n(b.creditedHp),tone:'hero'};
    return {text:t('World HP credit'),detail:n(b.creditedHp),tone:'normal'};
   default:return undefined;
  }
 }
}

// The policy is a contract for this screen; keep it referenced so it cannot drift silently.
void WORLD_BOSS_REPLAY_POLICY;

function styles(C:ThemeColors){return StyleSheet.create({
 root:{flex:1,backgroundColor:'#090e17'},
 stageScroll:{flexGrow:1},
 shade:{...StyleSheet.absoluteFill,backgroundColor:'transparent'},
 shadeClimax:{backgroundColor:'rgba(40,6,4,.6)'},
 worldHeader:{paddingTop:spacing.xl*2,paddingHorizontal:spacing.lg,gap:spacing.xs},
 worldTextRow:{flexDirection:'row',justifyContent:'space-between',gap:4},
 worldLabel:{...typography.caption,color:'#E8D7B0',fontWeight:'900',letterSpacing:1},
 worldTrack:{height:12,borderRadius:6,backgroundColor:'rgba(255,255,255,.12)',overflow:'hidden',borderWidth:1,borderColor:'rgba(232,182,107,.5)'},
 worldFill:{height:'100%',backgroundColor:'#B8452F'},
 bossArea:{alignItems:'center',paddingTop:spacing.lg,gap:2},
 bossMotif:{...typography.caption,color:'#C9A86A',letterSpacing:2,fontWeight:'800'},
 bossName:{...typography.hero,color:'#F4E3BB',textAlign:'center'},
 phaseChip:{...typography.caption,color:'#F2C38B',borderWidth:1,borderColor:'#8C5A34',borderRadius:radii.sm,paddingHorizontal:spacing.sm,marginTop:spacing.xs},
 bossFrame:{marginTop:spacing.md,width:'83%',maxWidth:500,borderRadius:radii.lg,borderWidth:2,borderColor:'#6B4A2E',
  backgroundColor:'#101722',alignItems:'center',justifyContent:'center',overflow:'hidden'},
 bossFrameClimax:{borderColor:'#C0432C'},
 bossArt:{width:'100%',height:'100%'},
 bossGlyph:{fontSize:96,color:'#9C6B47'},
 bannerArea:{minHeight:76,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.lg},
 banner:{...typography.title,color:'#F4E3BB',textAlign:'center'},
 bannerDanger:{color:'#FF9A7A'},
 bannerHero:{color:'#FFD98A'},
 bannerDetail:{...typography.bodyStrong,color:'#E8D7B0',textAlign:'center'},
 party:{marginTop:'auto',paddingHorizontal:spacing.md,paddingBottom:spacing.xl,gap:spacing.xs},
 partyLabel:{...typography.caption,color:'#C9A86A',fontWeight:'900',letterSpacing:1},
 partyRow:{flexDirection:'row',justifyContent:'center',gap:spacing.sm},
 member:{flex:1,maxWidth:156,minWidth:0,alignItems:'center',gap:3,padding:spacing.xs,borderRadius:radii.md,backgroundColor:'#131e2d',borderWidth:1,borderColor:'rgba(232,182,107,.25)'},
 memberDown:{opacity:.35},
 memberCasting:{backgroundColor:'#254055',borderWidth:2},
 memberAvatar:{width:40,height:40,alignItems:'center',justifyContent:'center',position:'relative'},
 memberMetrics:{alignSelf:'stretch',flexDirection:'row',alignItems:'flex-end',gap:2},
 metricGrid:{flex:1,minWidth:0,gap:2},
 metric:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:2},
 metricLabel:{fontSize:10,color:'#A3B2C4',flexShrink:1},
 metricValue:{fontSize:10,color:'#EDF2F7',fontWeight:'700',fontVariant:['tabular-nums']},
 companionArt:{width:28,height:28,alignSelf:'flex-end'},
 emblem:{width:32,height:32},
 memberName:{...typography.caption,color:'#F4E3BB',fontWeight:'700'},
 roleLabel:{...typography.caption,color:'#A3B2C4'},
 hpTrack:{alignSelf:'stretch',height:6,borderRadius:3,backgroundColor:'rgba(255,255,255,.12)',overflow:'hidden'},
 hpFill:{height:'100%',backgroundColor:'#5FB36B'},
 hpLow:{backgroundColor:'#D9534F'},
 flash:{...StyleSheet.absoluteFill,backgroundColor:'#FFF1C9'},
 results:{position:'absolute',maxHeight:'82%',left:spacing.lg,right:spacing.lg,bottom:spacing.xl,padding:spacing.lg,gap:spacing.sm,borderRadius:radii.lg,
  backgroundColor:C.panelRaised,borderWidth:1,borderColor:C.lineStrong},
 companionBreakdown:{padding:spacing.sm,borderRadius:radii.sm,backgroundColor:C.panel2,gap:2},
 resultScroll:{gap:spacing.sm},resultMember:{borderTopWidth:1,borderTopColor:C.lineStrong,paddingTop:spacing.xs,gap:2},
 resultsTitle:{...typography.title,color:C.text},
 resultRow:{flexDirection:'row',justifyContent:'space-between',gap:spacing.sm,minHeight:touchTargetMin/2},
 resultLabel:{...typography.body,color:C.muted},
 resultValue:{...typography.bodyStrong,color:C.text},
 honorsTitle:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:1,marginTop:spacing.sm},
 honorName:{...typography.bodyStrong,color:C.accent},
});}
