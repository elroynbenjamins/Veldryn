import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {dungeonDynamicUiText} from '../i18n/dungeon-dynamic-ui';
import {companionContent,companionMessage,companionTranslator,companionLabel,companionError} from '../i18n/companions';
import {companionCombatAbilityName,companionTrialAbilityName} from '../i18n/companion-combat-names-de';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {CompanionBattlePlaybackSnapshot} from '../core/companion-runtime';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {companionView} from '../core/companion-runtime';
import {companionTeamPower} from '../../../../backend/src/server/companions/team';
import {COMPANION_TRIAL_BOSS_INTERVAL,companionTrialRecommendedPower} from '../../../../backend/src/server/companions/content';
import {companionTrialBossPreview,companionTrialEncounterTheme} from '../../../../backend/src/server/companions/trials';
import {COMPANION_AFFINITIES,companionAffinity} from '../core/companion-affinities';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {companionRarityBorder} from './CompanionPresentation';
import {CombatImpactBurst,type CombatImpactKind} from './CombatImpactBurst';
import {CombatOutcomeMoment} from './CombatOutcomeMoment';
import {CombatAttackSprite} from './CombatAttackSprite';
import {companionArtSource} from '../theme/companion-art';
import {trialEnemyPortrait,TRIAL_FORMATION_NAMES} from '../theme/trial-enemy-portraits';

const roleGlyph={damage:'⚔',tank:'◆',support:'✦'} as const;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const pct=(current:number,max:number)=>clamp(max>0?current/max*100:0,0,100);

type PlaybackUnit={id:string;name:string;team:'players'|'enemies';role:string;maxHp:number;boss:boolean;hp:number;shield:number;alive:boolean;casting?:string;poisonUntil?:number};
function playbackState(playback:CompanionBattlePlaybackSnapshot,playhead:number){
 const units=new Map<string,PlaybackUnit>(playback.units.map(unit=>[unit.id,{...unit,hp:unit.maxHp,shield:0,alive:true}]));
 const visible=playback.events.filter(event=>event.atMs<=playhead);
 for(const event of visible){
  const target=event.targetId?units.get(event.targetId):undefined,actor=event.actorId?units.get(event.actorId):undefined;
  if((event.type==='damage'||event.type==='dot_tick')&&target){target.shield=Math.max(0,target.shield-(event.absorbed??0));target.hp=Math.max(0,target.hp-(event.amount??0));}
  if((event.type==='heal'||event.type==='hot_tick')&&target)target.hp=Math.min(target.maxHp,target.hp+(event.amount??0));
  if(event.type==='shield'&&target)target.shield+=event.amount??0;
   if(event.type==='status_apply'&&target&&event.statusKind==='dot'&&event.statusTag==='poison')target.poisonUntil=event.expiresAtMs??playhead+8000;
  if(event.type==='status_remove'&&target&&event.statusKind==='dot'&&event.statusTag==='poison')delete target.poisonUntil;
  if((event.type==='down'||event.type==='death')&&target){target.hp=0;target.alive=false;}
  if(event.type==='cast_start'&&actor)actor.casting=playback.abilityNames[event.abilityId??'']??event.abilityId;
  if(event.type==='cast_complete'&&actor)actor.casting=undefined;
  if(event.type==='interrupt'&&target)target.casting=undefined;
 }
 for(const unit of units.values())if(unit.poisonUntil!==undefined&&unit.poisonUntil<=playhead)unit.poisonUntil=undefined;
 return {units:[...units.values()],visible};
}
function eventText(playback:CompanionBattlePlaybackSnapshot,event:CompanionBattlePlaybackSnapshot['events'][number],language:import('../i18n/languages').Language){
 const t=companionTranslator(language),names=new Map(playback.units.map(unit=>[unit.id,contentText(language,unit.name)]));
 const actor=event.actorId?names.get(event.actorId):undefined,target=event.targetId?names.get(event.targetId):undefined;
 const ability=companionTrialAbilityName(language,companionCombatAbilityName(language,event.actorId??'',playback.abilityNames[event.abilityId??'']??t('Ability'))),amount=Math.round(event.amount??0).toLocaleString(language);
 if(event.type==='damage')return (actor??t('Attack'))+' · '+ability+' → '+(target??t('Target'))+' −'+amount+(event.critical?t(' CRIT'):'');
 if(event.type==='dot_tick')return event.abilityId==='TRIAL_VENOM_BLOOM'?t('{target} suffers {amount} poison damage through shields',{target:target??t('Target'),amount}):t('{target} suffers {amount} periodic damage',{target:target??t('Target'),amount});
 if(event.type==='status_apply'&&event.statusKind==='dot')return t('{target} is poisoned',{target:target??t('Target')});
 if(event.type==='status_remove'&&event.statusKind==='dot')return t('{actor} cleanses poison from {target}',{actor:actor??t('Support'),target:target??t('Ally')});
 if(event.type==='heal'||event.type==='hot_tick')return t('{actor} restores {amount} HP to {target}',{actor:actor??t('Support'),amount,target:target??t('Ally')})+( event.type==='heal'&&event.abilityId&&event.abilityId!=='BASIC' ? ` · ${ability}` : '' );
 if(event.type==='shield')return t('{actor} shields {target} for {amount}',{actor:actor??t('Support'),target:target??t('Ally'),amount})+( event.abilityId&&event.abilityId!=='BASIC' ? ` · ${ability}` : '' );
 if(event.type==='cast_start')return t('{actor} begins {ability}',{actor:actor??t('Enemy'),ability});
 if(event.type==='cast_complete')return t('{actor} casts {ability}',{actor:actor??t('Enemy'),ability});
 if(event.type==='interrupt')return t('{actor} interrupts {target}',{actor:actor??t('Companion'),target:target??t('Enemy')})+( event.abilityId&&event.abilityId!=='BASIC' ? ` · ${ability}` : '' );
 if(event.type==='phase')return t('PHASE · {ability}',{ability});
 if(event.type==='miss')return t('{actor} misses {target}',{actor:actor??t('Attacker'),target:target??t('Target')});
 if(event.type==='down')return t('{target} is down',{target:target??t('Companion')});
 if(event.type==='death')return t('{target} is defeated',{target:target??t('Enemy')});
 if(event.type==='combat_end')return event.detail==='victory'?t('Encounter cleared'):event.detail==='wipe'?t('Formation defeated'):t('Combat ended');
 return t('Combat event');
}

