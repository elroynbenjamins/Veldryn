import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {Language} from '../i18n/languages';
import {recentScreenText} from '../i18n/recent-screens';
import {remembranceText} from '../i18n/remembrance';
import {settingsDashboardText} from '../i18n/settings-dashboard';
import {musicContextPreference,MUSIC_TRACKS,type MusicSelectionId,type MusicContextId,type AudioPreferences,type AudioLevel} from '../core/audio-preferences';
import {audioPreferences,playSound,playMusicPreview,stopMusicPreview,useAudioPreferences} from '../storage/audio';
import {Panel} from './Panel';
import {useGameTheme} from '../theme/ThemeContext';
import {typography,type ThemeColors} from '../theme/theme';

const REGIONS:readonly MusicContextId[]=['asterfall','sunscar','frostmarch'];
const MUSIC_CHOICES=MUSIC_TRACKS;
const ACTIVITIES:readonly MusicContextId[]=['dungeon','boss','world_boss','remembrance'];
const LABELS:Record<MusicSelectionId,string>={
 asterfall:'Asterfall',sunscar:'Sunscar',frostmarch:'Frostmarch',
 dungeon:'Dungeons & Co-op',boss:'Boss battles',world_boss:'World boss encounters',remembrance:'Turning of the Age',
 boss_A:'Shatter the Crown',boss_B:'No Retreat',dungeon_A:'Iron Cathedral',dungeon_B:'Clockwork Descent',frostfall_dungeon:'Bells of the Frozen Citadel',world_boss_A:'Heavenfall Engine',world_boss_B:'Last Light of Eternity',
};
const LEVELS:readonly AudioLevel[]=[0,1,2,3];

