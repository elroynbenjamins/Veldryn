import {localizedItemName} from '../i18n/starter-item-names';
import {localizedXpUnit} from '../i18n/duration-format';
import {codexDetailContent} from '../i18n/item-details';
import {useGameplayText} from '../i18n/gameplay';
import {IngredientList} from './IngredientList';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameState} from '../core/types';
import {NOVICE_RECIPES,NOVICE_STAGE} from '../content/novice-sets';
import {itemDef} from '../content/items';
import {noviceSetProgress} from '../core/character-appearance';
import {recipeAvailability} from '../core/playability';
import {FixedCharacterPortrait} from './CharacterVisual';
import {EquipmentArtwork} from './EquipmentArtwork';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import type {CraftActionFeedback} from './useCraftActionFeedback';
import {StatBar} from './StatBar';
import {C,equipmentColors,radii,spacing,typography} from '../theme/theme';
import {formatGameNumber} from '../core/number-format';
import {displayStat} from '../core/stat-display';
import {ot} from '../i18n';
import {ResourceArtwork} from './ResourceArtwork';

function PreviewChip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){return <Pressable accessibilityRole="tab" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[{minHeight:36,paddingHorizontal:11,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},selected&&{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},pressed&&{opacity:.76}]}><Text style={[{fontSize:11,color:C.muted,fontWeight:'800'},selected&&{color:'#d9f3ff'}]}>{selected?'✓ ':''}{label}</Text></Pressable>}