export function CompanionTrialStage({state,now,floor,teamIds,mode='trial',expectedBattleId}:{state:GameState;now:number;floor:number;teamIds:string[];mode?:'trial'|'special';expectedBattleId?:string|null}){
 const language=useGameLanguage(),t=companionTranslator(language),label=(value:string)=>companionLabel(language,value);

 const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const view=companionView(state,now),team=teamIds.filter(id=>!!view.owned[id]),power=companionTeamPower(team,view.owned);
 const recommended=companionTrialRecommendedPower(floor),theme=companionTrialEncounterTheme(floor),boss=floor%COMPANION_TRIAL_BOSS_INTERVAL===0,preview=boss?companionTrialBossPreview(floor):undefined;
 const last=state.account.companionLastBattle;
 const matchingMode=!!last&&(last.mode===mode||!last.mode&&(mode==='trial'?last.title.startsWith('Trial Floor '):last.title==='Special Companion Challenge'));
 const matchingBattle=matchingMode&&(!expectedBattleId||last?.battleId===expectedBattleId);
 const playback=matchingBattle?last?.playback:undefined;
 const fresh=!!playback;
 const playbackRealMs=playback?Math.min(20_000,Math.max(8_000,playback.durationMs*.38)):0;
 const simPerRealMs=playback&&playbackRealMs?playback.durationMs/playbackRealMs:1;
 const [playhead,setPlayhead]=useState(0),[speed,setSpeed]=useState<1|2|4>(1);
 const startRef=useRef(Date.now()),basePlayheadRef=useRef(0),impact=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  if(!playback){setPlayhead(0);return;}
  startRef.current=Date.now();basePlayheadRef.current=0;setPlayhead(0);setSpeed(1);
 },[fresh,last?.atMs,playback?.durationMs]);
 useEffect(()=>{
  if(!playback||!fresh||state.settings.reduceMotion){if(playback&&fresh&&state.settings.reduceMotion)setPlayhead(playback.durationMs);return;}
  if(playhead>=playback.durationMs)return;
  const id=setInterval(()=>{
   const next=Math.min(playback.durationMs,basePlayheadRef.current+(Date.now()-startRef.current)*simPerRealMs*speed);
   setPlayhead(next);
   if(next>=playback.durationMs)clearInterval(id);
  },80);
  return()=>clearInterval(id);
 },[fresh,last?.atMs,playback?.durationMs,simPerRealMs,speed,playback&&playhead>=playback.durationMs]);
 const changeSpeed=(next:1|2|4)=>{basePlayheadRef.current=playhead;startRef.current=Date.now();setSpeed(next);};
 const playbackView=useMemo(()=>playback?playbackState(playback,playhead):undefined,[playback,playhead]);
 const current=playbackView?.visible[playbackView.visible.length-1],finished=!!playback&&playhead>=playback.durationMs;
 useEffect(()=>{
  if(!current||state.settings.reduceMotion)return;
  if(!['damage','heal','shield','interrupt','phase','down','death'].includes(current.type))return;
  impact.setValue(0);Animated.sequence([Animated.timing(impact,{toValue:1,duration:90,useNativeDriver:true}),Animated.timing(impact,{toValue:0,duration:260,useNativeDriver:true})]).start();
 },[current?.atMs,current?.type,impact,state.settings.reduceMotion]);
 const scale=impact.interpolate({inputRange:[0,1],outputRange:[1,1.012]});
 const hitMotion=state.settings.reduceMotion?undefined:{
  opacity:impact.interpolate({inputRange:[0,.2,1],outputRange:[.9,1,1]}),
  transform:[{translateY:impact.interpolate({inputRange:[0,1],outputRange:[4,-12]})},{scale:impact.interpolate({inputRange:[0,1],outputRange:[1,1.22]})}],
 };
 const powerPct=Math.min(100,Math.round(power/Math.max(1,recommended)*100));
 const arenaAccent=theme.id==='sunscar'?C.warning:theme.id==='frostmarch'?C.info:theme.id==='ashlands'?C.bad:theme.id==='rift'||theme.id==='apex'?C.special:C.accent;

 if(playback&&fresh){
  const players=playbackView!.units.filter(unit=>unit.team==='players'),enemies=playbackView!.units.filter(unit=>unit.team==='enemies'),playbackTitle=contentText(language,enemies.find(unit=>unit.boss)?.name??last!.title);
  const activeCue=!finished&&current&&!['combat_start','cast_complete'].includes(current.type)?eventText(playback,current,language):undefined;
  const activeCompanionSkill=!finished&&current?.actorId&&players.some(unit=>unit.id===current.actorId)&&current.abilityId&&current.abilityId!=='BASIC'&&['damage','heal','shield','interrupt','cast_start','status_remove'].includes(current.type)
   ?playback.abilityNames[current.abilityId]:undefined;
  const unitCard=(unit:PlaybackUnit)=>{
   const def=COMBAT_COMPANIONS.find(row=>row.id===unit.id),art=def?companionArtSource(unit.id):undefined;
   const targeted=current?.targetId===unit.id,acting=current?.actorId===unit.id;
   const burstKind:CombatImpactKind|undefined=targeted?(current?.type==='damage'||current?.type==='dot_tick'?(current.critical?'critical':'damage'):current?.type==='heal'||current?.type==='hot_tick'||current?.type==='status_remove'?'heal':current?.type==='shield'?'shield':current?.type==='interrupt'?'interrupt':current?.type==='down'||current?.type==='death'?'down':undefined):acting&&current?.type==='cast_start'?'cast':unit.boss&&current?.type==='phase'?'phase':undefined;
   const attacks=acting&&(current?.type==='damage'||current?.type==='heal'||current?.type==='shield'||current?.type==='cast_start'||current?.type==='status_remove');
   const attackMotion=current?.type==='cast_start'?'cast':current?.type==='heal'||current?.type==='status_remove'?'pulse':current?.type==='shield'?'brace':def?.role==='damage'?'dash':def?.role==='support'?'projectile':unit.boss?'smash':'lunge';
   const attackAccent=unit.team==='enemies'?'danger' as const:def?.role==='support'?'success' as const:def?.role==='tank'?'gold' as const:'cyan' as const;
   const impactLabel=current?.targetId===unit.id?(current.type==='damage'||current.type==='dot_tick'?'-'+Math.round(current.amount??0):current.type==='heal'||current.type==='hot_tick'?t('+HP {amount}',{amount:Math.round(current.amount??0)}):current.type==='shield'?t('+SHIELD {amount}',{amount:Math.round(current.amount??0)}):undefined):undefined;
   return <View key={unit.id} style={[s.liveUnit,unit.boss&&s.bossLiveUnit,!unit.alive&&s.downedUnit,current?.targetId===unit.id&&s.targetUnit,def&&{borderColor:companionRarityBorder(def.rarity,C.dark)}]}><View style={s.liveUnitRow}><View style={[s.unitIcon,unit.team==='enemies'&&s.enemyUnitIcon,unit.boss&&s.bossUnitIcon]}>{unit.team==='enemies'?<Image source={trialEnemyPortrait(unit.name)} resizeMode="contain" style={s.enemyArt}/>:art?<Image source={art} resizeMode="contain" style={s.unitArt}/>:<Text style={s.unitGlyph}>{roleGlyph[def?.role??'damage']}</Text>}{burstKind?<CombatImpactBurst eventId={`${last!.atMs}:${playbackView!.visible.length}:${unit.id}`} kind={burstKind} reduceMotion={state.settings.reduceMotion} size={54}/>:null}{attacks?<CombatAttackSprite eventId={`${last!.atMs}:${playbackView!.visible.length}:attack:${unit.id}`} motion={attackMotion} accent={attackAccent} actionKind={current?.type==='heal'||current?.type==='status_remove'?'heal':current?.type==='shield'?'shield':'damage'} enemy={unit.team==='enemies'} reduceMotion={state.settings.reduceMotion}/>:null}</View><View style={s.liveUnitBody}>
    <View style={s.unitHead}><Text numberOfLines={1} style={s.unitName}>{contentText(language,unit.name)}</Text></View>
    <View style={[s.shieldTrack,unit.shield<=0&&s.shieldTrackEmpty]} accessibilityLabel={unit.shield>0?`${Math.round(unit.shield).toLocaleString(language)} ${t('Shield')}`:undefined}>{unit.shield>0?<><View style={[s.shieldFill,{width:(Math.min(100,unit.shield/unit.maxHp*100)+'%') as any}]}/><Text style={s.shieldBarText}>{Math.round(unit.shield).toLocaleString(language)}</Text></>:null}</View>
    <View style={s.hpTrack}><View style={[s.hpFill,unit.poisonUntil!==undefined&&unit.poisonUntil>playhead&&s.poisonHpFill,{width:(pct(unit.hp,unit.maxHp)+'%') as any}]}/><Text style={s.hpBarText}>{Math.round(unit.hp).toLocaleString(language)} / {Math.round(unit.maxHp).toLocaleString(language)}</Text></View>
    {unit.casting?<Text style={s.castText}>{t("CASTING · {value0}", {value0: companionTrialAbilityName(language,companionCombatAbilityName(language,unit.id,unit.casting))})}</Text>:null}</View>{impactLabel?<Animated.Text style={[s.impactNumber,(current?.type==='heal'||current?.type==='hot_tick'||current?.type==='shield')&&s.impactPositive,current?.critical&&s.impactCritical,current?.type==='dot_tick'&&current.abilityId==='TRIAL_VENOM_BLOOM'&&{color:C.special},hitMotion]}>{impactLabel}</Animated.Text>:null}</View></View>;
  };
  return <Animated.View style={[s.stage,{transform:[{scale}]}]}>
   <View style={s.stageHeader}><View style={s.flex}><Text style={s.title}>{playbackTitle}</Text></View></View>
   {!finished?<View style={s.liveSpeedRow}><Text style={s.liveSpeedLabel}>{t("SPEED")}</Text>{([1,2,4] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityLabel={t("Change playback speed")+" "+value+"×"} accessibilityState={{selected:speed===value}} onPress={()=>changeSpeed(value)} style={[s.liveSpeedOption,speed===value&&s.liveSpeedSelected]}><Text style={[s.liveSpeedText,speed===value&&s.liveSpeedSelectedText]}>{value}×</Text></Pressable>)}</View>:null}
   <View style={[s.liveArena,{borderColor:arenaAccent}]}>
    <View pointerEvents="none" style={s.trialAmbient}><View style={[s.trialHalo,{borderColor:arenaAccent}]}/><View style={[s.trialInnerHalo,{borderColor:arenaAccent}]}/><View style={[s.trialFloorLine,{backgroundColor:arenaAccent}]}/></View>
    <View style={s.liveColumn}><Text style={s.sideLabel}>{t("YOUR FORMATION")}</Text>{players.map(unitCard)}</View><View style={s.vs}><Text style={s.vsText}>{t("VS")}</Text></View><View style={s.liveColumn}><Text style={s.sideLabel}>{enemies.some(unit=>unit.boss) ? t("BOSS ENCOUNTER") : t("TRIAL FORMATION")}</Text>{enemies.map(unitCard)}</View></View>
    {activeCompanionSkill?<View accessibilityLiveRegion="polite" style={s.liveSkill}><Text style={s.liveSkillTag}>{dungeonDynamicUiText(language,'COMPANION SKILL')}</Text><Text numberOfLines={1} style={s.liveSkillName}>{activeCompanionSkill}</Text></View>:null}
   {activeCue?<Text numberOfLines={2} accessibilityLiveRegion="polite" style={s.liveCue}>{activeCue}</Text>:null}
   {!finished?<View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.round(100*playhead/Math.max(1,playback.durationMs))}} style={s.playbackTrack}><View style={[s.playbackFill,{width:`${Math.round(100*playhead/Math.max(1,playback.durationMs))}%` as `${number}%`}]} /></View>:null}
   {finished?<CombatOutcomeMoment outcome={last!.won?'victory':'defeat'} title={last!.won?t('VICTORY'):t('DEFEAT')} detail={t("+{value1} Essence · +{value2} Gold{value3}", {value1:last!.essence,value2:last!.gold,value3:last!.bondstones?t(" · +{value0} Bondstones",{value0:last!.bondstones}):''})} reduceMotion={state.settings.reduceMotion}/>:null}
  </Animated.View>;
 }

 if(expectedBattleId&&!matchingBattle)return <View style={s.stage}><Text style={s.title}>{t('Preparing battle replay…')}</Text><Text style={s.combatHintText}>{t('Waiting for the resolved combat record. You can close this view and replay the last battle later.')}</Text></View>;
 return <View style={s.stage}>
  <View style={s.stageHeader}><View style={s.flex}><Text style={s.kicker}>{t("TOWER OF COMPANIONS · FLOOR {value0}", {value0: floor})}</Text><Text style={s.title}>{companionContent(language,theme.label)}</Text></View><View style={[s.powerBadge,power>=recommended?s.powerReady:s.powerLow]}><Text style={s.powerText}>{power.toLocaleString(language)}</Text><Text style={s.powerSub}>{t("/ {value0} POWER", {value0: recommended.toLocaleString(language)})}</Text></View></View>
  <View style={s.powerTrack}><View style={[s.powerFill,{width:(Math.max(3,powerPct)+'%') as any}]}/></View>
  <View style={s.arena}>
   <View style={s.teamColumn}><Text style={s.sideLabel}>{t("YOUR FORMATION")}</Text>{team.length?team.map(id=>{const def=COMBAT_COMPANIONS.find(row=>row.id===id),progress=view.owned[id];if(!def)return null;const affinity=COMPANION_AFFINITIES[companionAffinity(def)];const art=companionArtSource(id);return <View key={id} style={[s.unit,{borderColor:companionRarityBorder(def.rarity,C.dark)}]}><View style={s.previewIcon}>{art?<Image source={art} resizeMode="contain" style={s.previewArt}/>:<Text style={s.unitGlyph}>{roleGlyph[def.role]}</Text>}</View><View style={s.unitCopy}><Text numberOfLines={1} style={s.unitName}>{contentText(language,def.name)}</Text><Text style={s.unitMeta}>{t("{value0} · {value1} {value2} · LV {value3} · B{value4}", {value0: label(def.role).toLocaleUpperCase(language), value1: affinity.glyph, value2: companionContent(language,affinity.label), value3: progress.level, value4: progress.bondLevel})}</Text><Text numberOfLines={1} style={s.ability}>{t("{value0} · {value1}s", {value0: companionCombatAbilityName(language,def.id,def.activeAbility.name), value1: def.activeAbility.cooldownSeconds})}</Text></View></View>}):<View style={s.empty}><Text style={s.emptyText}>{t("Choose Tank · Damage · Support below to preview the formation.")}</Text></View>}</View>
   <View style={s.vs}><Text style={s.vsText}>{t("VS")}</Text></View>
   <View style={s.enemyColumn}><Text style={s.sideLabel}>{boss ? t("BOSS ENCOUNTER") : t("TRIAL ENCOUNTER")}</Text>{(boss?[theme.bossName]:TRIAL_FORMATION_NAMES.slice(Math.floor((floor-1)/5)*3,Math.floor((floor-1)/5)*3+3)).map(name=><View key={name} style={{alignItems:'center',gap:4}}><Image source={trialEnemyPortrait(name)} resizeMode="cover" style={{width:40,height:40,borderRadius:8}}/><Text style={s.enemyName}>{name}</Text></View>)}{preview?.abilities.slice(0,2).map(ability=><Text key={ability.name} numberOfLines={1} style={s.enemyAbility}>• {companionTrialAbilityName(language,ability.name)}{ability.interruptible ? t(" · interruptible") : ''}</Text>)}</View>
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 stage:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:equipmentColors.lineStrong,borderRadius:radii.lg,backgroundColor:C.stage,overflow:'hidden'},
 stageHeader:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},flex:{flex:1,minWidth:0},kicker:{...typography.caption,color:equipmentColors.gold,fontWeight:'900'},title:{...typography.title,color:C.text},
 powerBadge:{minWidth:94,paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderRadius:radii.sm,alignItems:'flex-end'},powerReady:{borderColor:C.good,backgroundColor:C.goodSurface},powerLow:{borderColor:C.warning,backgroundColor:C.warningSurface},powerText:{...typography.bodyStrong,color:C.text},powerSub:{fontSize:11,color:C.muted,fontWeight:'900'},timerBadge:{minWidth:80,paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.info,borderRadius:radii.sm,alignItems:'flex-end',backgroundColor:C.panel2},timerText:{...typography.bodyStrong,color:C.info},
 powerTrack:{height:7,borderRadius:4,overflow:'hidden',backgroundColor:C.bg},powerFill:{height:'100%',backgroundColor:C.good},playbackTrack:{height:6,overflow:'hidden',borderRadius:5,backgroundColor:C.panel2},playbackFill:{height:'100%',backgroundColor:C.accent},
 arena:{minHeight:210,flexDirection:'row',alignItems:'stretch',gap:6,paddingVertical:6},teamColumn:{flex:1.18,gap:6},enemyColumn:{flex:.82,alignItems:'center',justifyContent:'center',gap:5,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},sideLabel:{fontSize:11,color:C.muted,fontWeight:'900'},unit:{minHeight:52,flexDirection:'row',alignItems:'center',gap:7,padding:6,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},unitCopy:{flex:1,minWidth:0},unitName:{fontSize:11,color:C.text,fontWeight:'900'},unitMeta:{fontSize:11,color:C.info,fontWeight:'800'},ability:{fontSize:11,color:C.muted,marginTop:2},vs:{width:22,alignItems:'center',justifyContent:'center'},vsText:{fontSize:11,color:C.accent,fontWeight:'900'},enemySigil:{width:64,height:64,borderRadius:32,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.info,backgroundColor:C.panel2},bossSigil:{borderColor:C.accent,backgroundColor:C.accentSurface},enemyGlyph:{fontSize:30,color:C.accent},enemyName:{...typography.bodyStrong,color:C.text,textAlign:'center'},enemyMeta:{fontSize:11,color:C.muted,textAlign:'center'},enemyAbility:{fontSize:11,color:C.warning,textAlign:'center'},empty:{flex:1,alignItems:'center',justifyContent:'center',padding:12,borderWidth:1,borderStyle:'dashed',borderColor:C.line,borderRadius:radii.md},emptyText:{...typography.caption,color:C.muted,textAlign:'center'},
 combatHint:{padding:8,borderLeftWidth:3,borderLeftColor:C.info,backgroundColor:C.panel2},combatHintLabel:{fontSize:11,color:C.info,fontWeight:'900'},combatHintText:{...typography.caption,color:C.muted},
 liveArena:{minHeight:260,flexDirection:'row',alignItems:'stretch',gap:5,padding:8,borderWidth:1,borderRadius:16,backgroundColor:C.stage,overflow:'hidden'},trialAmbient:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center',opacity:.25},trialHalo:{width:210,height:210,borderWidth:2,borderRadius:110,transform:[{scaleY:.62}]},trialInnerHalo:{position:'absolute',width:130,height:130,borderWidth:1,borderRadius:70,transform:[{scaleY:.62}]},trialFloorLine:{position:'absolute',left:0,right:0,bottom:36,height:2,opacity:.65},liveColumn:{flex:1,gap:5},liveUnit:{gap:4,minHeight:62,padding:7,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},bossLiveUnit:{borderColor:C.warning,backgroundColor:C.warningSurface},liveUnitRow:{flexDirection:'row',alignItems:'center',gap:5},liveUnitBody:{flex:1,minWidth:0},unitIcon:{width:40,height:40,position:'relative',overflow:'visible',alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:C.stage},enemyUnitIcon:{borderWidth:1,borderColor:'#7d8490',backgroundColor:'#242932'},bossUnitIcon:{borderWidth:1,borderColor:C.warning},unitArt:{width:38,height:38},enemyArt:{width:30,height:30},unitGlyph:{fontSize:17,color:C.accent,fontWeight:'900'},impactNumber:{fontSize:11,color:C.bad,fontWeight:'900'},impactPositive:{color:C.good},impactCritical:{color:C.warning,fontWeight:'900'},previewIcon:{width:38,height:38,alignItems:'center',justifyContent:'center'},previewArt:{width:36,height:36},targetUnit:{borderColor:C.warning},downedUnit:{opacity:.55},unitHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},shieldTrack:{height:9,borderRadius:99,overflow:'hidden',backgroundColor:'#313741',marginBottom:2,justifyContent:'center',alignItems:'center'},shieldTrackEmpty:{opacity:.36},shieldFill:{...StyleSheet.absoluteFill,backgroundColor:'#b7bec8'},shieldBarText:{fontSize:11,color:'#101419',fontWeight:'900',fontVariant:['tabular-nums']},hpTrack:{height:12,borderRadius:99,overflow:'hidden',backgroundColor:C.badSurface,justifyContent:'center',alignItems:'center'},hpFill:{...StyleSheet.absoluteFill,backgroundColor:C.good},poisonHpFill:{backgroundColor:'#9a5cdb'},hpBarText:{fontSize:11,color:'#fff',fontWeight:'900',fontVariant:['tabular-nums'],textShadowColor:'rgba(0,0,0,.6)',textShadowRadius:1},castText:{fontSize:11,color:C.warning,fontWeight:'900'},
 liveCue:{paddingHorizontal:6,paddingVertical:5,minHeight:22,...typography.caption,color:C.text,fontWeight:'700'},
  liveSkill:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.special,borderRadius:radii.sm,backgroundColor:C.panel2},
  liveSkillTag:{fontSize:11,color:C.special,fontWeight:'900'},
  liveSkillName:{flex:1,fontSize:11,color:C.text,fontWeight:'800'},
 liveSpeedRow:{flexDirection:'row',justifyContent:'flex-end',alignItems:'center',gap:6},
 liveSpeedLabel:{fontSize:11,color:C.muted,fontWeight:'800',marginRight:4},
 liveSpeedOption:{minWidth:44,minHeight:40,paddingHorizontal:9,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 liveSpeedSelected:{borderColor:C.info,backgroundColor:C.infoSurface},
 liveSpeedText:{fontSize:12,color:C.muted,fontWeight:'800'},liveSpeedSelectedText:{color:C.info},

});}
