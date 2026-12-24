import {useGameLanguage} from '../i18n/GameLanguageProvider';
import type {Language} from '../i18n/languages';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,GatheringSkillId} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {WorkingTowardDestination} from '../core/working-toward';
import {gatheringToolsFor} from '../content/gathering-tools';
import {equippedGatheringTools,equippedGatheringToolRoll,reservedGatheringTool,gatheringToolEffects} from '../core/gathering-tools';
import {gatheringToolTotalBreakdown,gatheringToolPercent} from '../core/gathering-tool-presentation';
import type {CraftedGatheringTool} from '../core/gathering-tool-rolls';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {useGameplayText} from '../i18n/gameplay';
import {ActivityArtwork} from './ActivityArtwork';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {GatheringToolLoadoutPanel} from './GatheringToolLoadoutPanel';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

/** Gathering skills that use crafted tools. Herbalism has none. */
export const TOOL_GATHERING_SKILLS:readonly GatheringSkillId[]=['mining','woodcutting','fishing'];
export function gatheringSkillUsesTools(skillId:string):skillId is GatheringSkillId{
 return (TOOL_GATHERING_SKILLS as readonly string[]).includes(skillId);
}

function shortCopyLabel(language:Language,copy?:CraftedGatheringTool){return copy?contentText(language,copy.rarity)+' · Q'+copy.quality:contentText(language,'Legacy · Q50');}
function toolSummary(state:GameState,skillId:GatheringSkillId){
 const effects=gatheringToolEffects(state,skillId),totals=gatheringToolTotalBreakdown(effects);
 const equipped=equippedGatheringTools(state,skillId);
 return {effects,totals,equipped,best:equipped[equipped.length-1]};
}

/** One compact row on a gathering skill screen. The full loadout lives in the
 * Gathering Tools screen so the resources themselves stay at the top. */
export function GatheringToolSwitchBar({state,skillId,onCommand,onManage}:{
 state:GameState;skillId:GatheringSkillId;onCommand:(command:GameCommand)=>Promise<void>;onManage:()=>void;
}){
 const language=useGameLanguage(),{gt}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [swappingTier,setSwappingTier]=useState<number|null>(null);
 const tools=gatheringToolsFor(skillId);
 if(!tools.length)return null;
 const {effects,totals,equipped,best}=toolSummary(state,skillId);
 const skillLevel=state.skills.find(row=>row.skillId===skillId)?.level??0,characterLevel=state.character?.level??0;
 // Only tiers holding both an active and a reserve copy can be switched in one tap.
 const switchable=tools.flatMap(tool=>{
  const active=equipped.find(row=>row.tier===tool.tier),reserve=reservedGatheringTool(state,skillId,tool.tier);
  if(!active||!reserve)return [];
  const canActivate=skillLevel>=tool.unlockLevel&&characterLevel>=tool.requiredCharacterLevel;
  return [{tool,canActivate,activeCopy:equippedGatheringToolRoll(state,skillId,tool.tier),reserveCopy:reserve.copy}];
 });
 const swap=async(tier:number)=>{
  if(swappingTier!==null)return;
  setSwappingTier(tier);
  try{await onCommand({type:'tool_vault_activate',args:{skillId,tier}});}
  finally{setSwappingTier(null);}
 };
 return <View style={s.bar}>
  <View style={s.barRow}>
   <GatheringToolArtwork itemId={(best??tools[0]).id} size={38}/>
   <View style={s.barCopy}>
    <Text style={s.eyebrow}>{gt('Tools').toLocaleUpperCase()}</Text>
    <Text numberOfLines={3} style={[s.barSummary,{color:effects.count?C.good:C.warning}]}>
     {effects.count
      ?gt('{count} active · {percent}% shorter action time',{count:effects.count,percent:gatheringToolPercent(totals.effectivePercent)})
      :gt('No tool equipped')+' · '+gt('Slower without tools')}
    </Text>
   </View>
   <GameButton compact tone="secondary" title={gt('Manage tools')} testID={'manage-tools-'+skillId} onPress={onManage}/>
  </View>
  {switchable.map(({tool,canActivate,activeCopy,reserveCopy})=><View key={tool.id} accessibilityRole="radiogroup" style={s.switchRow}>
   <Text style={s.switchTier}>T{tool.tier}</Text>
   <View accessibilityRole="radio" accessibilityState={{selected:true}} accessibilityLabel={'T'+tool.tier+' · '+gt('ACTIVE')+' · '+shortCopyLabel(language,activeCopy)} style={[s.choice,s.choiceActive]}>
    <Text style={s.choiceTag}>{gt('ACTIVE')}</Text>
    <Text numberOfLines={1} style={s.choiceText}>{shortCopyLabel(language,activeCopy)}</Text>
   </View>
   <Pressable accessibilityRole="radio" accessibilityState={{selected:false,disabled:!canActivate||swappingTier!==null,busy:swappingTier===tool.tier}}
    accessibilityLabel={'T'+tool.tier+' · '+gt('Switch to reserve')+' · '+shortCopyLabel(language,reserveCopy)}
    disabled={!canActivate||swappingTier!==null} onPress={()=>{void swap(tool.tier);}}
    style={({pressed})=>[s.choice,(!canActivate||swappingTier!==null)&&s.choiceDisabled,pressed&&s.pressed]}>
    <Text style={[s.choiceTag,{color:C.info}]}>{gt('Switch to reserve')}</Text>
    <Text numberOfLines={1} style={s.choiceText}>{shortCopyLabel(language,reserveCopy)}</Text>
   </Pressable>
  </View>)}
 </View>;
}

