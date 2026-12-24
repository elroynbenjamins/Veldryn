import {useEffect,useState,type ReactNode} from 'react';
import {Keyboard,Platform,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedNavigationIcon,ThemedIcon} from './ThemedNavigationIcon';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {navigationText} from '../i18n/navigation';
import {textA} from '../i18n/screen-copy-a';
import type {NavigationBadge} from './PrimaryNavigation';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography} from '../theme/theme';
import {PRIMARY_DESTINATIONS_V2,shellVisibilityV2,type PrimaryDestinationV2,type ShellContextV2} from '../ui/shell-directory-v2';
import {TutorialCueV2} from './TutorialCueV2';
import {responsiveColumnsV2} from '../ui/responsive-layout-v2';
import {usePanelWidthV2} from './usePanelWidthV2';
import {ScreenTransition,useSystemReduceMotion} from './ScreenTransition';
import type {GuidanceTargetV2} from '../core/contextual-guidance-v2';
import type {QuickNavDestination} from '../core/quick-navigation';

type Shortcut={id:QuickNavDestination;label:string;domain?:GameplayDomainV2;onPress:()=>void};
type Activity={label:string;detail:string;domain:GameplayDomainV2;onPress:()=>void};
type Props={routeKey?:string;reduceMotion?:boolean;hideHeader?:boolean;onBack?:()=>void;cue?:GuidanceTargetV2|null;health?:{current:number;max:number;onPress:()=>void};context:ShellContextV2;active:PrimaryDestinationV2|'Home';/** Home stays a permanent first tab: it is where the running activity lives. */home?:{label:string;onPress:()=>void};labelFor:(id:PrimaryDestinationV2)=>string;onNavigate:(id:PrimaryDestinationV2)=>void;environment:{label:string;onPress:()=>void};goldLabel:string;shortcuts:readonly Shortcut[];activity?:Activity;onOpenHiddenChat?:()=>void;chat?:{label:string;detail:string;onPress:()=>void;dock?:ReactNode};badges?:Partial<Record<PrimaryDestinationV2,NavigationBadge>>;children:ReactNode;};
/** Private presentation only: the host supplies data and callbacks and owns scrolling. */
export function GameShellV2({context,active,home,labelFor,onNavigate,environment,goldLabel,shortcuts,activity,chat,badges,onOpenHiddenChat,children,cue,health,onBack,routeKey,reduceMotion=false,hideHeader=false}:Props){
 const C=useGameTheme(),{fontScale}=useWindowDimensions(),{bottom}=useSafeAreaInsets(),language=useGameLanguage();
 const [keyboardOpen,setKeyboardOpen]=useState(()=>Keyboard.isVisible());
 const systemReduced=useSystemReduceMotion(),navMeasure=usePanelWidthV2(0),shortcutMeasure=usePanelWidthV2(24);
 useEffect(()=>{const ios=Platform.OS==='ios';const shown=Keyboard.addListener(ios?'keyboardWillShow':'keyboardDidShow',()=>setKeyboardOpen(true)),hidden=Keyboard.addListener(ios?'keyboardWillHide':'keyboardDidHide',()=>setKeyboardOpen(false));return()=>{shown.remove();hidden.remove()}},[]);
 const policy=shellVisibilityV2(context,keyboardOpen),large=fontScale>=1.25;
 const navLayout=responsiveColumnsV2(navMeasure.width,PRIMARY_DESTINATIONS_V2.length+(home?1:0),60,0,fontScale);
 const shortcutLayout=responsiveColumnsV2(shortcutMeasure.width,shortcuts.length,52,spacing.xs,fontScale);
 const domains:Partial<Record<PrimaryDestinationV2,GameplayDomainV2>>={Character:'combat',Skills:'crafting',World:'dungeons',Inventory:'inventory',Account:'social'};
 const accent=(domain?:GameplayDomainV2)=>domain?gameplayAccentV2(C,domain):C.accent;
 return <View style={[s.root,{backgroundColor:C.bg,paddingBottom:keyboardOpen?0:Math.max(bottom,4)}]}>
  {policy.header&&!hideHeader?<View style={[s.header,{backgroundColor:C.panel,borderColor:C.line}]}>
   <View style={s.meta}>{onBack?<Pressable accessibilityRole="button" accessibilityLabel={textA(language,'Return to previous screen')} onPress={onBack} style={s.metaAction}><Text style={[typography.title,{color:C.text}]}>‹</Text></Pressable>:null}<Pressable accessibilityRole="button" onPress={environment.onPress} style={({pressed})=>[s.environment,pressed&&s.pressed]}><Text style={[typography.bodyStrong,{color:C.text}]}>{environment.label} ›</Text></Pressable><Text style={[typography.bodyStrong,{color:C.text,flexShrink:1,textAlign:'right'}]}>{goldLabel}</Text>{policy.chat==='none'&&onOpenHiddenChat&&!keyboardOpen?<Pressable accessibilityRole="button" accessibilityLabel={textA(language,'Open chat')} onPress={onOpenHiddenChat} style={s.metaAction}><ThemedIcon name="chat" size={20} tint={C.muted}/></Pressable>:null}</View>
   <View onLayout={shortcutMeasure.onLayout} style={s.shortcuts}>{shortcuts.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress} style={({pressed})=>[s.shortcut,{width:shortcutLayout.cellWidth},large&&s.shortcutLarge,pressed&&s.pressed]}><ThemedNavigationIcon destination={item.id} size={22} tint={accent(item.domain)}/><Text style={[typography.caption,{color:accent(item.domain),textAlign:'center'}]}>{item.label}</Text></Pressable>)}</View>
   {health?<Pressable accessibilityRole="button" accessibilityLabel={textA(language,'Health {current} of {max}, food setup',{current:health.current,max:health.max})} onPress={health.onPress} style={[s.health,{borderColor:cue==='food'?C.accent:C.line}]}><View style={s.flex}><Text style={[typography.caption,{color:C.text}]}>{textA(language,'HP {current}/{max} · Food',{current:health.current,max:health.max})}</Text><View style={[s.hpTrack,{backgroundColor:C.panelRaised}]}><View style={[s.hpFill,{backgroundColor:C.good,width:(Math.max(0,Math.min(1,health.current/Math.max(1,health.max)))*100)+'%' as `${number}%`}]}/></View></View>{cue==='food'?<TutorialCueV2 label={textA(language,'Tap HP')}/>:<Text style={{color:C.muted}}>›</Text>}</Pressable>:null}
  </View>:null}
  {policy.activity&&activity?<Pressable accessibilityRole="button" accessibilityLabel={activity.label+'. '+activity.detail} onPress={activity.onPress} style={({pressed})=>[s.activity,{backgroundColor:C.panel,borderColor:C.line,borderLeftColor:cue==='activity'?C.accent:accent(activity.domain)},pressed&&s.pressed]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:accent(activity.domain)}]}>{activity.label}</Text><Text style={[typography.caption,{color:C.muted}]}>{activity.detail}</Text>{cue==='activity'?<TutorialCueV2 label={textA(language,'Current activity')}/>:null}</View><Text style={[typography.title,{color:C.text}]}>›</Text></Pressable>:null}
  <View style={s.body}>{routeKey?<ScreenTransition key={routeKey} kind="primary" reduceMotion={reduceMotion||systemReduced||context==='dungeonLive'||context==='dungeonOffline'}>{children}</ScreenTransition>:children}</View>
  {policy.chat!=='none'&&chat?.dock?chat.dock:null}
  {policy.chat!=='none'&&chat&&!chat.dock?<Pressable accessibilityRole="button" accessibilityLabel={chat.label+'. '+chat.detail} onPress={chat.onPress} style={({pressed})=>[s.chat,{backgroundColor:C.panel,borderColor:C.line},pressed&&s.pressed]}><ThemedIcon name="chat" size={22} tint={accent('social')}/><View style={[s.flex,!large&&s.chatInline]}><Text numberOfLines={1} style={[typography.caption,{color:accent('social'),fontWeight:'700',maxWidth:'44%'}]}>{chat.label}</Text><Text numberOfLines={large?2:1} style={[typography.caption,{color:C.text,flexShrink:1}]}>{chat.detail}</Text></View><Text style={[typography.title,{color:C.text}]}>›</Text></Pressable>:null}
  {policy.navigation?<View accessibilityRole="tablist" onLayout={navMeasure.onLayout} style={[s.nav,{backgroundColor:C.navBg,borderColor:C.line}]}>
   {home?<Pressable accessibilityRole="tab" accessibilityLabel={home.label} accessibilityState={{selected:active==='Home'}} onPress={home.onPress} style={({pressed})=>[s.navItem,{width:navLayout.cellWidth},pressed&&s.pressed]}>
    {active==='Home'?<View accessible={false} pointerEvents="none" style={[s.marker,{backgroundColor:accent('quests')}]}/>:null}<View accessible={false} style={s.iconShell}><ThemedNavigationIcon destination="Home" muted={active!=='Home'} size={26} tint={accent('quests')}/></View><Text style={[typography.caption,{textAlign:'center',color:active==='Home'?accent('quests'):C.muted,fontWeight:'600'}]}>{home.label}</Text></Pressable>:null}
   {PRIMARY_DESTINATIONS_V2.map(id=>{const selected=id===active,label=labelFor(id),badge=badges?.[id],badgeLabel=badge==='dot'?navigationText(language,'new activity'):typeof badge==='number'&&badge>0?navigationText(language,'{count} notifications',{count:badge}):'';return <Pressable key={id} accessibilityRole="tab" accessibilityLabel={badgeLabel?`${label}, ${badgeLabel}`:label} accessibilityState={{selected}} onPress={()=>onNavigate(id)} style={({pressed})=>[s.navItem,{width:navLayout.cellWidth},pressed&&s.pressed]}>
    {selected?<View accessible={false} pointerEvents="none" style={[s.marker,{backgroundColor:accent(domains[id])}]}/>:null}<View accessible={false} style={s.iconShell}><ThemedNavigationIcon destination={id} muted={!selected} size={26} tint={accent(domains[id])}/>{badge!==undefined&&badge!==0?<View accessible={false} pointerEvents="none" style={[s.badge,{borderColor:C.navBg,backgroundColor:C.notification},badge==='dot'&&s.dotBadge]}><Text style={[s.badgeText,{color:C.notificationText}]}>{badge==='dot'?'':typeof badge==='number'?(badge>99?'99+':badge):''}</Text></View>:null}</View><Text style={[typography.caption,{textAlign:'center',color:selected?accent(domains[id]):C.muted,fontWeight:'600'}]}>{label}</Text></Pressable>;})}
  </View>:null}
 </View>;
}
const s=StyleSheet.create({
 root:{flex:1,minHeight:0},header:{paddingHorizontal:spacing.md,borderBottomWidth:1},meta:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},
 health:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderWidth:1,borderRadius:6,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,marginBottom:spacing.xs},hpTrack:{height:4,borderRadius:3,overflow:'hidden'},hpFill:{height:'100%'},metaAction:{width:touchTargetMin,height:touchTargetMin,alignItems:'center',justifyContent:'center'},environment:{minHeight:touchTargetMin,justifyContent:'center',flexShrink:1},shortcuts:{flexDirection:'row',flexWrap:'wrap',paddingBottom:spacing.xs,gap:spacing.xs},
 shortcut:{flexGrow:0,flexShrink:0,minWidth:0,minHeight:touchTargetMin,alignItems:'center',justifyContent:'center',paddingVertical:spacing.xs,gap:2},shortcutLarge:{paddingVertical:spacing.sm},
 activity:{minHeight:touchTargetMin,borderBottomWidth:1,borderLeftWidth:3,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm},
 body:{flex:1,minHeight:0},flex:{flex:1,minWidth:0},chatInline:{flexDirection:'row',alignItems:'center',gap:6},chat:{minHeight:touchTargetMin,paddingHorizontal:spacing.md,paddingVertical:spacing.xs,borderTopWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm},
 nav:{flexDirection:'row',flexWrap:'wrap',borderTopWidth:1},navItem:{position:'relative',flexGrow:0,flexShrink:0,minWidth:0,minHeight:52,alignItems:'center',justifyContent:'center',paddingHorizontal:2,paddingVertical:spacing.sm,gap:2},
 iconShell:{position:'relative',width:34,height:28,alignItems:'center',justifyContent:'center'},badge:{position:'absolute',right:-5,top:-3,minWidth:18,height:18,paddingHorizontal:3,borderRadius:9,borderWidth:2,alignItems:'center',justifyContent:'center'},dotBadge:{minWidth:10,width:10,height:10,borderRadius:5,paddingHorizontal:0,right:-2,top:0},badgeText:{fontSize:9,lineHeight:11,fontWeight:'900'},
 marker:{position:'absolute',top:0,left:8,right:8,height:3,borderBottomLeftRadius:2,borderBottomRightRadius:2},pressed:{opacity:.72}
});
