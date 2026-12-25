import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {ordinalText} from '../i18n/context-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,AppState,Image,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useGameplayText} from '../i18n/gameplay';
import {useMusicOverride} from '../storage/audio';
import {displayStat} from '../core/stat-display';
import type {RegionalCombatResultV1} from '../online/regional-combat';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';
import {GameModalSurface} from './GameModalSurface';
import {RegionArtwork} from './RegionArtwork';
import {SandstormOverlay,type SandstormStrength} from './SandstormOverlay';

type Cue=RegionalCombatResultV1['result']['replayCues'][number];
const ratio=(current:number,max:number)=>Math.max(0,Math.min(100,current/Math.max(1,max)*100));

/** Replays a settled Sand Tyrant attempt from the server's key moments. The sandstorm
 * builds with his phases. The outcome stays hidden until the replay ends or is skipped. */
export function SandTyrantBattleModal({result,reduceMotion,describe,outcome,onClose}:{result:RegionalCombatResultV1['result'];reduceMotion:boolean;describe:(cue:Cue)=>string;outcome:string;onClose:()=>void}){
  const {gt,gl}=useGameplayText();
  const language=useGameLanguage();
  useMusicOverride('boss');
  const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
  const duration=Math.max(1,result.durationMs),simPerRealMs=duration/Math.min(38_000,Math.max(12_000,duration));
  const [playhead,setPlayhead]=useState(0);
  const shake=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    let lastTick=Date.now();setPlayhead(0);
    // Pause when backgrounded and clamp stalled ticks so leaving the app cannot skip the fight.
    const id=setInterval(()=>{
      const now=Date.now(),delta=Math.max(0,Math.min(250,now-lastTick));lastTick=now;
      if(AppState.currentState!=='background'&&AppState.currentState!=='inactive')
        setPlayhead(previous=>Math.min(duration,previous+delta*simPerRealMs));
    },80);
    return()=>clearInterval(id);
  },[duration,simPerRealMs]);
  const finished=playhead>=duration;
  const visible=useMemo(()=>result.replayCues.filter(cue=>cue.atMs<=playhead),[result.replayCues,playhead]);
  const phase=Math.min(3,1+visible.filter(cue=>cue.type==='phase').length) as SandstormStrength;
  useEffect(()=>{
    if(phase===1||reduceMotion)return;
    const jolt=(toValue:number)=>Animated.timing(shake,{toValue,duration:60,useNativeDriver:true});
    const rumble=Animated.sequence(Array.from({length:phase===3?5:2},()=>[jolt(phase===3?6:3),jolt(phase===3?-6:-3)]).flat().concat(jolt(0)));
    rumble.start();return()=>{rumble.stop();shake.setValue(0);};
  },[phase,reduceMotion,shake]);
  // Attempts resolved by an older server carry no health readings; then the bars are left out.
  const measured=[...visible].reverse().find(cue=>cue.playerHp!==undefined&&cue.bossHp!==undefined);
  const hasHealth=result.replayCues.some(cue=>cue.playerHp!==undefined);
  const playerHp=finished?result.playerHp:measured?.playerHp??result.playerMaxHp;
  const enemyHp=finished?result.enemyHp:measured?.bossHp??result.enemyMaxHp;
  const banner=[...visible].reverse().find(cue=>cue.type==='phase');
  const bar=(name:string,current:number,max:number,color:string)=><View style={s.barBlock}>
    <View style={s.row}><Text style={s.barLabel}>{name}</Text>{hasHealth||finished?<Text style={s.barValue}>{displayStat(current).toLocaleString()} / {displayStat(max).toLocaleString()} {gl('HP')}</Text>:null}</View>
    {hasHealth||finished?<View style={s.track}><View style={[s.fill,{width:`${ratio(current,max)}%`,backgroundColor:color}]}/></View>:null}
  </View>;
  // Back and Escape cannot close the fight early; Skip and Continue are explicit.
  return <GameModalSurface visible presentation="dialog" reduceMotion={reduceMotion} onClose={()=>{if(finished)onClose();}} dismissOnBackdrop={false} backdropLabel={gt("Story boss battle")} surfaceStyle={s.modal}>
    <View style={s.content}>
      <View style={s.row}><Text accessibilityRole="header" style={s.title}>{gl('The Sand Tyrant')}</Text><Text style={s.phase}>{ordinalText(language,'phase',gt("PHASE"),phase)}</Text></View>
      <Animated.View style={[s.arena,{transform:[{translateX:shake}]}]}>
        <RegionArtwork regionId="TYRANTS_CROWN"/>
        <Image source={require('../../assets/trial-enemies/humans-v2/buried-tyrant.webp')} style={s.boss} resizeMode="contain" accessible={false}/>
        <SandstormOverlay strength={phase} reduceMotion={reduceMotion}/>
        {banner&&!finished?<View style={s.banner}><Text style={s.bannerText}>{gl(banner.abilityName??'')}</Text></View>:null}
        {finished?<View style={s.banner}><Text style={[s.bannerText,{color:result.victory?C.good:C.bad}]}>{result.victory?gt("VICTORY"):gt("DEFEAT")}</Text></View>:null}
      </Animated.View>
      {bar(gl('The Sand Tyrant'),enemyHp,result.enemyMaxHp,C.bad)}
      {bar(result.playerName,playerHp,result.playerMaxHp,C.good)}
      <ScrollView style={s.log} contentContainerStyle={s.logContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {finished?<Text style={s.outcome}>{outcome}</Text>:null}
        {[...visible].reverse().slice(0,5).map((cue,index)=><Text key={cue.atMs+':'+cue.type+':'+index} style={s.logRow}>{describe(cue)}</Text>)}
      </ScrollView>
      <GameButton title={finished?gt("Continue"):gl('Skip')} tone={finished?'primary':'secondary'} onPress={finished?onClose:()=>setPlayhead(duration)}/>
    </View>
  </GameModalSurface>;
}

function styles(C:ThemeColors){return StyleSheet.create({
  modal:{maxHeight:'94%',overflow:'hidden',padding:0,borderColor:C.lineStrong,backgroundColor:C.bg},content:{padding:spacing.md,gap:spacing.sm},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},title:{...typography.title,color:C.text,flex:1},
  phase:{...typography.caption,color:C.warning,fontWeight:'900',letterSpacing:1},
  arena:{height:230,overflow:'hidden',borderRadius:radii.md,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'flex-end'},boss:{width:170,height:190},
  banner:{position:'absolute',top:10,left:10,right:10,paddingVertical:6,borderRadius:radii.sm,backgroundColor:'rgba(35,22,8,.88)',alignItems:'center'},
  bannerText:{...typography.bodyStrong,color:'#f3dcae'},
  barBlock:{gap:3},barLabel:{...typography.caption,color:C.text,fontWeight:'900'},barValue:{...typography.caption,color:C.muted,fontVariant:['tabular-nums']},
  track:{height:9,borderRadius:99,overflow:'hidden',backgroundColor:C.panel2},fill:{height:'100%'},
  log:{height:96},logContent:{gap:3},logRow:{...typography.caption,color:C.muted},outcome:{...typography.bodyStrong,color:C.text},
});}
