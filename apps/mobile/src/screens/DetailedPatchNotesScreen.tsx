import {formatLocalizedDate} from '../i18n/translator';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {NavigationLinework,navigationLinework} from '../components/NavigationLinework';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {compareReleaseVersions,formatReleaseNoteDate,releaseNoteCategories,type ReleaseNote,type ReleaseNoteCategory} from '../core/release-notes';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,type ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';

type DisplayCategory=ReleaseNoteCategory|'Release highlights';
type DisplaySection={category:DisplayCategory;entries:string[]};

// Historical releases are grouped from their published highlights, never from
// unpublished release drafts or guessed numerical changes.
const legacyCategories:Record<string,ReleaseNoteCategory>={
  'frostfall':'Content & Events','aurora hollow':'Content & Events','winter hearth':'Content & Events',
  'faith & pets':'Combat & Skills','companions':'Equipment & Companions','gathering & stats':'Crafting & Gathering',
  'dungeons & rewards':'Bug Fixes','profiles & soundtrack':'UI & Quality of Life','performance & quality of life':'Server & Performance',
  'dungeons':'Content & Events','gathering tools':'Crafting & Gathering','equipment':'Equipment & Companions',
  'cooking':'Crafting & Gathering','social':'UI & Quality of Life','economy':'Economy & Gold',
  'quality of life':'UI & Quality of Life','performance':'Server & Performance',
  'equipment rolls':'Equipment & Companions','dungeon endurance':'Content & Events','dungeon weeklies & echoes':'Content & Events',
  'deeper dungeons':'Content & Events','social name & showcases':'UI & Quality of Life',
  'everyday progress':'Combat & Skills','cleaner adventures':'UI & Quality of Life',
  'companions & bonds':'Equipment & Companions','world & monsters':'Content & Events','dungeons & parties':'Content & Events',
  'crafting & equipment':'Crafting & Gathering','guilds & social':'Content & Events','characters & quests':'Content & Events',
  'combat & mastery':'Combat & Skills','more improvements':'UI & Quality of Life',
  'tier 5 equipment':'Equipment & Companions','companion mastery':'Equipment & Companions','combat & dungeons':'Combat & Skills',
  'world & story':'Content & Events','guilds & profiles':'UI & Quality of Life','quests & more polish':'UI & Quality of Life',
};
const categoryLabels:Record<DisplayCategory,string>={
  'Loot & Drop Rates':'Loot & Drop Rates','Economy & Gold':'Balance · Economy & Gold',
  'Combat & Skills':'Gameplay · Combat & Skills','Crafting & Gathering':'Crafting & Gathering',
  'Equipment & Companions':'Equipment & Companions','Content & Events':'Content & Events',
  'UI & Quality of Life':'UI & Quality of Life','Server & Performance':'Server & Performance',
  'Bug Fixes':'Bug Fixes','Release highlights':'Release highlights',
};

type CategoryVisual={glyph:keyof typeof navigationLinework;domain:GameplayDomainV2|'good'|'accent'};
const categoryVisuals:Record<DisplayCategory,CategoryVisual>={
  'Loot & Drop Rates':{glyph:'supplies',domain:'inventory'},
  'Economy & Gold':{glyph:'roadmapPlayerMarket',domain:'quests'},
  'Combat & Skills':{glyph:'roadmapGuildPvp',domain:'combat'},
  'Crafting & Gathering':{glyph:'roadmapTier5',domain:'crafting'},
  'Equipment & Companions':{glyph:'companions',domain:'companions'},
  'Content & Events':{glyph:'events',domain:'events'},
  'UI & Quality of Life':{glyph:'settings',domain:'social'},
  'Server & Performance':{glyph:'bonuses',domain:'dungeons'},
  'Bug Fixes':{glyph:'bug',domain:'good'},
  'Release highlights':{glyph:'journal',domain:'accent'},
};
function categoryColor(C:ThemeColors,domain:CategoryVisual['domain']){
  return domain==='good'||domain==='accent'?C[domain]:gameplayAccentV2(C,domain);
}

