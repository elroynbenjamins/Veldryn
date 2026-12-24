import {countText} from '../i18n/context-text';
import {formatLocalizedNumber} from '../i18n/translator';
import {contentText} from '../i18n/content-text';
import {localizedItemName} from '../i18n/starter-item-names';
import {gameErrorText} from '../i18n/game-error-text';
import {localizeGameplay,useGameplayText} from '../i18n/gameplay';
import type {Language} from '../i18n/languages';
import {socketGemBonus,socketGemBonusRange,socketGemTitle} from '../i18n/socketed-gem-text';
import {socketedGemSummary} from '../core/socketed-gem-summary';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {playSound} from '../storage/audio';
import {Animated,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {ITEMS,itemDef} from '../content/items';
import {combinedQuantity,enhancedGearStatsAtRank,gearEnhancement,gemEffectDescription,gemSocketCapacity,gemSocketAvailable,gemSocketKind,gemSocketState,MAX_UPGRADE_RANK,upgradeQuote} from '../core/equipment-enhancement';
import {equipmentDecisionModel} from '../core/equipment-decision';
import {GameState} from '../core/types';
import {itemRarity,rarityMeta} from '../core/item-rarity';
import {DISPLAY_STAT_MULTIPLIER} from '../core/stat-display';
import {equipmentTheme,radii,spacing,touchTargetPreferred,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {EquipmentActionGlyph} from './EquipmentActionGlyph';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {GameButton} from './GameButton';

import {ActionFeedback} from './ActionFeedback';
import {enhancementFeedback,enhancementPityBonusPct,type EnhancementFeedbackResult} from '../core/visual-feedback';
import {canonicalGemMetaV1,effectFamilyCopiesV1,gemProgressionMeta,recommendedEffectFamiliesV1,resonanceForFamilyV1} from '../core/gem-progression-v1';
import {GEM_ROLL_MIN_PERCENT_V1,GEM_ROLL_MAX_PERCENT_V1,GEM_ROLL_STEP_PERCENT_V1} from '../content/gems-v1';
import {gemPouchText} from '../i18n/gem-pouch-ui';
import {textA} from '../i18n/screen-copy-a';
import {GemArtwork} from './GemArtwork';
import {GoldIcon} from './GoldIcon';
import {SelectMark,SocketMark} from './StateMark';
import {ItemArtwork} from './ItemArtwork';

type Action=()=>Promise<void>|void;
type PendingGemAction={kind:'replace'|'reroll';gemId:string;currentGemId:string};
function CostRow({label,owned,needed}:{label:string;owned:number;needed:number}){
 const {gt,gl,language}=useGameplayText();const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),enough=owned>=needed;return <View style={s.costRow}><Text style={s.costLabel}>{label}</Text><Text style={[s.costValue,!enough&&s.missing]}>{owned.toLocaleString()} / {needed.toLocaleString()}</Text><Text accessibilityLabel={enough?gt("Available"):gt("Missing")} style={[s.costMark,enough?s.ready:s.missing]}>{enough?'✓':'!'}</Text></View>}
function StatPreview({label,current,next}:{label:string;current:number;next:number}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),format=(value:number)=>Number.isInteger(value)?String(value):value.toFixed(1);if(!current&&!next)return null;return <View style={s.statRow}><Text style={s.statLabel}>{label}</Text><Text style={s.statCurrent}>{format(current)}</Text><Text style={s.arrow}>›</Text><Text style={s.statNext}>{format(next)}</Text></View>}
/** Keep precision for small regional gains; never round a positive 4% gain to zero. */
function formatGearStat(value:number,delta=value){if(!Number.isFinite(value))return '—';const scaled=value*DISPLAY_STAT_MULTIPLIER,magnitude=Math.abs(delta*DISPLAY_STAT_MULTIPLIER);const digits=magnitude>0&&magnitude<.01?4:magnitude<.1?3:2;return Number(scaled.toFixed(digits)).toLocaleString('en-US',{maximumFractionDigits:digits});}
function UpgradeResultMoment({feedback,itemId,state,reduceMotion}:{feedback:EnhancementFeedbackResult;itemId:string;state:GameState;reduceMotion:boolean}){
 const {gt,gl,language}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),scale=useRef(new Animated.Value(1)).current,shake=useRef(new Animated.Value(0)).current;
  const upgrade=feedback.kind==='upgrade_success'||feedback.kind==='upgrade_failure',success=feedback.kind==='upgrade_success';
  useEffect(()=>{
    scale.stopAnimation();shake.stopAnimation();scale.setValue(1);shake.setValue(0);
    if(upgrade)playSound(success?'upgrade_success':'upgrade_fail');
    if(!upgrade||reduceMotion)return;
    if(success)Animated.sequence([Animated.spring(scale,{toValue:1.045,damping:9,stiffness:240,mass:.55,useNativeDriver:true}),Animated.spring(scale,{toValue:1,damping:16,stiffness:220,mass:.7,useNativeDriver:true})]).start();
    else Animated.sequence([-5,5,-3,3,0].map(value=>Animated.timing(shake,{toValue:value,duration:55,useNativeDriver:true}))).start();
  },[feedback,reduceMotion,scale,shake,success,upgrade]);
  if(!upgrade)return null;
  const before=enhancedGearStatsAtRank(state,itemId,feedback.previousRank),after=enhancedGearStatsAtRank(state,itemId,feedback.rank),deltas=[['ATK',after.attack-before.attack],['DEF',after.defense-before.defense],['HP',after.hp-before.hp]].filter(([,value])=>(value as number)>0);
  const color=success?C.good:C.warning,surface=success?C.goodSurface:C.warningSurface;
  return <Animated.View accessibilityLiveRegion="polite" style={[s.resultMoment,{borderColor:color,backgroundColor:surface,transform:[{translateX:shake},{scale}]}]}>
    <View style={s.resultTop}><Text style={[s.resultTitle,{color}]}>{success?gt("UPGRADE SUCCESS"):gt("TEMPERING FAILED")}</Text><Text style={[s.resultRank,{color}]}>{success?`+${feedback.previousRank} → +${feedback.rank}`:`+${feedback.rank} ${contentText(language,'PROTECTED')}`}</Text></View>
    {success?<Text style={s.resultCopy}>{deltas.length?deltas.map(([label,value])=>`${label} +${formatGearStat(value as number)}`).join(' · '):gt("Rank increased successfully.")}</Text>:<Text style={s.resultCopy}>{gt("Rank protected")} · +{Math.max(0,feedback.pityAfterPct-feedback.pityBeforePct)}% {gt("next attempt")}</Text>}
  </Animated.View>;
}

