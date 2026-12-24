import {useMemo,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View,type StyleProp,type ViewStyle} from 'react-native';
import {CompactPlayerIdentity} from './CompactPlayerIdentity';
import {rankingOpenableAccount} from '../core/ranking-pagination';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {formatLocalizedNumber} from '../i18n/translator';
import type {RankingEntry} from '../core/rankings';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

/** Second and third place have no theme token of their own. These two read on
 * both the dark and the light theme, and are used only for borders and large
 * rank numerals, never for body text. */
const SILVER='#A9ADB6';
const BRONZE='#B77844';

/**
 * One presentation for every ranking in VELDRYN.
 *
 * World Boss, Party Events and the Rankings screen all answer the same three
 * questions - who leads, who is around me, and what closes the gap - so they
 * share these parts rather than each drawing their own table. Any surface can
 * import them; none of them fetch, rank or re-sort anything, so a board cannot
 * change a player's standing by choosing how to display it.
 */

/** Podium order reads 2 - 1 - 3, so the leader stands in the middle and tallest.
 * Only genuine server ranks 1-3 are ever passed here: privacy filtering can
 * leave a podium with two entries, or none, and that must render as-is rather
 * than promoting fourth place into a pedestal. */
export function RankingPodium({entries,valueLabel,detailLabel,onPressPlayer}:{
  entries:readonly RankingEntry[];valueLabel:(entry:RankingEntry)=>string;
  /** A second line under the score, for a board whose score has parts the leaders
   * would otherwise be the only ones not to show. */
  detailLabel?:(entry:RankingEntry)=>string|undefined;
  /** Opens that player's showcase. Omitted, or given a row the server sent no
   * account for, the name is plain text rather than a control that does nothing. */
  onPressPlayer?:(entry:RankingEntry)=>void;
}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage();
  const byRank=(rank:number)=>entries.find(entry=>entry.rank===rank);
  const ordered=[byRank(2),byRank(1),byRank(3)].filter((entry):entry is RankingEntry=>Boolean(entry));
  if(!ordered.length)return null;
  return <View style={s.podium}>
    {ordered.map(entry=><View key={`podium-${entry.rank}-${entry.displayName}`} style={s.podiumColumn}>
      <View style={s.podiumHead}>
        <PlayerTarget entry={entry} onPressPlayer={onPressPlayer} style={[s.podiumAvatar,entry.rank===1&&s.podiumAvatarLeader,entry.rank===2&&s.podiumAvatarSecond,entry.rank===3&&s.podiumAvatarThird,entry.isSelf&&s.podiumAvatarSelf]}>
          <CompactPlayerIdentity name={entry.displayName} badges={entry.playerBadges} guildTag={entry.guildTag}
            guildTagColorId={entry.guildTagColorId} guild={entry.entityType==='guild'} avatarSize={entry.rank===1?44:36}/>
        </PlayerTarget>
        <Text numberOfLines={1} style={[s.podiumValue,entry.rank===1&&s.podiumValueLeader]}>{valueLabel(entry)}</Text>
        {detailLabel?.(entry)?<Text style={s.podiumDetail}>{detailLabel(entry)}</Text>:null}
      </View>
      <View style={[s.pedestal,entry.rank===1?s.pedestalFirst:entry.rank===2?s.pedestalSecond:s.pedestalThird,entry.isSelf&&s.pedestalSelf]}>
        <Text style={[s.pedestalRank,entry.rank===1&&s.pedestalRankLeader,entry.rank===2&&s.pedestalRankSecond,entry.rank===3&&s.pedestalRankThird]}>{formatLocalizedNumber(language,entry.rank)}</Text>
      </View>
    </View>)}
  </View>;
}

/** A name that can be opened, or plain text when it cannot. A guild row and a
 * row the server sent no account for are never dressed up as a control: a tap
 * that does nothing teaches a player the screen is broken. */
export function PlayerTarget({entry,onPressPlayer,style,children}:{
  entry:RankingEntry;onPressPlayer?:(entry:RankingEntry)=>void;
  style?:StyleProp<ViewStyle>;children:ReactNode;
}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const openable=rankingOpenableAccount(entry);
  if(!openable||!onPressPlayer)return <View style={style}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={entry.displayName}
    onPress={()=>onPressPlayer(entry)} style={({pressed})=>[style,pressed&&s.targetPressed]}>{children}</Pressable>;
}

/** The rows between the page and the viewer, collapsed into one line.
 * The count is a distance between two server ranks, never a guess. */
export function RankingGapDivider({skipped,onPress}:{skipped:number;onPress?:()=>void}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),st=useSocialText(),language=useGameLanguage();
  if(!Number.isSafeInteger(skipped)||skipped<1)return null;
  const label=st("{count} more",{count:formatLocalizedNumber(language,skipped)});
  const inner=<><View style={s.gapRule}/>
    <Text style={[s.gapText,onPress&&s.gapTextAction]}>{label}</Text>
    <View style={s.gapRule}/></>;
  // Without rows in hand this is a label, not a button: there is nothing to
  // reveal, and a dead control would be worse than plain text.
  if(!onPress)return <View style={s.gapRow}>{inner}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed})=>[s.gapRow,s.gapRowAction,pressed&&s.gapPressed]}>{inner}</Pressable>;
}

