import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {StatTreeV2} from '../core/stat-tree-concept-v2';
import {treeLimitRowsV2,type TreeLimitReceiptV2} from '../core/stat-tree-limit-display-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {statTreeLimitLabel,statTreeLimitText} from '../i18n/stat-tree-limits-ui';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,type ThemeColors} from '../theme/theme';

/** Read-only, collapsed by default. Never derive receipt values from merged
 * summary rows or let a local preview stand in for unavailable confirmation. */
export function StatTreeLimitsV2({tree,taken,confirmed=false,confirmedEffects}:{tree:StatTreeV2;taken:readonly string[];confirmed?:boolean;confirmedEffects?:TreeLimitReceiptV2}){
 const language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [open,setOpen]=useState(false);
 useEffect(()=>setOpen(false),[tree.classId]);
 const rows=useMemo(()=>open?confirmed?(confirmedEffects===undefined?undefined:treeLimitRowsV2(tree,taken,confirmedEffects)):treeLimitRowsV2(tree,taken):undefined,[open,tree,taken,confirmed,confirmedEffects]);
 const title=statTreeLimitText(language,'title');
 return <View style={s.block} testID="stat-tree-limits">
  <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded:open}} onPress={()=>setOpen(value=>!value)} style={s.head} testID="stat-tree-limits-toggle">
   <Text style={s.title}>{title}</Text><Text accessible={false} style={s.chevron}>{open?'⌃':'›'}</Text>
  </Pressable>
  {open?<View style={s.body}>
   <Text style={s.note}>{statTreeLimitText(language,'note')}</Text>
   {!confirmed?<Text style={s.note}>{statTreeLimitText(language,'preview')}</Text>:null}
   {rows?rows.map(row=>{
    const label=statTreeLimitLabel(language,row.stat);
    const accessibilityLabel=[label,statTreeLimitText(language,'current')+' '+row.current,statTreeLimitText(language,'limit')+' '+row.maximum,...(row.reached?[statTreeLimitText(language,'max')]:[])].join(' · ');
    return <View accessible accessibilityLabel={accessibilityLabel} key={row.stat} testID={'stat-tree-limit-'+row.stat} style={s.row}>
      <Text style={s.label}>{label}</Text>
      <View style={s.valueGroup}><Text style={[s.value,row.reached&&s.reached]}>{row.current} / {row.maximum}</Text>
       {row.reached?<Text style={s.max}>{statTreeLimitText(language,'max')}</Text>:null}</View>
    </View>;
   }):<Text style={s.note}>{statTreeLimitText(language,'unavailable')}</Text>}
  </View>:null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 block:{borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 head:{flexDirection:'row',gap:spacing.sm,minHeight:48,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,alignItems:'center',justifyContent:'space-between'},
 title:{...typography.bodyStrong,color:C.text,flex:1,minWidth:0},chevron:{fontSize:20,color:C.muted,fontWeight:'700'},
 body:{paddingHorizontal:spacing.md,paddingBottom:spacing.sm,gap:spacing.xs},
 note:{...typography.caption,color:C.muted,lineHeight:16},
 row:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingVertical:7,minHeight:32,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
 label:{...typography.caption,color:C.text,flexGrow:1,flexShrink:1,maxWidth:'100%'},
 valueGroup:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'flex-end',gap:6,maxWidth:'100%'},
 value:{...typography.caption,color:C.muted,fontWeight:'700',fontVariant:['tabular-nums']},reached:{color:C.good},
 max:{...typography.caption,color:C.good,fontWeight:'900'},
});}
