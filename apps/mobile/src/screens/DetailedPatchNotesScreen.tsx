import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {compareReleaseVersions,formatReleaseNoteDate,type ReleaseNote,type ReleaseNoteCategory} from '../core/release-notes';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';

export function DetailedPatchNotesScreen({
  currentVersion,
  notes,
  latestVersion,
  updateAvailable=false,
  onUpdate,
  onBack,
}:{
  currentVersion:string;
  notes:readonly ReleaseNote[];
  latestVersion?:string;
  updateAvailable?:boolean;
  onUpdate?:()=>void|Promise<void>;
  onBack:()=>void;
}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const releases=useMemo(()=>{
    const visible=notes.filter(note=>
      compareReleaseVersions(note.version,currentVersion)<=0
      || (updateAvailable&&latestVersion&&compareReleaseVersions(note.version,latestVersion)===0)
    );
    return [...visible].sort((a,b)=>compareReleaseVersions(b.version,a.version));
  },[notes,currentVersion,latestVersion,updateAvailable]);

  const preferredVersion=useMemo(()=>{
    if(updateAvailable&&latestVersion&&releases.some(note=>note.version===latestVersion))return latestVersion;
    if(releases.some(note=>note.version===currentVersion))return currentVersion;
    return releases[0]?.version??'';
  },[releases,currentVersion,latestVersion,updateAvailable]);
  const [selectedVersion,setSelectedVersion]=useState(preferredVersion);
  useEffect(()=>{
    if(!releases.some(note=>note.version===selectedVersion))setSelectedVersion(preferredVersion);
  },[preferredVersion,releases,selectedVersion]);

  const selectedNote=releases.find(note=>note.version===selectedVersion)??releases[0];
  const sections=selectedNote?.details??[];
  const [selectedCategory,setSelectedCategory]=useState<ReleaseNoteCategory|undefined>(sections[0]?.category);
  useEffect(()=>{
    if(!sections.length){setSelectedCategory(undefined);return;}
    if(!selectedCategory||!sections.some(section=>section.category===selectedCategory))setSelectedCategory(sections[0].category);
  },[sections,selectedCategory]);
  const selectedSection=sections.find(section=>section.category===selectedCategory)??sections[0];
  const selectedIsUpcoming=!!selectedNote&&compareReleaseVersions(selectedNote.version,currentVersion)>0;
  const date=selectedNote?formatReleaseNoteDate(selectedNote.publishedAt):null;

  return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.topRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Account" onPress={onBack} style={({pressed})=>[s.backButton,pressed&&s.pressed]}>
        <Text style={s.backIcon}>‹</Text><Text style={s.backText}>Account</Text>
      </Pressable>
    </View>

    <View style={s.hero}>
      <Text style={s.kicker}>VELDRYN RELEASE NOTES</Text>
      <Text accessibilityRole="header" style={s.heading}>Detailed Patch Notes</Text>
      <Text style={s.subtitle}>Exact gameplay, balance, economy, interface and technical changes for each release.</Text>
    </View>

    {releases.length>1?<View style={s.versionBlock}>
      <Text style={s.sectionLabel}>VERSION</Text>
      <ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.versionRow}>
        {releases.map(note=>{
          const selected=note.version===selectedNote?.version;
          const upcoming=compareReleaseVersions(note.version,currentVersion)>0;
          return <Pressable key={note.version} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>setSelectedVersion(note.version)} style={({pressed})=>[s.versionChip,selected&&s.versionChipSelected,pressed&&s.pressed]}>
            <Text style={[s.versionChipText,selected&&s.versionChipTextSelected]}>v{note.version}{upcoming?' · Update':''}</Text>
          </Pressable>;
        })}
      </ScrollView>
    </View>:null}

    {selectedNote?<View style={s.releaseHero}>
      <View style={s.releaseHeader}>
        <View style={s.flex}>
          <Text style={s.releaseTitle}>{selectedNote.title}</Text>
          <Text style={s.releaseMeta}>v{selectedNote.version}{date?' · '+date:''}</Text>
        </View>
        {selectedIsUpcoming?<View style={s.updateBadge}><Text style={s.updateBadgeText}>AVAILABLE UPDATE</Text></View>:null}
      </View>
      <Text style={s.releaseIntro}>{sections.length
        ?sections.reduce((sum,section)=>sum+section.entries.length,0)+' detailed changes across '+sections.length+' '+(sections.length===1?'category':'categories')+'.'
        :'This release predates detailed patch-note categories. Its original highlights are shown below.'}</Text>
    </View>:null}

    {sections.length?<View style={s.notesArea}>
      <Text style={s.sectionLabel}>CHANGES</Text>
      <ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryTabs} accessibilityRole="tablist">
        {sections.map(section=>{
          const selected=section.category===selectedSection?.category;
          return <Pressable key={section.category} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>setSelectedCategory(section.category)} style={({pressed})=>[s.categoryTab,selected&&s.categoryTabSelected,pressed&&s.pressed]}>
            <Text style={[s.categoryTabText,selected&&s.categoryTabTextSelected]}>{section.category}</Text>
            <Text style={[s.categoryCount,selected&&s.categoryCountSelected]}>{section.entries.length}</Text>
          </Pressable>;
        })}
      </ScrollView>

      {selectedSection?<View style={s.categoryCard}>
        <View style={s.categoryHead}>
          <Text style={s.categoryTitle}>{selectedSection.category}</Text>
          <Text style={s.categoryTotal}>{selectedSection.entries.length} {selectedSection.entries.length===1?'change':'changes'}</Text>
        </View>
        <View style={s.entryList}>
          {selectedSection.entries.map((entry,index)=><View key={index} style={s.entry}>
            <View style={s.bullet}><Text style={s.bulletText}>•</Text></View>
            <Text style={s.entryText}>{entry}</Text>
          </View>)}
        </View>
      </View>:null}
    </View>:selectedNote?<View style={s.categoryCard}>
      <Text style={s.categoryTitle}>Release highlights</Text>
      <View style={s.entryList}>{selectedNote.highlights.map((entry,index)=><View key={index} style={s.entry}>
        <View style={s.bullet}><Text style={s.bulletText}>•</Text></View>
        <Text style={s.entryText}>{entry}</Text>
      </View>)}</View>
    </View>:<View style={s.emptyCard}><Text style={s.emptyTitle}>No release notes available</Text><Text style={s.emptyText}>Detailed notes will appear here when a published release includes them.</Text></View>}

    {selectedIsUpcoming&&onUpdate?<View style={s.updateCard}>
      <View style={s.flex}><Text style={s.updateTitle}>Update available{latestVersion?' · v'+latestVersion:''}</Text><Text style={s.updateText}>Install the latest version to play with these changes.</Text></View>
      <GameButton compact title="Update" onPress={onUpdate}/>
    </View>:null}
  </ScrollView>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
  root:{padding:spacing.md,gap:12,paddingBottom:110},
  topRow:{flexDirection:'row',alignItems:'center'},
  backButton:{minHeight:44,flexDirection:'row',alignItems:'center',gap:4,paddingRight:10},
  backIcon:{fontSize:28,lineHeight:30,color:C.accent,fontWeight:'500'},backText:{fontSize:13,fontWeight:'800',color:C.accent},
  hero:{gap:6,paddingBottom:2},kicker:{...typography.caption,color:C.accentSoft,fontWeight:'900',letterSpacing:1.1},
  heading:{...typography.hero,color:C.text},subtitle:{...typography.caption,color:C.muted,lineHeight:18},
  versionBlock:{gap:7},sectionLabel:{fontSize:10,fontWeight:'900',letterSpacing:1,color:C.muted},
  versionRow:{gap:7,paddingRight:spacing.md},
  versionChip:{minHeight:40,justifyContent:'center',paddingHorizontal:12,borderRadius:999,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  versionChipSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
  versionChipText:{fontSize:11,fontWeight:'800',color:C.muted},versionChipTextSelected:{color:C.text},
  releaseHero:{gap:8,padding:13,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panelRaised},
  releaseHeader:{flexDirection:'row',alignItems:'flex-start',gap:10},flex:{flex:1,minWidth:0},
  releaseTitle:{...typography.bodyStrong,color:C.text,fontSize:17},releaseMeta:{fontSize:11,color:C.accentSoft,fontWeight:'800',marginTop:4},
  releaseIntro:{...typography.caption,color:C.muted,lineHeight:18},
  updateBadge:{paddingHorizontal:7,paddingVertical:5,borderRadius:999,backgroundColor:C.infoSurface,borderWidth:1,borderColor:C.info},
  updateBadgeText:{fontSize:8,fontWeight:'900',letterSpacing:.5,color:C.info},
  notesArea:{gap:8},
  categoryTabs:{gap:7,paddingRight:spacing.md},
  categoryTab:{minHeight:44,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:11,borderRadius:9,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  categoryTabSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
  categoryTabText:{fontSize:11,fontWeight:'800',color:C.muted},categoryTabTextSelected:{color:C.text},
  categoryCount:{minWidth:20,height:20,textAlign:'center',textAlignVertical:'center',fontSize:10,fontWeight:'900',color:C.muted,borderRadius:10,backgroundColor:C.panelRaised},
  categoryCountSelected:{color:C.text,backgroundColor:C.bg},
  categoryCard:{gap:10,padding:13,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  categoryHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  categoryTitle:{...typography.bodyStrong,color:C.text,fontSize:15},categoryTotal:{fontSize:10,fontWeight:'800',color:C.muted},
  entryList:{gap:0},
  entry:{flexDirection:'row',alignItems:'flex-start',gap:8,paddingVertical:10,borderTopWidth:1,borderTopColor:C.line},
  bullet:{width:18,alignItems:'center',paddingTop:1},bulletText:{fontSize:16,lineHeight:18,color:C.accent,fontWeight:'900'},
  entryText:{flex:1,fontSize:13,lineHeight:19,color:C.text},
  updateCard:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:radii.md,borderWidth:1,borderColor:C.info,backgroundColor:C.infoSurface},
  updateTitle:{fontSize:13,fontWeight:'900',color:C.info},updateText:{fontSize:11,lineHeight:16,color:C.muted,marginTop:2},
  emptyCard:{gap:6,padding:18,alignItems:'center',borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  emptyTitle:{...typography.bodyStrong,color:C.text},emptyText:{...typography.caption,color:C.muted,textAlign:'center',lineHeight:18},
  pressed:{opacity:.72},
});}
