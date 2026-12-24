import {contentText} from '../i18n/content-text';
import {useMemo,useRef,useState} from 'react';
import type {ComponentRef} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState,GatheringSkillId} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {WorkingTowardDestination} from '../core/working-toward';
import {gatheringToolsFor} from '../content/gathering-tools';
import type {GatheringToolDef} from '../content/gathering-tools';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {equippedGatheringTools,equippedGatheringToolRoll,reservedGatheringTool,gatheringToolEffects} from '../core/gathering-tools';
import {gatheringToolContribution,gatheringToolTotalBreakdown,gatheringToolPercent} from '../core/gathering-tool-presentation';
import {gatheringToolBonusLabel,validateGatheringToolRoll} from '../core/gathering-tool-rolls';
import type {CraftedGatheringTool} from '../core/gathering-tool-rolls';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {useGameplayText} from '../i18n/gameplay';
import {localizedItemName} from '../i18n/starter-item-names';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {GameButton} from './GameButton';
import {ToolRecipeInlinePanel} from './ToolRecipeInlinePanel';
import {textB} from '../i18n/screen-copy-b';
import type {Language} from '../i18n/languages';

type Tab='saved'|'bonuses'|'recipe';
type Tier=GatheringToolDef['tier'];
interface Props{
 state:GameState;skillId:GatheringSkillId;
 onCommand:(command:GameCommand)=>Promise<void>;
 onInventory:()=>void;
 onWithdrawTool?:(id:string)=>void|Promise<void>;
 onViewToolRecipes:()=>void;
 onNavigateCraftingSource?:(destination:WorkingTowardDestination)=>void;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:8},
 eyebrow:{fontSize:11,fontWeight:'900',letterSpacing:.7,color:C.muted},
 sub:{fontSize:11,lineHeight:16,color:C.muted},
 info:{fontSize:12,color:C.info,fontWeight:'700'},
 warn:{fontSize:12,color:C.warning,fontWeight:'700'},
 tiers:{flexGrow:1,flexDirection:'row',gap:5,paddingBottom:3},
 tier:{flexGrow:1,minWidth:65,minHeight:64,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2,paddingVertical:5,paddingHorizontal:5,alignItems:'center',justifyContent:'center',gap:2},
 tierWide:{minWidth:76},
 tierLargeText:{minWidth:88},
 tierIconRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3},
 tierActiveMark:{fontSize:12,color:C.good,fontWeight:'900'},
 tierFocus:{borderColor:C.info},
 metrics:{flexDirection:'row',gap:6},
 metric:{flex:1,minWidth:0,alignItems:'center',gap:1,paddingVertical:7,paddingHorizontal:4,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:8},
 metricLabel:{fontSize:10,fontWeight:'900',letterSpacing:.5,color:C.muted},
 metricValue:{fontSize:16,fontWeight:'900'},
 tierSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 tierLabel:{fontSize:11,color:C.text,fontWeight:'900'},
 tierCount:{fontSize:10,color:C.muted,fontWeight:'700',textAlign:'center'},
 tierActive:{color:C.good},
 details:{borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2,padding:10,gap:10},
 detailsHead:{flexDirection:'row',alignItems:'center',gap:10},
 detailsName:{fontSize:15,fontWeight:'800',color:C.text,flexShrink:1},
 headCopy:{flex:1,minWidth:0,gap:2},
 pill:{fontSize:10,fontWeight:'900',color:C.muted,borderWidth:1,borderColor:C.lineStrong,borderRadius:6,paddingHorizontal:7,paddingVertical:4,overflow:'hidden',alignSelf:'flex-start'},
 pillGood:{color:C.good,borderColor:C.good},
 pillWarn:{color:C.warning,borderColor:C.warning},
 tabs:{flexDirection:'row',gap:3,borderRadius:8,padding:3,backgroundColor:C.panel},
 tab:{flex:1,minWidth:0,minHeight:40,justifyContent:'center',alignItems:'center',borderRadius:6},
 tabActive:{backgroundColor:C.selection},
 tabText:{color:C.muted,fontSize:12,fontWeight:'800',textAlign:'center',paddingHorizontal:3},
 tabTextActive:{color:C.text},
 slotList:{gap:0},
 slotRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:52,paddingVertical:7,borderBottomWidth:1,borderBottomColor:C.line},
 slotCopy:{flex:1,minWidth:0,gap:2},
 slotLabel:{fontSize:10,fontWeight:'900',letterSpacing:.6,color:C.muted},
 slotValue:{fontSize:12,color:C.text,fontWeight:'700'},
 slotValueGood:{fontSize:12,color:C.good,fontWeight:'800'},
 slotValueEmpty:{fontSize:12,color:C.muted},
 slotActions:{flexDirection:'row',gap:6},
 slotAction:{minWidth:84},
 emptyBlock:{gap:8,paddingTop:10},
 row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10,paddingVertical:9,borderBottomWidth:1,borderBottomColor:C.line},
 rowLast:{borderBottomWidth:0},
 rowLabel:{fontSize:12,color:C.muted,flexShrink:1},
 rowValue:{fontSize:12,color:C.text,fontWeight:'800',textAlign:'right',flexShrink:1},
 showTotals:{minHeight:44,padding:10,justifyContent:'center',alignItems:'center'},
 showTotalsText:{fontSize:11,color:C.info,fontWeight:'800'},
 totals:{gap:8,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel2},
 note:{fontSize:11,lineHeight:17,color:C.muted},
 emptyHint:{fontSize:12,color:C.muted,textAlign:'center'},
});}
function copyLabel(language:Language,copy?:CraftedGatheringTool){
 return copy?contentText(language,copy.rarity)+' · Q'+copy.quality+' · '+gatheringToolBonusLabel(copy,source=>contentText(language,source)):textB(language,'Legacy · Q50 · Base bonus only');
}
/** Inventory copies are explicit receipts. No simulated bonuses are attached to
 * untracked legacy stacks. A generic stack may be consumed one at a time. */
