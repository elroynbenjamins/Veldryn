import {Animated,Easing,Image,Pressable,Platform,StyleSheet,Text,View} from 'react-native';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {GameState} from '../core/types';
import type {MonsterDef} from '../content/monsters';
import {combatBaselineProjection} from '../core/balance-projection';
import {combatSustainProjection} from '../core/game';
import {useLiveHuntProjection} from './useLiveHuntProjection';
import {liveHuntNarration} from '../core/combat-narration';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {companionCombatContribution} from '../core/combat-companions';
import {dungeonCombatClassFx} from '../core/dungeon-combat-fx';
import {huntStrikePresentation} from '../core/hunt-strike-presentation';
import {itemDef} from '../content/items';
import {formatGameNumber} from '../core/number-format';
import {displayStat,displayStatPrecise} from '../core/stat-display';
import {useGameTheme} from '../theme/ThemeContext';
import {COMBAT_ARROW,COMBAT_FX,PIXEL_UNIT} from '../theme/pixel-scene-assets';
import {battleText} from '../i18n/battle';
import {progressionT} from '../i18n/progression';
import {HeroSprite,Landscape,Familiar} from './LivingScene';
import {HuntBelt} from './HuntBelt';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {HuntAbilityCues} from './HuntAbilityCues';

import {PixelFx,SpriteFrames} from './anim/SpriteFrames';
import {useLoopProgress,useMotionEnabled} from './anim/motion';
import {SceneWeather} from './SceneWeather';
import {gatheringSceneBiome} from '../core/gathering-scene';

const BOLT_SHEET={frameWidth:COMBAT_FX.bolt.frameSize,frameHeight:COMBAT_FX.bolt.frameSize,frames:COMBAT_FX.bolt.frames,durationsMs:[1,1,1,1]};

