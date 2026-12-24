import {timeUnits} from '../i18n/duration-format';
import {countText} from '../i18n/context-text';
import {unitLabel} from '../i18n/unit-labels';
import {accountExplorationProgress,explorationSkillView} from '../core/account-exploration-progress';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {EXPLORATION_ROUTES,explorationGatheringSpeedBonus,explorationScoutingSpeedMultiplier,unmetScoutingPrerequisite} from '../content/exploration';
import {WORLD_ZONES,worldZoneInDevelopment} from '../content/world-map';
import {currentRegionId} from '../core/combat-region';
import {progressWithinLevel} from '../core/progression';
import {formatGameNumber} from '../core/number-format';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import {ZoneSceneArtwork} from '../components/ZoneSceneArtwork';
import {CompanionExpeditionsV50Panel} from '../components/CompanionExpeditionsV50Panel';
import {LineworkIcon} from '../components/LineworkIcon';
import {earlyFeatureUnlocked} from '../core/feature-unlocks';
import {spacing,typography,radii,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {textC} from '../i18n/screen-copy-c';
import {contentText} from '../i18n/content-text';

export type ExplorationTab='Routes'|'Missions'|'Reports'|'Collection';

type RouteView={id:string;name:string;zoneId:string;requiredLevel:number;requiredExplorationLevel:number;unlockZoneId?:string;unlockMonsterId?:string;seconds:number;xp:number;discovered:boolean;available:boolean;ready:boolean;statusLabel:string;prerequisiteName?:string};

export function ExplorationScreen({state,now=Date.now(),onCommand,onBack}:{state:GameState;now?:number;onCommand:(command:GameCommand)=>Promise<void>;onBack?:()=>void}){
 const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
 const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
 const p=(text:string)=>progressionText(language,text);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const c=state.character;
 const [tab,setTab]=useState<ExplorationTab>('Routes');
 const [selectedRouteId,setSelectedRouteId]=useState<string|null>(null);
 if(!c)return null;
 // A migrated account must never fall back to character-active dispatch.
 if(accountExplorationProgress(state))return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Panel><Text style={s.bodyMuted}>{SCOUT_ACTION_COPY[language].unavailableExploration}</Text>{onBack?<GameButton title={p('Skills')} onPress={onBack}/>:null}</Panel></ScrollView>;

 const regionId=currentRegionId(state);
 const exploration=explorationSkillView(state);
 const level=exploration?.level??1;
 const xp=exploration?.xp??0;
 const progress=progressWithinLevel(xp,level);
 const ratio=level>=100?1:Math.min(1,progress.current/Math.max(1,progress.need));
 const gatheringPercent=Math.round(explorationGatheringSpeedBonus(level)*100);
 const scoutSpeed=explorationScoutingSpeedMultiplier(level);
 const scoutPercent=Math.round((scoutSpeed-1)*100);
 const explored=state.exploredRouteIds??[];
 const formatNum=(n:number)=>formatGameNumber(n,state.settings.numberMode,state.settings.language);

 const routes:RouteView[]=EXPLORATION_ROUTES.map(route=>{
  const zone=WORLD_ZONES.find(z=>z.id===route.zoneId);
  const here=regionId===route.zoneId;
  const discovered=explored.includes(route.id);
  const zoneAvailable=!!zone&&!worldZoneInDevelopment(zone);
  const characterReady=c.level>=route.requiredLevel;
  const explorationReady=level>=route.requiredExplorationLevel;
  const prerequisite=unmetScoutingPrerequisite(route,explored);
  const ready=here&&zoneAvailable&&characterReady&&explorationReady&&!prerequisite;
  const statusLabel=discovered?t('MAPPED'):!zoneAvailable?t('In Development'):!characterReady?p('Char Lv')+' '+route.requiredLevel:!explorationReady?p('Exp Lv')+' '+route.requiredExplorationLevel:prerequisite?p('PRIOR SURVEY'):!here?t('TRAVEL'):t('READY');
  return {id:route.id,name:contentText(language,route.name),zoneId:route.zoneId,requiredLevel:route.requiredLevel,requiredExplorationLevel:route.requiredExplorationLevel,unlockZoneId:route.unlockZoneId,unlockMonsterId:route.unlockMonsterId,seconds:route.seconds,xp:route.xp,discovered,available:zoneAvailable,ready,statusLabel,prerequisiteName:prerequisite&&contentText(language,prerequisite.name)};
 });

 const totalRoutes=routes.filter(r=>r.available).length;
 const discoveredCount=routes.filter(r=>r.discovered).length;
 const currentRoutes=routes.filter(r=>r.zoneId===regionId);
 const otherRoutes=routes.filter(r=>r.zoneId!==regionId&&r.available);

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ExplorationHeader level={level} progress={progress} ratio={ratio} gatheringPercent={gatheringPercent} scoutPercent={scoutPercent} discoveredCount={discoveredCount} totalRoutes={totalRoutes} formatNum={formatNum} s={s} C={C} t={t} p={p} onBack={onBack}/>

  <View style={s.tabBar}>
   {(['Routes','Missions','Reports','Collection'] as ExplorationTab[]).map(id=><Pressable key={id} onPress={()=>{setTab(id);setSelectedRouteId(null);}} accessibilityRole="tab" accessibilityState={{selected:tab===id}} accessibilityLabel={p(id)} style={[s.tab,tab===id&&s.tabActive]}>
    <Text style={[s.tabLabel,tab===id&&s.tabLabelActive]}>{p(id)}</Text>
   </Pressable>)}
  </View>

  {tab==='Routes'&&!selectedRouteId&&<RoutesTab currentRoutes={currentRoutes} otherRoutes={otherRoutes} scoutSpeed={scoutSpeed} onSelect={setSelectedRouteId} s={s} C={C} p={p} t={t}/>}

  {tab==='Routes'&&selectedRouteId&&routes.find(r=>r.id===selectedRouteId)&&<RouteDispatchPanel route={routes.find(r=>r.id===selectedRouteId)!} scoutSpeed={scoutSpeed} level={level} onDispatch={()=>{void onCommand({type:'explore',args:{id:selectedRouteId}});setSelectedRouteId(null);}} onBack={()=>setSelectedRouteId(null)} s={s} C={C} p={p} t={t}/>}

  {tab==='Missions'&&<MissionsTab s={s} C={C} p={p} state={state} now={now} onCommand={onCommand}/>}

  {tab==='Reports'&&<ReportsTab s={s} C={C} p={p}/>}

  {tab==='Collection'&&<CollectionTab routes={routes} discoveredCount={discoveredCount} totalRoutes={totalRoutes} s={s} C={C} p={p} t={t}/>}
 </ScrollView>;
}

function ExplorationHeader({level,progress,ratio,gatheringPercent,scoutPercent,discoveredCount,totalRoutes,formatNum,s,C,t,p,onBack}:{level:number;progress:{current:number;need:number};ratio:number;gatheringPercent:number;scoutPercent:number;discoveredCount:number;totalRoutes:number;formatNum:(n:number)=>string;s:ReturnType<typeof makeStyles>;C:ThemeColors;t:Function;p:Function;onBack?:()=>void}){
 const [collapsed,setCollapsed]=useState(false),language=useGameLanguage();
 const nextPerkLevel=level>=100?undefined:Math.min(100,(Math.floor(level/10)+1)*10);
 return <Pressable accessibilityRole="button" accessibilityHint={textC(language,collapsed?'Expand exploration summary':'Collapse exploration summary')} onPress={()=>setCollapsed(v=>!v)} style={s.header}>
  <View style={s.headerTop}>
   <View style={s.headerLeft}>
    {onBack?<Pressable accessibilityRole="button" accessibilityLabel={textC(language,'Back to Skills')} onPress={onBack} hitSlop={{top:8,bottom:8,left:8,right:8}} style={s.headerBack}><Text style={s.headerBackText}>‹ {p('Skills')}</Text></Pressable>:null}
    <Text style={s.headerEyebrow}>{p('ACCOUNT EXPLORATION')}</Text>
    <Text style={s.headerLevel}>{p('Level')} {level}</Text>
   </View>
   <View style={s.headerRight}>
    <View style={s.headerBadge}><Text style={s.headerBadgeText}>+{gatheringPercent}% {p('gathering')}</Text></View>
    <Text style={s.collapseChevron}>{collapsed?'▾':'▴'}</Text>
   </View>
  </View>
  {!collapsed&&<>
   <View style={s.statsRow}>
    <View style={s.stat}><Text style={s.statValue}>{discoveredCount}/{totalRoutes}</Text><Text style={s.statLabel}>{t('MAPPED')}</Text></View>
    <View style={s.stat}><Text style={s.statValue}>+{gatheringPercent}%</Text><Text style={s.statLabel}>{p('Gather')}</Text></View>
    <View style={s.stat}><Text style={s.statValue}>+{scoutPercent}%</Text><Text style={s.statLabel}>{p('Scout')}</Text></View>
   </View>
   <View style={s.xpTrack}><View style={[s.xpFill,{width:`${Math.max(3,ratio*100)}%`}]}/></View>
   <View style={s.xpMeta}>
    <Text style={s.xpText}>{formatNum(progress.current)} / {formatNum(progress.need)} {unitLabel(language,'XP')}</Text>
    <Text style={s.xpText}>{level>=100?p('Mastered'):`${Math.floor(ratio*100)}%`}</Text>
   </View>
   {nextPerkLevel?<Text style={s.perkHint}>{p('Next Trailcraft upgrade at Exploration Lv')} {nextPerkLevel}</Text>:null}
  </>}
 </Pressable>;
}

function RoutesTab({currentRoutes,otherRoutes,scoutSpeed,onSelect,s,C,p,t}:{currentRoutes:RouteView[];otherRoutes:RouteView[];scoutSpeed:number;onSelect:(id:string)=>void;s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function;t:Function}){
 const language=useGameLanguage();
 const [showOther,setShowOther]=useState(false);
 const mapped=currentRoutes.filter(r=>r.discovered).length;
 return <>
  <View style={s.sectionRow}>
   <Text style={s.sectionLabel}>{p('CURRENT REGION')}</Text>
   <Text style={s.sectionProgress}>{countText(language,`${mapped}/${currentRoutes.length}`,t('MAPPED'))}</Text>
  </View>
  {!currentRoutes.length?<Text style={s.bodyMuted}>{p('No scouting surveys are available in this region yet.')}</Text>:null}
  {currentRoutes.map(route=><RouteCard key={route.id} featured route={route} scoutSpeed={scoutSpeed} onSelect={onSelect} s={s} C={C} p={p} t={t}/>)}

  {otherRoutes.length>0&&<Pressable onPress={()=>setShowOther(v=>!v)} accessibilityRole="button" accessibilityState={{expanded:showOther}} style={s.disclosureRow}>
   <Text style={s.disclosureLabel}>{showOther?p('Hide other regions'):p('View other regions')} ({otherRoutes.length})</Text>
   <Text style={s.disclosureArrow}>{showOther?'▲':'▼'}</Text>
  </Pressable>}
  {showOther&&otherRoutes.map(route=><RouteCard key={route.id} route={route} scoutSpeed={scoutSpeed} onSelect={onSelect} s={s} C={C} p={p} t={t}/>)}
 </>;
}

function RouteCard({route,featured=false,scoutSpeed,onSelect,s,C,p,t}:{route:RouteView;featured?:boolean;scoutSpeed:number;onSelect:(id:string)=>void;s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function;t:Function}){
 const language=useGameLanguage();
 const statusColor=route.discovered?C.special:route.ready?C.good:C.warning;
 const interactive=route.ready||route.discovered;
 return <Pressable onPress={interactive?()=>onSelect(route.id):undefined} disabled={!interactive} accessibilityRole="button" accessibilityLabel={`${route.name}, ${route.statusLabel}`} accessibilityState={{disabled:!interactive}} style={({pressed})=>[s.routeCard,route.ready&&s.routeCardReady,pressed&&interactive&&s.routeCardPressed]}>
  {featured?<View style={s.routePanorama}><ZoneSceneArtwork regionId={route.zoneId}/></View>:null}
  <View style={featured?s.routeFeaturedBody:s.routeCompact}>
  {!featured?<View style={s.routeThumbnail}><ZoneSceneArtwork regionId={route.zoneId} muted={!interactive}/></View>:null}
  <View style={featured?s.routeFeaturedBody:s.routeContent}>
  <View style={s.routeTop}>
   <View style={s.routeNameCol}>
    <Text style={s.routeName}>{route.name}</Text>
   </View>
   <Text style={[s.routeTag,{color:statusColor}]}>{route.statusLabel}</Text>
  </View>
  <Text style={s.routeArea}>{WORLD_ZONES.find(z=>z.id===route.zoneId)?.name??route.zoneId} · {p('Exp Lv')} {route.requiredExplorationLevel}</Text>
  <View style={s.routeMetrics}><Text style={s.routeMetric}>{timeUnits(language,formatSeconds(Math.round(route.seconds/scoutSpeed)))}</Text><Text style={[s.routeMetric,{color:C.accent}]}>+{route.xp} {p('XP')}</Text></View>
  {route.prerequisiteName?<Text style={s.routePrereq}>{p('First map')} {route.prerequisiteName}</Text>:null}
  {route.unlockMonsterId?<Text style={s.routeReward}>{route.discovered?t('Encounter revealed'):t('Reveals a regional encounter')}</Text>:null}
  {route.unlockZoneId?<Text style={s.routeReward}>{route.discovered?p('Route discovered to'):p('Discovers the route to')} {WORLD_ZONES.find(z=>z.id===route.unlockZoneId)?.name??route.unlockZoneId}</Text>:null}
  {interactive&&<View style={[s.routeAction,featured&&s.routeActionFeatured]}><Text style={[s.routeActionLabel,{color:C.info}]}>{route.discovered?p('Scout again'):p('Scout route')} ›</Text></View>}
  </View>
  </View>
 </Pressable>;
}

function RouteDispatchPanel({route,scoutSpeed,level,onDispatch,onBack,s,C,p,t}:{route:RouteView;scoutSpeed:number;level:number;onDispatch:()=>void;onBack:()=>void;s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function;t:Function}){
 const language=useGameLanguage();
 const effectiveSeconds=Math.round(route.seconds/scoutSpeed);
 return <>
  <Pressable onPress={onBack} accessibilityRole="button" style={s.backInline}><Text style={s.backArrowInline}>‹</Text><Text style={s.backLabelInline}>{p('Routes')}</Text></Pressable>

  <Panel>
   <View style={s.routePanorama}><ZoneSceneArtwork regionId={route.zoneId}/></View>
   <Text style={s.dispatchEyebrow}>{route.discovered?p('PRACTICE SCOUT'):p('DISCOVERY SCOUT')}</Text>
   <Text style={s.dispatchName}>{route.name}</Text>
   <Text style={s.routeMeta}>{WORLD_ZONES.find(z=>z.id===route.zoneId)?.name??route.zoneId} · {p('Exp Lv')} {route.requiredExplorationLevel}</Text>
  </Panel>

  <Text style={s.sectionLabel}>{p('SCOUT DETAILS')}</Text>
  <Panel>
   <View style={s.costRow}><Text style={s.costLabel}>{p('Duration')}</Text><Text style={s.costValue}>{timeUnits(language,formatSeconds(effectiveSeconds))}</Text></View>
   <View style={s.costRow}><Text style={s.costLabel}>{p('Expected XP')}</Text><Text style={[s.costValue,{color:C.info}]}>+{route.xp}</Text></View>
   {route.unlockZoneId&&!route.discovered?<View style={[s.costRow,{borderBottomWidth:0}]}><Text style={s.costLabel}>{p('Discovery')}</Text><Text style={[s.costValue,{color:C.accent}]}>{p('Route to')} {WORLD_ZONES.find(z=>z.id===route.unlockZoneId)?.name??route.unlockZoneId}</Text></View>:null}
   {route.unlockMonsterId&&!route.discovered?<View style={[s.costRow,{borderBottomWidth:0}]}><Text style={s.costLabel}>{p('Discovery')}</Text><Text style={[s.costValue,{color:C.accent}]}>{t('Reveals a regional encounter')}</Text></View>:null}
   {!route.unlockZoneId&&!route.unlockMonsterId?<View style={[s.costRow,{borderBottomWidth:0}]}><Text style={s.costLabel}>{p('Type')}</Text><Text style={s.costValue}>{route.discovered?p('Practice run'):p('First discovery')}</Text></View>:null}
  </Panel>

  <Text style={s.sectionLabel}>{p('COMPANION TEAM')}</Text>
  <Panel>
   <Text style={s.bodyMuted}>{p('A free local guide will accompany this scout. Companions can be assigned once the scouting board is released.')}</Text>
  </Panel>

  <GameButton title={`${route.discovered?p('Send practice scout'):p('Send scout')} ›`} disabled={!route.ready&&!route.discovered} onPress={onDispatch} tone="primary"/>
 </>;
}

/**
 * Companion expeditions, where the player sends companions out for resources,
 * gold and XP. This is the dispatch board that already issues rewards, rather
 * than the Scouting 2.0 mission catalogue, which so far only quotes them.
 */
function MissionsTab({s,C,p,state,now,onCommand}:{s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function;
 state:GameState;now:number;onCommand:(command:GameCommand)=>Promise<void>}){
 if(!earlyFeatureUnlocked(state,'companions'))return <View style={s.empty}>
  <LineworkIcon name="expedition" size={30} tint={C.accent}/>
  <Text style={s.emptyTitle}>{p('Scouting Missions')}</Text>
  <Text style={s.emptyText}>{p('Recruit your first companion to send expeditions for gold and companion essence.')}</Text>
    <Text style={s.emptyText}>{p('Six missions rotate on the board every eight hours.')}</Text>
 </View>;
 return <CompanionExpeditionsV50Panel state={state} now={now} onCommand={onCommand}/>;
}

function ReportsTab({s,C,p}:{s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function}){
 return <View style={s.empty}>
  <LineworkIcon name="journal" size={30} muted/>
  <Text style={s.emptyTitle}>{p('Scout Reports')}</Text>
  <Text style={s.emptyText}>{p('Completed scouting assignments appear here. Collect reports to earn Exploration XP and record discoveries.')}</Text>
  <Text style={s.emptyHint}>{p('Send a scout from the Routes tab to begin')}</Text>
 </View>;
}

function CollectionTab({routes,discoveredCount,totalRoutes,s,C,p,t}:{routes:RouteView[];discoveredCount:number;totalRoutes:number;s:ReturnType<typeof makeStyles>;C:ThemeColors;p:Function;t:Function}){
 const language=useGameLanguage();
 const ratio=totalRoutes>0?discoveredCount/totalRoutes:0;
 const zones=[...new Set(routes.filter(r=>r.available).map(r=>r.zoneId))];

 return <>
  <View style={s.collectionHeader}>
   <Text style={s.bodyMuted}>{p('Discovery progress')}</Text>
   <Text style={s.collectionCount}>{discoveredCount} / {totalRoutes}</Text>
  </View>
  <View style={s.progressTrack}><View style={[s.progressFill,{width:`${Math.max(3,ratio*100)}%`}]}/></View>

  {zones.map(zoneId=>{
   const zoneName=WORLD_ZONES.find(z=>z.id===zoneId)?.name??zoneId;
   const zoneRoutes=routes.filter(r=>r.zoneId===zoneId&&r.available);
   const zoneMapped=zoneRoutes.filter(r=>r.discovered).length;
   return <View key={zoneId} style={s.collectionCard}>
    <View style={s.collectionRegion}>
     <View style={s.routeThumbnail}><ZoneSceneArtwork regionId={zoneId} muted={zoneMapped===0}/></View>
     <View style={s.discoveryInfo}><Text style={s.routeName}>{zoneName}</Text><Text style={[s.discoveryMeta,zoneMapped===zoneRoutes.length&&{color:C.good}]}>{countText(language,`${zoneMapped}/${zoneRoutes.length}`,t('MAPPED'))}</Text></View>
    </View>
    {zoneRoutes.map(r=><View key={r.id} style={s.discoveryRow}>
     <View style={[s.discoveryDot,{backgroundColor:r.discovered?C.info:C.disabled}]}/>
     <View style={s.discoveryInfo}>
      <Text style={[s.discoveryName,!r.discovered&&{color:C.disabled}]}>{r.discovered?r.name:p('Undiscovered route')}</Text>
      <Text style={s.discoveryMeta}>{p('Exp Lv')} {r.requiredExplorationLevel}</Text>
     </View>
     {r.discovered&&<Text style={s.mappedBadge}>{t('MAPPED')}</Text>}
    </View>)}
   </View>;
  })}

  <Text style={s.sectionLabel}>{p('ACHIEVEMENTS')}</Text>
  <AchievementCard name={p('Trailblazer')} desc={p('Map 10 routes')} current={discoveredCount} target={10} color={C.info} s={s} C={C}/>
  <AchievementCard name={p('Cartographer')} desc={p('Map all available routes')} current={discoveredCount} target={totalRoutes} color={C.warning} s={s} C={C}/>
 </>;
}

function AchievementCard({name,desc,current,target,color,s,C}:{name:string;desc:string;current:number;target:number;color:string;s:ReturnType<typeof makeStyles>;C:ThemeColors}){
 const pct=target>0?Math.min(100,current/target*100):0;
 return <Panel>
  <View style={s.achievementRow}><Text style={s.achievementName}>{name}</Text><Text style={[s.achievementProgress,{color}]}>{current}/{target}</Text></View>
  <Text style={s.bodyMuted}>{desc}</Text>
  <View style={s.progressTrack}><View style={[s.progressFill,{width:`${Math.max(3,pct)}%`,backgroundColor:color}]}/></View>
 </Panel>;
}

function formatSeconds(sec:number){
 if(sec<60)return sec+'s';
 const min=Math.floor(sec/60),s=sec%60;
 if(min<60)return s>0?min+'m '+s+'s':min+'m';
 return Math.floor(min/60)+'h '+min%60+'m';
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:spacing.sm,paddingBottom:spacing.xl,maxWidth:660,width:'100%',alignSelf:'center'},
 backRow:{flexDirection:'row',alignItems:'center',gap:4,marginBottom:4},backArrow:{fontSize:22,color:C.info,fontWeight:'700',lineHeight:24},backLabel:{...typography.body,color:C.info,fontWeight:'600'},

 header:{gap:8,padding:spacing.sm,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.lg,backgroundColor:C.panel2},
 headerTop:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:8},
 headerLeft:{flex:1},
 headerRight:{alignItems:'flex-end',gap:6},
 headerBack:{marginBottom:2},
 headerBackText:{...typography.body,color:C.info,fontWeight:'700'},
 headerEyebrow:{fontSize:11,color:C.info,fontWeight:'900'},
 headerLevel:{...typography.title,color:C.text},
 headerBadge:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:8,paddingVertical:4,borderRadius:radii.sm,backgroundColor:C.goodSurface,borderWidth:1,borderColor:C.good},
 headerBadgeText:{fontSize:11,color:C.good,fontWeight:'700'},
 collapseChevron:{fontSize:14,color:C.muted,fontWeight:'700'},
 statsRow:{flexDirection:'row',gap:8},
 stat:{flex:1,alignItems:'center',paddingVertical:6,borderRadius:radii.sm,backgroundColor:C.panel},
 statValue:{...typography.bodyStrong,color:C.text},
 statLabel:{fontSize:11,color:C.muted},
 xpTrack:{height:5,borderRadius:3,backgroundColor:C.panel,overflow:'hidden'},
 xpFill:{height:'100%',borderRadius:3,backgroundColor:C.info},
 xpMeta:{flexDirection:'row',justifyContent:'space-between'},
 xpText:{fontSize:11,color:C.muted},
 perkHint:{...typography.caption,color:C.muted},

 tabBar:{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line,backgroundColor:C.panel2,borderRadius:radii.md,overflow:'hidden'},
 tab:{flex:1,alignItems:'center',paddingVertical:10,borderBottomWidth:2,borderBottomColor:'transparent'},
 tabActive:{borderBottomColor:C.info},
 tabLabel:{fontSize:12,color:C.muted,fontWeight:'500'},
 tabLabelActive:{color:C.info,fontWeight:'700'},

 sectionLabel:{fontSize:11,color:C.muted,fontWeight:'900',marginTop:8},
 sectionRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:8},
 sectionProgress:{fontSize:11,color:C.good,fontWeight:'900'},

 bodyMuted:{...typography.caption,color:C.muted},

 routeCard:{padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,gap:8,overflow:'hidden'},
 routePanorama:{height:110,borderRadius:radii.sm,overflow:'hidden',backgroundColor:C.panel2},
 routeThumbnail:{width:76,height:68,borderRadius:radii.sm,overflow:'hidden',backgroundColor:C.panel2},
 routeCompact:{flexDirection:'row',alignItems:'flex-start',gap:10},
 routeFeaturedBody:{minWidth:0,gap:4},
 routeContent:{flex:1,minWidth:0,gap:4},
 routeMetrics:{flexDirection:'row',flexWrap:'wrap',gap:6},
 routeMetric:{...typography.caption,color:C.text,backgroundColor:C.panel2,borderRadius:radii.sm,paddingHorizontal:7,paddingVertical:3,fontWeight:'700'},
 routeCardPressed:{opacity:.75},
 routeCardReady:{borderColor:C.selectionLine,backgroundColor:C.selection},
 routeTop:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:6},
 routeNameCol:{flex:1,minWidth:0},
 routeName:{...typography.bodyStrong,color:C.text},
 routeArea:{...typography.caption,color:C.info},
 routeTag:{fontSize:11,fontWeight:'900',maxWidth:'45%',textAlign:'right'},
 routeMeta:{...typography.caption,color:C.muted},
 routePrereq:{...typography.caption,color:C.warning},
 routeReward:{...typography.caption,color:C.accent},
 routeAction:{alignSelf:'flex-start',marginTop:2},
 routeActionFeatured:{alignSelf:'stretch',alignItems:'center',justifyContent:'center',minHeight:36,backgroundColor:C.panel2,borderRadius:radii.sm,marginTop:4},
 routeActionLabel:{fontSize:12,fontWeight:'700'},

 disclosureRow:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingVertical:8},
 disclosureLabel:{...typography.caption,color:C.info,fontWeight:'600'},
 disclosureArrow:{fontSize:11,color:C.info},

 backInline:{flexDirection:'row',alignItems:'center',gap:4,marginBottom:4},
 backArrowInline:{fontSize:18,color:C.info,fontWeight:'700'},
 backLabelInline:{...typography.caption,color:C.info,fontWeight:'600'},
 dispatchEyebrow:{fontSize:11,color:C.info,fontWeight:'900'},
 dispatchName:{...typography.title,color:C.text},

 costRow:{flexDirection:'row',justifyContent:'space-between',paddingVertical:4,borderBottomWidth:1,borderBottomColor:C.line},
 costLabel:{...typography.caption,color:C.muted},
 costValue:{...typography.caption,color:C.text,fontWeight:'600'},

 empty:{alignItems:'center',padding:spacing.xl,gap:8},
 emptyIcon:{fontSize:28,color:C.muted},
 emptyTitle:{...typography.bodyStrong,color:C.text},
 emptyText:{...typography.caption,color:C.muted,textAlign:'center',maxWidth:280},
 emptyHint:{...typography.caption,color:C.disabled,fontWeight:'700'},

 collectionCard:{borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,padding:spacing.sm,gap:4},
 collectionRegion:{flexDirection:'row',alignItems:'center',gap:10},
 collectionHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 collectionCount:{...typography.bodyStrong,color:C.text},
 progressTrack:{height:5,borderRadius:3,backgroundColor:C.panel2,overflow:'hidden'},
 progressFill:{height:'100%',borderRadius:3,backgroundColor:C.info},

 discoveryRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6,borderBottomWidth:1,borderBottomColor:C.line},
 discoveryDot:{width:8,height:8,borderRadius:4},
 discoveryInfo:{flex:1},
 discoveryName:{...typography.bodyStrong,color:C.text,fontSize:13},
 discoveryMeta:{fontSize:11,color:C.muted},

 achievementRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 achievementName:{...typography.bodyStrong,color:C.text,fontSize:13},
 achievementProgress:{fontSize:12,fontWeight:'700'},

 mappedBadge:{color:C.special,fontSize:11,fontWeight:'900'}
});}