export function MusicSettingsPanel({language,textScale=1}:{language:Language;textScale?:number}){
 const theme=useGameTheme(),s=useMemo(()=>styles(theme),[theme]);
 const {width,fontScale}=useWindowDimensions(),stackChoices=width<360||Math.max(fontScale,textScale)>=1.3;
 const a=(value:string,params?:Record<string,string|number>)=>recentScreenText(language,value,params);
 const musicLabel=(id:MusicSelectionId)=>id==='remembrance'?remembranceText(language,'title'):a(LABELS[id]);
 const [audio,setAudio]=useAudioPreferences();
 const [expanded,setExpanded]=useState<MusicContextId|null>(null);
 useEffect(()=>()=>stopMusicPreview(),[]);
 const chooseLevel=(channel:'music'|'effects',level:AudioLevel)=>{
  setAudio({...audioPreferences(),[channel]:level});
  if(channel==='effects'&&level>0)playSound('ui_confirm');
 };
 const chooseContext=(id:MusicContextId,part:Partial<{enabled:boolean;track:MusicSelectionId|null}>)=>{
  const latest=audioPreferences(),current=musicContextPreference(latest,id);
  const musicContexts:AudioPreferences['musicContexts']={...latest.musicContexts,[id]:{...current,...part}};
  setAudio({...latest,musicContexts});
  if(part.track!==undefined)stopMusicPreview();
 };
 const regionRow=(id:MusicContextId)=>{
  const choice=musicContextPreference(audio,id),open=expanded===id;
  const label=musicLabel(id);
  const selection=choice.track?musicLabel(choice.track):a('Default theme');
  return <View key={id} style={s.area}>
   <View style={s.areaHeader}>
    <Pressable accessibilityRole="button" accessibilityLabel={a('Change theme')+': '+label} accessibilityHint={selection}
     accessibilityState={{expanded:open}} onPress={()=>setExpanded(previous=>previous===id?null:id)}
     style={({pressed})=>[s.picker,open&&s.pickerActive,pressed&&s.pressed]}>
     <View style={s.areaCopy}><Text style={s.areaName}>{label}</Text><Text style={[s.pickerLabel,!choice.enabled&&s.dimText]}>{selection}</Text></View>
     <Text accessible={false} style={s.chevron}>{open?'▴':'›'}</Text>
    </Pressable>
    <Pressable accessibilityRole="switch" accessibilityLabel={a('Music for {area}',{area:label})}
      accessibilityState={{checked:choice.enabled}} onPress={()=>chooseContext(id,{enabled:!choice.enabled})}
      style={({pressed})=>[s.switchButton,pressed&&s.pressed]}>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.switchTrack,choice.enabled&&s.switchOn]}>
       <View style={[s.switchThumb,choice.enabled&&s.thumbOn]}/>
      </View>
    </Pressable>
   </View>
   {open?<View style={s.choices}>
    {([null,...MUSIC_CHOICES] as (MusicSelectionId|null)[]).map(track=>{
     const selected=choice.track===track;
     const text=track?musicLabel(track):a('Default theme');
     return <View key={track??'default'} style={[s.option,stackChoices&&s.optionStack,selected&&s.optionSelected]}>
       <Pressable accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={text}
         onPress={()=>{chooseContext(id,{track});setExpanded(null);}}
         style={({pressed})=>[s.optionPick,pressed&&s.pressed]}>
        <Text style={[s.optionText,selected&&s.selectedText]}>{selected?'✓ ':''}{text}</Text>
       </Pressable>
       <Pressable accessibilityRole="button" accessibilityLabel={a('Preview theme')+': '+text}
         disabled={audio.music===0} onPress={()=>playMusicPreview(track??id)}
         style={({pressed})=>[s.previewButton,audio.music===0&&s.disabled,pressed&&s.pressed]}>
        <Text style={s.previewText}>▶</Text>
       </Pressable>
     </View>;
    })}
   </View>:null}
  </View>;
 };
 return <View style={s.root}>
  <Text accessibilityRole="header" style={s.groupLabel}>{settingsDashboardText(language,'Master volume')}</Text>
  <Panel style={s.masterPanel}>
  {(['music','effects'] as const).map(channel=><View key={channel} style={s.volumeBlock}>
   <Text style={s.subheading}>{channel==='music'?a('Music'):a('Sound effects')}</Text>
   <View style={s.levelRow}>
    {LEVELS.map(level=><Pressable key={level} accessibilityRole="button" accessibilityState={{selected:audio[channel]===level}}
       onPress={()=>chooseLevel(channel,level)} style={({pressed})=>[s.level,level===audio[channel]&&s.levelActive,pressed&&s.pressed]}>
      <Text style={[s.levelText,level===audio[channel]&&s.selectedText]}>{level===0?a('Off'):level===1?a('Low'):level===2?a('Medium'):a('High')}</Text>
    </Pressable>)}
   </View>
  </View>)}
  {audio.music===0?<Text style={s.info}>{a('Music volume Off mutes every area. Your individual choices are kept.')}</Text>:null}
  <Text style={s.hint}>{a('Sound plays only while Veldryn is open and follows your device\'s silent mode.')}</Text>
  </Panel>
  <Text accessibilityRole="header" style={s.groupLabel}>{a('Regions')}</Text>
  <Panel style={s.contextPanel}>{REGIONS.map(regionRow)}</Panel>
  <Text accessibilityRole="header" style={s.groupLabel}>{a('Activities')}</Text>
  <Panel style={s.contextPanel}>{ACTIVITIES.map(regionRow)}</Panel>
  <Text style={s.hint}>{a('Each area uses its own theme unless you choose another.')}</Text>
  <Pressable accessibilityRole="button" onPress={()=>{setAudio({...audioPreferences(),musicContexts:{}});setExpanded(null);}} style={({pressed})=>[s.reset,pressed&&s.pressed]}>
   <Text style={s.resetText}>{a('Restore area defaults')}</Text>
  </Pressable>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:7,minWidth:0},masterPanel:{padding:9,gap:9},contextPanel:{padding:5,gap:0},
 title:{...typography.title,color:C.text,marginBottom:4},
 hint:{...typography.caption,color:C.muted,lineHeight:18},
 info:{...typography.caption,color:C.info,lineHeight:18,marginTop:4},
 volumeBlock:{gap:5},
 subheading:{...typography.bodyStrong,color:C.text},
 levelRow:{flexDirection:'row',gap:6},
 level:{flex:1,minWidth:0,minHeight:48,alignItems:'center',justifyContent:'center',paddingHorizontal:3,borderWidth:1,borderRadius:9,borderColor:C.line,backgroundColor:C.panel2},
 levelActive:{backgroundColor:C.selection,borderColor:C.selectionLine},
 levelText:{...typography.caption,color:C.muted,fontWeight:'700',textAlign:'center'},
 selectedText:{color:C.text},
 groupLabel:{...typography.bodyStrong,color:C.selectionLine,marginTop:3},
 area:{gap:3,borderBottomColor:C.line,borderBottomWidth:StyleSheet.hairlineWidth},
 areaHeader:{flexDirection:'row',alignItems:'stretch',gap:4,minHeight:56},areaCopy:{flex:1,minWidth:0,gap:2},
 areaName:{...typography.bodyStrong,color:C.text,minWidth:0},
 switchButton:{minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center'},
 switchTrack:{width:32,height:18,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,borderRadius:9,padding:2,justifyContent:'center'},
 switchOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 switchThumb:{width:12,height:12,borderRadius:6,backgroundColor:C.muted},
 thumbOn:{alignSelf:'flex-end',backgroundColor:C.selectionLine},
 switchLabel:{...typography.caption,color:C.muted,fontSize:10,fontWeight:'700'},
 enabledText:{color:C.selectionLine},
 picker:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',minHeight:48,gap:6,paddingHorizontal:7,paddingVertical:6,borderRadius:7},
 pickerActive:{backgroundColor:C.selection},
 musicNote:{...typography.bodyStrong,color:C.info},
 pickerLabel:{...typography.caption,color:C.info,fontWeight:'600'},
 dimText:{color:C.muted},
 chevron:{fontSize:17,color:C.muted},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:6,paddingVertical:4,paddingHorizontal:4},
 option:{flexBasis:'47%' as const,flexGrow:1,minWidth:0,minHeight:48,flexDirection:'row',alignItems:'center',borderWidth:1,borderRadius:8,borderColor:C.line,backgroundColor:C.panel2},
 optionSelected:{backgroundColor:C.selection,borderColor:C.selectionLine},
 optionStack:{flexBasis:'100%'},optionPick:{flex:1,minWidth:0,minHeight:48,justifyContent:'center',paddingLeft:8,paddingRight:2,paddingVertical:5},
 optionText:{...typography.caption,color:C.muted,fontWeight:'700'},
 previewButton:{width:48,minHeight:48,alignItems:'center',justifyContent:'center',borderLeftWidth:StyleSheet.hairlineWidth,borderLeftColor:C.line},
 previewText:{...typography.caption,color:C.info,fontWeight:'800'},
 disabled:{opacity:.4},
 reset:{minHeight:48,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.lineStrong,borderRadius:8,marginTop:4},
 resetText:{...typography.caption,color:C.text,fontWeight:'700'},
 pressed:{opacity:.75},
});}
