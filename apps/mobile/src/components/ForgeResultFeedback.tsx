import {useGameplayText} from '../i18n/gameplay';
import {useEffect,useMemo,useRef} from 'react';
import {playSound,useRarityRevealSound} from '../storage/audio';
import {Animated,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {itemDef} from '../content/items';
import {weaponBonusCompactLine} from '../core/weapon-bonus-rolls';
import {equipmentBonusCompactLine} from '../core/equipment-bonus-rolls';
import type {ForgeCraftResult} from '../core/game-commands';
import {rarityMeta,rarityNameColor,type ItemRarity} from '../core/item-rarity';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {ActionFeedback} from './ActionFeedback';
import {EquipmentArtwork} from './EquipmentArtwork';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textA} from '../i18n/screen-copy-a';
import {localizedItemName} from '../i18n/starter-item-names';
import type {Language} from '../i18n/languages';

const RARITY_ORDER:ItemRarity[]=['common','uncommon','rare','epic','legendary','mythic'];
/** Legendary and Mythic gear get a special reveal, whether upgraded or crafted at their base rarity. Never celebrate gear that was auto-sold on arrival. */
export function isExceptionalForgeResult(result:ForgeCraftResult){return result.autoSold!=='incoming'&&(result.rarity==='legendary'||result.rarity==='mythic');}
function highest(results:readonly ForgeCraftResult[]){return results.slice().sort((a,b)=>RARITY_ORDER.indexOf(b.rarity)-RARITY_ORDER.indexOf(a.rarity))[0];}
const itemName=(language:Language,itemId:string)=>language==='en'?localizedItemName(language,itemId):localizedItemName(language,itemId);
/** "+5.0% Crit Rate": the roll value stays, the stat name is translated. */
const bonusLine=(language:Language,line:string)=>line.replace(/^(\+[\d.]+% )(.+)$/,(_match,value:string,stat:string)=>value+textA(language,stat));
export function forgeClaimBannerMessage(results:readonly ForgeCraftResult[],language:Language='en'){
  if(!results.length)return '';
  const w=(source:string,params?:Record<string,string|number>)=>textA(language,source,params);
  if(results.length===1){const result=results[0];const bonuses=[...(result.weaponBonuses?.map(weaponBonusCompactLine)??[]),...(result.equipmentBonuses?.map(equipmentBonusCompactLine)??[])].map(line=>bonusLine(language,line));const rolls=bonuses.length?' · '+w('Rolls: {rolls}',{rolls:bonuses.join(' / ')}):'';return `${w('Forged {item} · {rarity}',{item:itemName(language,result.itemId),rarity:w(rarityMeta(result.rarity).label)})}${result.quality!==undefined?` · Q${result.quality}/100`:''}${rolls} · ${result.autoSold==='incoming'?w('auto-sold new gear for {gold} Gold',{gold:result.saleGold}):result.autoSold==='existing'?w('sold weaker existing gear for {gold} Gold',{gold:result.saleGold}):w('added to your equipment')}.`;}
  const best=highest(results),sold=results.filter(row=>row.autoSold),gold=sold.reduce((sum,row)=>sum+row.saleGold,0),rolled=results.filter(row=>row.weaponBonuses?.length||row.equipmentBonuses?.length).length;return `${w('{count} Forge jobs settled',{count:results.length})} · ${sold.length?w('{count} auto-sold for {gold} Gold',{count:sold.length,gold})+' · ':''}${rolled?w(rolled===1?'{count} gear piece with bonus stats':'{count} gear pieces with bonus stats',{count:rolled})+' · ':''}${w('highest rarity {rarity}',{rarity:w(rarityMeta(best.rarity).label)})}.`;
}

