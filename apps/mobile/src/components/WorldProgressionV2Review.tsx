import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {WORLD_CHAPTER_GROUPS} from '../content/world-chapters';
import {WORLD_ZONES} from '../content/world-map';
import {REGIONAL_AREAS} from '../content/regional-areas';
import {EXPLORATION_ROUTES} from '../content/exploration';
import {FROSTMARCH_SCOUT_ADDITIONS_V2} from '../content/scouting-ui-reference-v2';
import {MONSTER_MASTERY_MILESTONES} from '../core/monster-mastery-presentation';
import {MONSTER_MASTERY_MAX_KILLS,monsterMasteryKillsForRank} from '../core/monster-mastery';
import {ENEMY_FAMILY_MASTERY_MILESTONES,FAMILY_MASTERY_MAX_POINTS,familyMasteryPointsForRank} from '../core/enemy-family-mastery';
import {RegionArtwork} from './RegionArtwork';
import {GameButton} from './GameButton';
import {SectionV2,StatStripV2,TabsV2,DisclosureV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
type Mode='regions'|'scouting'|'mastery';
const fmt=(n:number)=>n.toLocaleString('en-US');
const routes=[...EXPLORATION_ROUTES.map(r=>({id:r.id,zoneId:r.zoneId,name:r.name,requiredExplorationLevel:r.requiredExplorationLevel,seconds:r.seconds,prerequisite:r.prerequisiteRouteId??({SCOUT_SILVERBROOK:'SCOUT_GREENFIELDS',SCOUT_IRONWOOD:'SCOUT_SILVERBROOK',SCOUT_OLD_MINES:'SCOUT_IRONWOOD',SCOUT_KINGS_ROAD:'SCOUT_OLD_MINES',SCOUT_SUNSCAR:'SCOUT_KINGS_ROAD',SCOUT_FROSTMARCH:'SCOUT_SUNSCAR'} as Record<string,string>)[r.id]})),...FROSTMARCH_SCOUT_ADDITIONS_V2.map(r=>({id:r.id,zoneId:'FROSTMARCH',name:'Survey '+(REGIONAL_AREAS.find(a=>a.id===r.areaId)?.name??r.areaId),requiredExplorationLevel:r.requiredExplorationLevel,seconds:r.seconds,prerequisite:r.prerequisite}))];
export function WorldProgressionV2Review({initialMode='regions',onClose,guided}:{initialMode?:Mode;onClose:()=>void;guided?:string}){
 const C=useGameTheme(),[mode,setMode]=useState<Mode>(initialMode),[chapterId,setChapterId]=useState<string>('ASTERFALL_HEARTLANDS'),[expanded,setExpanded]=useState<string|null>(null),[mastery,setMastery]=useState<'species'|'family'>('species');
 const chapter=WORLD_CHAPTER_GROUPS.find(c=>c.id===chapterId)??WORLD_CHAPTER_GROUPS[0],zones=WORLD_ZONES.filter(z=>chapter.regionIds.includes(z.id)),released=zones.some(z=>z.availability==='released');
 const chapterRoutes=routes.filter(r=>zones.some(z=>z.id===r.zoneId&&z.availability==='released'));
 const chip=(title:string,active:boolean,onPress:()=>void)=><Pressable key={title} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,{borderColor:active?gameplayAccentV2(C,'gathering'):C.line,backgroundColor:active?C.selection:C.panel}]}><Text style={[typography.body,{color:C.text}]}>{title}</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,'gathering')}]}>World progression</Text><GameButton compact tone="secondary" title="Back" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>Private design reference · no player travel, discovery or mastery state connected.</Text>
  <TabsV2<Mode> domain="gathering" active={mode} onChange={v=>{setMode(v);setExpanded(null)}} options={[{id:'regions',label:'Regions'},{id:'scouting',label:'Scouting'},{id:'mastery',label:'Mastery',domain:'combat'}]}/>
  {mode!=='mastery'?<>
   <View style={s.wrap}>{WORLD_CHAPTER_GROUPS.map(c=>chip(c.name,c.id===chapterId,()=>{setChapterId(c.id);setExpanded(null)}))}</View>
   <View style={[s.banner,{backgroundColor:C.stage}]}><RegionArtwork regionId={zones[0]?.id??'GREENFIELDS'} muted/><View style={[s.bannerCopy,{backgroundColor:C.panel}]}><Text style={[typography.title,{color:C.text}]}>{chapter.numeral} · {chapter.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{chapter.description}</Text></View></View>
   {mode==='regions'?<SectionV2 title="Region catalogue" domain="gathering" summary={released?'Released content reference':'In development'}>
    {zones.map(z=><DisclosureV2 key={z.id} title={z.name} guideCue={guided===z.id?'Inspect region and requirements':undefined} summary={z.availability==='released'?'Lv '+z.minLevel+'–'+z.maxLevel:'Future region'} expanded={expanded===z.id} onToggle={()=>setExpanded(old=>old===z.id?null:z.id)}>
     <Text style={[typography.body,{color:C.text}]}>{z.subtitle}</Text>
     {z.availability==='released'?<><Text style={[typography.caption,{color:C.muted}]}>Personal access unverified. Level alone does not establish travel permission.</Text>{REGIONAL_AREAS.filter(a=>a.regionId===z.id).map(a=><View key={a.id} style={[s.area,{borderColor:C.line}]}><Text style={[typography.bodyStrong,{color:C.text}]}>{a.name} · Lv {a.minLevel}–{a.maxLevel}</Text><Text style={[typography.caption,{color:C.muted}]}>{a.identity}</Text><Text style={[typography.caption,{color:C.text}]}>{a.activities.join(' - ')}</Text><Text style={[typography.caption,{color:C.warning}]}>{a.hazards.join(' - ')}</Text></View>)}</>:<Text style={[typography.caption,{color:C.muted}]}>{z.developmentNote}</Text>}
    </DisclosureV2>)}
    <Text style={[typography.caption,{color:C.muted}]}>Existing regional level bands are reference only; 2.0 travel and profession policy require consolidation.</Text>
   </SectionV2>:<SectionV2 title="Companion scouting" domain="companions" summary={chapterRoutes.length+' routes'}>
    <Text style={[typography.body,{color:C.text}]}>Account-wide Exploration. Send a guide or spare companions while characters continue their activities. Existing access is retained separately from new discoveries.</Text>
    <Text style={[typography.caption,{color:C.muted}]}>One account-wide XP-bearing assignment; existing camp capacity preserved. Routes, Missions, Reports and Collection remain the upstream scouting board sections.</Text>
    {chapterRoutes.map(r=><DisclosureV2 key={r.id} title={r.name} guideCue={guided===r.id?'Inspect scouting requirements':undefined} summary={'Exploration Lv '+r.requiredExplorationLevel} expanded={expanded===r.id} onToggle={()=>setExpanded(old=>old===r.id?null:r.id)}><Text style={[typography.body,{color:C.text}]}>Base route duration: {r.seconds}s</Text>{r.prerequisite?<Text style={[typography.caption,{color:C.muted}]}>Previous route: {routes.find(x=>x.id===r.prerequisite)?.name??r.prerequisite}</Text>:null}<Text style={[typography.caption,{color:C.muted}]}>Discovery and inherited access must be verified separately. No dispatch available in this preview.</Text></DisclosureV2>)}
    {!chapterRoutes.length?<Text style={[typography.caption,{color:C.muted}]}>No released scouting routes in this chapter.</Text>:null}
   </SectionV2>}
  </>:<>
   <TabsV2<'species'|'family'> domain="combat" active={mastery} onChange={v=>{setMastery(v);setExpanded(null)}} options={[{id:'species',label:'Monster'},{id:'family',label:'Enemy family'}]}/>
   <StatStripV2 domain="combat" items={[{label:'Maximum rank',value:'30'},{label:mastery==='species'?'Kills to max':'Points to max',value:fmt(mastery==='species'?MONSTER_MASTERY_MAX_KILLS:FAMILY_MASTERY_MAX_POINTS)}]}/>
   <SectionV2 title="Mastery milestones" domain="combat"><Text style={[typography.caption,{color:C.muted}]}>Existing mastery progression reference. No player rank, discovered enemy or reward is inferred.</Text>{(mastery==='species'?MONSTER_MASTERY_MILESTONES:ENEMY_FAMILY_MASTERY_MILESTONES).map(m=><DisclosureV2 key={m.rank} title={'Rank '+m.rank+' · '+m.label} summary={fmt(mastery==='species'?monsterMasteryKillsForRank(m.rank):familyMasteryPointsForRank(m.rank))+(mastery==='species'?' kills':' points')} expanded={expanded===String(m.rank)} onToggle={()=>setExpanded(old=>old===String(m.rank)?null:String(m.rank))}><Text style={[typography.body,{color:C.text}]}>{m.detail}</Text></DisclosureV2>)}<Text style={[typography.caption,{color:C.muted}]}>Monster and family mastery progress independently. Actual drop knowledge remains gated by verified mastery.</Text></SectionV2>
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},chip:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'},banner:{minHeight:120,borderRadius:8,overflow:'hidden',justifyContent:'flex-end',paddingTop:60},bannerCopy:{padding:spacing.sm,gap:spacing.xs},area:{borderTopWidth:1,paddingTop:spacing.sm,gap:spacing.xs}});