function gemResultDetail(language:Language,state:GameState,gemId:string,previewItemId?:string,installed=false){
  const gemMeta=gemProgressionMeta(gemId),meta=canonicalGemMetaV1(gemId);
  const enhancement=installed&&previewItemId?gearEnhancement(state,previewItemId):undefined;
  const roll=gemSocketKind(gemId)==='stat'?enhancement?.statGemRollPercent:enhancement?.effectGemRollPercent;
  const bonus=installed?socketGemBonus(language,gemId,roll):socketGemBonusRange(language,gemId);
  if(gemMeta?.kind!=='effect')return bonus;
  const description=localizeGameplay(language,gemEffectDescription(gemId));
  const rank=meta?previewItemId?Math.min(3,effectFamilyCopiesV1(state,meta.familyId,previewItemId)+1):resonanceForFamilyV1(state,meta.familyId).resonance:0;
  const summary=socketedGemSummary(gemId);
  const activeTier=summary.resonanceTiers?.filter(t=>rank>=t.rank).pop();
  return bonus+' · '+description+(meta?' · '+contentText(language,'Resonance')+` ${rank}/III`:'')+(activeTier?' · '+contentText(language,activeTier.description):'');
}
function GemRollQuality({percent}:{percent?:number}){
 const {language}=useGameplayText();const gp=(label:string)=>gemPouchText(language,label);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const actual=percent??100,perfected=actual===GEM_ROLL_MAX_PERCENT_V1;
 const steps=(GEM_ROLL_MAX_PERCENT_V1-GEM_ROLL_MIN_PERCENT_V1)/GEM_ROLL_STEP_PERCENT_V1+1;
 const filled=(actual-GEM_ROLL_MIN_PERCENT_V1)/GEM_ROLL_STEP_PERCENT_V1+1;
 return <View accessible accessibilityLabel={gp('Roll quality')+' '+actual+'%'+(perfected?' · '+gp('Maximum roll'):'')} style={s.gemRollMeter}>
   <Text style={[s.gemRollLabel,perfected&&{color:C.good}]}>{gp('Roll quality')+' · '+actual+'%'}{percent===undefined?' · '+gp('Original bonus'):perfected?' · MAX':''}</Text>
   <View style={s.gemRollTicks}>{Array.from({length:steps},(_,index)=><View key={index} style={[s.gemRollTick,index<filled&&s.gemRollTickFilled,perfected&&s.gemRollTickPerfect]}/>)}</View>
 </View>;
}
function GemSocketResultMoment({feedback,state,itemId,reduceMotion}:{feedback:EnhancementFeedbackResult;state:GameState;itemId:string;reduceMotion:boolean}){
 const {gt,gl,language}=useGameplayText();const gp=(label:string)=>gemPouchText(language,label);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),scale=useRef(new Animated.Value(1)).current,change=feedback.socketChange;
  useEffect(()=>{scale.stopAnimation();scale.setValue(1);if(!change||reduceMotion)return;Animated.sequence([Animated.spring(scale,{toValue:1.035,damping:10,stiffness:230,mass:.6,useNativeDriver:true}),Animated.spring(scale,{toValue:1,damping:17,stiffness:200,mass:.75,useNativeDriver:true})]).start();return()=>scale.stopAnimation()},[feedback,change,reduceMotion,scale]);
  if(!change)return <ActionFeedback message={contentText(language,feedback.message)} tone={feedback.tone} reduceMotion={reduceMotion}/>;
  const current=change.gemId?itemDef(change.gemId):undefined,previous=change.previousGemId?itemDef(change.previousGemId):undefined;
  const color=change.socketKind==='effect'?C.special:C.info,title=change.action==='socketed'?gt("GEM SOCKETED"):change.action==='replaced'?gt("GEM REPLACED"):change.action==='improved'?gp('GEM IMPROVED'):gt("GEM EXTRACTED");
  const headline=change.action==='replaced'?`${previous?socketGemTitle(language,previous.id):gt("Previous gem")} → ${current?socketGemTitle(language,current.id):gt("New gem")}`:change.action==='extracted'?(previous?socketGemTitle(language,previous.id):gt("Gem")):(current?socketGemTitle(language,current.id):gt("Gem"));
  const detail=change.action==='extracted'?gt('Gem extraction is no longer available.'):change.action==='improved'&&current
    ?socketGemBonus(language,current.id,change.previousRollPercent)+' → '+socketGemBonus(language,current.id,change.rollPercent)
    :current?gemResultDetail(language,state,current.id,itemId,true):contentText(language,feedback.message);
  return <Animated.View accessibilityLiveRegion="polite" style={[s.gemResult,{borderColor:color,transform:[{scale}]}]}>
    <View style={s.resultTop}><Text style={[s.resultTitle,{color}]}>{title}</Text><Text style={[s.gemSlotLabel,{color}]}>{change.socketKind==='stat'?contentText(language,'STAT'):contentText(language,'EFFECT')}</Text></View>
    <View style={s.gemResultBody}>{(current?.id??previous?.id)?<GemArtwork itemId={(current?.id??previous!.id)} size={48} framed={false}/>:null}<View style={s.flex}><Text style={s.gemResultName}>{headline}</Text><Text style={s.resultCopy}>{detail}{change.action==='replaced'?' · '+textA(language,'Previous gem destroyed.'):''}</Text></View></View>
  </Animated.View>;
}