/** What the player can do next with the equipment they just claimed: equip it on the spot, or open where it landed. */
export type ForgeResultAction={label:string;onPress:()=>void};
export function ForgeClaimBanner({results,reduceMotion,onDismiss,action}:{results:readonly ForgeCraftResult[];reduceMotion:boolean;onDismiss:()=>void;action?:ForgeResultAction}){
  const C=useGameTheme(),best=results.length?highest(results):undefined,meta=best?rarityMeta(best.rarity):undefined,language=useGameLanguage();
  const dismissRef=useRef(onDismiss);dismissRef.current=onDismiss;
  // The banner stays up longer when it carries the next step, so a first-time crafter has time to read and tap it.
  const hasAction=!!action;
  // Epic gear you kept gets its stinger once the banner is up; everything else gets the normal claim sound.
  const keptBest=highest(results.filter(row=>row.autoSold!=='incoming')),epicKept=!results.some(isExceptionalForgeResult)&&keptBest?.rarity==='epic';
  useEffect(()=>{if(results.length&&!results.some(isExceptionalForgeResult)&&!epicKept)playSound('craft_complete');},[results]); // eslint-disable-line react-hooks/exhaustive-deps
  useRarityRevealSound(epicKept?'epic':null,results,{reduceMotion});
  useEffect(()=>{if(!results.length||results.some(isExceptionalForgeResult))return;const timer=setTimeout(()=>dismissRef.current(),hasAction?12000:results.some(row=>row.weaponBonuses?.length||row.equipmentBonuses?.length)?8000:4500);return()=>clearTimeout(timer)},[results,hasAction]);
  if(!results.length||results.some(isExceptionalForgeResult))return null;
  return <ActionFeedback message={forgeClaimBannerMessage(results,language)} tone="success" reduceMotion={reduceMotion} compact accentColor={meta?.color} accentSurface={meta?.surface} highlightText={meta?textA(language,meta.label):undefined} highlightTextColor={meta?(C.dark?meta.color:meta.lightTextColor):undefined} actionLabel={action?.label} onAction={action?.onPress}/>;
}