export function patchNoteSections(note:ReleaseNote):DisplaySection[]{
  if(note.details?.some(section=>section.entries.length))return note.details.filter(section=>section.entries.length);
  const groups=new Map<DisplayCategory,string[]>();
  for(const entry of note.highlights){
    const colon=entry.indexOf(':');
    const prefix=colon>0?entry.slice(0,colon).replace(/\*/g,'').trim().toLowerCase():'';
    const category=Object.prototype.hasOwnProperty.call(legacyCategories,prefix)?legacyCategories[prefix]:'Release highlights';
    groups.set(category,[...(groups.get(category)??[]),entry]);
  }
  return [...releaseNoteCategories,'Release highlights' as const].flatMap(category=>{
    const entries=groups.get(category);
    return entries?.length?[{category,entries}]:[];
  });
}

export function visiblePatchReleases(notes:readonly ReleaseNote[],currentVersion:string,latestVersion?:string,updateAvailable=false):ReleaseNote[]{
  const visible=notes.filter(note=>compareReleaseVersions(note.version,currentVersion)<=0
    ||(updateAvailable&&!!latestVersion&&compareReleaseVersions(note.version,latestVersion)===0));
  const sorted=[...visible].sort((a,b)=>compareReleaseVersions(b.version,a.version));
  return sorted.filter((note,index)=>sorted.findIndex(other=>other.version===note.version)===index).slice(0,5);
}

export function DetailedPatchNotesScreen({
  currentVersion,notes,latestVersion,updateAvailable=false,onUpdate,onBack,
}:{
  currentVersion:string;
  notes:readonly ReleaseNote[];
  latestVersion?:string;
  updateAvailable?:boolean;
  onUpdate?:()=>void|Promise<void>;
  onBack:()=>void;
}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage();
  const releases=useMemo(()=>visiblePatchReleases(notes,currentVersion,latestVersion,updateAvailable),
    [notes,currentVersion,latestVersion,updateAvailable]);
  const [selectedVersion,setSelectedVersion]=useState<string>();
  const selectedNote=releases.find(note=>note.version===selectedVersion)??releases[0];
  const selectedIsUpcoming=!!selectedNote&&compareReleaseVersions(selectedNote.version,currentVersion)>0;

  return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.topRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={textC(language,'Back to Account')} onPress={onBack} style={({pressed})=>[s.backButton,pressed&&s.pressed]}>
        <Text style={s.backIcon}>‹</Text><Text style={s.backText}>{textC(language,'Account')}</Text>
      </Pressable>
    </View>
    <View style={s.hero}>
      <Text accessibilityRole="header" style={s.heading}>{textC(language,'Detailed Patch Notes')}</Text>
      <Text style={s.subtitle}>{textC(language,'Changes from the latest five versions.')}</Text>
    </View>
    {releases.length?<View style={s.versionBlock}>
      <Text style={s.sectionLabel}>{textC(language,'RELEASES')}</Text>
      <View style={s.versionRow} accessibilityRole="tablist">
        {releases.map(note=>{
          const selected=note.version===selectedNote?.version;
          const upcoming=compareReleaseVersions(note.version,currentVersion)>0;
          return <Pressable key={note.version} accessibilityRole="tab" accessibilityState={{selected}}
            accessibilityLabel={textC(language,upcoming?'Version {version}, update available':'Version {version}',{version:note.version})}
            onPress={()=>setSelectedVersion(note.version)}
            style={({pressed})=>[s.versionTab,selected&&s.versionSelected,pressed&&s.pressed]}>
            <Text style={[s.versionText,selected&&s.versionTextSelected]}>v{note.version}</Text>
            <View style={[s.versionUnderline,selected&&s.versionUnderlineSelected]}/>
          </Pressable>;
        })}
      </View>
    </View>:null}
    {selectedNote?<ReleaseDetails key={selectedNote.version} note={selectedNote} upcoming={selectedIsUpcoming}
      latestVersion={latestVersion} onUpdate={onUpdate} s={s} C={C}/>
      :<View style={s.emptyCard}><Text style={s.emptyTitle}>{textC(language,'No release notes available')}</Text>
        <Text style={s.subtitle}>{textC(language,'Published release notes will appear here.')}</Text></View>}
  </ScrollView>;
}

