import {useMemo} from 'react';
import {recentScreenText} from '../i18n/recent-screens';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {earlyFeatureUnlocked} from '../core/feature-unlocks';
import {ThemedIcon} from './ThemedNavigationIcon';

/**
 * Home shortcuts that have no other surface on the dashboard: the Guild
 * finder for players without a Guild (members get GuildDashboardCard) and
 * co-op Dungeons. Queue, Contracts and Forge are covered by the queue row
 * and the session overview, so they are intentionally not repeated here.
 */
type Props={state:GameState;onGuild:()=>void;onDungeons:()=>void};
export function HomeCommandDeck({state,onGuild,onDungeons}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const a=(source:string,params?:Record<string,string|number>)=>recentScreenText(state.settings.language,source,params);
 const guild=earlyFeatureUnlocked(state,'guild'),social=earlyFeatureUnlocked(state,'social');
 const member=!!state.account.guildMember;
 const showGuild=guild&&!member;
 if(!showGuild&&!social)return null;
 return <View style={s.section}>
  {showGuild?<Pressable accessibilityRole="button" accessibilityLabel={member?a('Open Guild Hall'):a('Find a Guild')} onPress={onGuild} style={({pressed})=>[s.row,s.guild,pressed&&s.pressed]}>
    <View style={s.guildMark}><ThemedIcon name="guild" size={27}/></View>
    <View style={s.flex}><Text numberOfLines={2} style={s.name}>{a('Find your Guild')}</Text><Text numberOfLines={2} style={s.hint}>{a('Guild projects, events and co-op rewards')}</Text></View><Text style={s.chevron}>›</Text>
  </Pressable>:null}
  {social?<Pressable accessibilityRole="button" accessibilityLabel={a('Dungeons')} accessibilityHint={a('Co-op expeditions')} onPress={onDungeons} style={({pressed})=>[s.row,pressed&&s.pressed]}>
    <View style={s.mark}><ThemedIcon name="dungeon" size={27}/></View>
    <View style={s.flex}><Text numberOfLines={2} style={s.name}>{a('Dungeons')}</Text><Text numberOfLines={2} style={s.hint}>{a('Co-op expeditions')}</Text></View><Text style={s.chevron}>›</Text>
  </Pressable>:null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 section:{gap:8},
 row:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,paddingVertical:7,minHeight:56,borderWidth:1,borderRadius:12,borderColor:C.line,backgroundColor:C.panel},
 guild:{borderColor:C.special,backgroundColor:C.specialSurface},
 guildMark:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:11,borderWidth:1,borderColor:C.special,backgroundColor:C.panel},
 mark:{width:40,height:40,alignItems:'center',justifyContent:'center'},
 flex:{flex:1,minWidth:0,gap:3},
 name:{fontSize:13,fontWeight:'900',color:C.text},hint:{fontSize:10,color:C.muted},
 chevron:{color:C.accent,fontSize:21,fontWeight:'900'},pressed:{opacity:.73}
});}
