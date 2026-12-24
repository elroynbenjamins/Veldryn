import {accountText} from '../i18n/account';
import {guideHubText} from '../i18n/game-guide-hub';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo,useRef} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,type ScrollViewInstance} from 'react-native';
import {GAME_GUIDE_CATEGORIES,GAME_GUIDE_STEPS,gameGuideStepAction,type GameGuideAction,type GameGuideDestination,type GameGuideDefinition} from '../core/onboarding';
import {upgradeGuideText} from '../i18n/upgrade-guide';
import {dungeonGuideText} from '../i18n/dungeon-home-guide';
import {guildGuideFollowupText,guildGuideSectionTitle} from '../i18n/guild-guide-library';
import {companionTutorialText} from '../i18n/companion-tutorial';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const guideIcons={Home:'home',World:'world',Skills:'skills',Inventory:'inventory',Character:'character',Guild:'guild',Coop:'dungeon',Companions:'companions',Social:'chat',Party:'party',Recruitment:'friends',More:'account',Events:'events',Settings:'settings'} as const;
const categories={basics:'Basics',progress:'Progress',social:'Social',adventures:'Adventures'} as const;
export function GuideTopicModal({language:languageOverride,definition,visible,onClose,onOpen,onPrevious,onNext,position,canNavigate=true}:{
 language?:Language;
 definition?:GameGuideDefinition;
 visible:boolean;
 onClose:()=>void;
 onOpen?:(destination:GameGuideDestination,action?:GameGuideAction)=>void;
 onPrevious?:()=>void;
 onNext?:()=>void;
 position?:{index:number;total:number};
 canNavigate?:boolean;
}){
 const contextLanguage=useGameLanguage(),language=languageOverride??contextLanguage;
 const a=(text:string,params?:Record<string,string|number>)=>{const local=accountText(language,text,params);if(local!==text)return local;const dungeon=dungeonGuideText(language,text);if(dungeon!==text)return dungeon;const upgrades=upgradeGuideText(language,text,params);return upgrades!==text?upgrades:guildGuideFollowupText(language,text);};
 const t=(label:Parameters<typeof guideHubText>[1])=>guideHubText(language,label);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const scrollRef=useRef<ScrollViewInstance>(null);
 useEffect(()=>{if(visible)scrollRef.current?.scrollTo({y:0,animated:false});},[definition?.id,visible]);
 if(!definition)return null;
 const steps=GAME_GUIDE_STEPS[definition.id];
 const hasStepActions=steps.some((_,index)=>!!gameGuideStepAction(definition.id,index,canNavigate));
 const category=categories[GAME_GUIDE_CATEGORIES[definition.id]];
 const target=definition.destination==='More'?'Account':definition.destination==='Coop'?'Co-op Dungeons':definition.destination;
 return <GameModalSurface visible={visible} onClose={onClose} backdropLabel={a('Close Game Guide')}>
  <GameModalHeader domain="quests" eyebrow={t(category)} title={a(definition.title)} leading={<View style={s.art}><ThemedIcon name={guideIcons[definition.destination]} size={28}/></View>} onClose={onClose}/>
  <ScrollView ref={scrollRef} style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} nestedScrollEnabled>
   <View style={s.summaryCard}>
    {position&&position.total>0?<><Text style={s.pageCount}>{position.index} / {position.total} {t('Guides').toLocaleLowerCase(language)}</Text><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:position.total,now:Math.min(position.total,Math.max(0,position.index))}} style={s.track}><View style={[s.fill,{width:`${Math.max(0,Math.min(1,position.index/position.total))*100}%`}]}/></View></>:null}
    <Text style={s.summary}>{a(definition.summary)}</Text>
   </View>
   {!canNavigate?<View style={s.lockedNotice}>
    <Text style={s.lockedTitle}>{t('Preview only — unlock this feature to use it.')}</Text>
    <Text style={s.lockedCopy}>{t('Unlock requirement')}: {a(definition.unlockHint)}</Text>
   </View>:null}
   <Text style={s.sectionLabel}>{t('How it works')}</Text>
   <View style={s.steps}>
    {steps.map((step,index)=>{
     const action=gameGuideStepAction(definition.id,index,canNavigate);
     const section=action?.companionSection;
     const companionLabel=section?companionTutorialText(language,section==='Collection'?'Open Roster':'Open '+section):undefined;
     const guildLabel=action?.guildSection?guildGuideSectionTitle(language,action.guildSection,({Home:'Guild Home','Activities/Quests':'Guild Quests','Progress/Projects':'Guild Projects',Hall:'Guild Hall',PvE:'Raid Gate'} as const)[action.guildSection]):undefined;
     const actionLabel=action?(companionLabel??t('Open screen')+': '+(guildLabel??a(action.inventorySection==='gem_pouch'?'Gem Pouch':action.skillId?({faith:'Faith',forge:'Forge',smithing:'Smithing',enchanting:'Enchanting',exploration:'Exploration'} as const)[action.skillId]:action.destination==='Coop'?'Co-op Dungeons':action.destination))):undefined;
     return <View key={index} style={s.step}>
      <View style={s.stepMarker}><Text style={s.number}>{index+1}</Text></View>
      <View style={s.stepCopy}><Text style={s.detail}>{a(step)}</Text>
       {action&&actionLabel&&onOpen?<Pressable testID={'guide-step-action-'+definition.id+'-'+index} accessibilityRole="button" onPress={()=>onOpen(action.destination,action)} style={({pressed})=>[s.stepAction,pressed&&s.pressed]}><ThemedIcon name={guideIcons[action.destination]} size={18}/><Text style={s.stepActionLabel}>{actionLabel}</Text><Text accessible={false} style={s.stepActionLabel}>›</Text></Pressable>:null}
      </View>
     </View>;
    })}
   </View>
  </ScrollView>
  <View style={s.footer}>
   {canNavigate&&onOpen&&!hasStepActions?<GameButton title={t('Open screen')+': '+a(target)} onPress={()=>onOpen(definition.destination)}/>:null}
   {onPrevious||onNext?<View style={s.navigation}>
    {onPrevious?<GameButton compact tone="secondary" title={'‹ '+t('Previous')} onPress={onPrevious} style={s.navigationButton}/>:null}
    {onNext?<GameButton compact tone="secondary" title={t('Next guide')+' ›'} onPress={onNext} style={s.navigationButton}/>:null}
   </View>:null}
  </View>
 </GameModalSurface>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 art:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.selectionLine,backgroundColor:C.selection},track:{height:4,borderRadius:2,backgroundColor:C.panel2,overflow:'hidden'},fill:{height:'100%',backgroundColor:C.accent},scroll:{flexShrink:1,minHeight:0},
 content:{gap:9,paddingTop:4,paddingBottom:spacing.md},
 pageCount:{...typography.caption,fontSize:11,lineHeight:16,fontWeight:'700',color:C.muted,textAlign:'right'},
 summaryCard:{backgroundColor:C.selection,borderWidth:1,borderColor:C.selectionLine,borderRadius:radii.sm,padding:8,gap:4},
 summary:{...typography.bodyStrong,color:C.text,lineHeight:22},
 sectionLabel:{fontSize:13,fontWeight:'800',color:C.accent},
 steps:{gap:5},
 step:{flexDirection:'row',gap:8,alignItems:'flex-start',minHeight:44,padding:6,borderRadius:radii.sm,backgroundColor:C.panel,borderWidth:1,borderColor:C.line},
 stepMarker:{width:26,height:26,borderRadius:radii.sm,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 number:{fontSize:13,fontWeight:'900',color:C.accent},
 stepCopy:{flex:1,minWidth:0,gap:4},detail:{...typography.body,color:C.text,lineHeight:19},stepAction:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,borderTopWidth:1,borderColor:C.line},stepActionLabel:{...typography.caption,color:C.accent,fontWeight:'800',flexShrink:1},pressed:{opacity:.72},
 lockedNotice:{borderColor:C.warning,borderWidth:1,borderRadius:10,padding:10,gap:5,backgroundColor:C.warningSurface},
 lockedTitle:{fontSize:12,fontWeight:'800',color:C.warning},
 lockedCopy:{fontSize:12,lineHeight:19,color:C.text},
 footer:{gap:6,borderTopColor:C.line,borderTopWidth:1,paddingVertical:8},
 navigation:{flexDirection:'row',flexWrap:'wrap',gap:6,justifyContent:'space-between'},
 navigationButton:{flexGrow:1,flexBasis:120,minHeight:44}
});}