/** The combined Gathering Tools screen: one collapsible section per tool-using
 * gathering skill. The skill the player came from opens automatically. */
export function GatheringToolsModal({visible,state,initialSkillId,onClose,onCommand,onInventory,onWithdrawTool,onViewToolRecipes,onNavigateCraftingSource}:{
 visible:boolean;state:GameState;initialSkillId?:GatheringSkillId;onClose:()=>void;
 onCommand:(command:GameCommand)=>Promise<void>;onInventory:()=>void;
 onWithdrawTool?:(id:string)=>void|Promise<void>;onViewToolRecipes:()=>void;
 onNavigateCraftingSource?:(destination:WorkingTowardDestination)=>void;
}){
 const {gt,gl}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [openSkill,setOpenSkill]=useState<GatheringSkillId|null>(initialSkillId??null);
 useEffect(()=>{if(visible)setOpenSkill(initialSkillId??null);},[visible,initialSkillId]);
 // Every route out of this screen closes it first, so the destination is visible.
 const leave=<T extends unknown[]>(action:(...args:T)=>void)=>(...args:T)=>{onClose();action(...args);};
 return <GameModalSurface visible={visible} presentation="fullscreen" onClose={onClose} reduceMotion={state.settings.reduceMotion}>
  <GameModalHeader domain="gathering" eyebrow={gt('Gathering').toLocaleUpperCase()} title={gt('Gathering Tools')} onClose={onClose}/>
  <ScrollView style={s.modalScroll} contentContainerStyle={s.modalBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <Text style={s.modalIntro}>{gt('Equip, switch and craft the tools for every gathering skill here. Herbalism needs no tools.')}</Text>
   {visible?TOOL_GATHERING_SKILLS.map(skillId=>{
    const tools=gatheringToolsFor(skillId);
    if(!tools.length)return null;
    const {effects,totals,best}=toolSummary(state,skillId),expanded=openSkill===skillId;
    const skillLevel=state.skills.find(row=>row.skillId===skillId)?.level??1;
    return <View key={skillId} style={[s.section,expanded&&s.sectionOpen]}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded}} testID={'tools-section-'+skillId}
      accessibilityLabel={gl(skillId)+' · '+gt('Level {value}',{value:skillLevel})}
      onPress={()=>setOpenSkill(value=>value===skillId?null:skillId)}
      style={({pressed})=>[s.sectionHead,pressed&&s.pressed]}>
      <ActivityArtwork id={skillId} size={34}/>
      <View style={s.barCopy}>
       <Text style={s.sectionTitle}>{gl(skillId)} · {gt('Level {value}',{value:skillLevel})}</Text>
       <Text numberOfLines={2} style={[s.sectionSub,{color:effects.count?C.good:C.muted}]}>
        {effects.count
         ?gt('{count} active · {percent}% shorter action time',{count:effects.count,percent:gatheringToolPercent(totals.effectivePercent)})
         :gt('No tool equipped')}
       </Text>
      </View>
      {best?<GatheringToolArtwork itemId={best.id} size={30} framed={false}/>:null}
      <Text accessible={false} style={s.chevron}>{expanded?'⌃':'⌄'}</Text>
     </Pressable>
     {expanded?<View style={s.sectionBody}>
      <GatheringToolLoadoutPanel state={state} skillId={skillId} onCommand={onCommand}
       onInventory={leave(onInventory)} onWithdrawTool={onWithdrawTool} onViewToolRecipes={leave(onViewToolRecipes)}
       onNavigateCraftingSource={onNavigateCraftingSource?leave(onNavigateCraftingSource):undefined}/>
     </View>:null}
    </View>;
   }):null}
  </ScrollView>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 bar:{gap:6,paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 barRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},
 barCopy:{flex:1,minWidth:132,gap:2},
 eyebrow:{fontSize:10,lineHeight:14,fontWeight:'900',letterSpacing:.7,color:C.muted},
 barSummary:{fontSize:12,lineHeight:17,fontWeight:'800'},
 switchRow:{flexDirection:'row',alignItems:'stretch',gap:6},
 switchTier:{alignSelf:'center',minWidth:22,fontSize:11,fontWeight:'900',color:C.muted},
 choice:{flex:1,minWidth:0,minHeight:44,justifyContent:'center',gap:1,paddingHorizontal:8,paddingVertical:5,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel2},
 choiceActive:{borderColor:C.good,backgroundColor:C.goodSurface},
 choiceDisabled:{opacity:.55},
 choiceTag:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:.4,color:C.good},
 choiceText:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.text},
 pressed:{opacity:.75},
 modalScroll:{flex:1},
 modalBody:{padding:12,gap:10,paddingBottom:28,width:'100%',maxWidth:660,alignSelf:'center'},
 modalIntro:{fontSize:12,lineHeight:18,color:C.muted},
 section:{borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel,overflow:'hidden'},
 sectionOpen:{borderColor:C.lineStrong},
 sectionHead:{minHeight:60,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:10},
 sectionTitle:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 sectionSub:{fontSize:11,lineHeight:16,fontWeight:'700'},
 sectionBody:{padding:10,borderTopWidth:1,borderTopColor:C.line},
 chevron:{fontSize:16,fontWeight:'800',color:C.accent,minWidth:16,textAlign:'center'}
});}