function inventoryCopies(state:GameState,itemId:string){
 return state.inventory.stacks.filter(stack=>stack.itemId===itemId&&stack.quantity>0)
  .flatMap(stack=>{
   const copy=stack.instanceId?validateGatheringToolRoll(state.account.craftedGatheringToolInstances?.find(row=>row.id===stack.instanceId),itemId):undefined;
   return stack.instanceId&&!copy?[]:[{stack,copy}];
  });
}
export function GatheringToolLoadoutPanel(props:Props){
 return <GatheringToolInspector key={props.skillId} {...props}/>;
}
function GatheringToolInspector({state,skillId,onCommand,onInventory,onWithdrawTool,onViewToolRecipes,onNavigateCraftingSource}:Props){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions(),small=width<360||fontScale>=1.3;
 const tools=gatheringToolsFor(skillId);
 const equipped=equippedGatheringTools(state,skillId);
 // Active copies stack across tiers; the selector only changes what is inspected.
 const defaultTool=[...tools].reverse().find(tool=>equipped.some(entry=>entry.tier===tool.tier))??tools[0];
 const [inspected,setInspected]=useState<Tier|null>(()=>defaultTool?.tier??null);
 const [focusedTier,setFocusedTier]=useState<Tier|null>(null);
 const selector=useRef<ComponentRef<typeof ScrollView>>(null);
 const initialScrollDone=useRef(false);
 const contentMeasured=useRef(false);
 const initialTierOffset=useRef<number|null>(null);
 const [tab,setTab]=useState<Tab>('saved');
 const [totalsOpen,setTotalsOpen]=useState(false);
 if(!tools.length)return null;
 const effects=gatheringToolEffects(state,skillId),totals=gatheringToolTotalBreakdown(effects);
 const dispatch=(type:string,args:Record<string,unknown>)=>onCommand({type,args});
 const selected=tools.find(tool=>tool.tier===inspected)??defaultTool;
 const selectTier=(tier:Tier)=>setInspected(tier);
 const revealInitialTier=()=>{
  if(initialScrollDone.current||!contentMeasured.current||initialTierOffset.current===null)return;
  initialScrollDone.current=true;
  selector.current?.scrollTo({x:initialTierOffset.current,animated:false});
 };
 const active=selected?equipped.find(row=>row.tier===selected.tier):undefined;
 const activeCopy=selected?equippedGatheringToolRoll(state,skillId,selected.tier):undefined;
 const saved=selected?reservedGatheringTool(state,skillId,selected.tier):undefined;
 const held=selected?inventoryCopies(state,selected.id):[];
 const inBank=selected?state.bank.stacks.some(row=>row.itemId===selected.id&&row.quantity>0):false;
 const skillLevel=state.skills.find(row=>row.skillId===skillId)?.level??0;
 const characterLevel=state.character?.level??0;
 const skillReady=selected?skillLevel>=selected.unlockLevel:false;
 const characterReady=selected?characterLevel>=selected.requiredCharacterLevel:false;
 const canEquip=skillReady&&characterReady;
 const sourceMonster=selected?.blueprint?MONSTERS.find(row=>row.id===selected.blueprint?.sourceMonsterId):undefined;
 const sourceRegionId=sourceMonster?WORLD_ZONES.find(zone=>zone.name===sourceMonster.zone)?.id:undefined;
 const sourceChance=sourceMonster?.drops.find(row=>row.itemId===selected?.blueprint?.itemId)?.chance;
 const blueprintDestination=sourceMonster&&sourceRegionId&&selected?{
  kind:'combat' as const,monsterId:sourceMonster.id,zoneName:sourceMonster.zone,regionId:sourceRegionId,
  button:gt('Hunt {name}',{name:contentText(language,sourceMonster.name)}),
  detail:gt('{name} can drop the {tool} Blueprint.',{name:contentText(language,sourceMonster.name),tool:selected.name})+' '+sourceMonster.zone+(sourceChance!==undefined?' · '+(sourceChance*100).toFixed(sourceChance<.01?2:1)+'%':'')
 }:undefined;
 const openSmithing=()=>{
  if(selected&&onNavigateCraftingSource)onNavigateCraftingSource({
   kind:'skills',skillId:'smithing',mode:'crafting',recipeId:'CRAFT_'+selected.id,
   button:gt('Craft {name}',{name:selected.name}),detail:gt('Open the Smithing recipe for {name}.',{name:selected.name})
  });
  else onViewToolRecipes();
 };
 const activeContribution=selected?gatheringToolContribution(selected,activeCopy):undefined;
 const lockedSelected=!!selected&&!canEquip;
 const requirementText=selected?gl(skillId)+' '+selected.unlockLevel+' · '+gt('Character level')+' '+selected.requiredCharacterLevel:'';
 const metricTiles:[string,string,string][]=[
  [gt('SPEED'),effects.count?'−'+gatheringToolPercent(totals.effectivePercent)+'%':'+15%',effects.count?C.good:C.warning],
  [gt('RARE FINDS'),'+'+gatheringToolPercent(totals.rarityChanceRelativePercent)+'%',C.info],
  [gl(skillId)+' XP','+'+gatheringToolPercent(totals.skillXpRelativePercent)+'%',C.text],
 ];
 return <View style={s.root}>
  <View style={s.metrics}>
   {metricTiles.map(([label,value,color])=><View key={label} style={s.metric}>
    <Text numberOfLines={1} style={s.metricLabel}>{label}</Text>
    <Text style={[s.metricValue,{color}]}>{value}</Text>
   </View>)}
  </View>
  {!effects.count?<Text style={s.sub}>{gt('Slower without tools')}</Text>:null}
  <ScrollView ref={selector} horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
    contentContainerStyle={s.tiers} keyboardShouldPersistTaps="handled"
    onContentSizeChange={()=>{contentMeasured.current=true;revealInitialTier();}}>
   {tools.map(tool=>{
    const isActive=equipped.some(entry=>entry.tier===tool.tier);
    const hasReserve=!!reservedGatheringTool(state,skillId,tool.tier);
    const count=Number(isActive)+Number(hasReserve);
    const locked=skillLevel<tool.unlockLevel||characterLevel<tool.requiredCharacterLevel;
    const isSelected=selected.tier===tool.tier;
    return <Pressable key={tool.id} accessibilityRole="button"
      accessibilityLabel={'T'+tool.tier+' · '+localizedItemName(language,tool.id)+' · '+count+'/2 '+gt('saved copies')+' · '+(isActive?gt('ACTIVE'):gt('Not equipped'))+(locked?' · '+gl(skillId)+' '+gt('required')+' '+tool.unlockLevel+' · '+gt('Character level required')+' '+tool.requiredCharacterLevel:'')}
      accessibilityState={{selected:isSelected}}
      onFocus={()=>setFocusedTier(tool.tier)} onBlur={()=>setFocusedTier(null)}
      onLayout={({nativeEvent:{layout}})=>{
       if(isSelected&&!initialScrollDone.current&&layout.width>0){
        initialTierOffset.current=layout.x;
        revealInitialTier();
       }
      }}
      onPress={()=>selectTier(tool.tier)}
      style={({pressed})=>[s.tier,!small&&s.tierWide,fontScale>=1.3&&s.tierLargeText,isSelected&&s.tierSelected,focusedTier===tool.tier&&s.tierFocus,pressed&&{opacity:.75}]}>
      <View style={s.tierIconRow}>
       <GatheringToolArtwork itemId={tool.id} size={small?28:32} framed={false}/>
       <Text style={s.tierLabel}>T{tool.tier}</Text>
      </View>
      <View style={s.tierIconRow}>
       <Text style={[s.tierCount,isActive&&s.tierActive]}>{count}/2</Text>
       {isActive?<Text style={s.tierActiveMark}>✓</Text>:locked?<Text style={s.tierCount}>🔒</Text>:null}
      </View>
     </Pressable>;
   })}
  </ScrollView>
  {selected?<View style={s.details}>
    <View style={s.detailsHead}>
     <GatheringToolArtwork itemId={selected.id} size={small?40:48}/>
     <View style={s.headCopy}>
      <Text numberOfLines={2} style={s.detailsName}>{localizedItemName(language,selected.id)}</Text>
      <Text style={s.info}>−{Math.round((1-selected.actionTimeMultiplier)*100)}% {gt('shorter action time')}</Text>
     </View>
     <Text style={[s.pill,active?s.pillGood:lockedSelected?s.pillWarn:null]}>{active?gt('ACTIVE'):lockedSelected?'🔒 '+gt('Locked'):gt('Not equipped')}</Text>
    </View>
    {lockedSelected?<Text style={s.warn}>{gt('Requires')} {requirementText}</Text>:null}
    <View style={s.tabs}>
     {([['saved',gt('Tools')],['bonuses',gt('Stats')],['recipe',gt('Craft')]] as const).map(([key,label])=>
      <Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:tab===key}} onPress={()=>setTab(key)}
        style={({pressed})=>[s.tab,tab===key&&s.tabActive,pressed&&{opacity:.72}]}>
       <Text style={[s.tabText,tab===key&&s.tabTextActive]}>{label}</Text>
      </Pressable>)}
    </View>
    {tab==='saved'?<View style={s.slotList}>
      <View style={s.slotRow}>
       <View style={s.slotCopy}>
        <Text style={s.slotLabel}>{gt('ACTIVE')}</Text>
        <Text numberOfLines={2} style={active?s.slotValueGood:s.slotValueEmpty}>{active?copyLabel(language,activeCopy):gt('Empty')}</Text>
       </View>
       {active?<View style={s.slotAction}><GameButton compact title={gt('Unequip')} tone="secondary" onPress={()=>dispatch('unequip_tool',{id:active.id})}/></View>:null}
      </View>
      <View style={s.slotRow}>
       <View style={s.slotCopy}>
        <Text style={s.slotLabel}>{gt('RESERVE')}</Text>
        <Text numberOfLines={2} style={saved?s.slotValue:s.slotValueEmpty}>{saved?copyLabel(language,saved.copy):gt('Empty')}</Text>
       </View>
       {saved?<View style={s.slotActions}>
        <View style={s.slotAction}><GameButton compact title={gt('Activate')} tone="primary" disabled={!canEquip} onPress={()=>dispatch('tool_vault_activate',{skillId,tier:selected.tier})}/></View>
        <View style={s.slotAction}><GameButton compact title={gt('Take out')} tone="secondary" onPress={()=>dispatch('tool_vault_withdraw',{skillId,tier:selected.tier})}/></View>
       </View>:null}
      </View>
      {(!active||!saved)&&held.map(({stack,copy},index)=><View key={stack.instanceId??'legacy-'+index} style={s.slotRow}>
       <View style={s.slotCopy}>
        <Text style={s.slotLabel}>{gt('Inventory')}{stack.quantity>1?' ×'+stack.quantity:''}</Text>
        <Text numberOfLines={2} style={s.slotValue}>{copyLabel(language,copy)}</Text>
       </View>
       <View style={s.slotAction}><GameButton compact title={!active?gt('Equip'):gt('Save')} tone={!active?'primary':'secondary'} disabled={!active&&!canEquip} onPress={()=>dispatch(active?'tool_vault_save':'equip_tool',{id:selected.id,...(stack.instanceId?{instanceId:stack.instanceId}:{})})}/></View>
      </View>)}
      {!active&&!saved&&!held.length?<View style={s.emptyBlock}>
       <Text style={s.emptyHint}>{gt('No copies yet')}</Text>
       {inBank?<GameButton title={gt('Withdraw from Bank')} tone="secondary" onPress={()=>onWithdrawTool?onWithdrawTool(selected.id):onInventory()}/>:null}
       <GameButton title={gt('Craft')} tone={inBank?'secondary':'primary'} onPress={()=>setTab('recipe')}/>
      </View>:null}
     </View>:null}
    {tab==='bonuses'?<View>
      <View style={s.row}><Text style={s.rowLabel}>{gt('SPEED')}</Text><Text style={s.rowValue}>{activeContribution&&active?'−'+gatheringToolPercent(activeContribution.adjustedBasePercent)+'%':'−'+Math.round((1-selected.actionTimeMultiplier)*100)+'%'}</Text></View>
      <View style={s.row}><Text style={s.rowLabel}>{gt('Rarity and Quality')}</Text><Text style={s.rowValue}>{activeCopy?contentText(language,activeCopy.rarity)+' · Q'+activeCopy.quality:active?textB(language,'Legacy · Q50'):'—'}</Text></View>
      <View style={s.row}><Text style={s.rowLabel}>{gt('Random bonus roll')}</Text><Text style={s.rowValue}>{activeCopy?gatheringToolBonusLabel(activeCopy,source=>contentText(language,source)):'—'}</Text></View>
      <View style={[s.row,s.rowLast]}><Text style={s.rowLabel}>{gt('Requires')}</Text><Text style={[s.rowValue,{color:canEquip?C.good:C.warning}]}>{requirementText}</Text></View>
     </View>:null}
    {tab==='recipe'?<ToolRecipeInlinePanel state={state} tool={selected} key={selected.id} blueprintDestination={blueprintDestination}
      onNavigate={onNavigateCraftingSource} onOpenSmithing={openSmithing}/>:null}
   </View>:null}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:totalsOpen}} onPress={()=>setTotalsOpen(v=>!v)} style={s.showTotals}>
     <Text style={s.showTotalsText}>{gt('How tool bonuses work')} {totalsOpen?'⌃':'⌄'}</Text>
    </Pressable>
    {totalsOpen?<View style={s.totals}>
      <Text style={s.eyebrow}>{gt('COMBINED EQUIPPED BONUSES')}</Text>
      <Text style={s.note}>{gt('Tier contributions')}: {gatheringToolPercent(totals.rawTierPercent)}% · {gt('Raw combined tool reduction')}: {gatheringToolPercent(totals.rawCombinedPercent)}% · {gt('Effective')}: {gatheringToolPercent(totals.effectivePercent)}%.</Text>
      <Text style={s.note}>{gt('Only active copies count. Skill XP rolls stack additively within this skill, capped at +60%. Gathering speed is capped at 100%.')} {gt('Diminishing returns begin above 30% combined tool reduction.')} {gt('Minimum gathering action time: 1 second.')}</Text>
     </View>:null}
 </View>;
}