export function EquipmentEnhancementModal({visible,state,itemId,onClose,onUpgrade,onSocket,onReplace,onOpenCodex,initialTab='upgrade'}:{initialTab?:'upgrade'|'gems';visible:boolean;state:GameState;itemId:string;onClose:()=>void;onUpgrade:Action;onSocket:(gemId:string)=>Promise<void>|void;onReplace:(gemId:string)=>Promise<void>|void;onOpenCodex:()=>void}){
 const {gt,gl,language}=useGameplayText();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);const gp=(label:string)=>gemPouchText(language,label);
  const [tab,setTab]=useState<'upgrade'|'gems'>(initialTab),[busy,setBusy]=useState(false),[confirmRisk,setConfirmRisk]=useState(false),[riskApprovedTarget,setRiskApprovedTarget]=useState<number|null>(null),[pendingGemAction,setPendingGemAction]=useState<PendingGemAction|null>(null);
  const [activeSocketKind,setActiveSocketKind]=useState<'stat'|'effect'>('stat'),[showDetails,setShowDetails]=useState(false),[showGemHelp,setShowGemHelp]=useState(false),[showAllCandidates,setShowAllCandidates]=useState(false);
  const [gemPickerOpen,setGemPickerOpen]=useState(false),[selectedGemId,setSelectedGemId]=useState<string|null>(null),[rerollNotice,setRerollNotice]=useState('');
  const item=itemDef(itemId),enhancement=gearEnhancement(state,itemId),quote=upgradeQuote(state,itemId),capacity=gemSocketCapacity(itemId),socketState=gemSocketState(state,itemId),decision=equipmentDecisionModel(state,itemId),rarity=rarityMeta(decision.rarity);
  const [feedback,setFeedback]=useState<EnhancementFeedbackResult|null>(null),[actionError,setActionError]=useState<string|null>(null);
  const previous=useRef({itemId,rank:enhancement.rank,failures:enhancement.failures,gemIds:enhancement.gemIds,statGemId:enhancement.statGemId,effectGemId:enhancement.effectGemId,statGemRollPercent:enhancement.statGemRollPercent,effectGemRollPercent:enhancement.effectGemRollPercent});
  useEffect(()=>{
    const next={itemId,rank:enhancement.rank,failures:enhancement.failures,gemIds:enhancement.gemIds,statGemId:enhancement.statGemId,effectGemId:enhancement.effectGemId,statGemRollPercent:enhancement.statGemRollPercent,effectGemRollPercent:enhancement.effectGemRollPercent};
    const result=enhancementFeedback(previous.current,next);previous.current=next;
    if(visible&&result)setFeedback(result);
  },[itemId,enhancement.rank,enhancement.failures,enhancement.gemIds,enhancement.statGemId,enhancement.effectGemId,enhancement.statGemRollPercent,enhancement.effectGemRollPercent,visible]);
  useEffect(()=>{setFeedback(null);setRerollNotice('');if(visible)setTab(initialTab)},[itemId,visible,initialTab]);
  useEffect(()=>{if(!visible)return;const sockets=gemSocketState(state,itemId);setActiveSocketKind(sockets.statGemId&&!sockets.effectGemId?'effect':'stat');setShowDetails(false);setShowGemHelp(false);setShowAllCandidates(false);setGemPickerOpen(false);setSelectedGemId(null)},[itemId,visible]);
  const currentStats=enhancedGearStatsAtRank(state,itemId,enhancement.rank),nextStats=enhancedGearStatsAtRank(state,itemId,Math.min(MAX_UPGRADE_RANK,enhancement.rank+1));
  const dust=combinedQuantity(state,'TEMPERING_DUST'),cores=combinedQuantity(state,'TEMPERING_CORE'),gold=state.character!.gold;
  const missingMaterial=quote.materials.find(material=>combinedQuantity(state,material.itemId)<material.quantity);
  const canUpgrade=!quote.maxed&&gold>=quote.gold&&dust>=quote.dust&&cores>=quote.cores&&!missingMaterial;
  const totalChancePct=Math.round(quote.successChance*100),pityPct=enhancementPityBonusPct(enhancement.failures),baseChancePct=Math.max(0,totalChancePct-pityPct);
  const missingText=(name:string,count:number)=>contentText(language,'Missing {count} {item}',{count:formatLocalizedNumber(language,count),item:contentText(language,name)});
  const unavailable=quote.maxed?gt("All regional improvements are complete"):gold<quote.gold?missingText('Gold',quote.gold-gold):dust<quote.dust?missingText('Tempering Dust',quote.dust-dust):cores<quote.cores?missingText('Tempering Cores',quote.cores-cores):missingMaterial?missingText(localizedItemName(language,missingMaterial.itemId),missingMaterial.quantity-combinedQuantity(state,missingMaterial.itemId)):'';
  const ownedGems=useMemo(()=>ITEMS.filter(entry=>entry.type==='gem'&&gemSocketAvailable(entry.id)&&combinedQuantity(state,entry.id)>0).sort((a,b)=>(b.gemTier??0)-(a.gemTier??0)||contentText(language,a.name).localeCompare(contentText(language,b.name),language)),[state,language]);
  const recommendations=useMemo(()=>recommendedEffectFamiliesV1(state,state.character!.classId),[state]),recommendationRank=new Map(recommendations.map((row,index)=>[row.family.familyId,index]));
  const statGems=ownedGems.filter(gem=>gemSocketKind(gem.id)==='stat');
  const effectGems=ownedGems.filter(gem=>gemSocketKind(gem.id)==='effect').sort((a,b)=>{
    const af=a.gemFamilyId?recommendationRank.get(a.gemFamilyId)??999:999,bf=b.gemFamilyId?recommendationRank.get(b.gemFamilyId)??999:999;
    return af-bf||(b.gemTier??0)-(a.gemTier??0)||contentText(language,a.name).localeCompare(contentText(language,b.name),language);
  });
  useEffect(()=>{setConfirmRisk(false);setRiskApprovedTarget(null);setPendingGemAction(null);setGemPickerOpen(false);setSelectedGemId(null)},[itemId,enhancement.rank,tab,visible]);
  const run=async(action:Action)=>{if(busy)return;setBusy(true);setFeedback(null);setActionError(null);try{await action()}catch(error){setActionError(gameErrorText(language,error,"The action could not be completed."))}finally{setBusy(false)}};
  const attempt=()=>{if(quote.targetRank>=4&&riskApprovedTarget!==quote.targetRank){if(!confirmRisk){setConfirmRisk(true);return;}setRiskApprovedTarget(quote.targetRank);}setConfirmRisk(false);void run(onUpgrade)};
  const close=()=>{if(busy)return;if(pendingGemAction){setPendingGemAction(null);return;}if(confirmRisk){setConfirmRisk(false);return;}if(gemPickerOpen){setGemPickerOpen(false);setSelectedGemId(null);return;}onClose();};
  const leading=hasEquipmentArtwork(item)?<EquipmentArtwork item={item} compact/>:<View style={[s.artFallback,{borderColor:rarity.color}]}><SocketMark kind="stat" size={30} color={rarity.color}/></View>;

  const openGemSelection=(kind:'stat'|'effect')=>{
    setRerollNotice('');setActiveSocketKind(kind);setGemPickerOpen(true);setSelectedGemId(null);
    setShowAllCandidates(false);setPendingGemAction(null);
  };
  const equippedGemId=activeSocketKind==='stat'?socketState.statGemId:socketState.effectGemId;
  // Prioritize the equipped family so a duplicate regrind is always easy to find.
  const candidates=(activeSocketKind==='stat'?statGems:effectGems).slice().sort((a,b)=>Number(b.id===equippedGemId)-Number(a.id===equippedGemId));
  const selectedGem=selectedGemId?candidates.find(gem=>gem.id===selectedGemId):undefined;
  const selectedMeta=selectedGem?canonicalGemMetaV1(selectedGem.id):undefined;
  const currentRollPercent=activeSocketKind==='stat'?enhancement.statGemRollPercent:enhancement.effectGemRollPercent;
  const selectedPerfected=Boolean(selectedGem&&selectedGem.id===equippedGemId&&(currentRollPercent??100)>=GEM_ROLL_MAX_PERCENT_V1);
  const selectedLegacyReroll=Boolean(selectedGem&&selectedGem.id===equippedGemId&&!gemProgressionMeta(selectedGem.id));
  const selectedBlocked=Boolean(selectedPerfected||selectedLegacyReroll||(selectedMeta&&activeSocketKind==='effect'&&effectFamilyCopiesV1(state,selectedMeta.familyId,itemId)>=3));
  const materialCosts=[{id:'gold',name:gt("Gold"),owned:gold,needed:quote.gold},{id:'TEMPERING_DUST',name:gt("Tempering Dust"),owned:dust,needed:quote.dust},
    ...(quote.cores>0?[{id:'TEMPERING_CORE',name:gt("Tempering Cores"),owned:cores,needed:quote.cores}]:[]),
    ...quote.materials.map(material=>({id:material.itemId,name:itemDef(material.itemId).name,owned:combinedQuantity(state,material.itemId),needed:material.quantity}))];
  const primaryGemAction=()=>{
    if(!selectedGem||selectedBlocked||busy)return;
    if(equippedGemId){setPendingGemAction({kind:selectedGem.id===equippedGemId?'reroll':'replace',gemId:selectedGem.id,currentGemId:equippedGemId});return;}
    void run(async()=>{await onSocket(selectedGem.id);setGemPickerOpen(false);setSelectedGemId(null)});
  };
  return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={close} backdropLabel={gt("Close equipment enhancement")} surfaceStyle={[s.card,{borderColor:rarity.color}]}>
    <GameModalHeader domain="crafting" eyebrow={contentText(language,rarity.label)+' · '+contentText(language,item.slot)} title={localizedItemName(language,item.id)} onClose={close} closeDisabled={busy} leading={leading} trailing={tab==='gems'?<View style={s.headerGlyphs}><GameButton compact style={s.headerGlyph} title={gt("Gem Codex")} icon={<EquipmentActionGlyph name="codex" color={C.secondaryButtonText}/>} tone="secondary" disabled={busy||!!pendingGemAction} onPress={onOpenCodex}/>{!gemPickerOpen?<GameButton compact style={s.headerGlyph} title={showGemHelp?gt("Hide gem rules"):gt("How gems work")} icon={<EquipmentActionGlyph name="help" color={C.secondaryButtonText}/>} tone="secondary" selected={showGemHelp} disabled={busy} onPress={()=>setShowGemHelp(value=>!value)}/>:null}</View>:undefined}/>
    <View style={s.compactContext}>
      <Text style={s.compactContextText}>{gt("Equipment enhancement")}</Text>
      <Text style={s.compactRankBadge}>{'+'+enhancement.rank+' / '+MAX_UPGRADE_RANK}</Text>
    </View>
    <View accessibilityRole="tablist" style={s.tabs}>
      <Pressable accessibilityRole="tab" accessibilityState={{selected:tab==='upgrade'}} onPress={()=>setTab('upgrade')} style={[s.tab,tab==='upgrade'&&s.tabOn]}><Text style={[s.tabText,tab==='upgrade'&&s.tabTextOn]}>{gt("Enhance")}</Text></Pressable>
      <Pressable accessibilityRole="tab" accessibilityState={{selected:tab==='gems'}} onPress={()=>setTab('gems')} style={[s.tab,tab==='gems'&&s.tabOn]}><Text style={[s.tabText,tab==='gems'&&s.tabTextOn]}>{gt("Gems")+' · '+socketState.filled+'/'+capacity}</Text></Pressable>
    </View>
    <ScrollView style={s.scroll} contentContainerStyle={s.compactBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      {tab==='gems'&&!gemPickerOpen?<>{showGemHelp?<Text style={s.rule}>{gt("Each piece holds one Stat Gem and one Effect Gem. Installed gems cannot be removed. Replacing one permanently destroys the old gem, without an extraction fee. Effect Gems may benefit from Resonance.")+' '+gp('New gems roll a bonus within the displayed range. Reapplying the same gem spends one duplicate and keeps the better roll.')}</Text>:null}</>:null}
      {actionError?<ActionFeedback message={actionError} tone="error" reduceMotion={state.settings.reduceMotion}/>:null}
      {feedback?.kind==='sockets'&&tab==='gems'&&!gemPickerOpen?<GemSocketResultMoment feedback={feedback} state={state} itemId={itemId} reduceMotion={state.settings.reduceMotion}/>:null}
      {rerollNotice&&feedback?.socketChange?.action!=='improved'&&tab==='gems'&&!gemPickerOpen?<ActionFeedback message={rerollNotice} tone="info" reduceMotion={state.settings.reduceMotion} compact/>:null}
      {tab==='upgrade'?<>
        <View style={s.compactRankPanel}>
          <View style={s.compactRankRow}><Text style={s.compactRankText}>{'+'+enhancement.rank+'  →  '+(quote.maxed?contentText(language,'MAX'):'+'+quote.targetRank)}</Text><Text style={s.compactRankAside}>{enhancement.rank+' / '+MAX_UPGRADE_RANK}</Text></View>
          <View accessibilityLabel={textA(language,'Enhancement rank {rank} of {max}',{rank:enhancement.rank,max:MAX_UPGRADE_RANK})} accessibilityRole="progressbar" style={s.rankSteps}>{Array.from({length:MAX_UPGRADE_RANK},(_,index)=>{const rank=index+1;return <View key={rank} style={[s.rankStep,rank<=enhancement.rank&&s.rankStepFilled,rank===quote.targetRank&&!quote.maxed&&s.rankStepNext]}/>})}</View>
        </View>
        {feedback&&<UpgradeResultMoment feedback={feedback} itemId={itemId} state={state} reduceMotion={state.settings.reduceMotion}/>}
        {quote.maxed?<View style={s.completedPanel}><Text style={s.completedTitle}>{gt("Fully enhanced")}</Text></View>:<>
          <Text style={s.section}>{gt("Gear stat gains")}</Text>
          <View style={s.compactStatGrid}>
            {([['ATK',currentStats.attack,nextStats.attack],['DEF',currentStats.defense,nextStats.defense],['HP',currentStats.hp,nextStats.hp]] as Array<[string,number,number]>).filter(([,before,after])=>after!==before).map(([name,before,after])=><View key={name} style={s.compactStatTile}><Text style={s.compactStatLabel}>{name}</Text><Text style={s.compactStatValue}>{'+'+formatGearStat(Math.max(0,after-before))}</Text><Text style={s.compactStatRange} numberOfLines={1}>{formatGearStat(before,after-before)+' → '+formatGearStat(after,after-before)}</Text></View>)}
          </View>
          <View style={s.compactChance}>
            <Text style={s.compactChancePct}>{totalChancePct+'%'}</Text>
            <View style={s.flex}><Text style={s.compactChanceTitle}>{gt("Success chance")}</Text><Text style={s.compactChanceNote}>{gt("Rank protected on failure")}</Text>{pityPct>0?<Text style={s.pityActive}>{'+'+pityPct+'% '+gt("failure bonus")}</Text>:null}</View>
          </View>
          <View style={s.compactSectionRow}><Text style={s.section}>{gt("Required materials")}</Text><Text style={[s.compactStatus,canUpgrade?s.ready:s.missing]}>{canUpgrade?gt("Ready"):gt("Missing materials")}</Text></View>
          <View style={s.compactCostGrid}>{materialCosts.map(cost=><View key={cost.id} style={[s.compactCostTile,cost.owned<cost.needed&&s.compactCostMissing]}>
            {cost.id==='gold'?<View style={s.compactGoldArt}><GoldIcon size={22}/></View>:<ItemArtwork itemId={cost.id} size={30}/>}
            <View style={s.flex}><Text numberOfLines={1} style={s.compactCostName}>{contentText(language,cost.name)}</Text><Text style={[s.compactCostCount,cost.owned<cost.needed&&s.missing]}>{cost.owned.toLocaleString()+' / '+cost.needed.toLocaleString()}</Text></View>
          </View>)}</View>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:showDetails}} onPress={()=>setShowDetails(value=>!value)} style={s.detailToggle}><Text style={s.detailToggleText}>{showDetails?gt("Hide details"):gt("Full cost & odds")}</Text><Text style={s.detailToggleMark}>{showDetails?'−':'+'}</Text></Pressable>
          {showDetails?<View style={s.compactDetails}>
            <View style={s.chanceHead}><Text style={s.section}>{gt("Success chance")}</Text><Text style={s.chanceValue}>{totalChancePct+'%'}</Text></View>
            <View style={s.track}><View style={[s.trackBase,{width:baseChancePct+'%'}]}/>{pityPct>0?<View style={[s.trackPity,{left:baseChancePct+'%',width:pityPct+'%'}]}/>:null}</View>
            <Text style={s.rule}>{gt("A failed tempering consumes its cost but never lowers your rank. Each miss improves the next chance, up to +10%.")}</Text>
            {decision.set?<Text style={s.rule}>{contentText(language,decision.set.tier)+' · '+contentText(language,decision.set.name)+' · '+countText(language,decision.set.equippedPieces+'/'+decision.set.totalPieces,gt("equipped"))}</Text>:null}
          </View>:null}
          {confirmRisk?<View style={s.risk}><Text style={s.riskTitle}>{gt("FINAL IMPROVEMENT")}</Text><Text style={s.riskText}>{gt("Confirm spending these materials at {percent}% success.",{percent:totalChancePct})}</Text></View>:null}
        </>}
      </>:gemPickerOpen?<>
        <Pressable accessibilityRole="button" onPress={()=>{if(busy)return;if(pendingGemAction){setPendingGemAction(null);return;}setGemPickerOpen(false);setSelectedGemId(null)}} disabled={busy} style={s.compactBack}><Text style={s.compactBackText}>{'‹  '+gt("Back to sockets")}</Text></Pressable>
        <View style={s.compactSectionRow}><Text style={s.section}>{activeSocketKind==='stat'?gt("Choose a Stat Gem"):gt("Choose an Effect Gem")}</Text></View>
        <Text style={s.compactHint}>{gt("Only gems you own are shown.")}</Text>
        {(showAllCandidates?candidates:candidates.slice(0,4)).map(gem=>{
          const meta=canonicalGemMetaV1(gem.id),gemRarity=rarityMeta(itemRarity(gem)),rec=meta&&activeSocketKind==='effect'?recommendations.find(row=>row.family.familyId===meta.familyId):undefined;
          const recommended=Boolean(rec&&rec.score>0);
          const perfected=gem.id===equippedGemId&&(currentRollPercent??100)>=GEM_ROLL_MAX_PERCENT_V1;
          const oldGemReroll=gem.id===equippedGemId&&!gemProgressionMeta(gem.id);
          const blocked=Boolean(perfected||oldGemReroll||(meta&&activeSocketKind==='effect'&&effectFamilyCopiesV1(state,meta.familyId,itemId)>=3));
          return <Pressable key={gem.id} accessibilityRole="button" accessibilityState={{selected:selectedGemId===gem.id,disabled:blocked||busy}} onPress={()=>{setSelectedGemId(gem.id);setPendingGemAction(null)}} disabled={blocked||busy} style={[s.compactCandidate,selectedGemId===gem.id&&s.compactCandidateSelected]}>
            <GemArtwork itemId={gem.id} size={44} framed={false}/>
            <View style={s.flex}><Text numberOfLines={1} style={[s.socketTitle,{color:gemRarity.color}]}>{socketGemTitle(language,gem.id)}</Text><Text style={s.compactCandidateMeta} numberOfLines={2}>{gemResultDetail(language,state,gem.id,itemId)+' · ×'+combinedQuantity(state,gem.id)}</Text>{recommended?<Text style={s.compactRecommended}>{'★ '+gt("Recommended")}</Text>:null}{gem.id===equippedGemId?<Text style={s.compactRecommended}>{gt("Equipped")}{perfected?' · '+gp('Maximum roll'):''}</Text>:null}{oldGemReroll?<Text style={s.missing}>{gp('Reroll unavailable')}</Text>:blocked&&!perfected?<Text style={s.missing}>{gt("Limit")}</Text>:null}</View>
            {perfected?<Text style={s.compactChooseMax}>MAX</Text>:<SelectMark state={gem.id===equippedGemId?'done':selectedGemId===gem.id?'on':'off'}/>}
          </Pressable>
        })}
        {candidates.length===0?<Text style={s.reason}>{activeSocketKind==='stat'?gt("No Stat Gems owned."):gt("No Effect Gems owned. Visit the Codex to find more.")}</Text>:null}
        {candidates.length>4?<Pressable accessibilityRole="button" accessibilityState={{expanded:showAllCandidates}} onPress={()=>setShowAllCandidates(v=>!v)} style={s.detailToggle}><Text style={s.detailToggleText}>{showAllCandidates?gt("Show fewer gems"):gt("See all owned gems")}</Text><Text style={s.detailToggleMark}>{showAllCandidates?'−':'+'}</Text></Pressable>:null}
        {selectedGem&&!pendingGemAction?<View style={s.compactPreview}><Text style={s.section}>{gt("Change preview")}</Text>
          <View style={s.compactPreviewRow}><Text style={s.compactPreviewBefore} numberOfLines={2}>{equippedGemId?socketGemTitle(language,equippedGemId):gt("Empty socket")}</Text><Text style={s.arrow}>→</Text><Text style={s.compactPreviewAfter} numberOfLines={2}>{socketGemTitle(language,selectedGem.id)}</Text></View>
          <Text style={s.meta}>{gemResultDetail(language,state,selectedGem.id,itemId)}</Text>
          {equippedGemId&&equippedGemId!==selectedGem.id?<Text style={s.rule}>{gt('The old gem is permanently destroyed when replaced.')}</Text>:null}
        </View>:null}
        {pendingGemAction&&(()=>{
          const current=itemDef(pendingGemAction.currentGemId),next=itemDef(pendingGemAction.gemId),canAffordFee=combinedQuantity(state,next.id)>0;
          return <View style={s.gemConfirm}>
            <Text style={s.gemConfirmTitle}>{pendingGemAction.kind==='reroll'?gp('Improve gem roll?'):gt("Replace gem?")}</Text>
            <View style={s.gemCompareArt}><GemArtwork itemId={current.id} size={44} framed={false}/><Text style={s.gemCompareArrow}>→</Text><GemArtwork itemId={next.id} size={44} framed={false}/><View style={s.flex}><Text style={s.gemConfirmText} numberOfLines={2}>{socketGemTitle(language,current.id)+' → '+socketGemTitle(language,next.id)}</Text><Text style={s.rule}>{pendingGemAction.kind==='reroll'?gp('One duplicate gem is consumed; the higher roll is kept.'):gt('The old gem is permanently destroyed. Replacements do not refund gems.')}</Text></View></View>
            <Text style={s.gemConfirmCompare}>{gemResultDetail(language,state,current.id,itemId,true)} → {gemResultDetail(language,state,next.id,itemId)}</Text>
            <Text style={[s.gemConfirmCost,!canAffordFee&&s.missing]}>{gt("Cost")+' · 1× '+socketGemTitle(language,next.id)}</Text>
            {!canAffordFee?<Text style={s.reason}>{gt("Not enough materials for this change.")}</Text>:null}
            <Text style={s.compactHint}>{gt("Confirm below to apply this change.")}</Text>
          </View>;
        })()}
      </>:<>
        <View style={s.compactSectionRow}><Text style={s.section}>{gt("Gem sockets")}</Text><Text style={s.socketCount}>{socketState.filled+'/'+capacity}</Text></View>
        {([{kind:'stat' as const,label:gt("Stat Gem"),gemId:socketState.statGemId},{kind:'effect' as const,label:gt("Effect Gem"),gemId:socketState.effectGemId}]).map(slot=>{
          const gem=slot.gemId?itemDef(slot.gemId):undefined;
          return <View key={slot.kind} style={s.compactSocket}>
            <Pressable accessibilityRole="button" style={s.compactSocketSelect} onPress={()=>openGemSelection(slot.kind)} disabled={busy}>
              {gem?<GemArtwork itemId={gem.id} size={46} framed={false}/>:<View style={s.compactEmptyGem}><SocketMark kind={slot.kind} size={30}/></View>}
              <View style={s.flex}><Text style={s.slotEyebrow}>{slot.label}</Text><Text numberOfLines={1} style={s.socketTitle}>{gem?socketGemTitle(language,gem.id):gt("Empty socket")}</Text><Text numberOfLines={2} style={s.compactCandidateMeta}>{gem?gemResultDetail(language,state,gem.id,itemId,true):slot.kind==='stat'?gt("Adds a stat bonus"):gt("Adds a combat effect")}</Text>
                {gem&&gemProgressionMeta(gem.id)?<GemRollQuality percent={slot.kind==='stat'?enhancement.statGemRollPercent:enhancement.effectGemRollPercent}/>:null}</View>
            </Pressable>
            <GameButton compact title={gem?gt("Change"):gt("Add gem")} disabled={busy} onPress={()=>openGemSelection(slot.kind)}/>
          </View>;
        })}

      </>}
    </ScrollView>
    {tab==='upgrade'&&!quote.maxed?<View style={s.actionFooter}>
      <GameButton title={confirmRisk?gt("Confirm attempt"):feedback?.kind==='upgrade_failure'?gt("Try again · ")+totalChancePct+'%':gt("Enhance to")+' +'+quote.targetRank} loading={busy} disabled={!canUpgrade} onPress={attempt}/>
      {!canUpgrade?<Text accessibilityLiveRegion="polite" style={s.reason}>{unavailable}</Text>:<Text style={s.compactFooterHint}>{gt("Rank protected on failure")}</Text>}
    </View>:null}
    {tab==='gems'&&gemPickerOpen&&pendingGemAction?(()=>{const pending=pendingGemAction;const affordable=combinedQuantity(state,pending.gemId)>0;return <View style={s.actionFooter}><View style={s.gemConfirmActions}><View style={s.flex}><GameButton title={gt("Cancel")} tone="secondary" disabled={busy} onPress={()=>setPendingGemAction(null)}/></View><View style={s.flex}><GameButton title={pending.kind==='reroll'?gp('Confirm reroll'):gt("Confirm replacement")} loading={busy} disabled={!affordable||busy} onPress={()=>void run(async()=>{await onReplace(pending.gemId);if(pending.kind==='reroll')setRerollNotice(gp('Gem consumed. Your best roll was kept.'));setPendingGemAction(null);setGemPickerOpen(false);setSelectedGemId(null)})}/></View></View></View>})():null}
    {tab==='gems'&&gemPickerOpen&&!pendingGemAction?<View style={s.actionFooter}>
      <GameButton title={selectedLegacyReroll?gp('Reroll unavailable'):selectedPerfected?gp('Maximum roll'):equippedGemId?(selectedGem?.id===equippedGemId?gp('Improve roll'):gt("Replace gem")):gt("Socket gem")} disabled={!selectedGem||selectedBlocked||busy} loading={busy} onPress={primaryGemAction}/>
    </View>:null}
  </GameModalSurface>;
}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({compactContext:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingTop:8,paddingHorizontal:spacing.sm},
compactContextText:{...typography.caption,color:C.muted},compactRankBadge:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900'},
compactBody:{gap:spacing.sm,paddingVertical:spacing.sm,paddingBottom:spacing.md},
compactRankPanel:{padding:spacing.sm,borderWidth:1,borderColor:equipmentColors.line,borderRadius:radii.sm,backgroundColor:equipmentColors.stage,gap:4},
compactRankRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
compactRankText:{fontSize:25,fontWeight:'900',color:equipmentColors.goldSoft},compactRankAside:{...typography.caption,color:C.muted},
compactStatGrid:{flexDirection:'row',gap:spacing.sm},compactStatTile:{flex:1,minWidth:0,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2,alignItems:'center',paddingVertical:spacing.sm,gap:2},
compactStatLabel:{...typography.caption,color:C.muted,fontWeight:'900'},compactStatValue:{...typography.title,color:C.good,fontWeight:'900'},compactStatRange:{fontSize:11,color:C.muted,textAlign:'center'},
compactChance:{flexDirection:'row',alignItems:'center',gap:spacing.md,borderWidth:1,borderColor:C.good,borderRadius:radii.sm,backgroundColor:C.goodSurface,padding:spacing.sm},
compactChancePct:{fontSize:26,fontWeight:'900',color:C.good},compactChanceTitle:{...typography.bodyStrong,color:C.text},compactChanceNote:{...typography.caption,color:C.muted},
compactSectionRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},compactStatus:{...typography.caption,fontWeight:'800'},
compactCostGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:6},
compactCostTile:{width:'49%',minHeight:60,flexDirection:'row',alignItems:'center',gap:5,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},compactCostMissing:{borderColor:C.bad},
compactCostName:{...typography.caption,color:C.text,fontWeight:'800'},compactCostCount:{...typography.caption,color:C.muted},
compactGoldArt:{width:30,height:30,borderRadius:6,alignItems:'center',justifyContent:'center',backgroundColor:equipmentColors.selected,borderWidth:1,borderColor:equipmentColors.gold},
compactDetails:{gap:spacing.sm,padding:spacing.sm,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:radii.sm},
compactBack:{minHeight:touchTargetPreferred,justifyContent:'center'},compactBackText:{...typography.bodyStrong,color:C.info},
compactHint:{...typography.caption,color:C.muted},compactCandidate:{flexDirection:'row',alignItems:'center',gap:spacing.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,borderRadius:radii.sm,padding:spacing.sm,minHeight:65},
compactCandidateSelected:{borderColor:C.info,borderWidth:2,backgroundColor:C.infoSurface},compactCandidateMeta:{...typography.caption,color:C.muted},compactRecommended:{...typography.caption,color:C.good,fontWeight:'800'},compactChooseMax:{...typography.caption,color:C.info,fontWeight:'800'},
compactPreview:{gap:5,padding:spacing.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,borderRadius:radii.sm},
compactPreviewRow:{flexDirection:'row',alignItems:'center',gap:5},compactPreviewBefore:{flex:1,...typography.caption,color:C.muted},compactPreviewAfter:{flex:1,...typography.bodyStrong,color:C.good},
compactSocket:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
compactSocketSelect:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:58},
gemRollMeter:{gap:4,marginTop:4},gemRollLabel:{fontSize:11,lineHeight:14,color:C.info,fontWeight:'800'},
gemRollTicks:{flexDirection:'row',gap:3,maxWidth:164},gemRollTick:{flex:1,height:4,borderRadius:3,backgroundColor:C.line},gemRollTickFilled:{backgroundColor:C.info},gemRollTickPerfect:{backgroundColor:C.good},
compactEmptyGem:{width:46,height:46,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderStyle:'dashed',borderColor:C.line},

