import {contextText} from '../i18n/context-text';
import {countText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {ActiveActivity,ActivityKind,RewardBundle,GameState} from '../core/types';
import type {IdleResourceRate} from '../core/idle-activity-insights';
import type {LevelPaceProjection} from '../core/balance-projection';
import {activityStopPresentation} from '../core/activity-stop-presentation';
import {idleActivityInsights} from '../core/idle-activity-insights';
import {formatGameNumber} from '../core/number-format';
import {formatLocalizedNumber} from '../i18n/translator';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,type ThemeColors} from '../theme/theme';
import {ActivityArtwork} from './ActivityArtwork';
import {activityIconId} from '../core/activity-icon';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {ActivityCard} from './ActivityCard';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GatheringScene} from './GatheringScene';
import {WorkshopScene} from './WorkshopScene';
import {HuntingPreview} from './HuntingPreview';
import {useLiveHuntProjection} from './useLiveHuntProjection';
import {unclaimedCombatKillCount} from '../core/activity-rewards';
import {isGatheringSceneKind} from '../core/gathering-scene';
import type {GameCommand} from '../core/game-commands';
import {FaithPanel} from './FaithPanel';
import {selectedFaithBlessings} from '../core/faith';
import {faithBlessingEffectLabel} from '../content/faith';
import {earlyFeatureUnlocked} from '../core/feature-unlocks';
import {collectibleJournal} from '../core/collectibles';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {petArtSource} from '../theme/pet-art';
import {companionTranslator,companionLabel,companionContent} from '../i18n/companions';