/** An encounter preview with character-specific reward estimates when available. */
export function HuntingPreview({state,monster,regionId,sceneOnly=false,paused=false,showVitals=false,hideRewards=false}:{state:GameState;monster:MonsterDef;regionId:string;sceneOnly?:boolean;paused?:boolean;showVitals?:boolean;hideRewards?:boolean}){
 const C=useGameTheme(),sustain=useMemo(()=>monster.boss?undefined:combatSustainProjection(state,monster.id,1,{}),[state,monster.id,monster.boss]);
 const pace=sustain?{killsPerHour:sustain.killsPerHour,xpPerHour:sustain.xpPerHour,goldPerHour:sustain.goldPerHour}:combatBaselineProjection(monster);
 const active=state.activity?.kind==='combat'&&state.activity.targetId===monster.id;
 const {clock,fight}=useLiveHuntProjection(state,active,paused);
 const lastHit=!paused&&!fight?.searching&&fight?.lastHit&&clock-fight.lastHit.atMs<3500?fight.lastHit:undefined;
 const recentSkillEffects=active&&!paused&&!fight?.searching?(fight?.lastSkillEffects??[]).filter(effect=>clock-effect.atMs>=0&&clock-effect.atMs<2700).slice(-2):[];
 const equippedCompanion=useMemo(()=>{
  const contribution=companionCombatContribution(state);
  return contribution.contributionPct>0?COMBAT_COMPANIONS.find(def=>def.id===state.character?.equippedCombatCompanionId):undefined;
 },[state]);
 // Every effect below replays a strike the hit projection already resolved. Nothing here
 // rolls damage, predicts an outcome or delays the hunt.
 const [expanded,setExpanded]=useState(false);
 const [staticView,setStaticView]=useState(false);
 const motion=useMotionEnabled(state.settings.reduceMotion||staticView,!paused);
 const animate=active&&motion;
 const support=recentSkillEffects.slice().reverse().find(e=>e.kind!=='damage');
 const cast=recentSkillEffects.slice().reverse().find(e=>e.kind==='damage');
 const strike=useMemo(()=>huntStrikePresentation(dungeonCombatClassFx(state.character?.classId)),[state.character?.classId]);
 const lastAnimatedHitAtMs=useRef<number|undefined>(undefined);
 const playerImpact=useRef(new Animated.Value(0)).current,enemyImpact=useRef(new Animated.Value(0)).current;
 const missFloat=useRef(new Animated.Value(0)).current;
 const playerStrike=useRef(new Animated.Value(0)).current,enemyStrike=useRef(new Animated.Value(0)).current;
 const shake=useRef(new Animated.Value(0)).current,presence=useRef(new Animated.Value(1)).current;
 const [arenaWidth,setArenaWidth]=useState(0);
 useEffect(()=>{
  const hit=lastHit;
  if(!active||!animate||!hit){for(const value of [playerImpact,enemyImpact,playerStrike,enemyStrike,shake,missFloat]){value.stopAnimation();value.setValue(0);}return;}
  // The replay cursor retains the previous strike while searching for the next
  // monster. Do not replay that old strike as a phantom opening attack.
  if(lastAnimatedHitAtMs.current===hit.atMs)return;
  lastAnimatedHitAtMs.current=hit.atMs;
  const byPlayer=hit.actor==='player';
  // A missed attack animates its attacker but never flashes, recoils, or
  // plays impact FX on the monster.
  const impact=byPlayer?(hit.missed?missFloat:enemyImpact):playerImpact,attack=byPlayer?playerStrike:enemyStrike;
  // A shot or spell lands after its flight; a melee blow lands at the end of the lunge.
  const landsAfterMs=byPlayer?strike.travelMs:90;
  // An alternating strike may interrupt the previous fade. Clear BOTH sides
  // or the interrupted impact flash / recoil can remain frozen on screen.
  for(const value of [playerImpact,enemyImpact,playerStrike,enemyStrike,shake,missFloat]){value.stopAnimation();value.setValue(0);}
  const animation=Animated.parallel([
   Animated.timing(attack,{toValue:1,duration:byPlayer?strike.attackMs:300,easing:Easing.linear,useNativeDriver:true}),
   Animated.sequence([
    Animated.delay(landsAfterMs),
    Animated.timing(impact,{toValue:1,duration:1,useNativeDriver:true}),
    Animated.timing(impact,{toValue:0,duration:680,easing:Easing.out(Easing.quad),useNativeDriver:true}),
   ]),
   ...(byPlayer&&hit.critical?[Animated.sequence([
    Animated.delay(landsAfterMs),
    Animated.timing(shake,{toValue:2,duration:40,useNativeDriver:true}),
    Animated.timing(shake,{toValue:-2,duration:50,useNativeDriver:true}),
    Animated.timing(shake,{toValue:1,duration:40,useNativeDriver:true}),
    Animated.timing(shake,{toValue:0,duration:50,useNativeDriver:true}),
   ])]:[]),
  ]);
  animation.start();
  return()=>animation.stop();
 },[active,animate,fight?.searching,lastHit?.atMs,lastHit?.actor,lastHit?.critical,lastHit?.missed,strike,playerImpact,enemyImpact,playerStrike,enemyStrike,shake,missFloat]);
 // The enemy steps in when an encounter is found and falls away when it is defeated.
 const searching=!!fight?.searching;
 useEffect(()=>{
  if(!animate){presence.stopAnimation();presence.setValue(searching?0:1);return;}
  const animation=Animated.timing(presence,{toValue:searching?0:1,duration:searching?240:280,easing:Easing.out(Easing.quad),useNativeDriver:true});
  animation.start();
  return()=>animation.stop();
 },[searching,animate,presence]);
 const kills=fight?.cursor.projected.activity?.sessionKills??0,seenKills=useRef<number|undefined>(undefined);
 const [defeatKey,setDefeatKey]=useState<number|undefined>(undefined);
 useEffect(()=>{
  // Only a kill that happens while this view is open plays the defeat burst.
  if(!paused&&seenKills.current!==undefined&&kills>seenKills.current)setDefeatKey(kills);
  seenKills.current=active?kills:undefined;
  if(!active||paused)setDefeatKey(undefined);
 },[kills,active,paused]);
 const idle=useLoopProgress(2_200,motion);
 const number=(value:number)=>formatGameNumber(Math.round(value),state.settings.numberMode,state.settings.language);
 const hpText=(value:number)=>number(displayStat(value));
 // Show real fractional damage ticks precisely, on the same tenfold UI scale.
 const damageText=(value:number)=>displayStatPrecise(value);
 // Zero-damage defended strikes are not negative damage or an accuracy miss.
 const damageFloat=(value:number)=>value>0?`−${damageText(value)}`:'0';
 const font=Platform.OS==='web'?'system-ui':Platform.OS==='android'?'sans-serif':'System';
 const tr=(text:string,params?:Record<string,string|number>)=>battleText(state.settings.language,text,params);
 const narration=fight&&!fight.searching&&state.character?liveHuntNarration({classId:state.character.classId,monster,nowMs:clock,startedAtMs:state.activity?.startedAtMs??clock,lastHit:fight.lastHit,stoppedReason:fight.stoppedReason,playerHp:fight.playerHp,playerMaxHp:fight.playerMaxHp,enemyHp:fight.enemyHp,enemyMaxHp:fight.enemyMaxHp,damageText}):undefined;
 const playerHitKey=lastHit?.actor==='player'&&!lastHit.missed?lastHit.atMs:undefined,enemyHitKey=lastHit?.actor==='enemy'?lastHit.atMs:undefined;
 const critical=lastHit?.actor==='player'&&lastHit.critical;
 const accent=strike.accent==='gold'?C.warning:strike.accent==='cyan'?C.info:strike.accent==='danger'?C.bad:strike.accent==='violet'?C.special:C.good;
 const flight=Math.max(0,arenaWidth*.5-24);
 return <View style={{borderWidth:1,borderColor:C.line,borderRadius:16,overflow:'hidden',backgroundColor:C.panel}}>
  <View style={{height:sceneOnly?208:246,justifyContent:'flex-end',paddingBottom:sceneOnly?14:22}}>
   <Landscape regionId={regionId} enabled={motion} environment={active?state.activity?.environment:undefined}/>
   <View style={{position:'absolute',top:0,left:0,right:0,paddingVertical:9,paddingHorizontal:14,paddingRight:46,backgroundColor:'#07101ebd',alignItems:'flex-start',gap:1}}><Text numberOfLines={1} style={{fontFamily:'serif',color:'#ffe2a6',fontSize:20,fontWeight:'700'}}>{monster.name}</Text><Text numberOfLines={1} style={{fontFamily:font,color:'#BAC3CA',fontSize:12}}>{active?tr(fight?.stoppedReason?'Combat stopped':fight?.searching?'Searching for an encounter...':'Live combat'):'Lv '+monster.level+' · HP '+hpText(monster.hp)+' · ATK '+hpText(monster.attack)+' · DEF '+hpText(monster.defense)}</Text></View>
   {!sceneOnly&&<Pressable accessibilityRole="switch" accessibilityLabel="Battery saver" accessibilityState={{checked:staticView}} onPress={()=>setStaticView(v=>!v)} style={{position:'absolute',top:4,right:0,width:44,height:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:'#80e8d1',fontSize:18}}>{staticView?'▶':'Ⅱ'}</Text></Pressable>}
   <Animated.View onLayout={event=>{const width=Math.round(event.nativeEvent.layout.width);setArenaWidth(current=>current===width?current:width);}} style={{flexDirection:'row',alignItems:'flex-end',justifyContent:'space-around',paddingHorizontal:6,gap:8,transform:[{translateX:shake}]}}>
    <View style={{flex:1,alignItems:'center',gap:5}}><View pointerEvents="none" style={{position:'absolute',bottom:4,width:78,height:12,borderRadius:39,backgroundColor:'rgba(0,0,0,.42)'}}/><Animated.View style={{padding:5,position:'relative',transform:[
      {translateX:playerStrike.interpolate({inputRange:[0,.18,.45,1],outputRange:[0,-strike.windUpPx,strike.projectile?strike.lungePx:Math.max(strike.lungePx,flight-58),0]})},
      {translateX:playerImpact.interpolate({inputRange:[0,1],outputRange:[0,-5]})},
      {translateY:idle.interpolate({inputRange:[0,.5,1],outputRange:[0,-2,0]})},
     ]}}>
      <HeroSprite classId={state.character!.classId} size={sceneOnly?84:104}/>
      {equippedCompanion?<View style={{position:'absolute',bottom:3,left:-18}}><Familiar id={equippedCompanion.id}/></View>:null}
      <View style={fx.center} pointerEvents="none">
       <PixelFx name="heal" color={C.good} eventKey={support&&support.kind!=='shield'?support.atMs:undefined} enabled={animate}/>
       <PixelFx name="ward" color={C.info} eventKey={support?.kind==='shield'?support.atMs:lastHit?.actor==='enemy'&&lastHit.damage===0?enemyHitKey:undefined} enabled={animate}/>
       <PixelFx name="burst" color={C.accent} eventKey={defeatKey} enabled={animate}/>
      </View><Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderRadius:50,backgroundColor:'#FF8995',opacity:playerImpact.interpolate({inputRange:[0,1],outputRange:[0,.35]})}]}/>
      {strike.castGlow?<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderRadius:50,borderWidth:2,borderColor:accent,opacity:playerStrike.interpolate({inputRange:[0,.15,.6,1],outputRange:[0,.9,.5,0]}),transform:[{scale:playerStrike.interpolate({inputRange:[0,1],outputRange:[.92,1.14]})}]}]}/>:null}
      <View pointerEvents="none" style={[fx.center,{transform:[{scaleX:-1}]}]}><PixelFx name="slash" color={C.bad} eventKey={enemyHitKey} delayMs={90} enabled={animate}/></View>
      <Animated.View pointerEvents="none" style={{position:'absolute',top:9,left:-6,right:-6,alignItems:'center',opacity:playerImpact,transform:[{translateY:playerImpact.interpolate({inputRange:[0,1],outputRange:[-18,0]})}]}}><Text style={{fontSize:16,fontWeight:'900',color:'#FF8995',textShadowColor:'#210809',textShadowRadius:4}}>{lastHit?.actor==='enemy'?damageFloat(lastHit.damage):null}</Text></Animated.View></Animated.View></View>
    <Animated.View style={{flex:1,alignItems:'center',gap:5,position:'relative',transform:[
      {translateX:enemyStrike.interpolate({inputRange:[0,.18,.45,1],outputRange:[0,3,-Math.max(9,flight-62),0]})},
      {translateX:enemyImpact.interpolate({inputRange:[0,1],outputRange:[0,strike.targetRecoilPx]})},
     ]}}><View pointerEvents="none" style={{position:'absolute',bottom:3,width:96,height:12,borderRadius:48,backgroundColor:'rgba(0,0,0,.42)'}}/><Animated.View style={{opacity:fight?.searching?(animate?idle.interpolate({inputRange:[0,.5,1],outputRange:[.55,.9,.55]}):.8):presence.interpolate({inputRange:[0,1],outputRange:[0,1]}),transform:[{translateY:presence.interpolate({inputRange:[0,1],outputRange:[12,0]})},{translateY:idle.interpolate({inputRange:[0,.5,1],outputRange:[-2,0,-2]})},{scaleX:-1}]}}><MonsterPortraitFrame monster={monster} size={sceneOnly?88:108} framed={false} silhouette={!!fight?.searching} reduceMotion={state.settings.reduceMotion}/></Animated.View>
      <View pointerEvents="none" style={fx.center}><PixelFx name={critical?'crit':strike.impactFx} color={critical?C.warning:accent} eventKey={playerHitKey} delayMs={strike.travelMs} durationMs={critical?460:360} enabled={animate}/></View>
      <View pointerEvents="none" style={fx.center}><PixelFx name="burst" color={accent} eventKey={cast?.atMs} enabled={animate}/><PixelFx name="smash" color={C.warning} eventKey={defeatKey} durationMs={420} enabled={animate}/></View>
      <Animated.View pointerEvents="none" style={{position:'absolute',top:12,left:-4,right:-4,alignItems:'center',opacity:lastHit?.missed?missFloat:enemyImpact,transform:[{translateY:(lastHit?.missed?missFloat:enemyImpact).interpolate({inputRange:[0,1],outputRange:[-20,0]})},{scale:enemyImpact.interpolate({inputRange:[0,.75,1],outputRange:[1,1,critical?1.3:1.1]})}]}}><Text style={{fontSize:critical?20:17,fontWeight:'900',color:lastHit?.missed?'#D1D8DE':critical?'#FFF1AD':'#FFDA8F',textShadowColor:'#241306',textShadowRadius:4}}>{lastHit?.actor==='player'?(lastHit.missed?tr('MISS'):`${damageFloat(lastHit.damage)}${lastHit.damage>0&&lastHit.critical?'!':''}`):null}</Text></Animated.View></Animated.View>
    {/* A ranged or spell strike visibly crosses the gap before it lands. */}
    {animate&&strike.projectile&&flight>0?<Animated.View pointerEvents="none" style={{position:'absolute',left:'25%',top:'46%',opacity:playerStrike.interpolate({inputRange:[0,.02,strike.travelMs/strike.attackMs,Math.min(1,strike.travelMs/strike.attackMs+.02)],outputRange:[0,1,1,0],extrapolate:'clamp'}),transform:[{translateX:playerStrike.interpolate({inputRange:[0,strike.travelMs/strike.attackMs],outputRange:[0,flight],extrapolate:'clamp'})}]}}>
     {strike.projectile==='arrow'
      ?<Image source={COMBAT_ARROW.source} fadeDuration={0} resizeMode="stretch" style={{width:COMBAT_ARROW.width*PIXEL_UNIT,height:COMBAT_ARROW.height*PIXEL_UNIT}}/>
      :<View style={{width:BOLT_SHEET.frameWidth*PIXEL_UNIT,height:BOLT_SHEET.frameHeight*PIXEL_UNIT}}>
        <SpriteFrames sheet={{...BOLT_SHEET,source:COMBAT_FX.bolt.tint}} progress={playerStrike} tintColor={accent} style={fx.layer}/>
        <SpriteFrames sheet={{...BOLT_SHEET,source:COMBAT_FX.bolt.core}} progress={playerStrike} style={fx.layer}/>
       </View>}
    </Animated.View>:null}
   </Animated.View>
  </View>
  {(!sceneOnly||showVitals)&&fight?<View style={{paddingHorizontal:12,paddingVertical:8,flexDirection:'row',gap:12,borderTopWidth:1,borderColor:C.line,backgroundColor:C.panel}}>
   {[{id:'player',label:state.character?.name??'You',hp:fight.playerHp,max:fight.playerMaxHp,color:C.good,available:true},{id:'enemy',label:monster.name,hp:fight.enemyHp,max:fight.enemyMaxHp,color:C.bad,available:!fight.searching&&!fight.stoppedReason}].map(row=><View key={row.id} style={{flex:1,minWidth:0,gap:3}}>
    <Text numberOfLines={1} style={{fontFamily:font,color:C.text,fontSize:11,fontWeight:'700'}}>{row.label}</Text>
    <Text numberOfLines={1} style={{fontFamily:font,color:C.muted,fontSize:11,fontVariant:['tabular-nums']}}>{row.available?hpText(row.hp)+' / '+hpText(row.max):'—'}</Text>
    <View accessible={row.available} accessibilityRole={row.available?'progressbar':undefined} accessibilityLabel={row.label+' HP'} accessibilityValue={row.available?{min:0,max:Math.max(1,row.max),now:Math.max(0,Math.min(row.max,row.hp))}:undefined} style={{height:6,borderRadius:3,overflow:'hidden',backgroundColor:C.line}}>
     <View style={{height:'100%',width:(row.available?Math.max(0,Math.min(100,row.hp/Math.max(1,row.max)*100)):0)+'%' as `${number}%`,backgroundColor:row.color}}/>
    </View>
   </View>)}
  </View>:null}
  {!sceneOnly&&fight?<View style={{paddingHorizontal:10,paddingBottom:8,gap:4,backgroundColor:C.panel}}>
   <HuntBelt state={state} clock={clock} effects={fight.lastSkillEffects??[]} searching={!!fight.searching} supportReady={fight.cursor.projected.activity?.compactSupportCooldownsV2}/>
   <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={{minHeight:36,justifyContent:'center'}}>
    <Text numberOfLines={1} style={{color:C.accent,textAlign:'center',fontSize:12,fontWeight:'700'}}>{tr('Combat details')} {expanded?'⌃':'⌄'}</Text>
   </Pressable>
   {expanded?<View style={{gap:6}}>
   <HuntAbilityCues effects={recentSkillEffects} language={state.settings.language} classId={state.character!.classId} formatAmount={damageText}/>
   {narration&&!fight.stoppedReason&&!fight.searching?<Text accessibilityLiveRegion={narration.hit?'polite':'none'} numberOfLines={2} style={{fontFamily:font,fontSize:12,lineHeight:17,fontWeight:narration.hit?'700':'600',color:narration.tone==='danger'?C.bad:narration.tone==='accent'?C.accent:C.muted}}>
    {tr(narration.key,narration.params)}{narration.critical&&fight.lastHit?.actor==='player'?` · ${tr('CRITICAL!')}`:''}
   </Text>:null}
    {equippedCompanion?<Text numberOfLines={1} style={{fontFamily:font,fontSize:10,color:C.muted}}>{tr('COMPANION · PASSIVE BONUS')} · {equippedCompanion.name}</Text>:null}
   </View>:null}
  </View>:null}
  {!sceneOnly&&!monster.boss&&!hideRewards?<View accessibilityLabel={progressionT(state.settings.language,sustain?'ESTIMATED REWARDS':'BASELINE REWARDS')} style={{margin:8,marginTop:0,padding:11,gap:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel}}>
   <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6}}>{[[pace.killsPerHour,'kills/hr'],[pace.xpPerHour,'XP/hr'],[pace.goldPerHour,'Gold/hr']].map(([value,label],index)=><Text key={label} style={{fontFamily:font,color:C.text,fontWeight:'600',fontSize:13}}>{index?'·  ':''}~{number(value as number)} {label}</Text>)}</View>
   <Text style={{fontFamily:font,color:C.muted,fontSize:11,lineHeight:15,textAlign:'center'}}>{sustain?.foodId?`${itemDef(sustain.foodId).name} · ~${sustain.foodPerHour.toFixed(1)} food/hr`:progressionT(state.settings.language,'Equip cooked food for sustained hunts.')}</Text>
  </View>:null}
 </View>;
}
const fx=StyleSheet.create({
 center:{position:'absolute',left:0,right:0,top:0,bottom:0,alignItems:'center',justifyContent:'center'},
 layer:{position:'absolute',left:0,top:0},
});
