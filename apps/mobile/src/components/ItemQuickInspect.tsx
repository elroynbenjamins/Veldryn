import {unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {accountText} from '../i18n/account';
import {equipmentSetBonusText} from '../i18n/equipment-set-bonus-text';
import {itemVendorSellGold} from '../core/equipment-vendor-value';
import {useGameplayText} from '../i18n/gameplay';
import {itemDetailText,itemDetailContent,type itemDetailRows} from '../i18n/item-details';
import {localizedItemName} from '../i18n/starter-item-names';
import {socketGemTitle} from '../i18n/socketed-gem-text';
import {localizedRecipeName} from '../i18n/crafting-recipe-names';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';

import {useEffect,useMemo,useState} from 'react';
import type {ReactNode} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {GameModalSurface} from './GameModalSurface';
import {StatHelpDisclosure,type StatHelpEntry} from './StatHelpDisclosure';
import {germanPercentSpacing,weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {GameState} from '../core/types';
import {itemInspectModel} from '../core/item-inspect';
import {companionMaterialUseLabels,resourceCodexEntryById} from '../core/resource-codex';
import {ResourceCodexDetailSheet} from '../screens/ResourceCodexScreen';
import {equipmentPouch} from '../core/equipment-pouch';
import {prioritizeItemSources,prioritizeItemUses} from '../core/item-source-display';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';
import {rollLuckLabel,rollMultiplierLabel,rollOutcomeRibbon} from '../core/equipment-roll-outcome';
import {craftedGearInstances} from '../core/crafted-gear-instances';
import {equipmentBonusCompactLine,equipmentBonusConfig,equipmentBonusRange} from '../core/equipment-bonus-rolls';
import {weaponBonusCompactLine,weaponBonusConfig,weaponBonusRange} from '../core/weapon-bonus-rolls';
import {bonusRollQualityRarity} from '../core/bonus-roll-quality';
import {StatIcon} from './StatIcon';
import {EquipmentSetStripes} from './EquipmentSetStripes';
import {gameplayAccentV2,identityTintV2} from '../theme/gameplay-identity-v2';
import {validateGatheringToolRoll,gatheringToolBonusBasisPoints} from '../core/gathering-tool-rolls';
import {gatheringToolDef} from '../content/gathering-tools';
import {gatheringToolContribution,gatheringToolPercent} from '../core/gathering-tool-presentation';
import {formatGameNumber} from '../core/number-format';
import {signedCombatPower} from '../core/combat-power';
import {displaySetBonusText,displayStat,displayStatPrecise} from '../core/stat-display';
import {equipmentCraftingPath} from '../core/equipment-crafting-path';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {ResourceArtwork} from './ResourceArtwork';
import {hasResourceArtwork} from '../theme/resource-assets';
import {GemArtwork} from './GemArtwork';
import {ItemArtwork} from './ItemArtwork';
import {GemSocketRows} from './GemSocketRows';
import {InventoryItemHeaderControls} from './InventoryItemHeaderControls';
import {hasGemArtworkV1,hasRawGemArtworkV1} from '../theme/gem-assets';
import {hasGemArtworkV2} from '../theme/gem-assets-v2';
import type {WorkingTowardDestination} from '../core/working-toward';

function signedPreviewStat(raw:number){const value=displayStat(raw);return value>0?'+'+value:String(value);}

function InspectArt({itemId,model}:{itemId:string;model:ReturnType<typeof itemInspectModel>}){
 const {gl,language}=useGameplayText();
  const C=useGameTheme(),item=model.item;
  if(item.type==='gear'&&hasEquipmentArtwork(item))return <EquipmentArtwork item={item} size={56} framed={false}/>;
  if(item.type==='tool')return <GatheringToolArtwork itemId={item.id} size={56} framed={false}/>;
  if(hasRawGemArtworkV1(item.id))return <GemArtwork itemId={item.id} size={56} framed={false}/>;
  if(hasGemArtworkV1(item.id))return <GemArtwork itemId={item.id} size={56} framed={false}/>;
  if(hasGemArtworkV2(item.id))return <GemArtwork itemId={item.id} size={56} framed={false}/>;
  if(hasResourceArtwork(item.id))return <ResourceArtwork itemId={item.id} size={56} framed={false}/>;
  return <View style={[art.fallback,{borderColor:model.rarity.color,backgroundColor:model.rarity.surface}]}><Text style={[art.symbol,{color:model.rarity.color}]}>{model.rarity.symbol}</Text><Text style={[art.fallbackText,{color:C.muted}]}>{itemDetailContent(language,item.type,gl).toLocaleUpperCase(language)}</Text></View>;
}

export function ItemQuickInspect({state,itemId,instanceId,source='inventory',onClose,onNavigate,actions,quickActions,disposalActions,favorite=false,locked=false,onToggleFavorite,onToggleLock}:{state:GameState;itemId:string|null;instanceId?:string|null;source?:'inventory'|'bank'|'equipment_pouch';onClose:()=>void;onNavigate?:(destination:WorkingTowardDestination)=>void;actions?:ReactNode;quickActions?:ReactNode;disposalActions?:ReactNode;favorite?:boolean;locked?:boolean;onToggleFavorite?:()=>void|Promise<unknown>;onToggleLock?:()=>void|Promise<unknown>}){
 const {gt,gl,language}=useGameplayText();
 const it=(key:keyof typeof itemDetailRows,params?:Record<string,string|number>)=>itemDetailText(language,key,params);
 const ui=(label:string,params?:Record<string,string|number>)=>equipmentPouchText(language,label,params);
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,height,fontScale}=useWindowDimensions(),effectiveTextScale=Math.max(fontScale,state.settings.textScale??1),compactHeader=width<390||effectiveTextScale>=1.25;
 const compactGermanTitle=language==='de'&&width<=380&&Math.max(fontScale,state.settings.textScale)<=1;
  // Very narrow screens stack the footer even at normal font scale. Keep
  // the entire inspector reachable instead of reserving an oversized footer.
  const scrollWholeSheet=width<345||height<650||effectiveTextScale>=1.25;
  const [sourceDisclosure,setSourceDisclosure]=useState<Record<string,boolean>>({}),[craftingDisclosure,setCraftingDisclosure]=useState<Record<string,boolean>>({}),[useLimits,setUseLimits]=useState<Record<string,number>>({}),[detailsOpen,setDetailsOpen]=useState(false),[disposalOpen,setDisposalOpen]=useState(false),[codexOpen,setCodexOpen]=useState(false);
  useEffect(()=>{setDetailsOpen(false);setDisposalOpen(false);setCodexOpen(false)},[itemId,instanceId,source]);
  const model=useMemo(()=>itemId?itemInspectModel(state,itemId,instanceId,source):undefined,[state,itemId,instanceId,source]);
  const craftPath=useMemo(()=>itemId&&model?.item.type==='gear'?equipmentCraftingPath(state,itemId):undefined,[state,itemId,model?.item.type]);
  // Where this exact copy landed among every roll its recipe can produce. Only a forged
  // copy with a recorded quality has a place there; see craftedCopyRoll for what has none.
  // Declared before the `!model` early return below: a hook that runs only once the
  // sheet has an item changes the hook count between renders and crashes React.
  const rollRibbon=useMemo(()=>{
    const roll=model?.copyRoll;
    if(!model||!roll||roll.luck===undefined)return undefined;
    const ribbon=rollOutcomeRibbon(model.item.id);
    return {lanes:ribbon.lanes,rarity:roll.rarity,total:roll.multiplier,
      pin:(ribbon.position(roll.multiplier)*100)+'%' as `${number}%`,luck:roll.luck};
  },[model]);
  if(!itemId||!model)return null;
  const item=model.item,rarity=model.rarity,upgrade=model.upgrade,sockets=model.sockets,gearDecision=model.gearDecision,nameColor=rarityNameColor(model.rarityId,C.dark,C.text);
  // Never show a speculative loadout delta for a nonspecific forged copy.
  // itemInspectModel verifies an exact receipt and runs the same equip projection
  // used by Compare & Swap; bank copies cannot be equipped directly.
  const canPreviewGear=item.type==='gear'&&!!gearDecision?.compatible&&!!gearDecision.previewAvailable
    &&(!!instanceId||model.craftedCopies===0);
  const isExactEquippedGear=item.type==='gear'&&source!=='bank'&&!!gearDecision?.alreadyEquipped
    &&(!!instanceId||model.craftedCopies===0);
  const visibleStatDeltas=gearDecision?([
    ['ATK',gearDecision.loadoutDelta.attack,'attack'],['DEF',gearDecision.loadoutDelta.defense,'defense'],['HP',gearDecision.loadoutDelta.hp,'health'],
  ] as const).filter(([,delta])=>displayStat(delta)!==0):[];
  const toolDef=item.type==='tool'?gatheringToolDef(item.id):undefined;
  const storedToolCopies=item.type==='tool'?state[source==='bank'?'bank':'inventory'].stacks
    .filter(stack=>stack.itemId===item.id&&!!stack.instanceId)
    .flatMap(stack=>{const copy=validateGatheringToolRoll(state.account.craftedGatheringToolInstances?.find(record=>record.id===stack.instanceId),stack.itemId);return copy?[copy]:[]}):[];
  const detailToolCopies=instanceId?storedToolCopies.filter(copy=>copy.id===instanceId):storedToolCopies;
  
  const storedGearCount=source==='equipment_pouch'?equipmentPouch(state).stacks.reduce((count,stack)=>count+(stack.itemId===itemId?stack.quantity:0),0):0;
  // Match Character tab: only the exact receipt and its mint-time rule version
  // can determine a historical roll range. Never use a default/current version.
  const isBonusRoll=(line:string)=>line.startsWith('Equipment roll · ')||line.startsWith('Weapon roll · ');
  const selectedCopy=item.type==='gear'&&instanceId?craftedGearInstances(state).find(copy=>copy.id===instanceId&&copy.itemId===item.id):undefined;
  const forgedCopy=!!selectedCopy;
  const equipmentVersion=selectedCopy?.equipmentBonusRollVersion,weaponVersion=selectedCopy?.weaponBonusRollVersion;
  const armorConfig=selectedCopy&&equipmentVersion!==undefined?equipmentBonusConfig(item.id,selectedCopy.rarity,equipmentVersion):undefined;
  const weaponConfig=selectedCopy&&weaponVersion!==undefined?weaponBonusConfig(item.id,selectedCopy.rarity,weaponVersion):undefined;
  const bonusRows=[
    ...(selectedCopy?.equipmentBonuses??[]).map(roll=>({line:equipmentBonusCompactLine(roll),stat:roll.stat,basisPoints:roll.basisPoints,range:armorConfig&&selectedCopy&&equipmentVersion!==undefined?equipmentBonusRange(armorConfig.tier,roll.stat,armorConfig.slot,selectedCopy.rarity,equipmentVersion):undefined})),
    ...(selectedCopy?.weaponBonuses??[]).map(roll=>({line:weaponBonusCompactLine(roll),stat:roll.stat,basisPoints:roll.basisPoints,range:weaponConfig&&selectedCopy&&weaponVersion!==undefined?weaponBonusRange(weaponConfig.tier,roll.stat,weaponVersion,selectedCopy.rarity):undefined})),
  ].map(({line,stat,range,basisPoints},id)=>{
    const match=/^([+-]\d+(?:\.\d+)?%)\s+(.+)$/.exec(line);
    const rollQuality=bonusRollQualityRarity(basisPoints,range);
    return {id,label:match?.[2]??line,stat,value:match?.[1]??'',basisPoints,range:rollQuality?range:undefined,rollQuality};
  });
  const toolHelpEntries:StatHelpEntry[]=[
    {id:'gatheringSpeed',label:gt('Gathering Speed')},
    ...(detailToolCopies.some(copy=>copy.bonus.stat==='rarity')?[{id:'gatheringRarity' as const,label:gt('Gathering Rarity Chance')}]:[]),
    ...(detailToolCopies.some(copy=>copy.bonus.stat==='xp')?[{id:'gatheringXp' as const,label:gl(toolDef?.skillId??'Skill')+' '+unitLabel(language,'XP')}]:[]),
    ...(detailToolCopies.length?[{id:'toolQuality' as const,label:'Q0–100'}]:[]),
  ];
  const traitLine=item.type==='gear'?item.passive?.trim():undefined;
  const otherEffectLines=model.effectLines.filter(line=>!isBonusRoll(line)&&(!traitLine||line!==traitLine)&&!(item.type==='tool'&&(line.includes(' · Q')||line.startsWith('Tool roll record unavailable'))));
  const gemEffectsUpFront=item.type==='gem'&&otherEffectLines.length>0;
  const sources=prioritizeItemSources(model.sources),uses=prioritizeItemUses(model.usedIn);
  const companionUses=item.type==='material'?companionMaterialUseLabels(item.id):[];
  const primarySource=sources[0],otherSources=sources.slice(1),otherSourcesOpen=!!sourceDisclosure[itemId];
  const craftingOpen=!!craftingDisclosure[itemId],useLimit=useLimits[itemId]??4,useRows=uses.slice(0,useLimit);
  const readyUses=uses.filter(row=>row.availability.status==='ready').length;
  // Quality is an exact-copy property, independent of rarity. Never invent
  // a quality for a template or a stack without a selected copy.
  const gearQuality=item.type==='gear'&&model.selectedQuality!==undefined&&Number.isFinite(model.selectedQuality)?Math.max(0,Math.min(100,model.selectedQuality)):undefined;
  const qualityColor=gearQuality===undefined?C.muted:gearQuality>=75?C.good:gearQuality>=40?C.info:C.warning;
  const gearAccent=gameplayAccentV2(C,'inventory'),gemAccent=gameplayAccentV2(C,'magic'),craftAccent=gameplayAccentV2(C,'crafting');
 const stackSockets=width<360||effectiveTextScale>1.2;
 // contentText returns the rarity word lowercased, which reads as a typo beside the
 // sheet's own "Rare · Q83". Capitalise the localised word rather than the key.
 const rarityWord=(label:string)=>{const text=contentText(language,label);
  return text?text.charAt(0).toLocaleUpperCase(language)+text.slice(1):text;};
  const gearTier=item.type==='gear'?Number(/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]??item.equipmentTier??0):0;
  const header=<View style={[s.hero,compactHeader&&s.heroCompact]}>
          <View style={[s.artBox,{borderColor:rarity.color,backgroundColor:rarity.surface},item.type==='gear'&&{width:64,height:64,borderWidth:rarity.borderWidth}]}><InspectArt itemId={itemId} model={model}/></View>
          <View style={[s.heroCopy,compactHeader&&s.heroCopyCompact]}>
            {item.type==='gear'?<View style={s.gearIdentityMeta}>
              <Text style={[s.rarity,{color:rarityNameColor(model.rarityId,C.dark,C.muted)}]}>{rarity.symbol+' '+contentText(language,rarity.label)}</Text>
              {gearTier>=1&&gearTier<=9?<View style={s.tierTag}><Text style={s.tierTagText}>T{gearTier}</Text></View>:null}
            </View>:<Text style={[s.rarity,{color:rarity.color}]}>{rarity.symbol+' '+contentText(language,rarity.label).toLocaleUpperCase(language)+(model.selectedQuality!==undefined?' · Q'+model.selectedQuality:'')+' · '+contentText(language,item.type).toLocaleUpperCase(language)}</Text>}
            <Text numberOfLines={language==='de'?undefined:2} style={[s.name,compactGermanTitle&&s.compactGermanTitle,{color:nameColor}]}>{localizedItemName(language,item.id)+(upgrade?.rank?' +'+upgrade.rank:'')}</Text>
            <Text numberOfLines={2} style={s.owned}>{item.type==='gear'?(source==='bank'?gt('Bank'):gl('Gear'))+' '+formatGameNumber(source==='bank'?model.bankQuantity:source==='equipment_pouch'?storedGearCount:model.inventoryQuantity,state.settings.numberMode,language)+' · '+(state.character?.name??gl('Character')):gl('Carried')+' '+formatGameNumber(model.inventoryQuantity,state.settings.numberMode,language)+' · '+gt('Bank')+' '+formatGameNumber(model.bankQuantity,state.settings.numberMode,language)}</Text>
            {gearQuality!==undefined?<View style={s.qualityRow} accessible={true} accessibilityRole="progressbar" accessibilityLabel={gl('Quality')} accessibilityValue={{min:0,max:100,now:gearQuality}}>
              <Text style={s.qualityLabel}>{gl('Quality')}</Text>
              <View style={s.qualityTrack}><View style={[s.qualityFill,{width:`${gearQuality}%`,backgroundColor:qualityColor}]}/></View>
              <Text style={[s.qualityNumber,{color:qualityColor}]}>{gearQuality}/100</Text>
            </View>:null}
            {isExactEquippedGear?<View style={s.equippedPill}><Text style={s.equippedPillText}>{gt('Equipped').toLocaleUpperCase(language)}</Text></View>:null}
          </View>
          <View style={[s.heroControls,compactHeader&&s.heroControlsCompact]}><InventoryItemHeaderControls favorite={favorite} locked={locked} onFavorite={onToggleFavorite} onLock={onToggleLock} onClose={onClose}/></View>
        </View>;
  const footer=(quickActions||disposalActions)?<View style={s.quickFooter}>
    <View style={s.footerActionRow}>
      <View style={s.flex}>{quickActions}</View>
      {disposalActions&&item.type==='gear'?<Pressable accessibilityRole="button" accessibilityLabel={gl('Sell copy')+' / '+gl('Salvage copy')} accessibilityState={{expanded:disposalOpen}} onPress={()=>setDisposalOpen(value=>!value)} style={({pressed})=>[s.overflowButton,disposalOpen&&{borderColor:C.accent},pressed&&s.pressed]}><Text style={s.overflowMark}>{disposalOpen?'×':'⋯'}</Text></Pressable>:null}
    </View>
    {disposalActions&&(item.type!=='gear'||disposalOpen)?<View style={s.footerDisposal}>{disposalActions}</View>:null}
  </View>:null;
  return <GameModalSurface visible={true} reduceMotion={state.settings.reduceMotion} onClose={onClose}
    backdropLabel={gt("Close item quick inspect")} surfaceStyle={s.sheet}>
        {!scrollWholeSheet?header:null}
        <ScrollView style={[s.scroll,scrollWholeSheet&&s.wholeScroll]} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
          {scrollWholeSheet?header:null}
          <View style={s.content}>
          {canPreviewGear&&gearDecision?<View style={s.gearSummary} accessibilityLabel={ui("EQUIPMENT IMPACT")}>
            <View style={s.gearSummaryHead}>
              <Text style={s.statHeading}>{ui("EQUIPMENT IMPACT")}</Text>
              <Text style={s.gearSummaryTarget}>{gearDecision.alreadyEquipped?gt('Equipped'):gearDecision.replaces?localizedItemName(language,gearDecision.replaces.itemId):gl('Empty slot')}</Text>
            </View>
            <View style={s.gearSummaryMetrics}>
              <Text style={[s.impactPower,{color:gearDecision.combatPower.delta>0?C.good:gearDecision.combatPower.delta<0?C.bad:C.muted}]}>{signedCombatPower(gearDecision.combatPower.delta,language)} CP</Text>
            </View>
            {visibleStatDeltas.map(([label,delta,icon])=><View key={label} style={s.impactStat}><StatIcon kind={icon} size={16}/><Text style={s.bonusLabel}>{gl(label==='ATK'?'Attack':label==='DEF'?'Defense':'Max HP')}</Text><Text style={[s.bonusValue,{color:delta>0?C.good:C.bad}]}>{signedPreviewStat(delta)}</Text></View>)}
            {gearDecision.alreadyEquipped?<Text style={s.gearSummaryNote}>{gt('Currently equipped · loadout change is zero.')}</Text>:null}
          </View>:null}
          {item.type==='gear'&&(!canPreviewGear||gearDecision?.alreadyEquipped)&&model.stats&&(model.stats.attack!==0||model.stats.defense!==0||model.stats.hp!==0)?<View style={s.statGroup}>
            <Text style={s.statHeading}>{gt("BASE STATS")}</Text>
            <View style={s.basePanel} accessibilityLabel={gt("Equipment base stats")}>
              {model.stats.attack!==0?<Stat label="ATK" value={model.stats.attack}/>:null}
              {model.stats.defense!==0?<Stat label="DEF" value={model.stats.defense}/>:null}
              {model.stats.hp!==0?<Stat label="HP" value={model.stats.hp}/>:null}
            </View>
          </View>:null}
          {rollRibbon?<View style={s.statGroup} accessibilityLabel={ui('WHERE THIS ROLL LANDED')}>
            <Text style={s.statHeading}>{ui('WHERE THIS ROLL LANDED')}</Text>
            <View style={s.ribbonPanel}>
              {rollRibbon.lanes.map(lane=>{
                const mine=lane.rarity===rollRibbon.rarity;
                const laneTone=lane.rarity==='common'?C.muted:C.dark?lane.color:rarityMeta(lane.rarity).lightTextColor;
                return <View key={lane.rarity} style={s.ribbonLane}>
                  <View style={s.ribbonName}>
                    <Text numberOfLines={1} style={[s.ribbonLabel,{color:laneTone,fontWeight:mine?'800':'600'}]}>{rarityWord(lane.label)}</Text>
                    {mine?<Text style={[s.ribbonYours,{color:C.bg,backgroundColor:laneTone}]}>{ui('Yours').toLocaleUpperCase(language)}</Text>:null}
                  </View>
                  <View style={s.ribbonRail}>
                    <View style={[s.ribbonBase,{backgroundColor:C.line}]}/>
                    {/* Each lane is what that rarity can roll, Q0 to Q100, on one shared scale. */}
                    <View style={[s.ribbonWindow,{left:(lane.start*100)+'%' as `${number}%`,width:(Math.max(.02,lane.end-lane.start)*100)+'%' as `${number}%`,
                      backgroundColor:laneTone,opacity:mine?1:.42}]}/>
                    {mine?<View style={[s.ribbonPin,{left:rollRibbon.pin,backgroundColor:C.text,borderColor:C.panel2}]}/>:null}
                  </View>
                </View>;
              })}
            </View>
            <Text style={s.note}>{ui('{multiplier} of base',{multiplier:germanPercentSpacing(language,rollMultiplierLabel(rollRibbon.total))})} · {ui('Better than {percent} of {rarity} crafts',{percent:germanPercentSpacing(language,rollLuckLabel(rollRibbon.luck)),rarity:rarityWord(rarityMeta(rollRibbon.rarity).label)})}</Text>
            <Text style={s.note}>{ui('Rarity picks the lane. Quality picks the place along it.')}</Text>
          </View>:null}
          {traitLine?<View style={s.statGroup}>
            <Text style={s.statHeading}>{item.type==='gear'?ui('INNATE TRAIT'):gt("TRAIT")}</Text>
            <View style={s.traitPanel}><Text style={s.traitText}>{contentText(language,traitLine)}</Text></View>
          </View>:null}
          {item.type==='gear'&&bonusRows.length>0?<View style={s.statGroup}>
            <Text style={s.statHeading}>{ui('RANDOM BONUS ROLLS')}</Text>
            <View style={s.bonusPanel}>
              {bonusRows.map(roll=><View key={roll.id} style={s.rollGroup}>
                <View style={s.bonusRow}>
                  <Text style={s.bonusLabel}>{weaponBonusStatText(language,roll.stat)}</Text>
                  <Text style={[s.bonusValue,{color:roll.rollQuality?rarityNameColor(roll.rollQuality,C.dark,C.muted):C.text}]}>{germanPercentSpacing(language,roll.value)}</Text>
                </View>
                {roll.range&&roll.rollQuality?<><View style={s.rollTrack} accessible={false}><View style={[s.qualityFill,{width:`${roll.range[0]===roll.range[1]?100:(roll.basisPoints-roll.range[0])/(roll.range[1]-roll.range[0])*100}%`,backgroundColor:rarityMeta(roll.rollQuality).color}]}/></View><Text style={s.note}>{gt('Bonus range')}: {germanPercentSpacing(language,'+'+(roll.range[0]/100).toFixed(1)+'%–+'+(roll.range[1]/100).toFixed(1)+'%')} · {contentText(language,rarityMeta(roll.rollQuality).label)}</Text></>:null}
              </View>)}
            </View>
          </View>:null}
          {gearDecision?.set?<View style={[s.setDecision,{backgroundColor:identityTintV2(C.panel2,gearAccent,.08),borderColor:identityTintV2(C.line,gearAccent,.4)}]}>
            <View style={s.gearSummaryHead}><Text style={[s.setName,{color:gearAccent}]}>{contentText(language,gearDecision.set.name)}</Text><Text style={s.setCount}>{(canPreviewGear?gearDecision.set.currentPieces+' → '+gearDecision.set.previewPieces:gearDecision.set.currentPieces)+' / '+gearDecision.set.required}</Text></View>
            <EquipmentSetStripes count={canPreviewGear?gearDecision.set.previewPieces:gearDecision.set.currentPieces} total={gearDecision.set.required} next={gearDecision.set.next?.pieces} accent={gearAccent} marker={gameplayAccentV2(C,'quests')} empty={C.lineStrong} label={contentText(language,gearDecision.set.name)}/>
            {gearDecision.set.active.map(row=><View key={row.pieces} style={s.setRuntimeRow}><Text style={[s.setRuntimePill,row.runtime==='live'?s.setRuntimeLive:s.setRuntimePending]}>{row.runtime==='live'?gt("LIVE"):it('HOOK')}</Text><Text style={[s.note,{flex:1}]}>{it('{pieces} pieces · {bonus}',{pieces:row.pieces,bonus:equipmentSetBonusText(language,displaySetBonusText(row.bonus),gl)})}</Text></View>)}
            {gearDecision.set.next?<Text style={s.setNext}>{it('Next · {pieces} pieces · {bonus}',{pieces:gearDecision.set.next.pieces,bonus:equipmentSetBonusText(language,displaySetBonusText(gearDecision.set.next.bonus),gl)})}</Text>:null}
          </View>:null}
          {gearDecision&&!gearDecision.compatible?<Text style={s.warningText}>{(state.character&&state.character.level<(item.requiredLevel??1)?gl('Requires level')+' '+(item.requiredLevel??1):gt("This item belongs to another class, so loadout impact cannot be previewed on this character."))}</Text>:null}
          {item.type==='gear'&&source==='bank'?<Text style={s.gearSummaryNote}>{ui('Withdraw to compare & equip.')}</Text>:item.type==='gear'&&model.craftedCopies>0&&!instanceId?<Text style={s.gearSummaryHint}>{gt('Choose a specific equipment copy to compare')}</Text>:null}
          {upgrade&&upgrade.rank>0?<View style={[s.setDecision,{backgroundColor:identityTintV2(C.panel2,craftAccent,.09),borderColor:identityTintV2(C.line,craftAccent,.4)}]}><View style={s.gearSummaryHead}><Text style={[s.statHeading,{color:craftAccent}]}>{gt("UPGRADE")}</Text><Text style={s.bodyStrong}>{it('Current +{rank}',{rank:upgrade.rank})}{upgrade.maxed?' · '+gt("MAXED"):''}</Text></View></View>:null}

          {sockets&&sockets.capacity>0&&<Section title={gt("SOCKETS")} accent={gemAccent}>
            <Text style={s.note}>{it('{filled}/{capacity} filled · 1 Stat + 1 Effect',{filled:sockets.filled,capacity:sockets.capacity})}</Text>
            {/* The same rows the Character screen shows, so a socket reads the same
                wherever the item was opened. Read-only here: this sheet cannot socket a gem. */}
            <GemSocketRows accent={gemAccent} stacked={stackSockets}
              rows={(['stat','effect'] as const).map(kind=>{
                const gem=gearDecision?.gems.find(entry=>entry.kind===kind),fallbackName=kind==='stat'?sockets.statGemName:sockets.effectGemName;
                return gem?{kind,gemId:gem.id,name:socketGemTitle(language,gem.id),label:contentText(language,gem.detail)}
                  :{kind,name:ui(kind==='stat'?'Stat Gem':'Effect Gem'),label:contentText(language,fallbackName)||ui('Empty')};
              })}/>
          </Section>}

          <View style={s.footerRow}><Text style={s.sell}>{it('Sell value · {gold} gold each',{gold:formatGameNumber(itemVendorSellGold(item),state.settings.numberMode,language)})}</Text>{item.classRestriction&&<Text style={s.classText}>{contentText(language,item.classRestriction.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,letter=>letter.toUpperCase()))}</Text>}</View>
          {item.type==='tool'&&actions?<View style={s.foodActions}>{actions}</View>:null}
          {/* A forged copy has no collapsed details, so what only its lines say (gathering rolls, level, salvage) is shown here. */}
          {forgedCopy&&otherEffectLines.length>0?<View>{otherEffectLines.map((line,index)=><Text key={index} style={s.note}>{'• '+contentText(language,line)}</Text>)}</View>:null}
          {/* A gem's whole point is its effect, so it is shown before the collapsed details. */}
          {gemEffectsUpFront?<Section title={gt("WHAT IT DOES")}>{otherEffectLines.map((line,index)=><Text key={index} style={s.body}>{'• '+contentText(language,line)}</Text>)}</Section>:null}
          {resourceCodexEntryById(item.id)?<><Pressable accessibilityRole="button" accessibilityLabel={accountText(language,'Resource Codex')} accessibilityState={{expanded:codexOpen}} onPress={()=>{setCodexOpen(value=>!value);setDetailsOpen(false);}} style={s.disclosure}><Text style={s.bodyStrong}>{accountText(language,'Resource Codex')} {codexOpen?'−':'›'}</Text></Pressable>{codexOpen?<ResourceCodexDetailSheet embedded key={item.id} state={state} itemId={item.id} onClose={()=>setCodexOpen(false)} onNavigateSource={onNavigate}/>:null}</>:null}
          {/* A forged copy drops the "How to get" disclosure: by the time a player is holding one,
              where it came from is the one thing they already know. Gear without a copy record
              (dungeon, starter) and every other item type keep it. */}
          {!forgedCopy&&(item.type!=='gear'||!!craftPath||sources.length>0||uses.length>0||otherEffectLines.length>0)?<Pressable accessibilityRole="button" accessibilityLabel={item.type==='gear'?gt("HOW TO GET"):ui('Details & sources')} accessibilityState={{expanded:detailsOpen}} onPress={()=>{setDetailsOpen(value=>!value);setCodexOpen(false);}} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
            <Text style={s.disclosureText}>{item.type==='gear'?gt("HOW TO GET"):ui('Details & sources')}</Text><Text style={s.disclosureMark}>{detailsOpen?'−':'+'}</Text>
          </Pressable>:null}
          {detailsOpen&&!forgedCopy&&<>
          {((otherEffectLines.length>0&&!gemEffectsUpFront)||companionUses.length>0||(model.craftedCopies>1&&item.type==='gear'&&!gearDecision?.alreadyEquipped))&&<Section title={gt("WHAT IT DOES")}>{model.craftedCopies>1&&item.type==='gear'&&!gearDecision?.alreadyEquipped?<Text style={s.note}>{gt("Choose a specific equipment copy to compare")}</Text>:null}{gemEffectsUpFront?null:otherEffectLines.map((line,index)=><Text key={index} style={s.body}>{'• '+contentText(language,line)}</Text>)}{companionUses.map(use=><Text key={use} style={s.body}>{'• '+contentText(language,use)}</Text>)}</Section>}
          {toolDef?<Section title={gt('GATHERING TOOL DETAILS')}>
            <StatHelpDisclosure key={itemId+':'+instanceId+':tool'} label={gt('Gathering Speed')} entries={toolHelpEntries}/>
            {(detailToolCopies.length?detailToolCopies:instanceId?[]:[undefined]).map((copy,index)=>{
              const breakdown=gatheringToolContribution(toolDef,copy);
              const rarityChange=(breakdown.rarityAdjustmentPercent>=0?'+':'')+gatheringToolPercent(breakdown.rarityAdjustmentPercent);
              const qualityChange=(breakdown.qualityAdjustmentPercent>=0?'+':'')+gatheringToolPercent(breakdown.qualityAdjustmentPercent);
              return <View key={copy?.id??'legacy'} style={{gap:3}}>
                {detailToolCopies.length>1?<Text style={s.bodyStrong}>{gt('Tool {number}',{number:index+1})} · {copy?contentText(language,rarityMeta(copy.rarity).label)+' · Q'+copy.quality:gt('Legacy tool')}</Text>:null}
                <Text style={s.bodyStrong}>{gt('Tier gathering speed')} · +{gatheringToolPercent(breakdown.adjustedBasePercent)}%</Text>
                <Text style={s.note}>{gt('Tier base {base}% · Rarity {rarity} pp · Quality {quality} pp',{base:gatheringToolPercent(breakdown.basePercent),rarity:rarityChange,quality:qualityChange})}</Text>
                {copy?<Text style={s.note}>{gt('Bonus stat roll')} · +{gatheringToolPercent(gatheringToolBonusBasisPoints(copy)/100)}% {copy.bonus.stat==='xp'?gl(toolDef.skillId)+' '+unitLabel(language,'XP'):gt(copy.bonus.stat==='speed'?'Gathering Speed':'Gathering Rarity Chance')}</Text>:<Text style={s.note}>{gt('Legacy tool · No bonus stat roll')}</Text>}
              </View>;
            })}
            {instanceId&&detailToolCopies.length===0?<Text style={s.note}>{gt('Tool roll record unavailable · no bonus is assumed.')}</Text>:null}
            <Text style={s.note}>{gt('Each tier contributes gathering speed. Rolled speed bonuses apply separately to remaining action time, subject to the gathering speed cap.')}</Text>
          </Section>:null}
          {craftPath&&<Section title={gt("CRAFTING PATH")}><View style={s.compareLine}><View style={s.flex}><Text style={s.bodyStrong}>{craftPath.tier?craftPath.tier+' · ':''}{localizedRecipeName(language,craftPath.recipe)}</Text><Text style={s.note}>{it('{skill} · Character Lv {level} · {gold} gold',{skill:gl(craftPath.skillLabel),level:craftPath.characterLevel,gold:formatGameNumber(craftPath.gold,state.settings.numberMode,language)})}</Text>{craftPath.region&&<Text style={s.note}>{contentText(language,craftPath.region)+(craftPath.path?' · '+contentText(language,craftPath.path):'')}</Text>}</View><Text style={[s.craftState,craftPath.canCraftNow?s.craftReady:s.craftBlocked]}>{craftPath.canCraftNow?gt("Ready").toLocaleUpperCase(language):it('BLOCKERS: {count}',{count:craftPath.blockers.length})}</Text></View>{craftPath.blockers.filter(blocker=>blocker.kind!=='material').map((blocker,index)=>blocker.destination&&onNavigate&&blocker.availability?.canNavigate?<Pressable key={blocker.kind+index} accessibilityRole="button" accessibilityLabel={contentText(language,blocker.label)} onPress={()=>onNavigate(blocker.destination!)} style={({pressed})=>[s.actionRow,pressed&&s.pressed]}><View style={s.flex}><Text style={s.bodyStrong}>{contentText(language,blocker.label)}</Text><Text style={s.note}>{contentText(language,blocker.detail)}</Text></View><View style={s.actionMeta}>{blocker.availability&&<AvailabilityPill status={blocker.availability.status} label={blocker.availability.label}/>}<Text style={s.openMark}>{gt("Open ›").toLocaleUpperCase(language)}</Text></View></Pressable>:<View key={blocker.kind+index} style={s.blockerRow}><Text style={s.bodyStrong}>{contentText(language,blocker.label)}</Text><Text style={s.note}>{contentText(language,blocker.detail)}</Text></View>)}<Text style={s.sectionMini}>{gt("Materials").toLocaleUpperCase(language)}</Text>{craftPath.ingredients.map(ingredient=>{const missing=ingredient.missing>0;return missing&&onNavigate&&ingredient.availability.canNavigate?<Pressable key={ingredient.itemId} accessibilityRole="button" accessibilityLabel={it('Find {item}',{item:localizedItemName(language,ingredient.itemId)})} onPress={()=>onNavigate(ingredient.source)} style={({pressed})=>[s.actionRow,pressed&&s.pressed]}><View style={s.flex}><Text style={s.bodyStrong}>{localizedItemName(language,ingredient.itemId)+' · '+ingredient.owned+'/'+ingredient.required}</Text><Text style={s.note}>{it('{count} missing · {source}',{count:ingredient.missing,source:contentText(language,ingredient.source.detail)})}</Text></View><View style={s.actionMeta}><AvailabilityPill status={ingredient.availability.status} label={ingredient.availability.label}/><Text style={s.openMark}>{gt("Open ›").toLocaleUpperCase(language)}</Text></View></Pressable>:<View key={ingredient.itemId} style={s.materialReadyRow}><View style={s.flex}><Text style={s.bodyStrong}>{localizedItemName(language,ingredient.itemId)}</Text><Text style={s.note}>{it('{owned}/{required} owned',{owned:ingredient.owned,required:ingredient.required})}</Text></View><Text style={missing?s.materialMissing:s.materialReady}>{missing?gt("Missing").toLocaleUpperCase(language):gt("Ready").toLocaleUpperCase(language)}</Text></View>})}</Section>}

          {sources.length>0?<Section title={gt("HOW TO GET")+(sources.length?' · '+sources.length:'')}>{primarySource?<><SourceRow source={primarySource} primary onNavigate={onNavigate}/>{otherSources.length?<><Pressable accessibilityRole="button" accessibilityState={{expanded:otherSourcesOpen}} accessibilityLabel={it(otherSourcesOpen?'Hide other sources for {item}':'Show other sources for {item}',{item:localizedItemName(language,item.id)})} onPress={()=>setSourceDisclosure(value=>({...value,[itemId]:!value[itemId]}))} style={({pressed})=>[s.sourceDisclosure,pressed&&s.pressed]}><Text style={s.sourceDisclosureText}>{it('Other sources · {count}',{count:otherSources.length})}</Text><Text style={s.sourceDisclosureMark}>{otherSourcesOpen?'−':'+'}</Text></Pressable>{otherSourcesOpen?<View style={s.otherSourceList}>{otherSources.map((source,index)=><SourceRow key={source.kind+':'+source.title+':'+index} source={source} onNavigate={onNavigate}/>)}</View>:null}</>:null}</>:<Text style={s.note}>{gt("No repeatable source is catalogued for this item yet. It may come from a quest, event, one-time reward, or future content.")}</Text>}</Section>:null}

          {uses.length>0?<Section title={gt("USED IN CRAFTING")+(model.usedIn.length?' · '+model.usedIn.length:'')}>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:craftingOpen}} accessibilityLabel={craftingOpen?gt('Hide crafting uses'):gt('Show crafting uses')} onPress={()=>setCraftingDisclosure(value=>({...value,[itemId]:!value[itemId]}))} style={({pressed})=>[s.sourceDisclosure,pressed&&s.pressed]}><Text style={s.sourceDisclosureText}>{model.usedIn.length?(craftingOpen?gt('Hide recipes'):readyUses>0?gt('{count} available recipes',{count:readyUses}):gt('Show recipes · {count}',{count:model.usedIn.length})):gt('Not currently used as a crafting ingredient.')}</Text><Text style={s.sourceDisclosureMark}>{craftingOpen?'−':'+'}</Text></Pressable>
            {craftingOpen&&<>{useRows.length?useRows.map((recipe,index)=>recipe.isRecipeUnlock
              ?<View key={recipe.recipeId} style={[s.recipeRow,s.craftingUseRow]}>
                <ItemArtwork itemId={recipe.outputItemId} size={42}/>
                <View style={s.flex}>
                  <Text style={s.bodyStrong}>{contentText(language,recipe.outputName)}</Text>
                  <Text style={s.note}>{gl(recipe.skill)+' · '+gt('Level {value}',{value:recipe.level})}</Text>
                  {recipe.availability.status!=='ready'&&<Text style={s.availabilityDetail}>{contentText(language,recipe.availability.detail)}</Text>}
                </View>
                <View style={s.actionMeta}>
                  <AvailabilityPill status={recipe.availability.status} label={recipe.availability.label}/>
                  {onNavigate&&recipe.availability.canNavigate
                    ?<Pressable accessibilityRole="button" accessibilityLabel={it('Open {name}',{name:recipe.outputName})} accessibilityHint={contentText(language,recipe.navigation.detail)} onPress={()=>onNavigate(recipe.navigation)} style={({pressed})=>[s.craftingUseButton,pressed&&s.pressed]}><Text style={s.craftingUseButtonText}>{gt("View recipe ›")}</Text></Pressable>
                    :null}
                </View>
              </View>
              :onNavigate?<Pressable key={recipe.recipeId+':'+index} accessibilityRole="button" accessibilityLabel={it('Open {name}',{name:recipe.name})} accessibilityHint={contentText(language,recipe.navigation.detail)} onPress={()=>onNavigate(recipe.navigation)} style={({pressed})=>[s.recipeRow,s.actionRow,pressed&&s.pressed]}><View style={s.flex}><Text style={s.bodyStrong}>{contentText(language,recipe.name)}</Text><Text style={s.note}>{it('{skill} Lv {level} · needs {quantity}',{skill:gl(recipe.skill),level:recipe.level,quantity:recipe.quantity})}</Text>{recipe.availability.status!=='ready'&&<Text style={s.availabilityDetail}>{contentText(language,recipe.availability.detail)}</Text>}</View><View style={s.actionMeta}><AvailabilityPill status={recipe.availability.status} label={recipe.availability.label}/><Text style={s.openMark}>{gt("Open ›").toLocaleUpperCase(language)}</Text></View></Pressable>
              :<View key={recipe.recipeId+':'+index} style={s.recipeRow}><View style={s.flex}><Text style={s.bodyStrong}>{contentText(language,recipe.name)}</Text><Text style={s.note}>{it('{skill} Lv {level} · needs {quantity}',{skill:gl(recipe.skill),level:recipe.level,quantity:recipe.quantity})}</Text></View></View>)
              :<Text style={s.note}>{gt("Not currently used as a crafting ingredient.")}</Text>}
            {uses.length>0?<Text style={s.note}>{readyUses>0?gt('{count} available recipes',{count:readyUses}):gt('Check recipe requirements below.')}</Text>:null}
          {uses.length>4?<Pressable accessibilityRole="button"
           accessibilityLabel={useLimit>=uses.length?gt('Show fewer crafting uses'):gt('Show more crafting uses')}
           accessibilityState={{expanded:useLimit>4}}
           onPress={()=>setUseLimits(previous=>({...previous,[itemId]:useLimit>=uses.length?4:Math.min(uses.length,useLimit+4)}))}
           style={({pressed})=>[s.sourceDisclosure,pressed&&s.pressed]}>
            <Text style={s.sourceDisclosureText}>{useLimit>=uses.length?gt('Show fewer recipes'):gt('Show more recipes · {count}',{count:uses.length-useRows.length})}</Text>
            <Text style={s.sourceDisclosureMark}>{useLimit>=uses.length?'−':'+'}</Text>
           </Pressable>:null}</>}</Section>:null}
          </>}
          {item.type!=='tool'&&actions?<View style={s.foodActions}>{actions}</View>:null}
        </View>
          {scrollWholeSheet?footer:null}
         </ScrollView>
         {!scrollWholeSheet?footer:null}
   </GameModalSurface>;
}
function Section({title,children,accent}:{title:string;children:ReactNode;accent?:string}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <View style={s.section}><Text style={[s.sectionTitle,accent?{color:accent}:undefined]}>{title}</Text>{children}</View>}
function Stat({label,value}:{label:'ATK'|'DEF'|'HP';value:number}){const {gl}=useGameplayText();const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);const kind=label==='ATK'?'attack':label==='DEF'?'defense':'health';return <View accessible accessibilityLabel={gl(label==='ATK'?'Attack':label==='DEF'?'Defense':'Max HP')+' '+displayStatPrecise(value)} style={s.baseIconStat}><StatIcon kind={kind} size={20}/><Text style={s.baseValue}>{displayStatPrecise(value)}</Text></View>}
function SourceRow({source,primary=false,onNavigate}:{source:ReturnType<typeof itemInspectModel>['sources'][number];primary?:boolean;onNavigate?:(destination:WorkingTowardDestination)=>void}){
 const {gt,gl,language}=useGameplayText();
 const it=(key:keyof typeof itemDetailRows,params?:Record<string,string|number>)=>itemDetailText(language,key,params);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),typeLabel=source.typeLabel??(source.kind==='combat'?gt("Monster Drop"):source.kind==='crafting'?gt("Crafting"):source.kind==='gathering'?gt("Gathering"):source.kind==='dungeon'?gt("Dungeon"):gt("Starting"));
 const content=<><View style={[s.sourceDot,{backgroundColor:source.kind==='combat'?C.bad:source.kind==='crafting'?C.accent:source.kind==='gathering'?C.good:C.info}]}/><View style={s.flex}><Text style={s.sourceType}>{gl(typeLabel).toLocaleUpperCase(language)}{primary?' · '+it('PRIMARY'):''}</Text><Text style={s.bodyStrong}>{contentText(language,source.title)}</Text><Text style={s.note}>{contentText(language,source.detail)}</Text>{source.chainLabel&&!primary?<Text style={s.chainDetail}>{contentText(language,source.chainLabel)}</Text>:null}{source.estimateLabel?<Text style={s.sourceEstimate}>{contentText(language,source.estimateLabel)}</Text>:source.chainBlockedReason?<Text style={s.chainWarning}>{contentText(language,source.chainBlockedReason)}</Text>:null}{source.availability&&source.availability.status!=='ready'&&<Text style={s.availabilityDetail}>{contentText(language,source.availability.detail)}</Text>}</View>{source.navigation&&onNavigate?<View style={s.actionMeta}>{source.availability&&<AvailabilityPill status={source.availability.status} label={source.availability.label}/>}<Text style={s.openMark}>{gt("Open ›").toLocaleUpperCase(language)}</Text></View>:null}</>;
 return source.navigation&&onNavigate?<Pressable accessibilityRole="button" accessibilityLabel={it('{type} source: {name}',{type:gl(typeLabel),name:contentText(language,source.title)})} accessibilityHint={contentText(language,source.navigation.detail)} disabled={source.availability?.canNavigate===false} onPress={()=>onNavigate(source.navigation!)} style={({pressed})=>[s.sourceRow,s.actionRow,source.availability?.canNavigate===false&&s.sourceDisabled,pressed&&source.availability?.canNavigate!==false&&s.pressed]}>{content}</Pressable>:<View style={[s.sourceRow,primary&&s.primarySource]}>{content}</View>;
}
function AvailabilityPill({status,label}:{status:'ready'|'travel'|'locked'|'info';label:string}){const {gl}=useGameplayText();const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),tone=status==='ready'?C.good:status==='travel'?C.info:status==='locked'?C.warning:C.muted,surface=status==='ready'?C.goodSurface:status==='travel'?C.infoSurface:status==='locked'?C.warningSurface:C.panel2;return <View style={[s.availabilityPill,{borderColor:tone,backgroundColor:surface}]}><Text style={[s.availabilityLabel,{color:tone}]}>{gl(label)}</Text></View>}
const art=StyleSheet.create({fallback:{width:56,height:56,borderWidth:1,borderRadius:radii.sm,alignItems:'center',justifyContent:'center'},symbol:{fontSize:30,fontWeight:'900'},fallbackText:{fontSize:8,fontWeight:'800'}});
function makeStyles(C:ThemeColors){return StyleSheet.create({
  sheet:{maxHeight:'88%',maxWidth:560,overflow:'hidden',paddingHorizontal:0,paddingTop:8,backgroundColor:C.panelRaised},
  hero:{minHeight:84,flexDirection:'row',alignItems:'center',gap:6,padding:8,borderBottomWidth:1,borderBottomColor:C.line},
  heroCompact:{flexWrap:'wrap'},
  heroControls:{alignItems:'flex-end',justifyContent:'center'},
  heroControlsCompact:{marginLeft:'auto'},
  artBox:{width:60,height:60,borderWidth:1,borderRadius:radii.md,alignItems:'center',justifyContent:'center'},
  equippedPill:{alignSelf:'flex-start',paddingHorizontal:7,paddingVertical:2,borderRadius:radii.sm,borderWidth:1,borderColor:C.good,backgroundColor:C.goodSurface},
  equippedPillText:{fontSize:9,lineHeight:13,fontWeight:'900',color:C.good},
  heroCopy:{flex:1,minWidth:0,gap:3},heroCopyCompact:{minWidth:160},rarity:{...typography.caption,fontWeight:'900',letterSpacing:.7},name:{...typography.title,fontWeight:'800'},owned:{...typography.caption,color:C.muted},
  gearIdentityMeta:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},
  tierTag:{borderWidth:StyleSheet.hairlineWidth,borderColor:C.lineStrong,borderRadius:radii.sm,backgroundColor:C.panel2,paddingHorizontal:5,paddingVertical:1},
  tierTagText:{...typography.caption,color:C.accent,fontWeight:'900'},
  qualityRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},
  qualityLabel:{...typography.caption,color:C.muted},
  qualityTrack:{flex:1,minWidth:22,height:5,borderRadius:99,overflow:'hidden',backgroundColor:C.lineStrong},
  qualityFill:{height:'100%',borderRadius:99},
  qualityNumber:{...typography.caption,fontWeight:'900',fontVariant:['tabular-nums']},
  compactGermanTitle:{fontSize:18,lineHeight:24},
  close:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},closeText:{fontSize:24,lineHeight:27,color:C.text,fontWeight:'700'},
  scroll:{maxHeight:520,flexShrink:1,minHeight:0},wholeScroll:{maxHeight:'100%'},scrollContent:{flexGrow:0},content:{padding:spacing.sm,gap:spacing.sm,paddingBottom:spacing.md},
   foodActions:{gap:spacing.xs},
   footerActionRow:{flexDirection:'row',alignItems:'flex-end',gap:6},
   overflowButton:{minWidth:44,minHeight:44,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.md,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},
   overflowMark:{fontSize:24,lineHeight:28,fontWeight:'900',color:C.text},
   impactPower:{fontSize:24,lineHeight:30,fontWeight:'900',fontVariant:['tabular-nums']},
   impactStat:{flexDirection:'row',alignItems:'center',gap:8,minHeight:28},
   rollGroup:{gap:3,paddingVertical:4},
   rollTrack:{height:5,borderRadius:99,overflow:'hidden',backgroundColor:C.lineStrong},
   setProgress:{flexDirection:'row',gap:3},
   setSegment:{flex:1,height:5,borderRadius:2},
   footerDisposal:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.lineStrong,marginTop:spacing.sm,paddingTop:spacing.sm,gap:spacing.xs},
   disclosure:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:12,paddingVertical:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
   disclosureText:{...typography.bodyStrong,color:C.text,flex:1},disclosureMark:{fontSize:18,fontWeight:'900',color:C.accent},
   quickFooter:{padding:spacing.sm,borderTopWidth:1,borderTopColor:C.line,backgroundColor:C.panelRaised,flexShrink:0},
  statGroup:{gap:4},
  ribbonPanel:{gap:3,paddingHorizontal:spacing.sm,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  ribbonLane:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:18},
  ribbonName:{width:114,flexDirection:'row',alignItems:'center',gap:4},
  ribbonLabel:{...typography.caption,flexShrink:1},
  ribbonYours:{fontSize:8,lineHeight:12,fontWeight:'900',letterSpacing:.4,paddingHorizontal:3,borderRadius:2,overflow:'hidden'},
  ribbonRail:{flex:1,height:14,justifyContent:'center'},
  ribbonBase:{height:2,borderRadius:1},
  ribbonWindow:{position:'absolute',height:7,borderRadius:4},
  ribbonPin:{position:'absolute',width:3,height:14,marginLeft:-1.5,borderRadius:2,borderWidth:1},
  statHeading:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.7},
  baseIconStat:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:1},basePanel:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,paddingHorizontal:spacing.sm,paddingVertical:6,minHeight:44,justifyContent:'space-between',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  bonusPanel:{gap:3,paddingHorizontal:spacing.sm,paddingVertical:6,minHeight:44,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  bonusRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,minHeight:24},
  bonusLabel:{...typography.bodyStrong,color:C.text,flex:1},
  bonusValue:{...typography.bodyStrong,color:C.good,fontWeight:'900'},
  gearSummary:{gap:5,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  gearSummaryHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},
  gearSummaryTarget:{...typography.caption,color:C.muted,flexShrink:1},
  gearSummaryMetrics:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
  gearMetric:{flex:1,minWidth:100,gap:3},
  gearMetricLabel:{fontSize:10,lineHeight:14,fontWeight:'900',letterSpacing:.5,color:C.muted},
  gearMetricValue:{...typography.title,color:C.text,fontWeight:'900',fontVariant:['tabular-nums']},
  gearSummaryNote:{...typography.caption,color:C.muted,flexShrink:1},
  gearSummaryHint:{...typography.caption,color:C.warning,fontWeight:'700'},
  baseValue:{...typography.bodyStrong,fontSize:17,color:C.text,fontWeight:'900'},
  traitPanel:{paddingHorizontal:spacing.sm,paddingVertical:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  traitText:{...typography.bodyStrong,color:C.text},
  section:{gap:6,paddingBottom:spacing.sm,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},sectionTitle:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},
  statLabel:{...typography.caption,color:C.muted},
  compareLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},deltaRow:{flexDirection:'row',gap:6},deltaStat:{flex:1,minWidth:0,paddingVertical:6,paddingHorizontal:7,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},deltaPotential:{borderColor:C.info},deltaValue:{...typography.bodyStrong,fontWeight:'900'},totalLine:{...typography.caption,color:C.text,fontWeight:'700'},potentialLabel:{...typography.caption,color:C.info,fontWeight:'900'},warningText:{...typography.body,color:C.warning,fontWeight:'700'},setDecision:{gap:5,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},setName:{...typography.bodyStrong,color:C.text},setCount:{...typography.caption,color:C.accent,fontWeight:'900'},setRuntimeRow:{flexDirection:'row',alignItems:'flex-start',gap:6},setRuntimePill:{minWidth:34,textAlign:'center',fontSize:7,lineHeight:10,fontWeight:'900',borderWidth:1,borderRadius:99,paddingHorizontal:4,paddingVertical:2},setRuntimeLive:{color:C.good,borderColor:C.good,backgroundColor:C.goodSurface},setRuntimePending:{color:C.warning,borderColor:C.warning,backgroundColor:C.warningSurface},setNext:{...typography.caption,color:C.info,fontWeight:'700'},catalogNote:{fontSize:9,lineHeight:12,color:C.muted},
  body:{...typography.body,color:C.text},bodyStrong:{...typography.bodyStrong,color:C.text},note:{...typography.caption,color:C.muted},
  upgradeTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},chance:{...typography.bodyStrong,fontWeight:'900'},craftState:{fontSize:8,lineHeight:11,fontWeight:'900',letterSpacing:.5,paddingHorizontal:6,paddingVertical:4,borderWidth:1,borderRadius:99},craftReady:{color:C.good,borderColor:C.good,backgroundColor:C.goodSurface},craftBlocked:{color:C.warning,borderColor:C.warning,backgroundColor:C.warningSurface},sectionMini:{fontSize:8,lineHeight:11,color:C.muted,fontWeight:'900',letterSpacing:.7,marginTop:4},blockerRow:{gap:2,paddingVertical:4},materialReadyRow:{minHeight:38,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4},materialReady:{...typography.caption,color:C.good,fontWeight:'900'},materialMissing:{...typography.caption,color:C.warning,fontWeight:'900'},
  sourceRow:{flexDirection:'row',alignItems:'flex-start',gap:8},primarySource:{borderColor:C.info},sourceDisabled:{opacity:.55},sourceType:{fontSize:8,lineHeight:11,color:C.info,fontWeight:'900',letterSpacing:.55},chainDetail:{fontSize:9,lineHeight:12,color:C.text,fontWeight:'700'},chainWarning:{fontSize:9,lineHeight:12,color:C.warning,fontWeight:'800'},sourceEstimate:{fontSize:9,lineHeight:12,color:C.info,fontWeight:'900'},sourceDot:{width:8,height:8,borderRadius:99,marginTop:6},sourceDisclosure:{minHeight:38,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},sourceDisclosureText:{...typography.caption,color:C.info,fontWeight:'900'},sourceDisclosureMark:{fontSize:16,lineHeight:18,color:C.info,fontWeight:'900'},otherSourceList:{gap:6,paddingLeft:8,borderLeftWidth:2,borderLeftColor:C.info},recipeRow:{paddingVertical:2},craftingUseRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:62,borderWidth:1,borderRadius:radii.sm,borderColor:C.line,backgroundColor:C.panel2,padding:8},craftingUseButton:{minHeight:38,justifyContent:'center',paddingHorizontal:9,borderWidth:1,borderColor:C.selectionLine,borderRadius:radii.sm,backgroundColor:C.selection},craftingUseButtonText:{fontSize:11,color:C.text,fontWeight:'900'},actionRow:{minHeight:44,alignItems:'center',paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},actionMeta:{alignItems:'flex-end',justifyContent:'center',gap:4},openMark:{...typography.caption,color:C.info,fontWeight:'900'},availabilityPill:{minHeight:20,justifyContent:'center',paddingHorizontal:6,borderWidth:1,borderRadius:99},availabilityLabel:{fontSize:9,lineHeight:12,fontWeight:'900',letterSpacing:.5},availabilityDetail:{...typography.caption,color:C.warning,fontWeight:'700'},
  footerRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:2},sell:{...typography.caption,color:C.muted},classText:{...typography.caption,color:C.info,fontWeight:'800'},
  flex:{flex:1,minWidth:0},pressed:{opacity:.72},
});}
