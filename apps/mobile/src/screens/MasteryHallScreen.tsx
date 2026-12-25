import {countText} from '../i18n/context-text';
import {contentText} from '../i18n/content-text';
import {textD} from '../i18n/screen-copy-d';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,SkillId} from '../core/types';
import type {WorkingTowardDestination} from '../core/working-toward';
import {JOURNAL_ACHIEVEMENTS_V42,JOURNAL_TITLES_V42} from '../core/adventurers-journal-v42';
import {professionMasteryHallSummary,professionMasteryMasteredRecords} from '../core/profession-mastery-presentation';
import {masteryBrowserFiltered,masteryBrowserGroups,masteryBrowserRecommendation,masteryBrowserRegions,masteryBrowserRows,masteryBrowserSummary,masterySkillName,type MasteryBrowserRow,type MasteryBrowserSort,type MasteryBrowserStatus,type MasteryTrack} from '../core/mastery-browser';
import {formatGameNumber} from '../core/number-format';
import {localizeGameplay} from '../i18n/gameplay';
import {profileMasteryPrestige} from '../core/profile-prestige';
import {Panel} from '../components/Panel';
import {FilterChipV2,ScreenTitleV2,SectionHeadingV2} from '../components/GameUiV2';
import {GameModalHeader,GameModalSurface} from '../components/GameModalSurface';
import {SearchField} from '../components/SearchField';
import {LineworkIcon} from '../components/LineworkIcon';
import {labelCaseV2} from '../ui/label-case';
import {GameButton} from '../components/GameButton';
import {equipmentTheme,radii,spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

type MasteryTab=MasteryTrack|'hall';
type Glyph='skillGathering'|'skillCrafting'|'skillHerbalism'|'skillAlchemy'|'skillTailoring'|'skillFishing'|'roadmapWorldBoss'|'trials'|'trophy'|'supplies';
const TRACK_GLYPH:Record<MasteryTrack,Glyph>={profession:'skillGathering',monster:'roadmapWorldBoss',family:'trials'};
const SKILL_GLYPH:Partial<Record<SkillId,Glyph>>={mining:'skillGathering',woodcutting:'skillGathering',fishing:'skillFishing',herbalism:'skillHerbalism',smithing:'skillCrafting',cooking:'supplies',alchemy:'skillAlchemy',tailoring:'skillTailoring',enchanting:'trials'};
const skillGlyph=(skillId?:SkillId):Glyph=>(skillId&&SKILL_GLYPH[skillId])||'skillCrafting';
const rowGlyph=(row:MasteryBrowserRow):Glyph=>row.track==='profession'?skillGlyph(row.skillId):TRACK_GLYPH[row.track];
const ROW_LIMIT=12;
const tierLabel=(value:string)=>value.charAt(0).toUpperCase()+value.slice(1);
const percentText=(value:number)=>`+${Number(value.toFixed(2))}%`;

export function MasteryHallScreen({state,onOpenSkill,onNavigate,onProfile}:{state:GameState;onOpenSkill?:(skillId:SkillId)=>void;onNavigate?:(destination:WorkingTowardDestination)=>void;onProfile?:()=>void}){
  const contextLanguage=useGameLanguage(),language=state.settings.language??contextLanguage;
  const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
  const p=(text:string)=>progressionText(language,text);
  const num=(value:number)=>formatGameNumber(value,state.settings.numberMode,state.settings.language);

 const C=useGameTheme(),E=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const [tab,setTab]=useState<MasteryTab>('profession');
 const [query,setQuery]=useState(''),[group,setGroup]=useState<string|undefined>(),[region,setRegion]=useState<string|undefined>();
 const [status,setStatus]=useState<MasteryBrowserStatus>('all'),[sort,setSort]=useState<MasteryBrowserSort>('rank'),[limit,setLimit]=useState(ROW_LIMIT);
 const [detail,setDetail]=useState<MasteryBrowserRow|undefined>(),[showFilters,setShowFilters]=useState(false),[showHelp,setShowHelp]=useState(false);
 const [showAllSkills,setShowAllSkills]=useState(false),[recordLimit,setRecordLimit]=useState(5);

 const track:MasteryTrack=tab==='hall'?'profession':tab;
 // Rebuilding every row is a content-wide scan: keep it to the saves that can
 // actually change a rank, not to every activity tick of the game state.
 const rows=useMemo(()=>masteryBrowserRows(state,track),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [track,state.account.professionMasteryByAction,state.account.monsterMasteryPoints,state.account.familyMasteryPoints,state.unlockedMonsterIds,state.character?.classId]);
 const summary=useMemo(()=>masteryBrowserSummary(rows),[rows]);
 const groups=useMemo(()=>track==='family'?[]:masteryBrowserGroups(rows),[rows,track]);
 const regions=useMemo(()=>masteryBrowserRegions(rows),[rows]);
 const visible=useMemo(()=>masteryBrowserFiltered(rows,{query,groupId:group,regionId:region,status,sort,shown:text=>contentText(language,text)}),[rows,query,group,region,status,sort,language]);
 const recommended=useMemo(()=>masteryBrowserRecommendation(rows),[rows]);
 const filtered=!!group||!!region||status!=='all'||sort!=='rank';

 const openTab=(next:MasteryTab)=>{setTab(next);setQuery('');setGroup(undefined);setRegion(undefined);setStatus('all');setSort('rank');setLimit(ROW_LIMIT)};
 const openMonstersOfFamily=(familyId:string)=>{openTab('monster');setGroup(familyId)};
 const unitLabel=(row:MasteryBrowserRow)=>row.unit==='actions'?p('actions'):row.unit==='kills'?p('kills'):p('points');
 const groupLabel=(value:string)=>localizeGameplay(language,value);

 const hero=heroCopy(track);
 return <View style={s.screen}>
  <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <ScreenTitleV2 title={t("Mastery Hall")} domain="crafting" summary={p("Account-wide progression")} trailing={<Pressable accessibilityRole="button" accessibilityLabel={p("How mastery works")} onPress={()=>setShowHelp(true)} style={({pressed})=>[s.iconButton,pressed&&s.pressed]}><Text style={s.iconButtonText}>?</Text></Pressable>}/>
   <View accessibilityRole="tablist" style={s.tabs}>{([['profession',"Professions",'skillGathering'],['monster',"Monsters",'roadmapWorldBoss'],['family',"Types",'trials'],['hall',"Hall",'trophy']] as const).map(([id,label,glyph])=>{
    const selected=tab===id;
    return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>openTab(id)} style={({pressed})=>[s.tab,selected&&{borderColor:E.goldSoft,backgroundColor:C.selection},pressed&&s.pressed]}>
     <LineworkIcon name={glyph} size={19} tint={selected?E.goldSoft:C.muted}/>
     <Text numberOfLines={1} style={[s.tabLabel,selected&&{color:E.goldSoft}]}>{p(label)}</Text>
    </Pressable>;})}</View>

   {tab==='hall'?<HallTab {...{state,language,t,p,num,C,E,s,onOpenSkill,onProfile,showAllSkills,setShowAllSkills,recordLimit,setRecordLimit}}/>:<>
    <Panel accentColor={summary.mastered?E.goldSoft:gameplayAccentV2(C,'crafting')}>
     <View style={s.heroTop}>
      <View style={[s.crest,{borderColor:E.goldSoft}]}><LineworkIcon name={TRACK_GLYPH[track]} size={28} tint={E.goldSoft}/></View>
      <View style={s.flex}><Text style={s.heroName}>{p(hero.title)}</Text><Text style={s.copy}>{p(hero.description)}</Text></View>
     </View>
     <HeroStats styles={s} items={[
      {label:p("Trained"),value:String(summary.trained),suffix:' / '+summary.total},
      {label:p("Rank")+' '+(rows[0]?.maxRank??0),value:String(summary.mastered),accent:E.goldSoft},
      {label:p(hero.pointsLabel),value:num(summary.points)}]}/>
    </Panel>

    {recommended?<View style={s.block}>
     <View style={s.sectionHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{p("Recommended mastery target · optional")}</SectionHeadingV2></View><Text style={s.sectionMeta}>{p("Optional")}</Text></View>
     <Pressable accessibilityRole="button" accessibilityLabel={p("Next milestone")+': '+contentText(language,recommended.name)} onPress={()=>setDetail(recommended)} style={({pressed})=>[s.target,pressed&&s.pressed]}>
      <View style={[s.art,{borderColor:recommended.accent??C.info}]}><LineworkIcon name={rowGlyph(recommended)} size={22} tint={recommended.accent??C.info}/></View>
      <View style={s.flex}><Text style={s.rowName}>{contentText(language,recommended.name)}</Text><Text style={s.targetHint}>{p(recommended.nextMilestone?.label??'')}</Text></View>
      <View style={s.targetRight}><Text style={s.targetRank}>{'R'+(recommended.nextMilestone?.rank??recommended.rank)}</Text><Text style={s.targetLeft}>{num(recommended.nextMilestone?.pointsLeft??0)+' '+unitLabel(recommended)+' '+p("left")}</Text></View>
     </Pressable>
    </View>:null}

    <View style={s.block}>
     <View style={s.sectionHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{p(hero.listTitle)}</SectionHeadingV2><Text style={s.copy}>{t("Browse mastery you have already started. New bonuses unlock at ranks R10, R20, R30, R40 and R50.")}</Text></View><Text style={s.sectionMeta}>{visible.length+' '+p("records")}</Text></View>
     <View style={s.tools}>
      <SearchField style={s.flex} value={query} onChangeText={value=>{setQuery(value);setLimit(ROW_LIMIT)}} placeholder={p(hero.searchPlaceholder)} accessibilityLabel={p(hero.searchPlaceholder)}/>
      <Pressable accessibilityRole="button" accessibilityLabel={p("Sort & filter")} onPress={()=>setShowFilters(true)} style={({pressed})=>[s.iconButton,s.filterButton,filtered&&{borderColor:E.goldSoft},pressed&&s.pressed]}><LineworkIcon name="filter" size={22} tint={filtered?E.goldSoft:C.muted}/>{filtered?<View style={[s.filterDot,{backgroundColor:E.goldSoft}]}/>:null}</Pressable>
     </View>
     {groups.length>1?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} showsVerticalScrollIndicator={false}>
      <FilterChipV2 domain="crafting" label={p(track==='profession'?"All skills":"All")} selected={!group} onPress={()=>{setGroup(undefined);setLimit(ROW_LIMIT)}}/>
      {groups.map(entry=><FilterChipV2 key={entry.id} domain="crafting" label={groupLabel(entry.label)} selected={group===entry.id} onPress={()=>{setGroup(group===entry.id?undefined:entry.id);setLimit(ROW_LIMIT)}}/>)}
     </ScrollView>:null}
     {visible.length?<View style={s.list}>
      {visible.slice(0,limit).map(row=><MasteryRow key={row.track+row.id} row={row} styles={s} C={C} E={E} num={num} unit={unitLabel(row)} subtitle={[groupLabel(row.group),row.region?p(row.region):''].filter(Boolean).join(' · ')} nextLabel={row.mastered?p("Mastered"):row.nextMilestone?'R'+row.nextMilestone.rank+' · '+p(row.nextMilestone.label):p("Next rank")} badge={row.mastered?labelCaseV2(t("MASTERED"),language):row.remainingBonusCount?t("{count} bonuses left",{count:row.remainingBonusCount}):p("Not started")} onPress={()=>setDetail(row)}/>)}
     </View>:<Text style={s.empty}>{p("No records match these filters.")}</Text>}
     {visible.length>limit?<GameButton compact tone="secondary" title={p("Show more records")} onPress={()=>setLimit(value=>value+ROW_LIMIT)}/>:null}
    </View>
   </>}
  </ScrollView>

  <GameModalSurface visible={!!detail} onClose={()=>setDetail(undefined)}>
   {detail?<ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <GameModalHeader domain="crafting" title={contentText(language,detail.name)} eyebrow={p(detail.track==='profession'?'Profession mastery':detail.track==='monster'?'Species mastery':'Enemy type mastery')} onClose={()=>setDetail(undefined)}/>
    <View style={s.detailHead}>
     <View style={[s.art,{borderColor:detail.accent??E.goldSoft}]}><LineworkIcon name={rowGlyph(detail)} size={22} tint={detail.accent??E.goldSoft}/></View>
     <View style={s.flex}><Text style={s.rowName}>{p("Rank")+' '+detail.rank+' / '+detail.maxRank}</Text><Text style={s.meta}>{[groupLabel(detail.group),detail.region?p(detail.region):''].filter(Boolean).join(' · ')}</Text></View>
     <Text style={[s.detailPercent,{color:E.goldSoft}]}>{Math.round(detail.trackProgress*100)+'%'}</Text>
    </View>
    <View style={s.progressTrack}><View style={[s.progressFill,{width:(detail.trackProgress*100+'%') as `${number}%`,backgroundColor:detail.mastered?C.good:E.goldSoft}]}/></View>
    <View style={s.rowFoot}><Text style={s.meta}>{num(detail.points)+' / '+num(detail.maxPoints)+' '+unitLabel(detail)}</Text><Text style={s.rowNext}>{detail.mastered?p("Mastered"):countText(language,num(detail.pointsToNextRank),p("to next rank"))}</Text></View>

    <Text style={s.detailLabel}>{p("Current bonuses")}</Text>
    <View style={s.bonusRow}>{detail.bonuses.map(bonus=><View key={bonus.label} style={s.bonus}><Text style={[s.bonusValue,{color:bonus.percent>0?C.info:C.muted}]}>{percentText(bonus.percent)}</Text><Text style={s.meta}>{p(bonus.label)}</Text></View>)}</View>

    <Text style={s.detailLabel}>{p("Milestones")}</Text>
    {detail.milestones.map(milestone=><View key={milestone.rank+milestone.label} style={s.milestone}>
     <LineworkIcon name={milestone.earned?'check':'lock'} size={17} tint={milestone.earned?C.good:C.muted}/>
     <Text style={[s.milestoneRank,milestone.earned&&{color:C.good}]}>{'R'+milestone.rank}</Text>
     <View style={s.flex}><Text style={s.milestoneLabel}>{p(milestone.label)}</Text>{milestone.detail?<Text style={s.meta}>{p(milestone.detail)}</Text>:null}</View>
     <Text style={milestone.earned?s.done:s.meta}>{milestone.earned?labelCaseV2(t("EARNED"),language):countText(language,num(milestone.pointsLeft),p("left"))}</Text>
    </View>)}
    <Text style={s.copy}>{p(detail.track==='profession'?'Bonuses apply to this activity or recipe only; yield needs stackable output and speed needs a timed cycle.':detail.track==='monster'?'Species mastery stacks with the enemy type mastery of the same enemy.':'Family mastery applies to ordinary enemies of this type.')}</Text>
    {detail.track==='family'
     ?<GameButton title={p("View related monsters")} onPress={()=>{const id=detail.id;setDetail(undefined);openMonstersOfFamily(id)}}/>
     :detail.destination&&onNavigate?<GameButton title={detail.track==='profession'?p("Open activity"):p("Open hunt")} onPress={()=>{const destination=detail.destination!;setDetail(undefined);onNavigate(destination)}}/>:null}
   </ScrollView>:null}
  </GameModalSurface>

  <GameModalSurface visible={showFilters} onClose={()=>setShowFilters(false)}>
   <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <GameModalHeader domain="crafting" title={p("Sort & filter")} onClose={()=>setShowFilters(false)}/>
    <Text style={s.detailLabel}>{labelCaseV2(p("Sort by"),language)}</Text>
    <View style={s.chipRow}>{([['rank',"Highest Rank"],['next',track==='profession'?"Closest to R50":"Closest to next rank"],['name',"Name"]] as const).map(([id,label])=><FilterChipV2 key={id} domain="crafting" label={p(label)} selected={sort===id} onPress={()=>setSort(id)}/>)}</View>
    <Text style={s.detailLabel}>{labelCaseV2(p("Progress"),language)}</Text>
    <View style={s.chipRow}>{([['all',"All records"],['progress',"In progress"],['mastered',"Mastered only"],['untrained',"Not trained"]] as const).map(([id,label])=><FilterChipV2 key={id} domain="crafting" label={p(label)} selected={status===id} onPress={()=>setStatus(id)}/>)}</View>
    {regions.length>1?<><Text style={s.detailLabel}>{labelCaseV2(p("Region"),language)}</Text>
     <View style={s.chipRow}><FilterChipV2 domain="crafting" label={p("All regions")} selected={!region} onPress={()=>setRegion(undefined)}/>{regions.map(entry=><FilterChipV2 key={entry.id} domain="crafting" label={p(entry.label)} selected={region===entry.id} onPress={()=>setRegion(region===entry.id?undefined:entry.id)}/>)}</View></>:null}
    <View style={s.split}>
     <View style={s.flex}><GameButton compact tone="secondary" title={p("Reset")} onPress={()=>{setSort('rank');setStatus('all');setRegion(undefined);setGroup(undefined);setQuery('');setLimit(ROW_LIMIT);setShowFilters(false)}}/></View>
     <View style={s.flex}><GameButton compact title={p("Apply")} onPress={()=>{setLimit(ROW_LIMIT);setShowFilters(false)}}/></View>
    </View>
   </ScrollView>
  </GameModalSurface>

  <GameModalSurface visible={showHelp} onClose={()=>setShowHelp(false)}>
   <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <GameModalHeader domain="crafting" title={p("How mastery works")} onClose={()=>setShowHelp(false)}/>
    <Text style={s.copy}>{p("Professions · Rank 50. Every gathering action and recipe keeps its own record and improves that activity's own bonuses.")}</Text>
    <Text style={s.copy}>{p("Monsters · Rank 30. Each ordinary species has its own record, finishing at 1,500 kills.")}</Text>
    <Text style={s.copy}>{p("Types · Rank 30. Eligible kills award 1–6 family points by enemy difficulty, up to 50,000 points per family.")}</Text>
    <SectionHeadingV2 domain="crafting">{t("Prestige, not power")}</SectionHeadingV2>
    <Text style={s.copy}>{t("Mastery Hall achievements, the Masterwork Savant title and Profile showcase slots recognize completed mastery. They do not add another damage, yield, speed or account-wide multiplier.")}</Text>
   </ScrollView>
  </GameModalSurface>
 </View>;
}

function heroCopy(track:MasteryTrack){
 if(track==='monster')return {title:'Monster mastery',description:'Hunt individual species to improve your knowledge of them.',pointsLabel:'Recorded kills',listTitle:'Species',searchPlaceholder:'Search monsters'};
 if(track==='family')return {title:'Enemy type mastery',description:'Every eligible kill advances its enemy family.',pointsLabel:'Family points',listTitle:'Enemy families',searchPlaceholder:'Search types'};
 return {title:'Profession mastery',description:'Gather and craft to earn activity-specific bonuses.',pointsLabel:'Mastery actions',listTitle:'Activities & recipes',searchPlaceholder:'Search activities'};
}

function HeroStats({items,styles:s}:{items:readonly {label:string;value:string;suffix?:string;accent?:string}[];styles:ReturnType<typeof makeStyles>}){
 return <View style={s.heroStats}>{items.map((item,index)=><View key={item.label} style={[s.heroStat,index>0&&s.heroStatDivided]}>
  <Text style={[s.heroValue,item.accent?{color:item.accent}:undefined]}>{item.value}{item.suffix?<Text style={s.heroSuffix}>{item.suffix}</Text>:null}</Text>
  <Text numberOfLines={2} style={s.heroLabel}>{item.label}</Text>
 </View>)}</View>;
}

function MasteryRow({row,styles:s,C,E,num,unit,subtitle,nextLabel,badge,onPress}:{row:MasteryBrowserRow;styles:ReturnType<typeof makeStyles>;C:ThemeColors;E:ReturnType<typeof equipmentTheme>;num:(value:number)=>string;unit:string;subtitle:string;nextLabel:string;badge?:string;onPress:()=>void}){
 const language=useGameLanguage();
 return <Pressable accessibilityRole="button" accessibilityLabel={textD(language,'{name} · Rank {rank} of {max}',{name:contentText(language,row.name),rank:row.rank,max:row.maxRank})} onPress={onPress} style={({pressed})=>[s.row,row.mastered&&{borderColor:C.good,backgroundColor:C.goodSurface},pressed&&s.pressed]}>
  <View style={s.rowTop}>
   <View style={[s.art,{borderColor:row.accent??E.goldSoft}]}><LineworkIcon name={rowGlyph(row)} size={22} tint={row.accent??E.goldSoft}/></View>
   <View style={s.flex}><Text style={s.rowName}>{contentText(language,row.name)}</Text><Text style={s.meta}>{subtitle}</Text></View>
   <View style={s.rowRank}><Text style={[s.rankValue,row.mastered&&{color:C.good}]}>{'R'+row.rank}</Text><Text style={s.meta}>{'/ '+row.maxRank}</Text></View>
  </View>
  <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:row.maxPoints,now:row.points}} style={s.progressTrack}><View style={[s.progressFill,{width:(row.trackProgress*100+'%') as `${number}%`,backgroundColor:row.mastered?C.good:E.goldSoft}]}/></View>
  <View style={s.rowFoot}><Text style={s.meta}>{num(row.points)+' / '+num(row.maxPoints)+' '+unit}</Text>{badge?<Text style={[s.meta,row.mastered&&{color:C.good}]}>{badge}</Text>:null}<Text style={s.rowNext}>{nextLabel}</Text></View>
 </Pressable>;
}

