import {ordinalText} from '../i18n/context-text';
import {contextText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {useGameplayText,type GameplayKey} from '../i18n/gameplay';
import {textA} from '../i18n/screen-copy-a';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useMusicOverride} from '../storage/audio';
import {Animated,AppState,Easing,Image,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {MONSTERS} from '../content/monsters';
import {ITEMS} from '../content/items';
import {displayStat} from '../core/stat-display';
import {WORLD_ZONES} from '../content/world-map';
import type {GameState} from '../core/types';
import type {FallenKnightBattleResult,StoryBossEvent} from '../core/story-boss';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {CharacterPortrait} from './CharacterVisual';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {RegionArtwork} from './RegionArtwork';
import {GameButton} from './GameButton';
import {GameModalSurface} from './GameModalSurface';
import {CombatEffectShape} from './CombatAttackSprite';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {battleText} from '../i18n/battle';
import {storyBossPlaybackEvents} from '../core/story-boss-playback';
import {storyBossRewardDisplay,type StoryBossLootDisplay} from '../core/story-boss-reward-display';
import {ItemArtwork} from './ItemArtwork';
import {GoldIcon} from './GoldIcon';
import {rarityMeta} from '../core/item-rarity';

function pct(current:number,max:number){return Math.max(0,Math.min(100,max>0?current/max*100:0));}
function timeLabel(ms:number){return `${(Math.max(0,ms)/1000).toFixed(1)}s`;}

/** Only legacy replays drank potions; talents, gems and lifesteal emit their own named heals. */
const isPotionHeal=(event:StoryBossEvent)=>event.type==='heal'&&event.label==='Healing potion';

export function StoryBossBattleModal({state,battle,message,onClose}:{state:GameState;battle:FallenKnightBattleResult;message:string;onClose:()=>void}){
 const {gt,gl,language}=useGameplayText();
  useMusicOverride('boss');
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),monster=MONSTERS.find(row=>row.id==='FALLEN_KNIGHT')!,region=WORLD_ZONES.find(row=>row.name==="King's Road");
  const reduceMotion=state.settings.reduceMotion;
  const classTint=state.character?CLASS_ICON_ACCENT[state.character.classId]:C.accent;
  const playbackRealMs=Math.min(38_000,Math.max(12_000,battle.durationMs));
  const simPerRealMs=battle.durationMs/playbackRealMs;
  const [playhead,setPlayhead]=useState(0);
  const enemyImpact=useRef(new Animated.Value(0)).current,playerImpact=useRef(new Animated.Value(0)).current,phasePulse=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    let lastTick=Date.now();setPlayhead(0);
    // Pause when backgrounded and clamp stalled JS ticks so leaving the app cannot skip the fight.
    const id=setInterval(()=>{
      const now=Date.now(),delta=Math.max(0,Math.min(250,now-lastTick));lastTick=now;
      if(AppState.currentState!=='background'&&AppState.currentState!=='inactive')
        setPlayhead(previous=>Math.min(battle.durationMs,previous+delta*simPerRealMs));
    },80);
    return()=>clearInterval(id);
  },[battle.durationMs,simPerRealMs]);
  // Retroactive telegraphs retain their labels, but must never reveal HP from
  // an attack that has not yet appeared in the on-screen replay.
  const playbackEvents=useMemo(()=>storyBossPlaybackEvents(battle),[battle]);
  const visible=useMemo(()=>playbackEvents.filter(event=>event.atMs<=playhead),[playbackEvents,playhead]);
  const current=visible[visible.length-1]??playbackEvents[0];
  const previous=visible.length>1?visible[visible.length-2]:undefined;
  const finished=playhead>=battle.durationMs;
  const bossHp=current?.bossHp??battle.bossMaxHp,playerHp=current?.playerHp??battle.playerMaxHp;
  const phase=current?.phase??1;
  const recent=visible.filter(event=>!['battle_start'].includes(event.type)).slice(-4).reverse();
  // Follow events that have actually played; do not reveal the precomputed fight totals.
  const potionsUsedSoFar=visible.filter(isPotionHeal).length;
  const phasesReachedSoFar=Math.min(3,1+visible.filter(event=>event.type==='phase').length);

  useEffect(()=>{
    if(!current||current===previous||reduceMotion)return;
    const pulse=(value:Animated.Value)=>{value.setValue(0);Animated.sequence([
      Animated.timing(value,{toValue:1,duration:90,easing:Easing.out(Easing.quad),useNativeDriver:true}),
      Animated.timing(value,{toValue:0,duration:380,easing:Easing.out(Easing.cubic),useNativeDriver:true}),
    ]).start();};
    if(current.type==='player_hit')pulse(enemyImpact);
    if(current.type==='boss_hit')pulse(playerImpact);
    if(current.type==='phase')pulse(phasePulse);
  },[current?.atMs,current?.type,enemyImpact,phasePulse,playerImpact,previous,reduceMotion]);

  const flash=(value:Animated.Value)=>value.interpolate({inputRange:[0,.12,1],outputRange:[0,.72,0]});
  const floatY=(value:Animated.Value)=>value.interpolate({inputRange:[0,1],outputRange:[0,-26]});
  const slashOpacity=enemyImpact.interpolate({inputRange:[0,.08,.55,1],outputRange:[0,1,.55,0]});
  const slashScale=enemyImpact.interpolate({inputRange:[0,.18,1],outputRange:[.2,1,1.18]});
  const shake=playerImpact.interpolate({inputRange:[0,.2,.45,.7,1],outputRange:[0,3,-3,1,0]});
  const phaseScale=phasePulse.interpolate({inputRange:[0,1],outputRange:[1,1.025]});
  const telegraph=current?.type==='telegraph'?current:undefined;
  const damageEvent=current?.type==='player_hit'||current?.type==='boss_hit'?current:undefined;

  // Android Back and accessibility Escape cannot bypass the fight; Continue unlocks after the full timeline.
  const closeAfterBattle=()=>{if(finished)onClose();};
  const eventText=(event:StoryBossEvent)=>{
    if(event.type==='player_hit')return event.skillKind==='damage'
      ?`${battleText(language,event.label)} · ${battleText(language,'SKILL DAMAGE · {amount}',{amount:displayStat(event.amount??0).toLocaleString()})}`
      :textA(language,event.critical?'CRIT · You hit for {amount}':'You hit for {amount}',{amount:displayStat(event.amount??0).toLocaleString()});
    if(event.type==='class_skill')return `${battleText(language,event.label)} · ${battleText(language,event.skillKind==='heal'?'SKILL HEAL · {amount}':'SHIELD · {amount}',{amount:displayStat(event.amount??0).toLocaleString()})}`;
    if(event.type==='boss_hit')return textA(language,event.critical?'CRIT · {name} hits for {amount}':'{name} hits for {amount}',{name:gl(event.label),amount:displayStat(event.amount??0).toLocaleString()});
    if(event.type==='heal'&&!isPotionHeal(event))return `${battleText(language,event.label)} · ${battleText(language,'SKILL HEAL · {amount}',{amount:displayStat(event.amount??0).toLocaleString()})}`;
    if(event.type==='heal')return textA(language,'Healing potion restores {amount} HP',{amount:displayStat(event.amount??0).toLocaleString()});
    if(event.type==='phase'||event.type==='telegraph')return event.label;
    if(event.type==='player_miss'||event.type==='boss_miss')return event.label;
    if(event.type==='victory'||event.type==='defeat')return event.label;
    return event.label;
  };

  // After settlement, replace the combat theatre entirely with a reward-first
  // result. It keeps the same modal footprint and doesn't expose live events early.
  if(finished)return <GameModalSurface visible presentation="dialog" reduceMotion={reduceMotion} onClose={closeAfterBattle} dismissOnBackdrop={false} backdropLabel={gt("Story boss battle")} surfaceStyle={s.modal}>
    <StoryBossResult battle={battle} message={message} onClose={onClose}/>
  </GameModalSurface>;

  return <GameModalSurface visible presentation="dialog" reduceMotion={reduceMotion} onClose={closeAfterBattle} dismissOnBackdrop={false} backdropLabel={gt("Story boss battle")} surfaceStyle={s.modal}>
      <ScrollView style={s.scroll} contentContainerStyle={s.modalContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={s.top}>
          <View><Text style={s.kicker}>{battle.mode==='story'?gt('ASTERFALL STORY BOSS'):gt('WEEKLY REMATCH')}</Text><Text accessibilityRole="header" style={s.title}>{textA(language,'The Fallen Knight')}</Text></View>
          <View style={[s.phaseBadge,phase===3&&s.phaseDanger]}><Text style={s.phaseText}>{language==='zh'?ordinalText(language,'phase',gt("PHASE"),phase):<>{gt("PHASE")} {phase}</>}</Text></View>
        </View>

        <Animated.View style={[s.arena,{transform:[{translateX:shake},{scale:phaseScale}]}]}>
          <RegionArtwork regionId={region?.id??'KINGS_ROAD'}/>
          <View style={s.shade}/>
          {telegraph&&<View style={s.telegraph}><Text style={s.telegraphLabel}>{gt("⚠ TELEGRAPH")}</Text><Text style={s.telegraphText}>{gl(telegraph.label)}</Text></View>}
          <View style={s.combatants}>
            <View style={s.side}>
              <View style={s.portrait}>
                <CharacterPortrait state={state} style={{width:104,height:132}}/>
                <Animated.View pointerEvents="none" style={[s.impactFlash,{opacity:flash(playerImpact)}]}/>
                {damageEvent?.type==='boss_hit'&&<Animated.View pointerEvents="none" style={[s.floatWrap,{opacity:playerImpact,transform:[{translateY:floatY(playerImpact)}]}]}><Text style={s.damageTaken}>{damageEvent.critical?textA(language,'CRIT')+' ':''}−{displayStat(damageEvent.amount??0).toLocaleString()}</Text></Animated.View>}
              </View>
              <Text numberOfLines={1} style={s.name}>{state.character?.name??gt("Adventurer")}</Text>
            </View>

            <View style={s.vsWrap}><Text style={s.vs}>VS</Text><Text style={s.timer}>{timeUnits(language,timeLabel(Math.min(playhead,battle.durationMs)))}</Text></View>

            <View style={s.side}>
              <View style={s.portrait}>
                <MonsterPortraitFrame monster={monster} size={118} active reduceMotion={reduceMotion} framed={false}/>
                <Animated.View pointerEvents="none" style={[s.impactFlash,{opacity:flash(enemyImpact)}]}/>
                <Animated.View pointerEvents="none" style={{position:'absolute',left:38,top:38,opacity:slashOpacity,transform:[{scale:slashScale},{rotate:'-25deg'}]}}><CombatEffectShape kind="slash" color="#f4ce91"/></Animated.View>
                {damageEvent?.type==='player_hit'&&<Animated.View pointerEvents="none" style={[s.floatWrap,{opacity:enemyImpact,transform:[{translateY:floatY(enemyImpact)}]}]}><Text style={damageEvent.critical?s.critDamage:s.damageDealt}>{damageEvent.critical?textA(language,'CRIT')+' ':''}−{displayStat(damageEvent.amount??0).toLocaleString()}</Text></Animated.View>}
              </View>
              <Text style={s.name}>{textA(language,'Fallen Knight')}</Text>
            </View>
          </View>
        </Animated.View>

        <View style={s.bars}>
          <View style={s.barBlock}><View style={s.barHead}><Text style={s.barLabel}>{textA(language,'FALLEN KNIGHT')}</Text><Text style={s.barValue}>{displayStat(bossHp).toLocaleString()} / {displayStat(battle.bossMaxHp).toLocaleString()}</Text></View><View style={s.track}><View style={[s.bossFill,{width:`${pct(bossHp,battle.bossMaxHp)}%` as `${number}%`}]}/></View></View>
          <View style={s.barBlock}><View style={s.barHead}><Text style={s.barLabel}>{state.character?.name?.toUpperCase()??gt("PLAYER")}</Text><Text style={s.barValue}>{displayStat(playerHp).toLocaleString()} / {displayStat(battle.playerMaxHp).toLocaleString()}</Text></View><View style={s.track}><View style={[s.playerFill,{width:`${pct(playerHp,battle.playerMaxHp)}%` as `${number}%`}]}/></View></View>
        </View>

        <View style={s.log}>
          <View style={s.logHead}><Text style={s.logTitle}>{gt("COMBAT FEED")}</Text><Text style={s.logMeta}>{potionsUsedSoFar>0?textA(language,potionsUsedSoFar===1?'{count} potion used':'{count} potions used',{count:potionsUsedSoFar})+' · ':''}{textA(language,'{count}/3 phases',{count:phasesReachedSoFar})}</Text></View>
          {recent.length?recent.map((event,index)=>{
            const classCast=event.type==='class_skill'||event.skillKind==='damage';
            return <View key={event.atMs+':'+event.type+':'+index} style={[s.logRow,classCast&&{borderLeftWidth:3,borderLeftColor:classTint,paddingLeft:5}]}>
              <Text style={s.logTime}>{timeUnits(language,timeLabel(event.atMs))}</Text>
              <Text numberOfLines={2} style={[s.logText,event.type==='telegraph'&&s.warn,event.type==='phase'&&s.phaseLog,event.critical&&s.critLog,classCast&&C.dark&&{color:classTint}]}>{gl(eventText(event))}</Text>
            </View>;
          }):<Text style={s.sub}>{gt("The duel begins…")}</Text>}
        </View>

        <View style={s.actions}><Text style={s.live}>{gt("BATTLE IN PROGRESS")}</Text></View>
      </ScrollView>
  </GameModalSurface>;
}


