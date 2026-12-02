import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useState,type ReactNode} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GuideTopicAccordion} from './GuideTopicAccordion';
import {createSectionGuideStore} from '../core/section-guidance';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {accountText} from '../i18n/account';
import {guildGuideSectionTitle} from '../i18n/guild-guide-library';
import {spacing,typography} from '../theme/theme';

const store=createSectionGuideStore(AsyncStorage);
type GuideText={title:string;body:string;detail?:string;topics?:readonly {id:string;title:string;body:string}[]};
type Props={scope:string;area:string;section:string;guide:GuideText;context?:string;topicContext?:(id:string)=>string|undefined;topicAction?:(id:string)=>{label:string;onPress:()=>void}|undefined;translate?:(value:string)=>string;showReplay?:boolean;placement?:'card'|'header';header?:ReactNode;stepThrough?:boolean};
/** One unobtrusive tip on first entry to each tab. Tabs and actions remain usable. */
export function SectionGuide({scope,area,section,guide,context,topicContext,topicAction,translate,showReplay=true,placement='card',header,stepThrough=false}:Props){
 const C=useGameTheme(),language=useGameLanguage(),insets=useSafeAreaInsets();
 const t=(value:string)=>{const mapped=translate?.(value)??value;return mapped===value?accountText(language,value):mapped;};
 const identity=area+':'+scope;
 const [saved,setSaved]=useState<{identity:string;seen:string[]}|null>(null);
 const [open,setOpen]=useState<{identity:string;section:string}|null>(null);
 const [more,setMore]=useState(false);
 const [topicIndex,setTopicIndex]=useState(0);
 useEffect(()=>{
  let active=true;
  setSaved(null);
  setOpen(null);
  void store.load(scope,area).then(seen=>{if(active)setSaved({identity,seen})});
  return()=>{active=false;};
 },[scope,area,identity]);
 useEffect(()=>{setOpen(null);setMore(false);setTopicIndex(0)},[identity,section]);
 if(!scope||!section||saved?.identity!==identity)return header??null;
 const seen=saved.seen.includes(section);
 const topics=guide.topics??[];
 const selectedTopic=topics[Math.min(topicIndex,Math.max(0,topics.length-1))];
 const activeTopicContext=selectedTopic?topicContext?.(selectedTopic.id):undefined;
 const activeTopicAction=selectedTopic?topicAction?.(selectedTopic.id):undefined;
 const displayTitle=area==='guild'?guildGuideSectionTitle(language,section,t(guide.title)):t(guide.title);
 const dungeonHeader=area==='dungeon';
 const companionHeader=area==='companions';
 const expanded=!seen||open?.identity===identity&&open?.section===section;
 const close=()=>{
  setOpen(null);setMore(false);setTopicIndex(0);
  if(!seen){
   setSaved(prev=>prev?.identity===identity?{...prev,seen:[...new Set([...prev.seen,section])]}:prev);
   void store.complete(scope,area,section);
  }
 };
 if(placement==='header'||header!==undefined){
  const visible=open?.identity===identity&&open?.section===section;
  const trigger=<Pressable
    accessibilityRole="button"
    accessibilityLabel={dungeonHeader?t('Open dungeon guide'):t('Show guide for this tab')}
    accessibilityHint={dungeonHeader?t('Dungeon handbook'):t(companionHeader?'Show guide for this tab':'Open help for the current Guild section')}
    accessibilityState={{expanded:visible}}
    hitSlop={4}
    onPress={()=>{setOpen({identity,section});setMore(false);setTopicIndex(0)}}
    style={({pressed})=>[styles.headerTrigger,{borderColor:seen?C.line:C.selectionLine,backgroundColor:C.panel},pressed&&styles.pressed]}>
    <Text style={[styles.headerQuestion,{color:C.muted}]}>?</Text>
    {!seen?<View accessible={false} style={[styles.newDot,{backgroundColor:C.accent}]}/>:null}
   </Pressable>;
  return <>
   {header!==undefined?<View style={styles.headerRow}><View style={styles.headerMain}>{header}</View>{trigger}</View>:trigger}
   <Modal transparent visible={visible} statusBarTranslucent animationType="none" onRequestClose={close}>
    <View style={[styles.shade,{paddingTop:insets.top+12,paddingBottom:insets.bottom+12}]}>
     <Pressable accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onPress={close}/>
     <View accessibilityViewIsModal onAccessibilityEscape={close} style={[styles.dialog,{backgroundColor:C.panel,borderColor:C.selectionLine}]}>
      <View style={styles.dialogHeading}>
       {area==='guild'||companionHeader||dungeonHeader?<View style={[styles.guideIcon,{backgroundColor:C.selection,borderColor:C.selectionLine}]}><ThemedIcon name={dungeonHeader?'dungeon':companionHeader?'companions':'guild'} size={22}/></View>:null}
       <View style={styles.copy}>
        <Text style={[styles.dialogEyebrow,{color:C.accent}]}>{t(dungeonHeader?'Dungeon guide':'SECTION GUIDE')}</Text>
        <Text accessibilityRole="header" style={[styles.dialogTitle,{color:C.text}]}>{displayTitle}</Text>
       </View>
       <Pressable accessibilityRole="button" accessibilityLabel={t('Close guide')} onPress={close} style={[styles.closeButton,{borderColor:C.line}]}>
        <Text style={[styles.closeText,{color:C.muted}]}>×</Text>
       </Pressable>
      </View>
      <ScrollView key={stepThrough?`step-${topicIndex}`:section} style={styles.dialogScroll} contentContainerStyle={styles.dialogScrollContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} nestedScrollEnabled>
       {(!stepThrough||topicIndex===0)&&<Text style={[styles.dialogBody,{color:C.muted}]}>{t(guide.body)}</Text>}
       {context?<View style={[styles.contextCard,{backgroundColor:C.selection,borderColor:C.selectionLine}]}><Text style={[styles.dialogDetail,{color:C.text}]}>{context}</Text></View>:null}
       {topics.length>0?(stepThrough?selectedTopic?<View style={styles.topicContent}>
        <Text accessibilityRole="header" style={[styles.topicHeading,{color:C.text}]}>{t(selectedTopic.title)}</Text>
        <Text style={[styles.topicBody,{color:C.text}]}>{t(selectedTopic.body)}</Text>
        {activeTopicContext?<View style={[styles.contextCard,{backgroundColor:C.selection,borderColor:C.selectionLine}]}><Text style={[styles.dialogDetail,{color:C.text}]}>{activeTopicContext}</Text></View>:null}
        {activeTopicAction?<Pressable accessibilityRole="button" testID={'section-guide-action-'+selectedTopic.id} onPress={()=>{close();activeTopicAction.onPress();}} style={({pressed})=>[styles.topicAction,{borderColor:C.selectionLine,backgroundColor:C.panel2},pressed&&styles.pressed]}><Text style={[styles.stepButtonText,{color:C.accent}]}>{activeTopicAction.label} ›</Text></Pressable>:null}
       </View>:null:<GuideTopicAccordion topics={topics} expandedIndex={topicIndex} onChange={setTopicIndex} translate={t}/>):null}
       {guide.detail?<Pressable accessibilityRole="button" accessibilityState={{expanded:more}} onPress={()=>setMore(value=>!value)} style={styles.detailButton}>
        <Text style={[styles.detailToggle,{color:C.accent}]}>{t(more?'Less detail':'More detail')} {more?'−':'+'}</Text>
       </Pressable>:null}
       {more&&guide.detail?<Text style={[styles.dialogDetail,{color:C.info}]}>{t(guide.detail)}</Text>:null}
      </ScrollView>
      {stepThrough&&topics.length>1?<View style={styles.walkthrough}>
        <View style={styles.stepHead}><Text style={[styles.stepCount,{color:C.muted}]}>{t('Step {current} of {total}').replace('{current}',String(topicIndex+1)).replace('{total}',String(topics.length))}</Text><View accessibilityRole="progressbar" accessibilityLabel={displayTitle} accessibilityValue={{min:1,max:topics.length,now:topicIndex+1}} style={[styles.stepTrack,{backgroundColor:C.panel2}]}><View style={{height:'100%',width:`${(topicIndex+1)/topics.length*100}%`,backgroundColor:C.accent,borderRadius:3}}/></View></View>
        <View style={styles.stepActions}>
         <Pressable accessibilityRole="button" accessibilityLabel={t('Previous topic')} disabled={topicIndex===0} accessibilityState={{disabled:topicIndex===0}} onPress={()=>setTopicIndex(index=>Math.max(0,index-1))} style={[styles.stepButton,{borderColor:C.line,backgroundColor:C.panel2},topicIndex===0&&styles.stepDisabled]}><Text style={[styles.stepButtonText,{color:C.text}]}>{t('Previous topic')}</Text></Pressable>
         <Pressable accessibilityRole="button" accessibilityLabel={t(topicIndex===topics.length-1?'Finish guide':'Next topic')} onPress={()=>topicIndex===topics.length-1?close():setTopicIndex(index=>Math.min(topics.length-1,index+1))} style={[styles.stepButton,styles.stepNext,{borderColor:C.selectionLine,backgroundColor:C.selection}]}><Text style={[styles.stepButtonText,{color:C.text}]}>{t(topicIndex===topics.length-1?'Finish guide':'Next topic')}</Text></Pressable>
        </View>
       </View>:null}
      {!(stepThrough&&topics.length>1)&&<Pressable accessibilityRole="button" accessibilityLabel={t('Got it')} onPress={close} style={({pressed})=>[styles.confirmButton,{backgroundColor:C.selection,borderColor:C.selectionLine},pressed&&styles.pressed]}>
       <Text style={[styles.confirmText,{color:C.text}]} >{t('Got it')} ✓</Text>
      </Pressable>}
     </View>
    </View>
   </Modal>
  </>;
 }
 if(!expanded&&!showReplay)return null;
 if(!expanded)return <View style={styles.reopenRow}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Show guide for this tab')} onPress={()=>{setOpen({identity,section});setMore(false);setTopicIndex(0)}} style={[styles.reopen,{borderColor:C.line,backgroundColor:C.panel}]}>
   <Text style={[styles.question,{color:C.muted}]}>?</Text>
  </Pressable>
 </View>;
 return <View style={[styles.card,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
  <View style={styles.top}>
   <View style={styles.copy}><Text accessibilityRole="header" style={[styles.title,{color:C.text}]}>{displayTitle}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel={t('Got it')} onPress={close} style={[styles.done,{backgroundColor:C.selection}]}>
    <Text style={[styles.action,{color:C.accent}]}>{t('Got it')} ✓</Text>
   </Pressable>
  </View>
  <Text style={[styles.body,{color:C.muted}]}>{t(guide.body)}</Text>
  {topics.length>0?<GuideTopicAccordion topics={topics} expandedIndex={topicIndex} onChange={setTopicIndex} translate={t}/>:null}
  {guide.detail?<Pressable accessibilityRole="button" accessibilityState={{expanded:more}} onPress={()=>setMore(v=>!v)} style={styles.more}>
   <Text style={[styles.extraLink,{color:C.accent}]}>{t(more?'Less detail':'More detail')} {more?'−':'+'}</Text>
  </Pressable>:null}
  {more&&guide.detail?<Text style={[styles.detail,{color:C.info}]}>{t(guide.detail)}</Text>:null}
 </View>;
}
const styles=StyleSheet.create({
 card:{gap:6,padding:spacing.sm,borderWidth:1,borderRadius:10},
 top:{flexDirection:'row',alignItems:'center',gap:8},
 copy:{flex:1,minWidth:0},
 title:{...typography.bodyStrong,fontWeight:'800'},
 body:{...typography.caption,lineHeight:18},
 done:{minHeight:44,paddingHorizontal:10,borderRadius:8,alignItems:'center',justifyContent:'center'},
 action:{fontSize:12,fontWeight:'800'},
 more:{alignSelf:'flex-start',minHeight:44,justifyContent:'center',paddingRight:12},
 extraLink:{fontSize:11,fontWeight:'800'},
 detail:{...typography.caption,lineHeight:18},
 reopenRow:{flexDirection:'row',justifyContent:'flex-end'},
 reopen:{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderRadius:8},
 question:{fontSize:17,fontWeight:'800'},
 headerRow:{flexDirection:'row',alignItems:'center',gap:8},headerMain:{flex:1,minWidth:0},
 headerTrigger:{width:44,height:44,flexShrink:0,justifyContent:'center',alignItems:'center',borderWidth:1,borderRadius:11},
 headerQuestion:{fontSize:18,fontWeight:'800'},
 newDot:{position:'absolute',top:5,right:5,width:6,height:6,borderRadius:3},
 pressed:{opacity:.78},
 shade:{flex:1,justifyContent:'center',paddingHorizontal:14,paddingVertical:24,backgroundColor:'rgba(0,0,0,0.48)'},
 dialog:{width:'100%',maxWidth:430,maxHeight:'91%',minHeight:0,alignSelf:'center',borderWidth:1,borderRadius:10,padding:12,gap:8},
 dialogScroll:{flexShrink:1,minHeight:0},
 dialogScrollContent:{gap:10,paddingBottom:6},
 dialogHeading:{flexDirection:'row',alignItems:'flex-start',gap:9},
 guideIcon:{width:40,height:40,flexShrink:0,borderWidth:1,borderRadius:10,alignItems:'center',justifyContent:'center'},
 walkthrough:{gap:8,paddingTop:5,borderTopWidth:StyleSheet.hairlineWidth,borderColor:'rgba(140,150,155,.3)'},
 stepHead:{flexDirection:'row',alignItems:'center',gap:10},
 stepCount:{fontSize:11,lineHeight:15,fontWeight:'700'},stepTrack:{flex:1,height:5,borderRadius:3,overflow:'hidden'},
 stepActions:{flexDirection:'row',flexWrap:'wrap',gap:8},
 stepButton:{flex:1,flexBasis:120,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:7,borderRadius:9,borderWidth:1},
 stepNext:{flex:1},stepDisabled:{opacity:.35},stepButtonText:{fontSize:12,fontWeight:'800',textAlign:'center'},
  topicAction:{minHeight:44,borderWidth:1,borderRadius:6,justifyContent:'center',paddingHorizontal:8,paddingVertical:6},topicContent:{gap:8,paddingBottom:4},
 topicHeading:{fontSize:14,fontWeight:'800',lineHeight:20},
 topicBody:{fontSize:13,lineHeight:20},
 dialogEyebrow:{fontSize:10,fontWeight:'800',letterSpacing:.6,marginBottom:2},
 dialogTitle:{fontSize:18,lineHeight:23,fontWeight:'900'},
 dialogBody:{fontSize:14,lineHeight:21},
 closeButton:{width:44,height:44,flexShrink:0,justifyContent:'center',alignItems:'center',borderRadius:9,borderWidth:1},
 closeText:{fontSize:24,lineHeight:27,fontWeight:'500'},
 detailButton:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingRight:15},
 detailToggle:{fontSize:13,fontWeight:'800'},
 contextCard:{borderLeftWidth:2,borderRadius:6,padding:8},dialogDetail:{fontSize:13,lineHeight:19},
 confirmButton:{marginTop:2,minHeight:46,paddingHorizontal:12,paddingVertical:10,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1},
 confirmText:{fontSize:14,fontWeight:'900',textAlign:'center'},
});