export function ForgeRarityRevealModal({results,reduceMotion,onClose,onInventory}:{results:readonly ForgeCraftResult[];reduceMotion:boolean;onClose:()=>void;onInventory:()=>void}){
 const {gt}=useGameplayText();
  const language=useGameLanguage(),w=(source:string,params?:Record<string,string|number>)=>textA(language,source,params);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackActions=width<360||fontScale>=1.25,scale=useRef(new Animated.Value(1)).current;
  const procs=results.filter(isExceptionalForgeResult),best=procs.length?highest(procs):undefined,bestMeta=best?rarityMeta(best.rarity):undefined;
  useRarityRevealSound(best?.rarity,results,{reduceMotion});
  useEffect(()=>{scale.stopAnimation();scale.setValue(1);if(!procs.length||reduceMotion)return;Animated.sequence([Animated.spring(scale,{toValue:best?.rarity==='mythic'?1.085:1.045,damping:9,stiffness:200,mass:.65,useNativeDriver:true}),Animated.spring(scale,{toValue:1,damping:15,stiffness:190,mass:.8,useNativeDriver:true})]).start();return()=>scale.stopAnimation()},[best?.instanceId,best?.rarity,procs.length,reduceMotion,scale]);
  if(!procs.length)return null;
  return <GameModalSurface visible presentation="dialog" reduceMotion={reduceMotion} onClose={onClose} backdropLabel={gt("Close Forge result")} surfaceStyle={[s.dialog,bestMeta&&{borderColor:bestMeta.color,borderWidth:best?.rarity==='mythic'?3:2}]}>
    <GameModalHeader domain="crafting" eyebrow={gt("EXCEPTIONAL FORGE RESULT")} title={procs.length===1?w('{rarity} gear forged',{rarity:w(bestMeta!.label)}):w('{count} exceptional Forge results',{count:procs.length})} onClose={onClose}/>
    <Animated.View style={[s.reveal,bestMeta&&{borderColor:bestMeta.color,borderWidth:bestMeta.borderWidth,backgroundColor:bestMeta.surface},{transform:[{scale}]}]}>
      <Text style={[s.revealMark,{color:bestMeta?.color}]}>{bestMeta?.symbol} {bestMeta?w(bestMeta.label).toLocaleUpperCase(language):''} {bestMeta?.symbol}</Text>
      <Text style={s.revealCopy}>{w('Equipment Pouch first · Inventory or Bank if full')}</Text>
    </Animated.View>
    <View style={s.results}>{procs.map(result=>{const item=itemDef(result.itemId),meta=rarityMeta(result.rarity),base=rarityMeta(result.baseRarity),bonus=Math.round((result.statMultiplier-1)*100);return <View key={result.instanceId} style={[s.result,{borderColor:meta.color,backgroundColor:meta.surface}]}>
      <View style={[s.artFrame,{borderColor:meta.color}]}><EquipmentArtwork item={item} rarity={result.rarity} compact framed={false}/></View>
      <View style={s.flex}><Text style={[s.itemName,{color:rarityNameColor(result.rarity,C.dark,C.text)}]}>{itemName(language,result.itemId)}</Text><Text style={s.meta}>{w('{rarity} gear',{rarity:result.qualityProc?`${w(base.label)} → ${w(meta.label)}`:w(meta.label)})}{result.quality!==undefined?` · Q${result.quality}/100`:''}</Text>{bonus>0?<Text style={[s.bonus,{color:meta.color}]}>{w('+{bonus}% equipment stats vs base gear',{bonus})}</Text>:null}{result.weaponBonuses?.map((roll,index)=><Text key={'weapon-'+index} style={[s.bonus,{color:C.good}]}>{bonusLine(language,weaponBonusCompactLine(roll))}</Text>)}{result.equipmentBonuses?.map((roll,index)=><Text key={'equipment-'+index} style={[s.bonus,{color:C.good}]}>{bonusLine(language,equipmentBonusCompactLine(roll))}</Text>)}{result.autoSold?<Text style={s.copy}>{w(result.autoSold==='incoming'?'New gear auto-sold; existing gear kept':'Weaker gear sold; stronger gear kept')} · {w('+{gold} Gold',{gold:result.saleGold})}</Text>:<Text style={s.copy}>{w('Equipment Pouch first · Inventory or Bank if full')}</Text>}</View>
      <View style={[s.rarityBadge,{borderColor:meta.color}]}><Text style={[s.rarityText,{color:meta.color}]}>{w(meta.label).toLocaleUpperCase(language)}</Text></View>
    </View>})}</View>
    {results.length>procs.length?<Text style={s.normal}>{w(results.length-procs.length===1?'{count} other Forge job completed at the same time.':'{count} other Forge jobs completed at the same time.',{count:results.length-procs.length})}</Text>:null}
    <View style={[s.actions,stackActions&&s.actionsStack]}><View style={[s.action,stackActions&&s.actionStack]}><GameButton title={gt("Continue forging")} tone="secondary" onPress={onClose}/></View><View style={[s.action,stackActions&&s.actionStack]}><GameButton title={w('View Gear storage')} onPress={onInventory}/></View></View>
  </GameModalSurface>;
}

function makeStyles(C:ThemeColors){const E=equipmentTheme(C);return StyleSheet.create({
 dialog:{gap:spacing.md,borderWidth:2,backgroundColor:E.panel},reveal:{alignItems:'center',gap:4,padding:spacing.md,borderWidth:1,borderColor:E.line,backgroundColor:E.stage,borderRadius:radii.md},revealMark:{...typography.title,fontWeight:'900',letterSpacing:1},revealCopy:{...typography.caption,color:C.muted,textAlign:'center'},results:{gap:spacing.sm},result:{minHeight:78,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderWidth:1,borderRadius:radii.md,padding:spacing.sm},artFrame:{width:56,height:56,alignItems:'center',justifyContent:'center',borderWidth:2,borderRadius:radii.sm,backgroundColor:C.stage},flex:{flex:1,minWidth:0},itemName:{...typography.bodyStrong,fontWeight:'900'},meta:{...typography.caption,color:C.muted},bonus:{...typography.caption,fontWeight:'900'},copy:{fontSize:9,lineHeight:12,color:C.muted},rarityBadge:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderRadius:99},rarityText:{fontSize:8,fontWeight:'900',letterSpacing:.5},normal:{...typography.caption,color:C.muted,textAlign:'center'},actions:{flexDirection:'row',gap:spacing.sm},actionsStack:{flexDirection:'column'},action:{flex:1},actionStack:{flex:0,width:'100%'},
 });}