/**
 * The bar that stays with the player: where they stand, and the one thing that
 * would move them up. `gapLabel` is optional because a leader has nobody above
 * them, and because the deployed v2 server sends no window to measure against.
 */
export function RankingStandingBar({
 rank,topPercent,valueLabel,gapLabel,action,
}:{rank?:number;topPercent?:number;valueLabel:string;gapLabel?:string;action?:ReactNode}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),st=useSocialText(),language=useGameLanguage();
  const ranked=Number.isSafeInteger(rank)&&(rank as number)>=1;
  return <View accessibilityRole="summary" style={s.standingBar}>
    <View style={s.standingText}>
      <Text numberOfLines={1} style={s.standingRank}>
        {ranked?st("Your rank {rank}",{rank:formatLocalizedNumber(language,rank as number)}):st("Unranked")}
        {ranked&&Number.isSafeInteger(topPercent)?` · ${st("top {percent}%",{percent:formatLocalizedNumber(language,topPercent as number)})}`:''}
      </Text>
      <Text numberOfLines={1} style={s.standingDetail}>{gapLabel??valueLabel}</Text>
    </View>
    {action?<View style={s.standingAction}>{action}</View>:null}
  </View>;
}

/** Shared so a surface with its own board switcher looks like every other one. */
export function RankingSegmentedTabs<T extends string>({
 options,value,onChange,label,
}:{options:readonly {id:T;label:string}[];value:T;onChange:(id:T)=>void;label?:string}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={s.segmented}>
    {options.map(option=><Pressable key={option.id} accessibilityRole="tab" accessibilityState={{selected:value===option.id}}
      onPress={()=>onChange(option.id)} style={({pressed})=>[s.segment,value===option.id&&s.segmentActive,pressed&&s.segmentPressed]}>
      <Text numberOfLines={1} style={[s.segmentText,value===option.id&&s.segmentTextActive]}>{option.label}</Text>
    </Pressable>)}
  </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 podium:{flexDirection:'row',alignItems:'flex-end',justifyContent:'center',gap:spacing.xs},
 podiumColumn:{flex:1,alignItems:'center',maxWidth:140},
 podiumHead:{alignItems:'center',gap:4,paddingHorizontal:2},
 podiumAvatar:{padding:3,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panelRaised},
 podiumAvatarLeader:{borderColor:C.warning,backgroundColor:C.warningSurface},
 podiumAvatarSecond:{borderColor:SILVER},
 podiumAvatarThird:{borderColor:BRONZE},
 podiumAvatarSelf:{borderColor:C.good},
 podiumDetail:{...typography.caption,fontSize:10,color:C.muted,textAlign:'center'},
 podiumValue:{...typography.caption,color:C.muted,textAlign:'center'},
 podiumValueLeader:{color:C.warning,fontWeight:'700'},
 pedestal:{alignSelf:'stretch',alignItems:'center',justifyContent:'center',marginTop:6,borderWidth:1,borderColor:C.line,borderTopLeftRadius:radii.sm,borderTopRightRadius:radii.sm,backgroundColor:C.panel},
 pedestalFirst:{height:66,borderColor:C.warning,backgroundColor:C.warningSurface},
 pedestalSecond:{height:48,borderColor:SILVER},
 pedestalThird:{height:36,borderColor:BRONZE},
 pedestalSelf:{borderColor:C.good},
 pedestalRank:{...typography.title,color:C.muted},
 pedestalRankLeader:{color:C.warning},
 pedestalRankSecond:{color:SILVER},
 pedestalRankThird:{color:BRONZE},
 gapRow:{flexDirection:'row',alignItems:'center',gap:spacing.xs,paddingVertical:6},
 gapRule:{flex:1,height:1,backgroundColor:C.line},
 gapText:{...typography.caption,color:C.muted},
 gapTextAction:{color:C.accent,fontWeight:'800'},
 gapRowAction:{minHeight:44,paddingHorizontal:6,borderRadius:radii.sm},
 gapPressed:{opacity:.65},
 targetPressed:{opacity:.6},
 standingBar:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.lg,backgroundColor:C.panelRaised},
 standingText:{flex:1,gap:2},
 standingRank:{...typography.bodyStrong,color:C.text},
 standingDetail:{...typography.caption,color:C.muted},
 standingAction:{flexShrink:0},
 segmented:{flexDirection:'row',gap:4,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},
 segment:{flex:1,alignItems:'center',justifyContent:'center',minHeight:40,paddingHorizontal:8,borderRadius:radii.md},
 segmentActive:{backgroundColor:C.panelRaised,borderWidth:1,borderColor:C.lineStrong},
 segmentPressed:{opacity:0.75},
 segmentText:{...typography.caption,color:C.muted},
 segmentTextActive:{color:C.text,fontWeight:'700'},
});}