headerGlyphs:{flexDirection:'row',gap:4},headerGlyph:{width:44,minWidth:44,minHeight:44,paddingHorizontal:4},
compactFooterHint:{...typography.caption,color:C.muted,textAlign:'center'},
card:{maxWidth:620,backgroundColor:equipmentColors.panel,borderWidth:2},socketSelect:{flex:1,flexDirection:'row',alignItems:'center',gap:spacing.sm,minWidth:0,minHeight:52},socketSelectionMark:{fontSize:18,fontWeight:'900',color:C.info},completedPanel:{padding:spacing.md,alignItems:'center',gap:4,backgroundColor:C.goodSurface,borderWidth:1,borderColor:C.good,borderRadius:radii.sm},completedTitle:{...typography.bodyStrong,color:C.good,fontWeight:'900'},scroll:{flexShrink:1,minHeight:0},actionFooter:{borderTopWidth:1,borderTopColor:C.line,paddingTop:spacing.sm,paddingBottom:spacing.xs,gap:4},priceStrip:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm,flexWrap:'wrap',paddingVertical:spacing.sm},priceText:{...typography.bodyStrong,color:C.text,flexShrink:1},detailToggle:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:spacing.sm,borderRadius:radii.sm,backgroundColor:C.panel2},detailToggleText:{...typography.caption,color:C.info,fontWeight:'800'},detailToggleMark:{fontSize:22,color:C.info,fontWeight:'800'},socketSelected:{borderColor:C.info,borderWidth:2,backgroundColor:C.infoSurface},flex:{flex:1,minWidth:0},meta:{...typography.caption,color:C.muted,textTransform:'capitalize'},setContext:{marginTop:spacing.sm,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:equipmentColors.line,backgroundColor:equipmentColors.stage,borderRadius:radii.sm},setName:{...typography.bodyStrong,color:equipmentColors.goldSoft},setSource:{...typography.caption,color:C.muted,maxWidth:'44%',textAlign:'right'},artFallback:{width:48,height:48,borderWidth:1,alignItems:'center',justifyContent:'center',backgroundColor:C.bg},tabs:{flexDirection:'row',marginTop:spacing.md,borderBottomWidth:1,borderBottomColor:equipmentColors.line},tab:{flex:1,minHeight:touchTargetPreferred,alignItems:'center',justifyContent:'center'},tabOn:{borderBottomWidth:3,borderBottomColor:equipmentColors.selectedLine,backgroundColor:C.selection},tabText:{...typography.caption,color:C.muted,fontWeight:'900'},tabTextOn:{color:equipmentColors.selectedLine},body:{gap:spacing.sm,paddingVertical:spacing.md,paddingBottom:spacing.xl},rankPanel:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:spacing.lg,padding:spacing.md,borderWidth:1,borderColor:equipmentColors.line,backgroundColor:equipmentColors.stage},rankNow:{fontSize:34,lineHeight:40,fontWeight:'900',color:C.text},rankNext:{fontSize:34,lineHeight:40,fontWeight:'900',color:equipmentColors.goldSoft},rankMiddle:{alignItems:'center'},rankLabel:{fontSize:11,color:C.muted,fontWeight:'900'},rankArrow:{fontSize:20,color:equipmentColors.gold},rankSteps:{height:8,flexDirection:'row',gap:3},rankStep:{flex:1,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},rankStepFilled:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selectedLine},rankStepNext:{borderColor:equipmentColors.gold,backgroundColor:equipmentColors.selected},stats:{borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},statRow:{minHeight:38,flexDirection:'row',alignItems:'center',paddingHorizontal:spacing.md,borderBottomWidth:1,borderBottomColor:C.line},statLabel:{...typography.body,color:C.muted,flex:1},statCurrent:{...typography.bodyStrong,color:C.text,minWidth:46,textAlign:'right'},arrow:{fontSize:20,color:C.muted,paddingHorizontal:spacing.sm},statNext:{...typography.bodyStrong,color:C.good,minWidth:46},section:{...typography.caption,color:equipmentColors.goldSoft,fontWeight:'900'},chanceHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},chanceValue:{...typography.title,color:equipmentColors.gold},track:{height:10,borderWidth:1,borderColor:C.line,backgroundColor:C.bg,overflow:'hidden',position:'relative'},trackBase:{position:'absolute',left:0,top:0,bottom:0,backgroundColor:equipmentColors.selectedLine},trackPity:{position:'absolute',top:0,bottom:0,backgroundColor:C.info},chanceBreakdown:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:spacing.sm},baseChance:{...typography.caption,color:C.muted,fontWeight:'800'},pity:{...typography.caption,color:C.muted,fontWeight:'800'},pityActive:{color:C.info},resultMoment:{borderWidth:1,borderLeftWidth:4,borderRadius:radii.md,padding:spacing.sm,gap:4},resultTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},resultTitle:{...typography.bodyStrong,fontWeight:'900'},resultRank:{...typography.title,fontWeight:'900'},resultCopy:{...typography.caption,color:C.text},gemResult:{borderWidth:1,borderLeftWidth:4,borderRadius:radii.md,padding:spacing.sm,gap:4,backgroundColor:C.panel2},gemResultBody:{flexDirection:'row',alignItems:'center',gap:spacing.sm},gemSlotLabel:{...typography.caption,fontWeight:'900'},gemResultName:{...typography.bodyStrong,color:C.text,fontWeight:'900'},gemConfirm:{gap:spacing.xs,padding:spacing.sm,borderWidth:1,borderColor:C.warning,borderRadius:radii.md,backgroundColor:C.warningSurface},gemConfirmTitle:{...typography.caption,color:C.warning,fontWeight:'900'},gemCompareArt:{flexDirection:'row',alignItems:'center',gap:8},gemCompareArrow:{fontSize:18,color:C.warning,fontWeight:'900'},gemConfirmText:{...typography.bodyStrong,color:C.text},gemConfirmCompare:{...typography.caption,color:C.info,fontWeight:'800'},gemConfirmCost:{...typography.caption,color:C.warning,fontWeight:'800'},gemConfirmActions:{flexDirection:'row',gap:spacing.sm},costs:{borderWidth:1,borderColor:C.line},costRow:{minHeight:40,flexDirection:'row',alignItems:'center',paddingHorizontal:spacing.md,borderBottomWidth:1,borderBottomColor:C.line},costLabel:{...typography.body,color:C.text,flex:1},costValue:{...typography.bodyStrong,color:C.text},costMark:{width:24,textAlign:'right',fontWeight:'900'},ready:{color:C.good},missing:{color:C.bad},rule:{...typography.caption,color:C.muted},reason:{...typography.caption,color:C.warning,textAlign:'center'},risk:{padding:spacing.sm,borderWidth:1,borderColor:C.warning,backgroundColor:C.warningSurface},riskTitle:{...typography.caption,color:C.warning,fontWeight:'900'},riskText:{...typography.caption,color:C.text},socketSummary:{flexDirection:'row',justifyContent:'space-between'},socketCount:{...typography.bodyStrong,color:equipmentColors.gold},socket:{minHeight:76,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderWidth:1,padding:spacing.sm,backgroundColor:C.panel2},socketKind:{width:42,height:42,borderWidth:1,borderRadius:radii.sm,alignItems:'center',justifyContent:'center'},socketKindText:{fontSize:11,fontWeight:'900'},slotEyebrow:{fontSize:11,lineHeight:14,color:C.muted,fontWeight:'900'},gemOption:{minHeight:68,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line,paddingVertical:spacing.sm},gem:{width:40,height:40,alignItems:'center',justifyContent:'center',borderWidth:1,backgroundColor:C.bg,transform:[{rotate:'45deg'}]},gemMark:{fontSize:20,transform:[{rotate:'-45deg'}]},socketTitle:{...typography.bodyStrong,color:C.text},codexRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm}});}
