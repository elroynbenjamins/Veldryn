import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {socialLabel} from '../i18n/social';
import {useMemo} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {ScreenTitleV2,SectionHeadingV2,StatusDotV2} from '../components/GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {CLASSES} from '../content/classes';
import {accountCharacters} from '../core/account-roster';
import {ARENA_MIN_LEVEL,ARENA_POSITIONS,arenaSquadStatus,setArenaSquadSlot} from '../core/arena-squad';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {ARENA_RELEASED} from '../core/release-flags';

export function ArenaScreen({state,onChange,onCommand}:{state:GameState;onChange:(next:GameState)=>void;onCommand?:(command:GameCommand)=>void}){
 const st=useSocialText();
  const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
  const language=useGameLanguage();
  const entries=accountCharacters(state),status=arenaSquadStatus(state);
  if(!ARENA_RELEASED)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><ScreenTitleV2 title={st("Arena")} domain="combat"/><Panel><SectionHeadingV2 domain="combat">{st("Arena is coming later")}</SectionHeadingV2><Text style={s.copy}>{st("The three-character Arena, server-frozen companion snapshots, and 3v3 combat replay are authored and tested, but Arena will not be available at release. It will open in a later authenticated service update, like World Bosses.")}</Text></Panel><Panel><SectionHeadingV2 domain="combat">{st("What is planned")}</SectionHeadingV2><Text style={s.copy}>{st("Three character profiles versus three opponent profiles, with Front / Middle / Back lanes, companion snapshot badges, deterministic rounds, attack effects, hit feedback, and a final result screen.")}</Text></Panel></ScrollView>;
  return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <ScreenTitleV2 title={st("Arena")} domain="combat"/>
    <Panel><SectionHeadingV2 domain="combat">{st("Build your squad")}</SectionHeadingV2><Text style={s.copy}>{st("Choose three characters from this account for Front, Middle, and Back. Any role mix is valid. Ranked matches remain disabled until the authenticated Arena service is enabled.")}</Text><StatusDotV2 color={status.ready?C.good:C.warning} label={status.ready?st('Formation ready'):status.selectedCount<3?st('Select three different account characters.'):status.members.some(entry=>entry.character.level<ARENA_MIN_LEVEL)?st('Every Arena character must be level {level} or higher.',{level:ARENA_MIN_LEVEL}):st('The saved Arena squad is invalid.')}/><Text style={s.note}>{st('{count}/3 selected · minimum level {level}',{count:status.selectedCount,level:ARENA_MIN_LEVEL})}</Text></Panel>
    {ARENA_POSITIONS.map((position,index)=>{const selected=entries.find(entry=>entry.character.id===status.ids[index]);return <Panel key={position}><Text style={s.position}>{index+1} · {socialLabel(language,position==='Back'?st("Back lane"):position)}</Text>{selected?<><Text style={s.member}>{selected.character.name}</Text><Text style={s.note}>{st('{name} · Level {level}',{name:CLASSES.find(def=>def.id===selected.character.classId)?.name??'',level:selected.character.level})}</Text><GameButton compact title={st("Clear slot")} tone="secondary" onPress={()=>onCommand?onCommand({type:'arena_slot',args:{index}}):onChange(setArenaSquadSlot(state,index as 0|1|2))}/></>:<Text style={s.note}>{st("No character selected.")}</Text>}<View style={s.choices}>{entries.map(entry=>{const used=status.ids.includes(entry.character.id)&&entry.character.id!==selected?.character.id;const low=entry.character.level<ARENA_MIN_LEVEL;return <ArenaChoice key={entry.character.id} label={st('{name} · Lv {level}',{name:entry.character.name,level:entry.character.level})} selected={entry.character.id===selected?.character.id} disabled={used||low} onPress={()=>onCommand?onCommand({type:'arena_slot',args:{index,characterId:entry.character.id}}):onChange(setArenaSquadSlot(state,index as 0|1|2,entry.character.id))}/>})}</View></Panel>})}
    <Panel><SectionHeadingV2 domain="combat">{st("Arena integrity")}</SectionHeadingV2><Text style={s.copy}>{st("The server will freeze and verify each character’s loadout before a ranked duel. Client saves only the account-owned slot selection.")}</Text></Panel>
  </ScrollView>;
}
function ArenaChoice({label,selected,disabled,onPress}:{label:string;selected:boolean;disabled:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="radio" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[s.choice,selected&&s.choiceSelected,disabled&&s.choiceDisabled,pressed&&s.pressed]}><Text style={[s.choiceText,selected&&s.choiceTextSelected]}>{selected?'✓ ':''}{label}</Text></Pressable>}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({root:{padding:spacing.lg,gap:spacing.md},member:{...typography.bodyStrong,color:C.text,marginTop:spacing.xs},copy:{...typography.body,color:C.muted,lineHeight:21},note:{...typography.caption,color:C.muted,marginTop:spacing.xs},position:{...typography.bodyStrong,color:gameplayAccentV2(C,'combat')},choices:{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:spacing.sm},choice:{minHeight:40,flexGrow:1,flexBasis:140,paddingHorizontal:12,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},choiceSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},choiceDisabled:{opacity:.42},choiceText:{fontSize:12,color:C.muted,fontWeight:'700'},choiceTextSelected:{color:C.text},pressed:{opacity:.76}});}
