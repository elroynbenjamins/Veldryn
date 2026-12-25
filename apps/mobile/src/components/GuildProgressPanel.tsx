import type {ReactNode} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {BoardTabs} from './BoardTabs';
import {OnlineGuildSkillsPanel} from './OnlineGuildSkillsPanel';
import {useGameTheme} from '../theme/ThemeContext';
import {useSocialText} from '../i18n/social';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textB} from '../i18n/screen-copy-b';
import type {GameState} from '../core/types';

/** Standalone Guild Progress screen. Shares the live, authoritative Skills
 * and Projects panels without embedding them in Activities or Guild Hall. */
export type GuildProgressTab='Projects'|'Skills';
export function GuildProgressPanel({tab,onChange,projects,onViewBank,headerHelp,compactNavigation=false,playerState,onRefreshInventory,initialSkillId,onSkillSelected}:{
 tab:GuildProgressTab;
 onChange:(tab:GuildProgressTab)=>void;
 projects?:ReactNode;
 onViewBank?:()=>void;
 headerHelp?:ReactNode;
 compactNavigation?:boolean;
 playerState?:GameState;
 onRefreshInventory?:()=>void|Promise<unknown>;
 initialSkillId?:string;
 onSkillSelected?:(id:string|undefined)=>void;
}){
 const C=useGameTheme(),st=useSocialText(),language=useGameLanguage();
 const tabs=<BoardTabs variant="underline" accent={gameplayAccentV2(C,'social')} label={textB(language,'Guild progression')} items={[{id:'Skills',label:st('Skills')},{id:'Projects',label:st('Projects')}] as const} value={tab} onChange={onChange}/>;
 return <View style={s.root}>
  {/* On the standalone screen the tabs ride in the heading row, between the title and the help button. */}
  {compactNavigation?(headerHelp?<View style={s.header}>{headerHelp}</View>:null):headerHelp
   ?<View style={s.header}>
     <Text accessibilityRole="header" numberOfLines={1} style={[s.heading,s.shrink,{color:C.text}]}>{st('Guild Progress')}</Text>
     {tabs}
     {headerHelp}
    </View>
   :tabs}
  {tab==='Projects'?projects??<Text style={[s.message,{color:C.muted}]}>{textB(language,'Guild Projects are unavailable. Return to this board after reconnecting.')}</Text>:<OnlineGuildSkillsPanel onViewBank={onViewBank} playerState={playerState} onRefreshInventory={onRefreshInventory} initialSkillId={initialSkillId} onSkillSelected={onSkillSelected}/>}
 </View>;
}
const s=StyleSheet.create({
 root:{gap:12,minWidth:0},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontSize:20,lineHeight:26,fontWeight:'800'},
 shrink:{flexShrink:1,minWidth:0},
 message:{fontSize:13,lineHeight:19,padding:12},
});
