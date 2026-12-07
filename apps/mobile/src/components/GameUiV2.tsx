import type {ReactNode} from 'react';
import {TutorialCueV2} from './TutorialCueV2';
import {usePanelWidthV2} from './usePanelWidthV2';
import {responsiveColumnsV2} from '../ui/responsive-layout-v2';
import {Pressable,StyleSheet,Text,View,type StyleProp,type ViewStyle} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography} from '../theme/theme';

/** Presentation-only primitives; no navigation, storage or mutation authority. */
export function SectionV2({title,domain,summary,children,style}:{title:string;domain:GameplayDomainV2;summary?:string;children:ReactNode;style?:StyleProp<ViewStyle>}){
 const C=useGameTheme();
 return <View style={[s.section,{borderColor:C.line},style]}><View style={[s.heading,{borderLeftColor:gameplayAccentV2(C,domain)}]}><Text accessibilityRole="header" style={[typography.title,s.flex,{color:gameplayAccentV2(C,domain)}]}>{title}</Text>{summary?<Text style={[typography.caption,{color:C.muted,flexShrink:1}]}>{summary}</Text>:null}</View>{children}</View>;
}
export function DisclosureV2({title,expanded,onToggle,children,summary,guideCue}:{title:string;expanded:boolean;onToggle:()=>void;children:ReactNode;summary?:string;guideCue?:string}){
 const C=useGameTheme();
 return <View style={s.disclosure}><Pressable accessibilityRole="button" accessibilityState={{expanded}} accessibilityHint={guideCue} onPress={onToggle} style={({pressed})=>[s.disclosureButton,{borderColor:guideCue?C.accent:C.line,backgroundColor:guideCue?C.accentSurface:undefined},pressed&&s.pressed]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{title}</Text>{summary?<Text style={[typography.caption,{color:C.muted}]}>{summary}</Text>:null}{guideCue?<TutorialCueV2 label={guideCue}/>:null}</View><Text accessible={false} style={[typography.title,{color:C.text}]}>{expanded?'−':'+'}</Text></Pressable>{expanded?<View style={s.details}>{children}</View>:null}</View>;
}
type TabOption<T extends string>={id:T;label:string;disabled?:boolean;domain?:GameplayDomainV2};
export function TabsV2<T extends string>({options,active,onChange,domain}:{options:readonly TabOption<T>[];active:T;onChange:(id:T)=>void;domain:GameplayDomainV2}){
 const C=useGameTheme(),{width,fontScale,onLayout}=usePanelWidthV2();
 const accent=gameplayAccentV2(C,domain),layout=responsiveColumnsV2(width,options.length,88,spacing.xs,fontScale,3);
 return <View accessibilityRole="tablist" onLayout={onLayout} style={[s.tabs,{borderColor:C.line}]}>{options.map(option=>{const selected=active===option.id,tabAccent=option.domain?gameplayAccentV2(C,option.domain):accent;return <Pressable key={option.id} accessibilityRole="tab" accessibilityState={{selected,disabled:!!option.disabled}} disabled={option.disabled} onPress={()=>onChange(option.id)} style={({pressed})=>[s.tab,{width:layout.cellWidth},{borderBottomColor:selected?tabAccent:C.line,backgroundColor:selected?C.selection:'transparent'},pressed&&s.pressed,option.disabled&&s.disabled]}><Text style={[typography.bodyStrong,{color:selected?tabAccent:C.muted,textAlign:'center',fontWeight:'600'}]}>{option.label}</Text></Pressable>;})}</View>;
}
export function ScreenHeadingV2({title,domain,onBack,backLabel}:{title:string;domain:GameplayDomainV2;onBack:()=>void;backLabel:string}){
 const C=useGameTheme();return <View style={s.screenHeading}><Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={({pressed})=>[s.back,pressed&&s.pressed]}><Text accessible={false} style={{color:C.text,fontSize:26}}>‹</Text></Pressable><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,domain)}]}>{title}</Text></View>;
}
<<<<<<< HEAD
=======
/** Accent section heading without a container, for headings inside an existing panel or list. */
export function SectionHeadingV2({domain,children,summary}:{domain:GameplayDomainV2;children:ReactNode;summary?:string}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,domain);
 return <View style={[s.heading,{borderLeftColor:accent}]}><Text accessibilityRole="header" style={[typography.title,s.flex,{color:accent}]}>{children}</Text>{summary?<Text style={[typography.caption,{color:C.muted,flexShrink:1}]}>{summary}</Text>:null}</View>;
}
>>>>>>> claude/ui-2-0-upgrade-pass-1
/** Title for a screen whose back control belongs to the shell; summary first, one line of context at most. */
export function ScreenTitleV2({title,domain,summary,trailing}:{title:string;domain:GameplayDomainV2;summary?:string;/** One compact status element (count, seal, icon) aligned to the title; wraps below on narrow widths. */trailing?:ReactNode}){
 const C=useGameTheme(),copy=<View style={s.screenTitle}><Text accessibilityRole="header" style={[typography.hero,{color:gameplayAccentV2(C,domain)}]}>{title}</Text>{summary?<Text style={[typography.body,{color:C.muted}]}>{summary}</Text>:null}</View>;
 return trailing?<View style={s.screenTitleRow}><View style={s.flex}>{copy}</View>{trailing}</View>:copy;
}
export function ProgressLineV2({label,current,max,domain,complete=false}:{label:string;current:number;max:number;domain:GameplayDomainV2;complete?:boolean}){
 const C=useGameTheme(),safeMax=Number.isFinite(max)&&max>0?max:1,safeNow=Number.isFinite(current)?Math.max(0,Math.min(safeMax,current)):0;
 return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:safeMax,now:safeNow}} style={[s.progress,{backgroundColor:C.panelRaised}]}><View style={{height:'100%',width:(safeNow/safeMax*100)+'%' as `${number}%`,backgroundColor:complete?C.good:gameplayAccentV2(C,domain)}}/></View>;
}
export function StatStripV2({items,domain}:{items:readonly {label:string;value:string}[];domain:GameplayDomainV2}){
 const C=useGameTheme(),{width,fontScale,onLayout}=usePanelWidthV2(),layout=responsiveColumnsV2(width,items.length,84,spacing.sm,fontScale,3);
 return <View onLayout={onLayout} style={[s.stats,{borderColor:C.line}]}>{items.map(item=><View key={item.label} style={[s.stat,{width:layout.cellWidth}]}><Text style={[typography.caption,{color:C.muted}]}>{item.label}</Text><Text style={[typography.title,{color:gameplayAccentV2(C,domain),fontVariant:['tabular-nums']}]}>{item.value}</Text></View>)}</View>;
}
/** Compact selectable filter; selection, not color alone, is exposed to assistive technology. */
export function FilterChipV2({label,selected,onPress,domain,disabled=false}:{label:string;selected:boolean;onPress:()=>void;domain:GameplayDomainV2;disabled?:boolean}){
 const C=useGameTheme();return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[s.filterChip,{borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panel2},pressed&&s.pressed,disabled&&s.disabled]}><Text style={[typography.bodyStrong,{color:selected?gameplayAccentV2(C,domain):C.text,textAlign:'center'}]}>{label}</Text></Pressable>;
}
<<<<<<< HEAD
const s=StyleSheet.create({screenTitle:{gap:spacing.xs},screenTitleRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm},filterChip:{minHeight:touchTargetMin,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderWidth:1,borderRadius:8,justifyContent:'center',maxWidth:'100%'},screenHeading:{flexDirection:'row',alignItems:'center',gap:spacing.xs},back:{width:touchTargetMin,height:touchTargetMin,justifyContent:'center',alignItems:'center'},progress:{height:6,borderRadius:3,overflow:'hidden'},section:{gap:spacing.sm,paddingVertical:spacing.sm,borderTopWidth:1},heading:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm,borderLeftWidth:3,paddingLeft:spacing.sm},flex:{flex:1,minWidth:0},disclosure:{gap:spacing.xs},disclosureButton:{minHeight:touchTargetMin,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1},details:{gap:spacing.sm,paddingVertical:spacing.xs},tabs:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs,borderBottomWidth:1},tab:{flexGrow:0,flexShrink:0,minWidth:0,minHeight:touchTargetMin,borderBottomWidth:3,justifyContent:'center',paddingHorizontal:spacing.xs,paddingVertical:spacing.sm},pressed:{opacity:.72},disabled:{opacity:.48},stats:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm,borderBottomWidth:1,paddingVertical:spacing.sm},stat:{flexGrow:0,flexShrink:0,minWidth:0,gap:spacing.xs}});
=======
const s=StyleSheet.create({screenTitle:{gap:spacing.xs},screenTitleRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm},filterChip:{minHeight:touchTargetMin,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderWidth:1,borderRadius:8,justifyContent:'center',maxWidth:'100%'},screenHeading:{flexDirection:'row',alignItems:'center',gap:spacing.xs},back:{width:touchTargetMin,height:touchTargetMin,justifyContent:'center',alignItems:'center'},progress:{height:6,borderRadius:3,overflow:'hidden'},section:{gap:spacing.sm,paddingVertical:spacing.sm,borderTopWidth:1},heading:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm,borderLeftWidth:3,paddingLeft:spacing.sm,flexShrink:1,minWidth:0},flex:{flex:1,minWidth:0},disclosure:{gap:spacing.xs},disclosureButton:{minHeight:touchTargetMin,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1},details:{gap:spacing.sm,paddingVertical:spacing.xs},tabs:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs,borderBottomWidth:1},tab:{flexGrow:0,flexShrink:0,minWidth:0,minHeight:touchTargetMin,borderBottomWidth:3,justifyContent:'center',paddingHorizontal:spacing.xs,paddingVertical:spacing.sm},pressed:{opacity:.72},disabled:{opacity:.48},stats:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm,borderBottomWidth:1,paddingVertical:spacing.sm},stat:{flexGrow:0,flexShrink:0,minWidth:0,gap:spacing.xs}});
>>>>>>> claude/ui-2-0-upgrade-pass-1