function HallTab({state,language,t,p,num,C,E,s,onOpenSkill,onProfile,showAllSkills,setShowAllSkills,recordLimit,setRecordLimit}:{
 state:GameState;language:ReturnType<typeof useGameLanguage>;t:(key:ProgressionKey,params?:Record<string,string|number>)=>string;p:(text:string)=>string;num:(value:number)=>string;
 C:ThemeColors;E:ReturnType<typeof equipmentTheme>;s:ReturnType<typeof makeStyles>;onOpenSkill?:(skillId:SkillId)=>void;onProfile?:()=>void;
 showAllSkills:boolean;setShowAllSkills:(update:(value:boolean)=>boolean)=>void;recordLimit:number;setRecordLimit:(update:(value:number)=>number)=>void}){
 const summary=professionMasteryHallSummary(state),records=professionMasteryMasteredRecords(state),prestige=profileMasteryPrestige();
 const ladder=JOURNAL_ACHIEVEMENTS_V42.filter(row=>row.id.startsWith('mastery_hall_')),journal=state.account.journalState;
 const masterwork=JOURNAL_TITLES_V42.find(row=>row.id==='masterwork_savant'),titleUnlocked=!!journal?.unlockedTitles?.masterwork_savant;
 const next=ladder.find(row=>summary.mastered<row.target),skills=summary.skills,target=next?.target??20;
 return <>
  <Panel accentColor={summary.mastered?E.goldSoft:gameplayAccentV2(C,'crafting')}>
   <View style={s.heroTop}>
    <View style={[s.crest,{borderColor:E.goldSoft}]}><LineworkIcon name="trophy" size={28} tint={E.goldSoft}/></View>
    <View style={s.flex}><Text style={s.heroName}>{t("Mastery Hall")}</Text><Text style={s.copy}>{p("Recognition for completed profession records.")}</Text></View>
   </View>
   <HeroStats styles={s} items={[{label:'R50',value:String(summary.mastered),accent:E.goldSoft},{label:'R30+',value:String(summary.rank30)},{label:p("Trained"),value:String(summary.trained)},{label:p("Mastery points"),value:num(summary.totalPoints)}]}/>
  </Panel>

  <Panel accentColor={titleUnlocked?E.goldSoft:undefined}>
   <View style={s.sectionHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{labelCaseV2(t("MASTERY HALL LADDER"),language)}</SectionHeadingV2></View><Text style={[s.sectionMeta,titleUnlocked&&{color:C.good}]}>{summary.mastered+' / '+target+' R50'}</Text></View>
     <Text style={s.meta}>{next?t("Next recognition: {title}",{title:contentText(language,next.title)}):t("Mastery Hall Grandmaster")}</Text>
   <View style={s.progressTrack}><View style={[s.progressFill,{width:(Math.max(0,Math.min(100,summary.mastered/Math.max(1,target)*100))+'%') as `${number}%`,backgroundColor:titleUnlocked?C.good:E.goldSoft}]}/></View>
   <View style={s.milestones}>{ladder.map(row=>{const complete=summary.mastered>=row.target,unlocked=journal?.unlockedAchievements?.[row.id]!==undefined;
    return <View key={row.id} style={[s.mile,complete&&{borderColor:C.good,backgroundColor:C.goodSurface}]}>
     <LineworkIcon name={complete?'check':'lock'} size={16} tint={complete?C.good:C.muted}/>
     <Text style={[s.mileTarget,complete&&{color:C.good}]}>{row.target+' R50'}</Text>
     <Text numberOfLines={1} style={s.meta}>{p(tierLabel(row.tier))}</Text>
     <Text numberOfLines={1} style={complete?s.done:s.meta}>{labelCaseV2(unlocked?t("EARNED"):complete?t("READY"):t("LOCKED"),language)}</Text>
    </View>})}</View>
   {masterwork?<View style={[s.titleCard,titleUnlocked&&{borderColor:E.goldSoft,backgroundColor:C.warningSurface}]}>
    <View style={[s.art,{borderColor:titleUnlocked?E.goldSoft:C.line}]}><LineworkIcon name="trophy" size={22} tint={titleUnlocked?E.goldSoft:C.muted}/></View>
    <View style={s.flex}><Text style={s.rowName}>{contentText(language,masterwork.name)}</Text><Text style={s.meta}>{contentText(language,masterwork.description)}</Text></View>
    <Text style={[s.sectionMeta,titleUnlocked&&{color:C.good}]}>{titleUnlocked?labelCaseV2(t("UNLOCKED"),language):'20 R50'}</Text>
   </View>:null}
   {onProfile?<GameButton compact tone="secondary" title={t("Open Profile & Titles")} onPress={onProfile}/>:null}
  </Panel>

  <View style={s.block}>
   <View style={s.sectionHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{labelCaseV2(t("PROFESSION BREAKDOWN"),language)}</SectionHeadingV2></View><Text style={s.sectionMeta}>{t("{count} trained",{count:skills.length})}</Text></View>
   {skills.length?<View style={s.breakdown}>{(showAllSkills?skills:skills.slice(0,6)).map(row=><Pressable key={row.skillId} accessibilityRole="button" onPress={()=>onOpenSkill?.(row.skillId)} style={({pressed})=>[s.breakdownCell,row.mastered>0&&{borderColor:C.good,backgroundColor:C.goodSurface},pressed&&s.pressed]}>
    <View style={[s.art,{borderColor:row.mastered?C.good:E.goldSoft}]}><LineworkIcon name={skillGlyph(row.skillId)} size={20} tint={row.mastered?C.good:E.goldSoft}/></View>
    <View style={s.flex}><Text style={s.rowName}>{localizeGameplay(language,masterySkillName(row.skillId))}</Text><Text style={s.meta}>{row.mastered+' R50 · '+t("Best R{rank} · trained actions: {count}",{rank:row.bestRank,count:row.trained})}</Text></View>
   </Pressable>)}</View>:<Text style={s.empty}>{t("No profession mastery has been recorded yet. Train gathering or crafting actions to begin filling the Hall.")}</Text>}
   {skills.length>6?<GameButton compact tone="secondary" title={showAllSkills?p("Show fewer"):p("Show all professions")} onPress={()=>setShowAllSkills(value=>!value)}/>:null}
  </View>

  <View style={s.block}>
   <View style={s.sectionHead}><View style={s.flex}><SectionHeadingV2 domain="crafting">{labelCaseV2(t("MASTERED RECORDS"),language)}</SectionHeadingV2></View><Text style={[s.sectionMeta,records.length>0&&{color:C.good}]}>{String(records.length)}</Text></View>
   {records.length?<View style={s.list}>{records.slice(0,recordLimit).map(row=><View key={row.actionId} style={[s.row,{borderColor:C.good,backgroundColor:C.goodSurface}]}>
    <View style={s.rowTop}><View style={[s.art,{borderColor:C.good}]}><LineworkIcon name={skillGlyph(row.skillId)} size={22} tint={C.good}/></View>
    <View style={s.flex}><Text style={s.rowName}>{contentText(language,row.name)}</Text><Text style={s.meta}>{localizeGameplay(language,masterySkillName(row.skillId))+' · '+contentText(language,prestige.badge)}</Text></View>
    <Text style={[s.rankValue,{color:C.good}]}>R50</Text></View>
   </View>)}</View>:<Text style={s.empty}>{t("Reach Rank 50 on any profession activity or recipe to create your first permanent Mastered Record.")}</Text>}
   {records.length>5?<GameButton compact title={recordLimit>=records.length?p("Show fewer"):t("Show more records")} tone="secondary" onPress={()=>setRecordLimit(limit=>limit>=records.length?5:Math.min(records.length,limit+20))}/>:null}
   {records.length&&onProfile?<GameButton compact title={t("Choose Profile Mastery Showcase")} onPress={onProfile}/>:null}
   <Text style={s.copy}>{p("The Hall recognizes mastery. It does not grant extra combat or gathering power.")}</Text>
  </View>
 </>;
}

function makeStyles(C:ThemeColors){const E=equipmentTheme(C);return StyleSheet.create({
 screen:{flex:1},root:{padding:spacing.md,gap:spacing.md,paddingBottom:110},flex:{flex:1,minWidth:0},block:{gap:spacing.sm},
 tabs:{flexDirection:'row',gap:3,padding:3,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.bg},
 tab:{flex:1,minWidth:0,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',gap:2,paddingVertical:6,paddingHorizontal:2,borderWidth:1,borderColor:'transparent',borderRadius:radii.sm},
 tabLabel:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'800'},
 heroStats:{flexDirection:'row',marginTop:spacing.sm,paddingTop:spacing.sm,borderTopWidth:1,borderTopColor:C.line},
 heroStat:{flex:1,minWidth:0,alignItems:'center',gap:2,paddingHorizontal:2},heroStatDivided:{borderLeftWidth:1,borderLeftColor:C.line},
 heroValue:{...typography.title,color:C.text,fontVariant:['tabular-nums']},heroSuffix:{fontSize:11,color:C.muted,fontWeight:'700'},
 heroLabel:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'700',textAlign:'center'},
 copy:{...typography.body,color:C.muted,lineHeight:20},meta:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'700'},done:{fontSize:11,color:C.good,fontWeight:'900'},
 iconButton:{width:touchTargetMin,height:touchTargetMin,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 iconButtonText:{...typography.title,color:C.muted},filterButton:{flexShrink:0},filterDot:{position:'absolute',top:6,right:6,width:7,height:7,borderRadius:4},
 heroTop:{flexDirection:'row',alignItems:'center',gap:spacing.sm},heroName:{...typography.title,color:C.text},
 crest:{width:52,height:52,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.md,backgroundColor:C.panel2},
 art:{width:40,height:40,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm,backgroundColor:C.panel2},
 sectionHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm},sectionMeta:{fontSize:11,color:gameplayAccentV2(C,'crafting'),fontWeight:'900'},
 tools:{flexDirection:'row',alignItems:'center',gap:spacing.xs},chips:{flexDirection:'row',gap:spacing.xs,paddingVertical:2,paddingRight:spacing.sm},
 chipRow:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 list:{gap:6},row:{gap:5,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 rowTop:{flexDirection:'row',alignItems:'center',gap:spacing.sm},rowName:{...typography.bodyStrong,color:C.text},
 rowRank:{alignItems:'flex-end'},rankValue:{fontSize:17,lineHeight:20,color:E.goldSoft,fontWeight:'900',fontVariant:['tabular-nums']},
 rowFoot:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},rowNext:{fontSize:11,color:C.info,fontWeight:'800',textAlign:'right',flexShrink:1},
 progressTrack:{height:6,borderRadius:6,overflow:'hidden',backgroundColor:C.bg},progressFill:{height:'100%',borderRadius:6},
 target:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:8,borderWidth:1,borderColor:C.info,borderRadius:radii.sm,backgroundColor:C.panel2},
 targetHint:{fontSize:11,color:C.info,fontWeight:'700'},targetRight:{alignItems:'flex-end',maxWidth:132},targetRank:{fontSize:13,color:C.info,fontWeight:'900'},targetLeft:{fontSize:11,color:C.muted,fontWeight:'700',textAlign:'right'},
 empty:{...typography.body,color:C.muted,paddingVertical:8},
 detailHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingBottom:6},detailPercent:{...typography.title,fontVariant:['tabular-nums']},
 detailLabel:{fontSize:11,color:C.muted,fontWeight:'900',paddingTop:12,paddingBottom:6},
 bonusRow:{flexDirection:'row',gap:6},bonus:{flex:1,minWidth:0,alignItems:'center',padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},bonusValue:{...typography.bodyStrong,fontVariant:['tabular-nums']},
 milestone:{minHeight:44,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:6,borderBottomWidth:1,borderBottomColor:C.line},
 milestoneRank:{width:34,fontSize:12,color:E.goldSoft,fontWeight:'900'},milestoneLabel:{...typography.bodyStrong,color:C.text},
 milestones:{flexDirection:'row',flexWrap:'wrap',gap:5},mile:{flexGrow:0,flexBasis:'31.5%',minWidth:82,alignItems:'center',gap:2,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 mileTarget:{fontSize:12,color:C.text,fontWeight:'900',fontVariant:['tabular-nums']},
 titleCard:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 breakdown:{flexDirection:'row',flexWrap:'wrap',gap:6},breakdownCell:{flexGrow:1,flexBasis:'46%',minWidth:150,minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 split:{flexDirection:'row',gap:spacing.sm,paddingTop:spacing.md},pressed:{opacity:.72}
});}