function ReleaseDetails({note,upcoming,latestVersion,onUpdate,s,C}:{
  note:ReleaseNote;upcoming:boolean;latestVersion?:string;onUpdate?:()=>void|Promise<void>;s:ReturnType<typeof makeStyles>;C:ThemeColors;
}){
  const sections=useMemo(()=>patchNoteSections(note),[note]);
  const language=useGameLanguage();
  const structured=!!note.details?.some(section=>section.entries.length);
  const [expanded,setExpanded]=useState<ReadonlySet<DisplayCategory>>(()=>new Set());
  const allExpanded=sections.length>0&&sections.every(section=>expanded.has(section.category));
  const count=sections.reduce((sum,section)=>sum+section.entries.length,0);
  const date=formatReleaseNoteDate(note.publishedAt,date=>formatLocalizedDate(language,date,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}));
  function toggle(category:DisplayCategory){
    setExpanded(previous=>{
      const next=new Set(previous);
      if(next.has(category))next.delete(category);else next.add(category);
      return next;
    });
  }
  return <>
    <View style={s.releaseHero}>
      <Text accessibilityRole="header" style={s.releaseTitle}>{note.title}</Text>
      <Text style={s.releaseMeta}>v{note.version}{date?' · '+date:''}{upcoming?' · '+textC(language,'Update available'):''}</Text>
      <Text style={s.releaseIntro}>{textC(language,structured?'{count} changes':'{count} recorded highlights',{count})} · {textC(language,sections.length===1?'{count} category':'{count} categories',{count:sections.length})}</Text>
    </View>
    {sections.length?<View style={s.notesArea}>
      <View style={s.changesHeader}>
        <Text style={s.sectionLabel}>{textC(language,'CHANGES BY CATEGORY')}</Text>
        <Pressable accessibilityRole="button" onPress={()=>setExpanded(allExpanded?new Set():new Set(sections.map(section=>section.category)))}
          style={({pressed})=>[s.expandButton,pressed&&s.pressed]}>
          <Text style={s.expandText}>{textC(language,allExpanded?'Collapse all':'Expand all')}</Text>
        </Pressable>
      </View>
      {sections.map(section=>{
        const open=expanded.has(section.category);
        const visual=categoryVisuals[section.category];
        const color=categoryColor(C,visual.domain);
        return <View key={section.category} style={[s.categoryCard,open&&{borderColor:color+'80'}]}>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:open}}
            accessibilityLabel={textC(language,'{category}, {count} entries',{category:textC(language,categoryLabels[section.category]),count:section.entries.length})}
            onPress={()=>toggle(section.category)} style={({pressed})=>[s.categoryHead,pressed&&s.pressed]}>
            <View style={[s.categoryAccent,{backgroundColor:color}]} accessible={false}/>
            <View style={[s.categoryGlyph,{backgroundColor:color+'18'}]} accessible={false} pointerEvents="none">
              <NavigationLinework name={visual.glyph} size={22} color={color}/>
            </View>
            <Text style={s.categoryTitle}>{textC(language,categoryLabels[section.category])}</Text>
            <Text style={[s.categoryTotal,{color}]}>{section.entries.length}</Text>
            <View style={[s.chevron,open&&s.chevronOpen,open&&{borderColor:color}]} />
          </Pressable>
          {open?<View style={s.entryList}>
            {section.entries.map((entry,index)=><View key={index} style={[s.entry,index>0&&s.entryDivider]}>
              <View style={[s.bullet,{backgroundColor:color}]}/><Text selectable style={s.entryText}>{entry}</Text>
            </View>)}
          </View>:null}
        </View>;
      })}
    </View>:null}
    {!structured?<Text style={s.archiveNote}>{textC(language,'Archived highlights · Exact historical values are unavailable.')}</Text>:null}
    {upcoming&&onUpdate?<View style={s.updateCard}>
      <View style={s.flex}><Text style={s.updateTitle}>{latestVersion?textC(language,'Update available · v{version}',{version:latestVersion}):textC(language,'Update available')}</Text>
        <Text style={s.updateText}>{textC(language,'Install the latest version to play with these changes.')}</Text></View>
      <GameButton compact title={textC(language,'Update')} onPress={onUpdate}/>
    </View>:null}
  </>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
  root:{padding:spacing.md,gap:8,paddingBottom:24},
  topRow:{flexDirection:'row',alignItems:'center'},
  backButton:{minHeight:40,flexDirection:'row',alignItems:'center',gap:4,paddingRight:12},
  backIcon:{fontSize:25,lineHeight:28,color:C.accent},backText:{fontSize:13,fontWeight:'700',color:C.accent},
  hero:{gap:3},heading:{fontSize:23,fontWeight:'800',color:C.text},
  subtitle:{fontSize:12,lineHeight:18,color:C.muted},
  sectionLabel:{fontSize:10,fontWeight:'800',letterSpacing:.8,color:C.muted},
  versionBlock:{gap:6},
  versionRow:{flexDirection:'row',flexWrap:'wrap',gap:3,padding:3,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  versionTab:{flexGrow:1,flexBasis:'18%',minWidth:53,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:3,paddingVertical:9,borderRadius:5,borderWidth:1,borderColor:'transparent'},
  versionSelected:{backgroundColor:C.selection,borderColor:C.selectionLine},
  versionText:{fontSize:11,fontWeight:'700',color:C.muted,textAlign:'center',fontVariant:['tabular-nums']},
  versionTextSelected:{color:C.text},
  versionUnderline:{position:'absolute',bottom:3,height:2,width:16,borderRadius:1,backgroundColor:'transparent'},
  versionUnderlineSelected:{backgroundColor:C.accent},
  releaseHero:{gap:4,padding:10,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panelRaised},
  releaseTitle:{fontSize:18,fontWeight:'800',color:C.text},
  releaseMeta:{fontSize:11,fontWeight:'700',color:C.accentSoft},
  releaseIntro:{fontSize:12,lineHeight:17,color:C.muted},
  archiveNote:{fontSize:11,lineHeight:16,color:C.muted,paddingHorizontal:2},
  notesArea:{gap:6},changesHeader:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
  expandButton:{minHeight:44,justifyContent:'center',paddingHorizontal:4},expandText:{fontSize:12,fontWeight:'700',color:C.accent},
  categoryCard:{borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  categoryHead:{minHeight:48,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:8},
  categoryAccent:{width:3,height:26,borderRadius:2,flexShrink:0},
  categoryGlyph:{width:32,height:32,borderRadius:7,alignItems:'center',justifyContent:'center',flexShrink:0},
  categoryTitle:{flex:1,minWidth:0,fontSize:13,lineHeight:18,fontWeight:'700',color:C.text},
  categoryTotal:{fontSize:11,fontWeight:'700',flexShrink:0,fontVariant:['tabular-nums']},
  chevron:{height:8,width:8,borderRightWidth:1.5,borderBottomWidth:1.5,borderColor:C.muted,transform:[{rotate:'45deg'}],marginRight:2,marginTop:-4,flexShrink:0},
  chevronOpen:{transform:[{rotate:'225deg'}],marginTop:4},
  entryList:{paddingHorizontal:12,paddingBottom:3,borderTopWidth:1,borderTopColor:C.line},
  entry:{flexDirection:'row',alignItems:'flex-start',gap:8,paddingVertical:10},
  entryDivider:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
  bullet:{width:4,height:4,borderRadius:2,marginTop:8},
  entryText:{flex:1,fontSize:13,lineHeight:19,color:C.text},
  flex:{flex:1,minWidth:0},
  updateCard:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:radii.md,borderWidth:1,borderColor:C.info,backgroundColor:C.infoSurface},
  updateTitle:{fontSize:13,fontWeight:'800',color:C.info},
  updateText:{fontSize:11,lineHeight:16,color:C.muted,marginTop:2},
  emptyCard:{gap:6,padding:16,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  emptyTitle:{fontSize:14,fontWeight:'700',color:C.text},pressed:{opacity:.72},
});}