const bossItemNames=new Map(ITEMS.map(item=>[item.name.toLocaleLowerCase('en'),item]));

function BossLootSection({title,items,accent,complete=false}:{title:GameplayKey;items:StoryBossLootDisplay[];accent:string;complete?:boolean}){
  const {gt,gl}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const {width,fontScale}=useWindowDimensions(),singleColumn=width<330||fontScale>1.25;
  return <View style={s.rewardSection}>
    <View style={s.rewardSectionHead}>
      <Text style={[s.rewardSectionTitle,{color:accent}]}>{gt(title)}</Text>
      {complete?<Text style={[s.rewardComplete,{color:accent,borderColor:accent}]}>{gt("COMPLETE")}</Text>:null}
    </View>
    {items.length?<View style={[s.rewardLootGrid,singleColumn&&s.rewardLootSingleColumn]}>
      {items.map((reward,index)=>{
        const item=reward.itemId?ITEMS.find(row=>row.id===reward.itemId):bossItemNames.get(reward.name.toLocaleLowerCase('en'));
        const rare=item?.rarity&&item.rarity!=='common'?rarityMeta(item.rarity):null;
        return <View key={(reward.itemId??reward.name)+':'+index} accessible accessibilityLabel={`${reward.quantity} ${gl(reward.name)}`} style={[s.rewardLootTile,singleColumn&&s.rewardLootFullTile,rare&&{borderColor:rare.color}]}>
          <View style={s.rewardLootArt}>{item?<ItemArtwork itemId={item.id} size={31}/>:<Text style={s.rewardLootSymbol}>◆</Text>}</View>
          <View style={s.rewardLootText}>
            <Text numberOfLines={singleColumn?3:2} style={s.rewardLootName}>{gl(reward.name)}</Text>
            <Text style={[s.rewardLootQty,rare&&{color:rare.color}]}>×{reward.quantity.toLocaleString()}</Text>
          </View>
        </View>;
      })}
    </View>:<Text style={s.rewardEmpty}>{gt("No bonus item drops this time.")}</Text>}
  </View>;
}