type Props={
 title:string;kind:ActivityKind;activity:ActiveActivity;cycleSeconds:number;capHours:number;
 preview:RewardBundle;rates:{actionsPerHour:number;xpPerHour:number;goldPerHour:number};
 resourceRate?:IdleResourceRate;maxHp?:number;levelPace?:LevelPaceProjection;reduceMotion?:boolean;
 /** State for the live scene and quick blessing/pet selectors. */
 gameState?:GameState;
 onQuickCommand?:(command:GameCommand)=>Promise<void>;
 numberMode?:'exact'|'abbreviated';onClaim:()=>void;onStop:()=>void;
 /** Authoritative gathering action time; keeps the scene's completion cue on the settlement clock. */
 gatheringCycleSeconds?:number;
};
const unitNames:Record<ActivityKind,string>={combat:'kills',mining:'actions',woodcutting:'actions',fishing:'actions',herbalism:'actions',alchemy:'brews',processing:'crafts',faith:'practices',training:'drills',exploration:'routes'};
export function HomeActivityFocus(props:Props){
 const {gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const [detailOpen,setDetailOpen]=useState(false),[stopOpen,setStopOpen]=useState(false),[stopFor,setStopFor]=useState<string|null>(null);
 const {kind,preview,activity,rates,resourceRate}=props;
 const [quickOpen,setQuickOpen]=useState<'faith'|'pet'|null>(null),[quickBusy,setQuickBusy]=useState(false),[pendingPet,setPendingPet]=useState<string|null>(null),[petError,setPetError]=useState('');
 const quickPending=useRef(false);
 const state=props.gameState,command=props.onQuickCommand;
 const canQuick=!!state?.character&&!!command;
 const petsUnlocked=!!state&&earlyFeatureUnlocked(state,'pets');
 const ownedPets=useMemo(()=>state&&petsUnlocked?collectibleJournal(state).filter(row=>row.kind==='pet'&&row.owned).sort((a,b)=>Number(b.selected)-Number(a.selected)||a.name.localeCompare(b.name,language)):[],[state,petsUnlocked,language]);
 const blessings=useMemo(()=>state?selectedFaithBlessings(state):[],[state]);
 const compactHeader=Math.max(fontScale,state?.settings.textScale??1)>=1.2||width<=320;
 const stackHeaderControls=!compactHeader&&width<420&&canQuick&&petsUnlocked;
 const activePet=ownedPets.find(row=>row.selected),activePetArt=activePet?petArtSource(activePet.id):undefined;
 const pt=companionTranslator(language),pl=(value:string)=>companionLabel(language,value);
 const closeQuick=()=>{if(!quickPending.current){setQuickOpen(null);setPetError('')}};
 const runQuick=async(next:GameCommand)=>{
  if(!command||quickPending.current)throw new Error('Action failed.');
  quickPending.current=true;setQuickBusy(true);
  try{await command(next);}finally{quickPending.current=false;setQuickBusy(false);}
 };
 const choosePet=async(id?:string)=>{
  if(!command||!petsUnlocked||quickPending.current||(id!==undefined&&!ownedPets.some(row=>row.id===id)))return;
  if(id===activePet?.id){closeQuick();return;}
  setPendingPet(id??null);setPetError('');
  try{await runQuick({type:'profile',args:{selectedCosmeticPetId:id??null}});setQuickOpen(null);}
  catch(e){setPetError(gameErrorText(language,e,'Action failed.'));}
  finally{setPendingPet(null);}
 };
 const activityKey=activity.kind+':'+activity.targetId+':'+activity.startedAtMs;
 useEffect(()=>{if(stopFor&&stopFor!==activityKey){setStopOpen(false);setStopFor(null)}},[stopFor,activityKey]);
 const requestStop=()=>{setStopFor(activityKey);setStopOpen(true)};
 const isCombat=kind==='combat';
 const stopped=!!preview.stoppedReason;
 const capped=preview.elapsedSeconds>=props.capHours*3600;
 const {fight}=useLiveHuntProjection(state??{} as GameState,isCombat&&!stopped&&!capped&&!!state);
 const insights=useMemo(()=>idleActivityInsights({kind,rates,preview,resource:resourceRate,maxHp:props.maxHp}),[kind,rates,preview,resourceRate,props.maxHp]);
 const formatted=(n:number)=>formatGameNumber(Math.max(0,Math.round(n)),props.numberMode??'abbreviated',language);
 const count=kind==='combat'?preview.kills:kind==='alchemy'||kind==='processing'?(preview.craftingActions??0):kind==='faith'?(preview.faithActions??0):kind==='training'?(preview.trainingActions??0):preview.kills;
 const liveKills=isCombat&&fight?unclaimedCombatKillCount(Math.max(0,(fight.cursor.projected.activity?.sessionKills??0)-(activity.sessionKills??0)),0):count;
 const canCollect=(isCombat?liveKills:count)>0||stopped;
 const reserve=Math.max(0,props.capHours-preview.elapsedSeconds/3600);
 const progress=stopped||capped?100:Math.max(0,Math.min(100,100*(preview.nextProgressFraction??((preview.elapsedSeconds%Math.max(1,props.cycleSeconds))/Math.max(1,props.cycleSeconds)))));
 const remaining=Math.max(1,Math.ceil(props.cycleSeconds*(1-progress/100)));
 const monster=kind==='combat'?MONSTERS.find(row=>row.id===activity.targetId):undefined;
 const iconId=activityIconId(activity);
 const stop=preview.stoppedReason?activityStopPresentation(preview.stoppedReason):undefined;
 const act=()=>{if(stopFor!==activityKey){setStopOpen(false);return;}setStopOpen(false);setStopFor(null);setDetailOpen(false);props.onStop()};
 return <>
  <View style={[s.card,stopped&&s.stopped]}>
   <View style={[s.top,compactHeader&&s.topCompact]}>
    <Pressable accessibilityRole="button" accessibilityLabel={gl(props.title)+' · '+gl('Activity rates and details')} onPress={()=>setDetailOpen(true)} style={({pressed})=>[s.identity,compactHeader&&s.identityStack,pressed&&s.pressed]}>
     <View style={s.art}>{monster?<MonsterPortraitFrame monster={monster} size={32} framed={false} reduceMotion/>:<ActivityArtwork id={iconId} size={30}/>}</View>
     <View style={s.copy}><Text testID={'current-activity-'+activity.targetId} style={s.headerName}>{gl(props.title)}</Text><Text style={s.headerSub}>{gl('Rewards since last collection')}</Text></View>
    </Pressable>
    <View style={[s.headerControls,stackHeaderControls&&s.headerControlsStack]}>
    {canQuick?<View style={s.quickActions}>
     <Pressable accessibilityRole="button" accessibilityLabel={gl('ACTIVE BLESSINGS')+(blessings.length?': '+blessings.map(blessing=>gl(faithBlessingEffectLabel(blessing))).join(', '):'')} onPress={()=>setQuickOpen('faith')} style={({pressed})=>[s.quickButton,blessings.length>0&&s.quickEquipped,pressed&&s.pressed]}><ActivityArtwork id="faith" size={24}/>{blessings.length>0?<View style={s.quickDot}/>:null}</Pressable>
     {petsUnlocked?<Pressable accessibilityRole="button" accessibilityLabel={pt('Choose Active Pet')+(activePet?': '+companionContent(language,activePet.name):'')} onPress={()=>{setPetError('');setQuickOpen('pet')}} style={({pressed})=>[s.quickButton,!!activePet&&s.quickEquipped,pressed&&s.pressed]}>{activePetArt?<Image accessible={false} source={activePetArt} resizeMode="contain" style={s.quickArt}/>:<Text style={s.quickGlyph}>🐾</Text>}{activePet?<View style={s.quickDot}/>:null}</Pressable>:null}
    </View>:null}
    <View style={[s.status,{borderColor:stopped?C.bad:capped?C.warning:C.good,backgroundColor:stopped?C.badSurface:capped?C.warningSurface:C.goodSurface}]}>
     <Text style={[s.statusLabel,{color:stopped?C.bad:capped?C.warning:C.good}]}>{stopped?gl('STOPPED'):capped?gl('AFK FULL'):contextText(language,'running',gl('ACTIVE'))}</Text>
    </View>
    </View>
   </View>
   {isGatheringSceneKind(kind)?<GatheringScene activity={activity} cycleSeconds={props.gatheringCycleSeconds??props.cycleSeconds} reduceMotion={props.reduceMotion} working={!stopped&&!capped}/>:null}
   {kind==='processing'||kind==='alchemy'?<WorkshopScene activity={activity} reduceMotion={props.reduceMotion} working={!stopped&&!capped&&(activity.processing??activity.brew)?.remainingBatches!==0}/>:null}
   {isCombat&&monster&&props.gameState?<HuntingPreview key={activityKey} state={props.gameState} monster={monster} regionId={WORLD_ZONES.find(zone=>zone.name===monster.zone)?.id??'GREENFIELDS'} sceneOnly paused={stopped||capped} showVitals/>:null}
   {stop?<Text accessibilityRole="alert" style={[s.warning,{color:C.bad}]}>{gl(stop.title)} · {gl(preview.stoppedReason??'')}</Text>:null}
   {isCombat?<>
    <View style={s.statChips}>
     <View style={s.chip}><View style={[s.chipDot,{backgroundColor:C.bad}]}/><Text style={s.chipValue}>{formatted(liveKills)}</Text><Text style={s.chipLabel}>{gl('kills')}</Text></View>
     <View style={s.chip}><View style={[s.chipDot,{backgroundColor:C.warning}]}/><Text style={s.chipValue}>≈{formatted(rates.actionsPerHour)}</Text><Text style={s.chipLabel}>{unitLabel(language,'perHour')}</Text></View>
     <View style={s.chip}><View style={[s.chipDot,{backgroundColor:C.info}]}/><Text style={s.chipValue}>≈{formatted(rates.xpPerHour)}</Text><Text style={s.chipLabel}>{unitLabel(language,'xpPerHour')}</Text></View>
     <View style={s.chip}><View style={[s.chipDot,{backgroundColor:C.muted}]}/><Text style={s.chipValue}>{reserve>0?formatLocalizedNumber(language,Math.round(reserve*10)/10)+unitLabel(language,'hours'):'0'+unitLabel(language,'hours')}</Text><Text style={s.chipLabel}>{gl('AFK')}</Text></View>
    </View>
    <View style={s.collectRow}>
     <Pressable accessibilityRole="button" accessibilityLabel={gl('More activity details')} onPress={()=>setDetailOpen(true)} style={[s.collectInfo,s.pressed&&s.pressed]}>
      <Text style={s.reward}>{formatted(liveKills)} {gl('kills')} · +{formatted(preview.xp)} {unitLabel(language,'XP')} {gl('ready')}</Text>
      <Text style={s.sub}>+{formatted(preview.gold)} {gl('gold')} · {countText(language,formatted(preview.items.length),gl('drops'))}</Text>
     </Pressable>
     <GameButton compact testID={canCollect?'activity-collect-ready':'activity-collect-waiting'} title={canCollect?gl('Collect'):gl('Waiting…')} disabled={!canCollect} onPress={()=>{setDetailOpen(false);props.onClaim()}}/>
    </View>
    <Pressable accessibilityRole="button" onPress={()=>requestStop()} style={s.stopLink}><Text style={[s.detailText,{color:C.muted}]}>{gl('Stop activity')}</Text></Pressable>
   </>:<>
    <View style={s.progressHead}><Text style={s.meta}>{stopped?gl('ACTIVITY STOPPED'):capped?gl('OFFLINE STORAGE FULL'):gl('NEXT ACTION')}</Text><Text style={s.time}>{stopped||capped?'—':timeUnits(language,remaining+'s')}</Text></View>
    <View accessible accessibilityRole="progressbar" accessibilityLabel={gl('Activity progress')} accessibilityValue={{min:0,max:100,now:Math.round(progress)}} style={s.track}><View style={[s.fill,{width:(progress+'%') as `${number}%`,backgroundColor:stopped?C.bad:C.good}]}/></View>
    <View style={s.metrics}>
     <View style={s.metric}><Text style={s.metricLabel}>{gl('ACTIONS / HR')}</Text><Text style={s.metricValue}>≈ {formatted(rates.actionsPerHour)}</Text></View>
     <View style={s.metric}><Text style={s.metricLabel}>{gl('XP / HR')}</Text><Text style={s.metricValue}>≈ {formatted(rates.xpPerHour)}</Text></View>
     <View style={s.metric}><Text style={s.metricLabel}>{gl('AFK LEFT')}</Text><Text style={s.metricValue}>{reserve>0?formatLocalizedNumber(language,Math.round(reserve*10)/10)+unitLabel(language,'hours'):'0'+unitLabel(language,'hours')}</Text></View>
    </View>
    <View style={s.bottom}><View style={s.flex}><Text style={s.reward}>{formatted(count)} {gl(unitNames[kind])} {gl('ready')}</Text><Text style={s.sub}>+{formatted(preview.xp)} {unitLabel(language,'XP')}{resourceRate?' · '+contentText(language,resourceRate.name):''}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={gl('More activity details')} onPress={()=>setDetailOpen(true)} style={s.detailLink}><Text style={s.detailText}>{gl('Details')} ›</Text></Pressable></View>
    <View style={s.actions}><View style={s.flex}><GameButton testID={canCollect?'activity-collect-ready':'activity-collect-waiting'} title={canCollect?gl('Collect rewards'):gl('Rewards building…')} disabled={!canCollect} onPress={()=>{setDetailOpen(false);props.onClaim()}}/></View><View style={s.secondary}><GameButton title={gl('Stop')} tone="secondary" onPress={()=>requestStop()}/></View></View>
   </>}
  </View>
  {quickOpen&&state&&command?<GameModalSurface visible onClose={closeQuick} dismissOnBackdrop={!quickBusy} reduceMotion={props.reduceMotion} surfaceStyle={s.sheet}>
   <GameModalHeader domain="quests" title={quickOpen==='faith'?gl('ACTIVE BLESSINGS'):pt('Choose Active Pet')} onClose={closeQuick} closeDisabled={quickBusy}/>
   {quickOpen==='faith'?<ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><FaithPanel state={state} onCommand={runQuick} blessingsOnly/></ScrollView>:<>
    <Text style={s.sub}>{pt('The pet remains owned account-wide; this only changes the stronger active bonus.')}</Text>
    {activePet?<View style={[s.petOption,s.petSelected,s.petActiveSummary]}><View style={s.petActiveArt}>{activePetArt?<Image accessible={false} source={activePetArt} resizeMode="contain" style={s.petActiveImage}/>:<Text style={s.quickGlyph}>🐾</Text>}</View><View style={s.copy}><Text style={s.name}>{companionContent(language,activePet.name)}</Text><Text style={s.sub}>{pt('{value0} · +{value1} active',{value0:pl(COLLECTIBLE_TARGET_LABELS[activePet.target]),value1:(activePet.activeBps/100).toFixed(2)+'%'})}</Text></View><GameButton compact title={pt('Clear Active Pet')} tone="secondary" disabled={quickBusy} loading={quickBusy&&pendingPet===null} onPress={()=>choosePet()}/></View>:null}
    <ScrollView style={s.scroll} contentContainerStyle={s.petList} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {ownedPets.length?ownedPets.filter(row=>!row.selected).map(row=>{const art=petArtSource(row.id);return <Pressable key={row.id} accessibilityRole="radio" accessibilityLabel={companionContent(language,row.name)+' · '+pt('{value0} · +{value1} active',{value0:pl(COLLECTIBLE_TARGET_LABELS[row.target]),value1:(row.activeBps/100).toFixed(2)+'%'})} accessibilityState={{selected:row.selected,disabled:quickBusy,busy:quickBusy&&pendingPet===row.id}} disabled={quickBusy} onPress={()=>choosePet(row.id)} style={({pressed})=>[s.petOption,row.selected&&s.petSelected,pressed&&s.pressed]}>
      <View style={s.petArt}>{art?<Image accessible={false} source={art} resizeMode="contain" style={s.petImage}/>:<Text style={s.quickGlyph}>🐾</Text>}</View>
      <View style={s.copy}><Text style={s.name}>{companionContent(language,row.name)}</Text><Text style={s.sub}>{pt('{value0} · +{value1} active',{value0:pl(COLLECTIBLE_TARGET_LABELS[row.target]),value1:(row.activeBps/100).toFixed(2)+'%'})}{row.rarity?' · '+pl(row.rarity):''}</Text></View>
      {quickBusy&&pendingPet===row.id?<ActivityIndicator color={C.accent} size="small"/>:row.selected?<Text style={s.petCheck}>✓</Text>:null}
     </Pressable>}):<Text style={s.sub}>{pt('Collect your first pet to begin building passive bonuses.')}</Text>}
    </ScrollView>
    {petError?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.warning,{color:C.bad}]}>{petError}</Text>:null}
   </>}
  </GameModalSurface>:null}
  {detailOpen?<GameModalSurface visible onClose={()=>setDetailOpen(false)} reduceMotion={props.reduceMotion} surfaceStyle={s.sheet}>
   <GameModalHeader domain="quests" eyebrow={gl('CURRENT ACTIVITY')} title={gl(props.title)} onClose={()=>setDetailOpen(false)}/>
   <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <ActivityCard {...props} onClaim={()=>{setDetailOpen(false);props.onClaim()}} onStop={()=>{setDetailOpen(false);requestStop()}}/>
    {insights.combat?.lowProjectedHp?<Text style={[s.warning,{color:C.warning}]}>{gl('Projected health is low. Check food before continuing.')}</Text>:null}
   </ScrollView>
  </GameModalSurface>:null}
  {stopOpen?<GameModalSurface visible presentation="dialog" onClose={()=>setStopOpen(false)} reduceMotion={props.reduceMotion} surfaceStyle={s.confirmSheet}>
   <GameModalHeader domain="quests" eyebrow={gl('STOP ACTIVITY')} title={gl('Collect & stop?')} onClose={()=>setStopOpen(false)}/>
   <Text style={s.confirmCopy}>{gl('Collect the current activity rewards and stop this activity. Queued actions still follow their goal and safety rules.')}</Text>
   <View style={[s.confirmPreview,{backgroundColor:C.panel2,borderColor:C.line}]}>
    <Text style={s.name}>{gl(props.title)}</Text><Text style={s.sub}>{formatted(count)} {gl(unitNames[kind])} · +{formatted(preview.xp)} {unitLabel(language,'XP')}</Text>
   </View>
   <View style={s.actions}><View style={s.flex}><GameButton title={gl('Keep running')} tone="secondary" onPress={()=>setStopOpen(false)}/></View><View style={s.flex}><GameButton title={gl('Collect & stop')} onPress={act}/></View></View>
  </GameModalSurface>:null}
 </>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 card:{padding:spacing.md,gap:spacing.sm,borderWidth:1,borderRadius:radii.lg,borderColor:C.good,backgroundColor:C.panelRaised},
 stopped:{borderColor:C.bad},top:{flexDirection:'row',alignItems:'center',gap:6},topCompact:{flexDirection:'column',alignItems:'stretch',gap:4},
 headerControls:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'flex-end',gap:4,flexShrink:0},headerControlsStack:{flexDirection:'column',alignItems:'flex-end'},
 quickActions:{flexDirection:'row',alignItems:'center',gap:3,flexShrink:0},quickButton:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},quickEquipped:{borderColor:C.special,backgroundColor:C.specialSurface},quickDot:{position:'absolute',right:4,bottom:4,width:6,height:6,borderRadius:3,backgroundColor:C.good},quickArt:{width:29,height:29},quickGlyph:{fontSize:19,color:C.accent},
 petOption:{minHeight:60,flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},petSelected:{borderColor:C.good},petActiveSummary:{flexWrap:'wrap',padding:9},petActiveArt:{width:56,height:56,alignItems:'center',justifyContent:'center'},petActiveImage:{width:56,height:56},petArt:{width:42,height:42,alignItems:'center',justifyContent:'center'},petImage:{width:42,height:42},petCheck:{fontSize:19,color:C.good,fontWeight:'900'},
 status:{minHeight:24,maxWidth:112,flexShrink:1,paddingHorizontal:6,borderWidth:1,borderRadius:99,justifyContent:'center'},statusLabel:{fontSize:9,textAlign:'center',fontWeight:'900'},
 identity:{flex:1,minWidth:0,minHeight:44,flexDirection:'row',gap:6,alignItems:'center'},identityStack:{flex:0,width:'100%'},art:{width:36,height:36,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:10},
 copy:{flex:1,minWidth:0,gap:3},headerName:{fontSize:14,lineHeight:18,fontWeight:'900',color:C.text},headerSub:{fontSize:10,lineHeight:13,color:C.muted},name:{fontSize:16,lineHeight:21,fontWeight:'900',color:C.text},sub:{fontSize:10,lineHeight:15,color:C.muted},
 progressHead:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:5},meta:{fontSize:10,fontWeight:'900',color:C.muted},time:{fontSize:11,fontWeight:'900',color:C.text,fontVariant:['tabular-nums']},
 track:{height:6,borderRadius:99,overflow:'hidden',backgroundColor:C.line},fill:{height:'100%',borderRadius:99},
 metrics:{flexDirection:'row',gap:6},metric:{minWidth:0,flex:1,padding:7,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2,alignItems:'center',gap:3},metricLabel:{fontSize:8,lineHeight:12,color:C.muted,fontWeight:'900'},metricValue:{fontSize:12,lineHeight:17,fontWeight:'900',color:C.text},
 bottom:{flexDirection:'row',alignItems:'center',gap:8},flex:{flex:1,minWidth:0},reward:{fontSize:11,lineHeight:16,fontWeight:'800',color:C.good},
 detailLink:{minHeight:44,justifyContent:'center',paddingHorizontal:7},detailText:{fontSize:11,fontWeight:'800',color:C.info},
 statChips:{flexDirection:'row',flexWrap:'wrap',gap:5},chip:{flexGrow:1,flexShrink:1,minWidth:0,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,paddingVertical:5,paddingHorizontal:4,borderWidth:1,borderColor:C.line,borderRadius:7,backgroundColor:C.panel2},chipDot:{width:6,height:6,borderRadius:3,flexShrink:0},chipValue:{fontSize:10,fontWeight:'800',color:C.text,fontVariant:['tabular-nums']},chipLabel:{fontSize:8,fontWeight:'700',color:C.muted},
 collectRow:{flexDirection:'row',alignItems:'center',gap:8},collectInfo:{flex:1,minWidth:0,minHeight:44,justifyContent:'center'},stopLink:{alignSelf:'center',minHeight:36,justifyContent:'center',paddingHorizontal:8},
 actions:{flexDirection:'row',gap:8,alignItems:'stretch'},secondary:{flex:0.57,minWidth:0},pressed:{opacity:.72},
 sheet:{paddingHorizontal:spacing.md},scroll:{flexShrink:1,minHeight:0},content:{gap:spacing.md,paddingBottom:spacing.md},petList:{gap:6,paddingVertical:4},
 warning:{fontSize:11,lineHeight:16,fontWeight:'700'},confirmSheet:{gap:spacing.md},confirmCopy:{fontSize:13,lineHeight:19,color:C.muted},
 confirmPreview:{padding:spacing.md,borderRadius:10,borderWidth:1,gap:5}
});}