export function NoviceWorkshop({state,onCraft,craftFeedback,onCharacter}:{state:GameState;onCraft:(id:string)=>void|Promise<void>;craftFeedback?:CraftActionFeedback;onCharacter:()=>void}){
 const {gt,gl,language}=useGameplayText();
  const itemName=(id:string)=>language==='de'?localizedItemName(language,id):itemDef(id).name;
  const progress=noviceSetProgress(state),character=state.character!,body=character.bodyPresentation??'male';
  const [previewView,setPreviewView]=useState<'front'|'back'>('front');
  const recipes=NOVICE_RECIPES.filter(recipe=>recipe.classId===character.classId);
  const next=recipes.find(recipe=>!progress.pieces.find(piece=>piece.id===recipe.output.itemId)?.owned);
  const nextStage=next?NOVICE_STAGE[itemDef(next.output.itemId).slot!]:undefined;
  const totals=new Map<string,number>();for(const recipe of recipes)for(const input of recipe.inputs)totals.set(input.itemId,(totals.get(input.itemId)??0)+input.quantity);
  return <View style={s.root}>
    <View style={[s.hero,{borderColor:progress.set.theme.accent}]}><View style={s.heroCopy}><Text style={s.eyebrow}>{gt("FIRST CRAFTED UPGRADE")}</Text><Text style={s.heroName}>{progress.set.name}</Text><Text style={[s.identity,{color:progress.set.theme.accent}]}>{language==='de'?gl(progress.set.theme.identity):progress.set.theme.identity}</Text><Text style={s.sub}>{language==='de'?gl(progress.set.theme.material):progress.set.theme.material}</Text><Text style={s.previewLabel}>{language==='de'?gl('Equipment progression'):'Equipment progression'}</Text></View></View>
    <Panel><View style={s.between}><Text style={s.title}>{ot(state.settings.language,'craft.path')}</Text><Text style={s.counter}>{progress.crafted}/{progress.pieces.length}</Text></View><StatBar reduceMotion={state.settings.reduceMotion} label={gt("Pieces crafted")} current={progress.crafted} max={progress.pieces.length}/><Text style={s.sub}>{progress.unlocked?gt("Set complete — your equipment is ready to equip."):next?(language==='de'?'Als Nächstes empfohlen: ':'Recommended next: ')+itemName(next.output.itemId):gt("All pieces acquired.")}</Text><View style={s.stageRow}>{[1,2,3,4,5].map(stage=><View key={stage} style={[s.stage,nextStage===stage&&s.stageNext]}><Text style={s.stageNumber}>{stage}</Text><Text style={s.stageText}>{language==='de'?['KERN','WAFFE','SCHUTZ','ABSCHLUSS','RELIKT'][stage-1]:stage===1?'CORE':stage===2?'ARM':stage===3?'GUARD':stage===4?'FINISH':'RELIC'}</Text></View>)}</View><GameButton title={gt("Open character equipment")} tone="secondary" onPress={onCharacter}/></Panel>
    <Panel><Text style={s.title}>{gt("Full-set materials")}</Text><Text style={s.sub}>{gt("Plan the entire set. Crafting spends from Inventory first, then Bank.")}</Text>{[...totals].map(([id,total])=><View key={id} style={s.material}><ResourceArtwork itemId={id} size={36} framed={false}/><Text style={s.pieceName}>{itemName(id)}</Text><Text style={s.materialCount}>{language==='de'?total.toLocaleString('de-DE')+' gesamt':total+' total'}</Text></View>)}</Panel>
    {recipes.map(recipe=>{
      const status=recipeAvailability(state,recipe.id),piece=progress.pieces.find(piece=>piece.id===recipe.output.itemId)!,item=itemDef(piece.id),stage=NOVICE_STAGE[piece.slot]??4;
       const confirmed=craftFeedback?.recipeId===recipe.id&&craftFeedback.phase==='success',pending=craftFeedback?.phase==='pending';
      const stateLabel=piece.equipped?gt("Equipped").toLocaleUpperCase(language):piece.owned?gt("OWNED"):piece.crafted?gt("RECRAFT"):gt("LOCKED");
      return <View key={recipe.id} style={[s.pieceCard,piece.equipped&&{borderColor:progress.set.theme.accent}]}><View style={[s.slotIcon,{borderColor:progress.set.theme.accent}]}><EquipmentArtwork item={item} compact/><Text style={s.slotLabel}>{language==='de'?gl(piece.slot).toLocaleUpperCase(language):piece.slot.toUpperCase()}</Text></View><View style={s.pieceCopy}><View style={s.between}><Text style={s.pieceName}>{itemName(item.id)}</Text><Text style={[s.status,piece.equipped&&{color:progress.set.theme.accent}]}>{stateLabel}</Text></View><Text style={s.stats}>{language==='de'?'ANG':'ATK'} {displayStat(item.attack??0)} · {language==='de'?'VER':'DEF'} {displayStat(item.defense??0)} · {language==='de'?'LP':'HP'} {displayStat(item.hp??0)}</Text><Text style={s.sub}>{gt("Stage")} {stage} · {language==='de'?'Charakterstufe':'Character Lv'} {recipe.characterLevel} · {formatGameNumber(recipe.gold,state.settings.numberMode,state.settings.language)} {language==='de'?'Gold':'gold'} · +{formatGameNumber(recipe.xp,state.settings.numberMode,state.settings.language)} {recipe.skillId==='tailoring'?gt("Tailoring"):gt("Smithing")} {localizedXpUnit(language)}</Text><IngredientList inputs={status.inputs} numberMode={state.settings.numberMode}/>{!piece.owned&&<Text style={s.reason}>{language==='de'?codexDetailContent(language,status.reason??'',gl):status.reason}</Text>}<GameButton disabled={piece.owned||!status.ready||pending} colors={confirmed?{backgroundColor:C.good,borderColor:C.good,textColor:C.bg}:undefined} title={confirmed?"✓ "+gt("Craft complete"):piece.owned?gt("Piece owned"):status.ready?(language==='de'?itemName(item.id)+' herstellen':`Craft ${item.name}`):gt("Requirements missing")} onPress={()=>{void onCraft(recipe.id)}}/></View></View>;
    })}
  </View>;
}
const s=StyleSheet.create({root:{gap:spacing.md},hero:{minHeight:238,flexDirection:'row',overflow:'hidden',backgroundColor:'#111c29',borderWidth:1,borderRadius:radii.lg,padding:spacing.md},heroCopy:{flex:1,gap:spacing.xs,justifyContent:'center'},heroArt:{width:130,alignItems:'center',justifyContent:'center'},heroImage:{width:130,height:190},previewLabel:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:1,marginTop:spacing.xs},previewChoices:{flexDirection:'row',gap:spacing.xs},previewCaption:{fontSize:9,fontWeight:'900',letterSpacing:.6,color:C.accent},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:1},heroName:{...typography.hero,color:C.text},identity:{...typography.bodyStrong},title:{...typography.title,color:C.text},sub:{...typography.body,color:C.muted},between:{flexDirection:'row',justifyContent:'space-between',gap:spacing.sm,alignItems:'center'},counter:{...typography.title,color:C.accent},stageRow:{flexDirection:'row',gap:spacing.xs},stage:{flex:1,alignItems:'center',paddingVertical:spacing.sm,borderRadius:radii.sm,backgroundColor:C.bg,borderWidth:1,borderColor:C.line},stageNext:{borderColor:C.accent,backgroundColor:C.panel2},stageNumber:{...typography.bodyStrong,color:C.text},stageText:{fontSize:9,color:C.muted,fontWeight:'900'},material:{minHeight:42,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs,borderBottomWidth:1,borderColor:C.line},materialCount:{...typography.bodyStrong,color:C.accent,marginLeft:'auto'},pieceCard:{flexDirection:'column',gap:spacing.md,backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,padding:spacing.md},slotIcon:{width:62,height:70,borderWidth:0,borderRadius:radii.md,alignItems:'center',justifyContent:'center',gap:2,backgroundColor:C.bg},slotLabel:{fontSize:8,color:C.muted,fontWeight:'900'},pieceCopy:{flex:1,gap:spacing.xs},pieceName:{...typography.bodyStrong,color:C.text,flexShrink:1},status:{...typography.caption,color:C.muted,fontWeight:'900'},stats:{...typography.bodyStrong,color:C.accent},requirement:{...typography.caption,color:C.good},missing:{color:C.bad},reason:{...typography.caption,color:C.warning}});
