import {contentText} from '../i18n/content-text';
import {accountText} from '../i18n/account';
import {useMemo,useState} from 'react';
import {ResourceCodexDetailSheet} from '../screens/ResourceCodexScreen';
import {resourceCodexEntryById} from '../core/resource-codex';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {GatheringToolDef} from '../content/gathering-tools';
import type {WorkingTowardDestination} from '../core/working-toward';
import {workingTowardItemSourceEntries} from '../core/working-toward';
import {MONSTERS} from '../content/monsters';
import {equipmentCraftAvailability,equipmentCraftDurationSeconds} from '../core/equipment-crafting-queue';
import {formatGameNumber} from '../core/number-format';
import {localizedItemName} from '../i18n/starter-item-names';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {typography,type ThemeColors} from '../theme/theme';
import {ItemArtwork} from './ItemArtwork';
import {GameButton} from './GameButton';

/** Read-only recipe preview. Smithing owns crafting and authoritative gameplay validation. */
export function ToolRecipeInlinePanel({state,tool,blueprintDestination,onNavigate,onOpenSmithing}:{
  state:GameState;tool:GatheringToolDef;blueprintDestination?:WorkingTowardDestination;
  onNavigate?:(destination:WorkingTowardDestination)=>void;onOpenSmithing:()=>void;
}){
  const {gt,language}=useGameplayText();
  const [materialId,setMaterialId]=useState<string|null>(null);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const f=(amount:number)=>formatGameNumber(amount,state.settings.numberMode,language);
  const count=(id:string)=>[...state.inventory.stacks,...state.bank.stacks].reduce((total,stack)=>total+(stack.itemId===id?stack.quantity:0),0);
  const recipeId="CRAFT_"+tool.id,availability=equipmentCraftAvailability(state,recipeId),craftingSeconds=equipmentCraftDurationSeconds(state,recipeId);
  const craftingTime=craftingSeconds<60?Math.ceil(craftingSeconds)+"s":Math.ceil(craftingSeconds/60)+"m";
  const learned=!tool.blueprint||(state.account.unlockedKnowledgeIds??[]).includes(tool.blueprint.knowledgeId);
  const blueprintHeld=tool.blueprint?count(tool.blueprint.itemId)>0:false;
  const monster=tool.blueprint?MONSTERS.find(row=>row.id===tool.blueprint!.sourceMonsterId):undefined;
  const drop=monster?.drops.find(row=>row.itemId===tool.blueprint?.itemId);
  const gold=state.character?.gold??0,goldReady=gold>=tool.recipe.gold;
  const inputs=tool.recipe.inputs.map(input=>({...input,owned:count(input.itemId),source:workingTowardItemSourceEntries(state,input.itemId).find(row=>row.availability.canNavigate)}));
  const blueprintColor=learned?C.good:blueprintHeld?C.info:C.warning;
  const blueprintStatus=learned?"✓ "+gt("Recipe known"):blueprintHeld?gt("Blueprint owned · consumed once when recipe is learned"):gt("Blueprint required before first craft");
  return <View style={s.root} accessibilityLabel={localizedItemName(language,tool.id)+" "+gt("Recipe details")}>
    <View style={s.summary}>
      <Text style={[s.summaryText,{color:blueprintColor}]}>{blueprintStatus}</Text>
      <Text style={s.summaryMeta}>⏱ {craftingTime} · {gt("Forge")}</Text>
    </View>
    {!learned&&tool.blueprint&&!blueprintHeld?<View style={s.sourcePanel}>
      <View style={s.grow}>
        <Text style={s.itemName}>{monster?contentText(language,monster.name):gt("Blueprint source unavailable")}</Text>
        {monster?<Text style={s.muted}>{monster.zone}{drop?" · "+(drop.chance*100).toFixed(drop.chance<.01?2:1)+"%":""}</Text>:null}
      </View>
      {blueprintDestination&&onNavigate?<GameButton compact tone="secondary" title={gt("Hunt source")} onPress={()=>onNavigate(blueprintDestination)}/>:null}
    </View>:null}
    <View>
      {inputs.map(input=>{
        const enough=input.owned>=input.quantity;
        const progress=Math.max(0,Math.min(100,Math.round(input.owned/Math.max(1,input.quantity)*100)));
        return <View key={input.itemId} style={s.ingredient}>
          <ItemArtwork itemId={input.itemId} size={28}/>
          <View style={s.grow}>
            <Text numberOfLines={1} style={s.itemName}>{localizedItemName(language,input.itemId)}</Text>
            <View style={s.track}><View style={[s.fill,{backgroundColor:enough?C.good:C.warning,width:(progress+"%") as `${number}%`}]}/></View>
          </View>
          <Text style={[s.quantity,{color:enough?C.good:C.warning}]}>{f(input.owned)}/{f(input.quantity)}</Text>
          {resourceCodexEntryById(input.itemId)?<Pressable accessibilityRole="button" accessibilityLabel={accountText(language,'Where to get it')+': '+localizedItemName(language,input.itemId)} accessibilityState={{expanded:materialId===input.itemId}} onPress={()=>setMaterialId(old=>old===input.itemId?null:input.itemId)} style={s.find}><Text style={s.findText}>{materialId===input.itemId?'−':'›'}</Text></Pressable>:!enough&&input.source&&onNavigate?<Pressable accessibilityRole="button" accessibilityLabel={gt("Find source")+": "+localizedItemName(language,input.itemId)} hitSlop={6} onPress={()=>onNavigate(input.source!.destination)} style={({pressed})=>[s.find,pressed&&s.pressed]}><Text style={s.findText}>›</Text></Pressable>:<View style={s.find}/>}
        </View>;
      })}
      <View style={[s.ingredient,s.lastRow]}>
        <Text style={s.goldIcon}>🪙</Text>
        <Text style={[s.grow,s.itemName]}>{gt("Gold")}</Text>
        <Text style={[s.quantity,{color:goldReady?C.good:C.warning}]}>{f(gold)}/{f(tool.recipe.gold)}</Text>
        <View style={s.find}/>
      </View>
    </View>
    {materialId?<ResourceCodexDetailSheet embedded key={materialId} itemId={materialId} state={state} onClose={()=>setMaterialId(null)} onNavigateSource={onNavigate}/>:null}
    {!availability.ready?<Text accessibilityLiveRegion="polite" style={[s.status,{color:C.warning}]}>{contentText(language,availability.reason)}</Text>:null}
    <GameButton title={availability.ready?gt("Craft {name}",{name:localizedItemName(language,tool.id)}):gt("Open in Smithing")} onPress={onOpenSmithing} tone="primary"/>
  </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
  root:{gap:10},
  summary:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:6},
  summaryText:{...typography.caption,fontWeight:"800",flexShrink:1},
  summaryMeta:{...typography.caption,color:C.muted,fontWeight:"700"},
  sourcePanel:{flexDirection:"row",alignItems:"center",gap:8,padding:9,borderRadius:8,borderLeftWidth:3,borderLeftColor:C.info,backgroundColor:C.panel},
  grow:{flex:1,minWidth:0,gap:4},
  muted:{...typography.caption,color:C.muted},
  ingredient:{minHeight:48,flexDirection:"row",alignItems:"center",gap:9,borderBottomWidth:1,borderBottomColor:C.line},
  lastRow:{borderBottomWidth:0},
  itemName:{...typography.caption,color:C.text,fontWeight:"800"},
  track:{height:4,borderRadius:4,overflow:"hidden",backgroundColor:C.line},
  fill:{height:"100%",borderRadius:4},
  quantity:{...typography.caption,fontWeight:"900",textAlign:"right",minWidth:52},
  goldIcon:{width:28,textAlign:"center",fontSize:18},
  find:{width:32,minHeight:44,justifyContent:"center",alignItems:"center"},
  findText:{fontSize:22,color:C.info,fontWeight:"800"},
  status:{...typography.caption,fontWeight:"800"},
  pressed:{opacity:.7}
});}
