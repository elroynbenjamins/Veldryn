import {LineworkIcon} from '../components/LineworkIcon';
import {UiIcon} from '../components/UiIcon';
import {HuntingPreview} from '../components/HuntingPreview';
import {ZoneSceneArtwork} from '../components/ZoneSceneArtwork';
import {encounterLockRequirement,encounterUnlocked,regionEncounters} from '../core/world-navigation';
import {useGameplayText} from '../i18n/gameplay';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useEffect,useMemo,useState} from 'react';
import type {CombatTacticId,GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {HuntGoalId} from '../core/hunt-goals';
import {WORLD_ZONES} from '../content/world-map';
import {currentCombatRegionId} from '../core/combat-region';
import {characterProgressWithinLevel} from '../core/progression';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from '../components/GameButton';
import {RegionEncounterList} from '../components/RegionEncounterList';
import {StatBar} from '../components/StatBar';
import {ActionQueuePanel} from '../components/ActionQueuePanel';
import {progressionT,progressionText} from '../i18n/progression';

export function CombatScreen({reward,onActivity,onStop,state,onCommand,onChangeRegion,onStart,onQueue,onQueueRemove,onQueueMove,onQueueClear,onQueueStart,onBoss,onOpenCodex,initialMonsterId}:{reward?:import('../core/types').RewardBundle;onActivity?:()=>void;onStop?:()=>void;state:GameState;onCommand:(command:GameCommand)=>Promise<void>;onChangeRegion:()=>void;onStart:(id:string,tacticId?:CombatTacticId,goalId?:HuntGoalId)=>void;onQueue:(id:string,tacticId?:CombatTacticId,goalId?:HuntGoalId)=>void;onQueueRemove:(index:number)=>void;onQueueMove:(index:number,direction:'up'|'down')=>void;onQueueClear:()=>void;onQueueStart:()=>void;onBoss:()=>void;onOpenCodex?:()=>void;initialMonsterId?:string}){
 const {gt}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const character=state.character!,progress=characterProgressWithinLevel(character.xp,character.level);
  const zone=WORLD_ZONES.find(entry=>entry.id===currentCombatRegionId(state))??WORLD_ZONES[0];
  const encounters=regionEncounters(state,zone.name,'',false),preview=encounters.find(m=>m.id===(state.activity?.kind==='combat'?state.activity.targetId:initialMonsterId))??encounters[0];
  const explorationLock=encounters.map(monster=>({monster,lock:encounterLockRequirement(state,monster)})).find(row=>row.lock?.kind==='exploration');
  const [inspectedId,setInspectedId]=useState<string>();
  const detail=encounters.find(m=>m.id===inspectedId)??preview;
  useEffect(()=>{setInspectedId(undefined)},[zone.id]);
  const [offscreen,setOffscreen]=useState(false);
  const live=state.activity?.kind==='combat'&&preview?.id===state.activity.targetId;
  return <View style={{flex:1,minHeight:0,backgroundColor:C.bg}}><ScrollView scrollEventThrottle={160} onScroll={e=>setOffscreen(e.nativeEvent.contentOffset.y>420)} style={{flex:1,minHeight:0}} contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.header}><View style={s.flex}><Text style={{...typography.title,color:C.accent}}>{zone.name}</Text>
      <StatBar label={gt("Level {value}",{value:character.level})} current={progress.current} max={progress.need}/></View>
      <GameButton compact title={gt("Change")} tone="secondary" onPress={onChangeRegion}/></View>
    {preview?<HuntingPreview key={live?preview.id+state.activity?.startedAtMs:detail?.id} paused={offscreen} hideRewards state={state} monster={live?preview:detail??preview} regionId={zone.id}/>:null}
    {live&&reward?<View style={{gap:8}}>
      <Text style={{color:C.accent,fontWeight:'700',textAlign:'center'}}>+{reward.xp.toLocaleString()} XP    ·    +{reward.gold.toLocaleString()} {gt('Gold')}    ·    {reward.kills} {gt('Kills')}</Text>
      <View style={{flexDirection:'row',gap:8}}>{onActivity?<View style={s.flex}><GameButton compact title={gt('Food')+' · '+progressionText(state.settings.language,'Collect')} onPress={onActivity}/></View>:null}
      {onStop?<GameButton compact title={gt('Stop')} tone="secondary" onPress={onStop}/>:null}</View>
    </View>:null}
    <View style={s.enemiesHeading}><Text style={[s.section,s.flex]}>{zone.name}</Text><Text style={s.sub}>{gt("{count} enemies",{count:encounters.length})}</Text></View>
    {explorationLock?.lock?.kind==='exploration'?<View style={s.unlockGuide}><Text style={s.unlockGuideTitle}>{progressionT(state.settings.language,"HOW TO UNLOCK")}</Text><Text style={s.unlockGuideText}>{progressionT(state.settings.language,"Level reached. Unlock {name} in Skills → Exploration → {route}.",{name:explorationLock.monster.name,route:explorationLock.lock.routeName})}</Text></View>:null}
    <RegionEncounterList hideKicker key={zone.id} state={state} zone={zone} presentation="all" initialExpandedId={initialMonsterId} onInspect={id=>setInspectedId(id)} onStart={(id,tactic,goal)=>{setInspectedId(id);onStart(id,tactic,goal);}} onQueue={onQueue} onQueueCommand={onCommand} onBoss={onBoss}/>
    <ActionQueuePanel state={state} onRemove={onQueueRemove} onMove={onQueueMove} onClear={onQueueClear} onStartNext={onQueueStart}/>
    {onOpenCodex?<View style={s.codexShortcut}><View style={s.flex}><Text style={s.dockTitle}>{progressionText(state.settings.language,'Monster Codex')}</Text><Text style={s.sub}>{progressionText(state.settings.language,'Species, enemy types and mastery rewards')}</Text></View><GameButton compact tone="secondary" title={progressionText(state.settings.language,'Open Codex')} onPress={onOpenCodex}/></View>:null}
  </ScrollView></View>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({root:{flexGrow:1,padding:spacing.lg,gap:spacing.sm,paddingBottom:spacing.xl},

areaPicker:{flexDirection:'row',flexWrap:'wrap',gap:6,paddingVertical:3},areaChip:{minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2,paddingHorizontal:10},
areaChipSelected:{borderColor:C.accent,backgroundColor:C.selection},areaChipLocked:{opacity:.45},areaChipText:{fontSize:11,color:C.muted,fontWeight:'700'},areaChipTextSelected:{color:C.text,fontWeight:'800'},unlockGuide:{gap:4,paddingHorizontal:spacing.sm,paddingVertical:10,borderWidth:1,borderColor:C.info,borderRadius:radii.md,backgroundColor:C.infoSurface},unlockGuideTitle:{...typography.caption,color:C.info,fontWeight:'900',letterSpacing:.7},unlockGuideText:{...typography.body,color:C.text},afterMonsters:{gap:8,paddingTop:spacing.xs},codexShortcut:{minHeight:62,flexDirection:'row',alignItems:'center',gap:9,padding:10,backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:radii.md},huntingPanel:{gap:6,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:equipmentColors.panel},huntingLabel:{...typography.caption,color:C.muted,fontWeight:'800',letterSpacing:.7},huntingActions:{flexDirection:'row',gap:8},dockTitle:{fontFamily:Platform.OS==='web'?'system-ui':'sans-serif',fontSize:14,lineHeight:19,fontWeight:'600',color:C.text},enemiesHeading:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,marginTop:2},combatHero:{position:'relative',overflow:'hidden',gap:6,padding:10,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},combatHeroShade:{...StyleSheet.absoluteFill,backgroundColor:C.dark?'rgba(0,0,0,.72)':'rgba(255,255,255,.9)'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8,minHeight:44},worldLink:{...typography.body,color:C.muted},regionName:{fontFamily:Platform.OS==='web'?'system-ui':'sans-serif',fontSize:20,lineHeight:27,fontWeight:'500',color:C.text},xpRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm},levelBadge:{paddingHorizontal:10,paddingVertical:7,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel},levelBadgeText:{...typography.caption,color:C.text,fontWeight:'700'},flex:{flex:1,minWidth:0},sub:{...typography.caption,color:C.muted},trainingToggle:{minHeight:48,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:equipmentColors.panel},trainingMark:{width:24,color:C.muted,fontSize:23,textAlign:'center',fontWeight:'700'},section:{...typography.caption,color:C.muted,fontWeight:'700',letterSpacing:.6}});}
