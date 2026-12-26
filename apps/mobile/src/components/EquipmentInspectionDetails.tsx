import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {ExactEquipmentRollDetails} from '../core/equipment-inspection-detail';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';
import {useGameplayText} from '../i18n/gameplay';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';
import {contentText} from '../i18n/content-text';
import {germanPercentSpacing,weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {useGameTheme} from '../theme/ThemeContext';
import {StatIcon} from './StatIcon';
import {typography,type ThemeColors} from '../theme/theme';

/** Present quality only if the caller has resolved a real value for this copy. */
export function EquipmentQualityMeter({quality}:{quality:number|undefined}){
 const {gl}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 if(quality===undefined||!Number.isFinite(quality))return null;
 const value=Math.max(0,Math.min(100,quality));
 const color=value>=75?C.good:value>=40?C.info:C.warning;
 return <View style={s.qualityRow} accessible accessibilityRole="progressbar" accessibilityLabel={gl('Quality')} accessibilityValue={{min:0,max:100,now:value}}>
  <Text style={s.qualityNumber}>{gl('Quality')} Q{value}/100</Text>
  <View style={s.qualityTrack} accessible={false}><View style={[s.qualityFill,{width:`${value}%`,backgroundColor:color}]}/></View>
 </View>;
}

/** Authored traits are never presented as randomized receipt bonuses. */
export function EquipmentInnateTrait({trait}:{trait:string|undefined}){
 const {language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 if(!trait?.trim())return null;
 return <View style={s.innateStrip}><Text style={s.innateLabel}>{equipmentPouchText(language,'INNATE TRAIT')}</Text><Text style={s.traitText}>{contentText(language,trait.trim())}</Text></View>;
}

/** The same rows, color grades and ranges appear in equipped and stored gear.
 * An equipped screen may collapse range descriptions; the grade bar remains shown. */
export function EquipmentRandomBonusDetails({details,showRanges=true,onToggleRanges}:{details:ExactEquipmentRollDetails;showRanges?:boolean;onToggleRanges?:()=>void}){
 const {gt,language}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const bonusRows=details.rows;
 if(!bonusRows.length)return null;
 const title=equipmentPouchText(language,'RANDOM BONUS ROLLS')+' · '+details.rollCountLabel;
 const fmt=(value:string)=>germanPercentSpacing(language,value);
 return <View style={s.group}>
  {onToggleRanges&&details.hasRollRanges?<Pressable accessibilityRole="button" accessibilityState={{expanded:showRanges}}
   accessibilityLabel={gt(showRanges?'Hide possible rolls':'View possible rolls')} onPress={onToggleRanges} style={s.rollDisclosure}>
   <Text style={s.heading}>{title}</Text><Text style={s.rangeLink}>{gt('Bonus range')} {showRanges?'⌃':'›'}</Text>
  </Pressable>:<Text style={s.heading}>{title}</Text>}
  <View style={s.bonusPanel}>
   {bonusRows.map(roll=>{
    const grade=roll.rollQuality?contentText(language,rarityMeta(roll.rollQuality).label):undefined;
    const label=weaponBonusStatText(language,roll.stat),value=fmt(roll.value);
    return <View key={roll.id} style={s.rollGroup}>
     <View style={s.bonusRow}>
      <Text style={s.bonusLabel}>{label}</Text>
      <Text accessibilityLabel={label+': '+value+(grade?' · '+grade:'')} style={[s.bonusValue,{color:roll.rollQuality?rarityNameColor(roll.rollQuality,C.dark,C.muted):C.text}]}>{value}</Text>
     </View>
     {roll.rollProgress!==undefined&&roll.rollQuality?<View style={s.rollTrack} accessible={false}><View style={[s.qualityFill,{width:`${roll.rollProgress}%`,backgroundColor:rarityMeta(roll.rollQuality).color}]}/></View>:null}
     {showRanges&&roll.range&&roll.rollQuality?<Text style={s.meta}>{gt('Bonus range')}: {fmt('+'+(roll.range[0]/100).toFixed(1)+'%–+'+(roll.range[1]/100).toFixed(1)+'%')} · {grade}</Text>:null}
    </View>;
   })}
  </View>
 </View>;
}

/** Shared compact base-stat strip. Callers supply values from their own authorized projection. */
export function EquipmentBaseStatStrip({rows}:{rows:readonly {kind:'attack'|'defense'|'health';value:string|number}[]}){
 const {gl}=useGameplayText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 if(!rows.length)return null;
 return <View style={s.baseGrid} accessibilityLabel={gl('BASE STATS')}>{rows.map(({kind,value})=><View key={kind} accessible accessibilityLabel={gl(kind==='attack'?'Attack':kind==='defense'?'Defense':'Max HP')+' '+value} style={s.baseCell}><StatIcon kind={kind} size={20}/><Text style={s.baseValue}>{value}</Text></View>)}</View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 qualityRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},
 qualityTrack:{flex:1,minWidth:28,maxWidth:96,height:5,borderRadius:5,overflow:'hidden',backgroundColor:C.bg},
 qualityFill:{height:'100%',borderRadius:99},qualityNumber:{...typography.caption,color:C.text,fontWeight:'800',fontVariant:['tabular-nums']},
 group:{gap:5},heading:{...typography.caption,fontWeight:'900',color:C.accent,letterSpacing:.5,flexShrink:1},
 meta:{...typography.caption,color:C.muted,flexShrink:1},
 rollDisclosure:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
 rangeLink:{...typography.caption,color:C.info,flexShrink:1,textAlign:'right'},
 bonusPanel:{gap:5},
 rollGroup:{gap:4},bonusRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 bonusLabel:{...typography.body,color:C.text,flex:1,minWidth:0},bonusValue:{...typography.bodyStrong,fontWeight:'800'},
 rollTrack:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:C.bg},
 innateStrip:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:7,rowGap:2,paddingVertical:4,paddingHorizontal:6,borderLeftWidth:2,borderLeftColor:C.special,backgroundColor:C.panel},
 innateLabel:{...typography.caption,color:C.special,fontWeight:'800'},traitText:{...typography.body,color:C.text,flexShrink:1},
 baseGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between'},baseCell:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4,paddingVertical:2,paddingRight:3},baseValue:{...typography.bodyStrong,fontSize:17,color:C.text,fontWeight:'900',fontVariant:['tabular-nums']},
});}