function StoryBossResult({battle,message,onClose}:{battle:FallenKnightBattleResult;message:string;onClose:()=>void}){
  const {gt,gl,language}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const rewards=useMemo(()=>storyBossRewardDisplay(message),[message]);
  const seconds=Math.max(1,Math.round(battle.durationMs/1000));
  const currencies=[
    {key:'gold',label:gt("GOLD"),value:rewards.gold},
    {key:'xp',label:gt("XP"),value:rewards.xp},
    {key:'essence',label:gt("ESSENCE"),value:rewards.essence},
  ].filter(row=>row.value!==null);
  return <View style={s.resultShell}>
    <View style={[s.outcomeHero,battle.won?s.outcomeVictory:s.outcomeDefeat]}>
      <View style={s.outcomeHeroRow}>
        <View style={s.outcomeHeroCopy}>
          <Text style={[s.outcomeKicker,{color:battle.won?C.good:C.bad}]}>{battle.won?gt("✦ BOSS DEFEATED"):gt("BOSS BATTLE ENDED")}</Text>
          <Text accessibilityRole="header" style={s.outcomeTitle}>{battle.won?gt("VICTORY"):gt("DEFEAT")}</Text>
          <Text style={s.outcomeBoss}>{gt("The Fallen Knight")}</Text>
        </View>
        <View style={s.outcomePortrait} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MonsterPortraitFrame monster={MONSTERS.find(row=>row.id==='FALLEN_KNIGHT')!} size={61} framed={false} active={false} reduceMotion/>
        </View>
      </View>
      <View style={s.outcomeDetails}>
        <Text style={s.outcomeDetail}>{battle.mode==='story'?gt("STORY CLEAR"):gt("WEEKLY REMATCH")}</Text>
        {rewards.weeklyClear?<Text style={s.outcomeDetail}>{contextText(language,'bossCleared',gt("CLEAR"))} {rewards.weeklyClear}</Text>:null}
        <Text style={s.outcomeDetail}>{timeUnits(language,seconds+'s')}</Text>
      </View>
    </View>
    <ScrollView style={s.resultScroller} contentContainerStyle={s.rewardBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      {!battle.won?<View style={s.defeatGuidance}><Text style={s.rewardSectionTitle}>{gt("BATTLE SUMMARY")}</Text><Text style={s.rewardGuidanceText}>{gl(message)}</Text></View>:
      !rewards.recognized?<View style={s.defeatGuidance}><Text style={s.rewardSectionTitle}>{gt("REWARDS RECEIVED")}</Text><Text style={s.rewardGuidanceText}>{gl(message)}</Text></View>:
      <>
        {currencies.length?<View style={s.rewardCurrencyRow}>
          {currencies.map(row=><View key={row.key} style={s.rewardCurrencyTile}>
            <Text style={s.rewardCurrencyValue}>+{row.value!.toLocaleString()}</Text>
            <View style={s.rewardCurrencyLabel}>
              {row.key==='gold'?<GoldIcon size={14}/>:<Text style={s.rewardCurrencyMark}>{row.key==='xp'?'✦':'◆'}</Text>}
              <Text style={s.rewardCurrencyText}>{row.label}</Text>
            </View>
          </View>)}
        </View>:null}
        {rewards.bondstones!==null?<View style={s.bondstoneBonus}>
          <Image source={require("../../assets/companion-resources/bondstones.webp")} style={s.bondstoneIcon} resizeMode="contain" accessible={false}/>
          <View style={s.bondstoneCopy}><Text style={s.bondstoneHeading}>{gt("BONUS REWARD")}</Text><Text style={s.bondstoneText}>{gt("Bondstone")}</Text></View>
          <Text style={s.bondstoneValue}>+{rewards.bondstones.toLocaleString()}</Text>
        </View>:rewards.bondstoneCapped?<Text style={s.rewardNote}>{gt("Weekly Bondstone limit reached")}</Text>:null}
        {rewards.bountyCompleted?<BossLootSection title="OATHGLASS BOUNTY" items={rewards.bounty} accent={C.special} complete/>:null}
        {rewards.guaranteed.length?<BossLootSection title="GUARANTEED REWARDS" items={rewards.guaranteed} accent={C.good}/>:null}
        <BossLootSection title="BOSS DROPS" items={rewards.drops} accent={C.accent}/>
      </>}
    </ScrollView>
    <View style={s.resultFooter}><GameButton title={gt("Continue")} style={s.resultContinue} onPress={onClose}/></View>
  </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
  modal:{height:'88%',maxHeight:'94%',overflow:'hidden',padding:0,borderColor:C.lineStrong,backgroundColor:C.bg},scroll:{maxHeight:'100%'},modalContent:{gap:10,padding:12},
  top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  kicker:{...typography.caption,color:C.warning,fontWeight:'900',letterSpacing:1},title:{...typography.hero,color:C.text},
  phaseBadge:{paddingHorizontal:9,paddingVertical:5,borderWidth:1,borderColor:C.info,borderRadius:99,backgroundColor:C.infoSurface},phaseDanger:{borderColor:C.bad,backgroundColor:C.badSurface},phaseText:{fontSize:9,color:C.text,fontWeight:'900',letterSpacing:.7},
  arena:{minHeight:226,overflow:'hidden',borderRadius:radii.md,borderWidth:1,borderColor:C.line,justifyContent:'center'},shade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(4,8,16,.64)'},
  telegraph:{position:'absolute',zIndex:8,top:8,left:10,right:10,paddingVertical:6,paddingHorizontal:9,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:'rgba(45,29,10,.92)',alignItems:'center'},telegraphLabel:{fontSize:8,color:C.warning,fontWeight:'900',letterSpacing:.9},telegraphText:{...typography.bodyStrong,color:C.text},
  combatants:{flexDirection:'row',alignItems:'center',gap:4,paddingTop:34,paddingHorizontal:8},side:{flex:1,minWidth:0,alignItems:'center',gap:4},portrait:{width:'100%',maxWidth:136,height:136,alignItems:'center',justifyContent:'flex-end',overflow:'hidden',position:'relative',borderRadius:34,backgroundColor:'rgba(4,10,18,.66)'},
  impactFlash:{...StyleSheet.absoluteFill,backgroundColor:'rgba(255,238,196,.72)'},slash:{position:'absolute',left:30,top:64,width:76,height:4,borderRadius:4},slashA:{backgroundColor:'#fff0a8',shadowColor:'#ffd36e',shadowOpacity:.9,shadowRadius:5},slashB:{height:3,backgroundColor:'#ffd36e',shadowColor:'#fff0a8',shadowOpacity:.7,shadowRadius:3},spark:{position:'absolute',left:68,top:66,width:6,height:6,borderRadius:3,backgroundColor:'#fff4c7'},
  floatWrap:{position:'absolute',left:0,right:0,top:18,alignItems:'center'},damageDealt:{fontSize:19,lineHeight:23,color:'#ffd36e',fontWeight:'900',textShadowColor:'#120b03',textShadowRadius:3},critDamage:{fontSize:20,lineHeight:24,color:'#fff0a8',fontWeight:'900',textShadowColor:'#a96113',textShadowRadius:5},damageTaken:{fontSize:18,lineHeight:22,color:'#ff8790',fontWeight:'900',textShadowColor:'#180508',textShadowRadius:3},
  name:{...typography.bodyStrong,color:C.text,textAlign:'center'},sub:{...typography.caption,color:C.muted,textAlign:'center'},vsWrap:{width:38,alignItems:'center',gap:4},vs:{...typography.caption,color:C.accent,fontWeight:'900'},timer:{fontSize:8,color:C.muted,fontWeight:'900'},
  bars:{gap:7},barBlock:{gap:3},barHead:{flexDirection:'row',justifyContent:'space-between',gap:8},barLabel:{fontSize:9,color:C.text,fontWeight:'900',letterSpacing:.6},barValue:{fontSize:9,color:C.muted,fontWeight:'800',fontVariant:['tabular-nums']},track:{height:8,overflow:'hidden',borderRadius:99,backgroundColor:C.panel2},bossFill:{height:'100%',backgroundColor:C.bad},playerFill:{height:'100%',backgroundColor:C.good},
  log:{gap:4,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},logHead:{flexDirection:'row',justifyContent:'space-between',gap:8},logTitle:{fontSize:9,color:C.accent,fontWeight:'900',letterSpacing:.7},logMeta:{fontSize:9,color:C.muted,fontWeight:'800'},logRow:{flexDirection:'row',gap:8},logTime:{width:34,fontSize:9,color:C.muted,fontVariant:['tabular-nums']},logText:{flex:1,fontSize:10,color:C.text,fontWeight:'700'},warn:{color:C.warning},phaseLog:{color:C.info,fontWeight:'900'},critLog:{color:C.warning,fontWeight:'900'},
  result:{gap:4,padding:9,borderLeftWidth:4,borderRadius:radii.sm},win:{borderLeftColor:C.good,backgroundColor:C.goodSurface},loss:{borderLeftColor:C.bad,backgroundColor:C.badSurface},resultTitle:{...typography.title,color:C.text},resultCopy:{...typography.body,color:C.text},
  actions:{minHeight:44,flexDirection:'row',alignItems:'center',gap:10},live:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:1.2},
  resultShell:{flex:1,minHeight:0},
  outcomeHero:{paddingHorizontal:14,paddingVertical:12,gap:8,borderBottomWidth:1},
  outcomeHeroRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  outcomeHeroCopy:{flex:1,minWidth:0,gap:2},
  outcomePortrait:{width:64,height:64,borderRadius:12,overflow:'hidden',borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.stage,alignItems:'center',justifyContent:'center'},
  outcomeVictory:{backgroundColor:C.goodSurface,borderBottomColor:C.good},
  outcomeDefeat:{backgroundColor:C.badSurface,borderBottomColor:C.bad},
  outcomeKicker:{fontSize:10,fontWeight:'900',letterSpacing:1.2},
  outcomeTitle:{...typography.hero,color:C.text,fontWeight:'900'},
  outcomeBoss:{...typography.bodyStrong,color:C.text},
  outcomeDetails:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:6},
  outcomeDetail:{fontSize:9,fontWeight:'900',letterSpacing:.55,color:C.muted,backgroundColor:C.panel2,paddingHorizontal:8,paddingVertical:4,borderRadius:99},
  resultScroller:{flex:1},rewardBody:{padding:12,gap:12,paddingBottom:20},
  rewardCurrencyRow:{flexDirection:'row',gap:7},
  rewardCurrencyTile:{flex:1,minWidth:0,paddingVertical:12,paddingHorizontal:4,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,alignItems:'center',gap:5},
  rewardCurrencyValue:{...typography.title,color:C.good,fontWeight:'900',fontVariant:['tabular-nums']},
  rewardCurrencyLabel:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  rewardCurrencyMark:{fontSize:12,color:C.accent,fontWeight:'900'},
  rewardCurrencyText:{fontSize:9,color:C.muted,fontWeight:'900',letterSpacing:.4},
  bondstoneBonus:{flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:C.special,borderRadius:radii.sm,backgroundColor:C.specialSurface,paddingVertical:10,paddingHorizontal:12},
  bondstoneIcon:{width:31,height:31},
  bondstoneCopy:{flex:1,gap:2},bondstoneHeading:{fontSize:9,color:C.special,fontWeight:'900',letterSpacing:.7},bondstoneText:{...typography.bodyStrong,color:C.text},
  bondstoneValue:{...typography.title,color:C.special,fontWeight:'900'},
  rewardNote:{...typography.caption,color:C.muted},
  rewardSection:{gap:7},
  rewardSectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  rewardSectionTitle:{fontSize:10,color:C.accent,fontWeight:'900',letterSpacing:.8},
  rewardComplete:{fontSize:8,fontWeight:'900',letterSpacing:.5,borderWidth:1,borderRadius:99,paddingHorizontal:7,paddingVertical:3},
  rewardLootGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},rewardLootSingleColumn:{flexDirection:'column'},rewardLootFullTile:{width:'100%',flexBasis:'auto'},
  rewardLootTile:{flexBasis:'47%',flexGrow:1,minWidth:125,flexDirection:'row',gap:7,alignItems:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,padding:6,minHeight:52},
  rewardLootArt:{width:34,height:34,alignItems:'center',justifyContent:'center'},rewardLootSymbol:{fontSize:21,color:C.info,fontWeight:'900'},
  rewardLootText:{flex:1,minWidth:0,gap:3},
  rewardLootName:{fontSize:10,lineHeight:13,color:C.text,fontWeight:'800'},
  rewardLootQty:{fontSize:11,color:C.good,fontWeight:'900'},
  rewardEmpty:{...typography.caption,color:C.muted,padding:6},
  defeatGuidance:{gap:8,padding:12,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},
  rewardGuidanceText:{...typography.body,color:C.text,lineHeight:21},
  resultFooter:{minHeight:68,paddingHorizontal:12,paddingVertical:10,borderTopWidth:1,borderTopColor:C.line,backgroundColor:C.bg,justifyContent:'center'},resultContinue:{width:'100%'},

});}
