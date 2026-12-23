import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {itemDef} from '../content/items';
import {localizedItemName} from '../i18n/starter-item-names';
import {combatPowerRating,signedCombatPower} from '../core/combat-power';
import {displayPercent,displayStat} from '../core/stat-display';
import {gearEnhancement,gemSocketState} from '../core/equipment-enhancement';
import {previewEquipment} from '../core/equipment-preview';
import {equipmentComparison} from '../core/equipment-comparison';
import {equipmentTradeOff} from '../core/equipment-trade-off';
import {craftedGearDisplayQuality,craftedGearInstances,equippedCraftedGearRarity} from '../core/crafted-gear-instances';
import {WEAPON_BONUS_LABELS,weaponBonusCompactLine,weaponBonusConfig,weaponBonusRange,type WeaponBonusStat} from '../core/weapon-bonus-rolls';
import {equipmentBonusCompactLine,equipmentBonusConfig,equipmentBonusRange,type EquipmentBonusStat} from '../core/equipment-bonus-rolls';
import {weaponBonusComparisonRows,weaponBonusDisplayPercent,weaponBonusDisplayDelta} from '../core/weapon-bonus-display';
import {bonusRollQualityRarity} from '../core/bonus-roll-quality';
import {equipmentBonusDisplayText,germanPercentSpacing,weaponBonusStatText,weaponBonusUiText} from '../i18n/weapon-bonus-ux';
import {StatHelpDisclosure} from './StatHelpDisclosure';
import {StatIcon,type StatIconKind} from './StatIcon';
import {EquipmentSetStripes} from './EquipmentSetStripes';
import type {StatHelpId} from '../i18n/stat-help';
import type {GameState} from '../core/types';
import {itemRarity,rarityMeta,rarityNameColor,type ItemRarity} from '../core/item-rarity';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';
import {isRollQuality,rollOutcomeMultiplier,rollQualityLuck} from '../core/equipment-roll-outcome';
import {EquipmentArtwork} from './EquipmentArtwork';
import {InventoryItemHeaderControls} from './InventoryItemHeaderControls';
import {GameButton} from './GameButton';
import {EquipmentActionGlyph} from './EquipmentActionGlyph';
import {EquipmentDisposalStatus} from './EquipmentDisposalStatus';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

type Props={
 state:GameState;itemId:string|null;instanceId?:string|null;source?:'inventory'|'equipment_pouch';
 onClose:()=>void;onEquip?:()=>unknown|Promise<unknown>;onInspect?:()=>void;
 onStoreInGear?:()=>unknown|Promise<unknown>;canStoreInGear?:boolean;
 onMoveToBank?:()=>unknown|Promise<unknown>;onMoveToInventory?:()=>unknown|Promise<unknown>;
 onSell?:()=>void;onSalvage?:()=>void;canSell?:boolean;canSalvage?:boolean;
 sellBlockReason?:string;salvageBlockReason?:string;
 favorite?:boolean;locked?:boolean;onToggleFavorite?:()=>void|Promise<unknown>;onToggleLock?:()=>void|Promise<unknown>;
};

const percent=displayPercent;
function signed(value:number){const n=displayStat(value);return n===0?'—':n>0?'+'+n:String(n);}
function bonusPercent(bps:number){return bps===0?'—':(bps>0?'+':'')+(bps/100).toFixed(1)+'%';}
function bonusDifference(bps:number){return bps===0?'—':(bps>0?'+':'')+(bps/100).toFixed(1)+'%';}
function statColor(C:ThemeColors,delta:number){return delta>0?C.good:delta<0?C.bad:C.muted;}

/** Inventory's single, authoritative compare-before-equipping surface.
 * Every loadout stat and roll is visible; secondary actions share a compact glyph row. */
export function EquipmentPreview({state,itemId,instanceId,source='inventory',onClose,onEquip,onInspect,favorite,locked,onToggleFavorite,onToggleLock,onSell,onSalvage,canSell=false,canSalvage=false,sellBlockReason,salvageBlockReason,onStoreInGear,canStoreInGear=false,onMoveToBank,onMoveToInventory}:Props){
 const {gt,gl,language}=useGameplayText();
 const formatBonus=(value:string)=>germanPercentSpacing(language,value);
 const gearText=(source:string,params?:Record<string,string|number>)=>equipmentPouchText(state.settings.language,source,params);
 /** How a forged copy rolled, in the words the inspect sheet uses. The equip decision is
  * made here, so the multiplier sits beside each copy's quality bar for a direct
  * comparison; the percentile reads once, below, where there is room to name its rarity. */
 const rollSummary=(itemId:string|undefined,rarityId:ItemRarity|undefined,quality:number|undefined)=>{
  if(!itemId||!rarityId||!isRollQuality(quality))return undefined;
  try{
   const luck=rollQualityLuck(quality);
   return {multiplier:'×'+rollOutcomeMultiplier(itemId,rarityId,quality).toFixed(2),
     percent:luck>=.995?'99%+':luck<.01&&luck>0?'<1%':Math.round(luck*100)+'%'};
  }catch{return undefined} // A retired id must never break the equip sheet.
 };
 const C=useGameTheme(),E=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const {height,width,fontScale}=useWindowDimensions();
 const compactGermanNames=language==='de'&&width<=380&&Math.max(fontScale,state.settings.textScale)<=1;
 const [showUnchanged,setShowUnchanged]=useState(false);
 const [busy,setBusy]=useState(false),[busyAction,setBusyAction]=useState<'equip'|'gear'|'bank'|'inventory'|null>(null),[error,setError]=useState('');
 const [actionHint,setActionHint]=useState<{label:string}|null>(null);
 const showActionHint=(label:string)=>setActionHint({label});
 useEffect(()=>{setBusy(false);setBusyAction(null);setShowUnchanged(false);setError('');setActionHint(null);},[itemId,instanceId,source]);
 useEffect(()=>{
  if(!actionHint)return;
  const timer=setTimeout(()=>setActionHint(null),2400);
  return ()=>clearTimeout(timer);
 },[actionHint]);
 if(!itemId)return null;
 async function moveToBank(){
  if(!onMoveToBank||busy)return;
  setBusy(true);setBusyAction('bank');setError('');
  try{await onMoveToBank()}catch(cause){
   setError(cause instanceof Error?cause.message:gl('Action failed. Please try again.'));
  }finally{setBusyAction(null);setBusy(false)}
 } async function moveToInventory(){
  if(!onMoveToInventory||busy)return;
  setBusy(true);setBusyAction('inventory');setError('');
  try{await onMoveToInventory()}catch(cause){
   setError(cause instanceof Error?cause.message:gl('Action failed. Please try again.'));
  }finally{setBusyAction(null);setBusy(false)}
 }
 let projected:GameState;
 try{projected=previewEquipment(state,itemId,instanceId,source)}catch(cause){
  return <GameModalSurface visible reduceMotion={state.settings.reduceMotion} onClose={onClose}>
   <GameModalHeader domain="inventory" title={gl('Compare equipment')} onClose={onClose}/>
   <View style={s.errorBox}>
    <Text style={s.note}>{gl(cause instanceof Error?cause.message:'Equipment unavailable')}</Text>
    {!!error?<Text accessibilityRole="alert" style={s.error}>{gl(error)}</Text>:null}
    {onMoveToInventory?<GameButton title={gearText('To Inventory')} tone="secondary" loading={busy&&busyAction==='inventory'} disabled={busy} onPress={()=>void moveToInventory()}/>:null}
    {onMoveToBank?<GameButton title={gearText('To Bank')} tone="secondary" loading={busy&&busyAction==='bank'} disabled={busy} onPress={()=>void moveToBank()}/>:null}
    <GameButton title={gl('Back to Inventory')} disabled={busy} onPress={onClose}/>
   </View>
  </GameModalSurface>;
 }
 const item=itemDef(itemId),slot=item.slot!;
 const comparison=equipmentComparison(state,projected),{before,after}=comparison,trade=equipmentTradeOff(before,after);
 const beforeCP=combatPowerRating(state).total,afterCP=combatPowerRating(projected).total;
 const combatOnly=trade.grade==='neutral'&&(beforeCP!==afterCP||comparison.secondary.length>0||comparison.effects.length>0);
 const instance=instanceId?craftedGearInstances(state).find(row=>row.id===instanceId):undefined;
 const rarity=rarityMeta(instance?.rarity??itemRarity(item));
 const enhancement=gearEnhancement(projected,itemId),sockets=gemSocketState(projected,itemId);
 const oldId=state.character?.equipment[slot],old=oldId?itemDef(oldId):undefined;
 const oldInstanceId=state.character?.equipmentInstanceIds?.[slot];
 const oldRecord=oldInstanceId?craftedGearInstances(state).find(row=>row.id===oldInstanceId):undefined;
 const oldRarity=old?rarityMeta(equippedCraftedGearRarity(state,slot)??itemRarity(old)):undefined;
 const newRoll=rollSummary(item.id,rarity.id,instance?craftedGearDisplayQuality(instance):undefined);
 const oldRoll=rollSummary(old?.id,oldRarity?.id,oldRecord?craftedGearDisplayQuality(oldRecord):undefined);
 const weaponChanges=slot==='weapon'?weaponBonusComparisonRows(oldRecord?.weaponBonuses,instance?.weaponBonuses):[];
 const currentRolls=slot==='weapon'
   ?oldRecord?.weaponBonuses?.map(bonus=>({...bonus,short:weaponBonusCompactLine(bonus)}))??[]
   :oldRecord?.equipmentBonuses?.map(bonus=>({...bonus,short:equipmentBonusCompactLine(bonus)}))??[];
 const newRolls=slot==='weapon'
   ?instance?.weaponBonuses?.map(bonus=>({...bonus,short:weaponBonusCompactLine(bonus)}))??[]
   :instance?.equipmentBonuses?.map(bonus=>({...bonus,short:equipmentBonusCompactLine(bonus)}))??[];
 const bonusChanges=Array.from(new Set([...currentRolls,...newRolls].map(roll=>roll.stat))).map(stat=>({
   stat,before:currentRolls.find(roll=>roll.stat===stat)?.basisPoints??0,
   after:newRolls.find(roll=>roll.stat===stat)?.basisPoints??0,
 }));
 const oldRank=oldId?gearEnhancement(state,oldId).rank:0;
 const oldSockets=oldId?gemSocketState(state,oldId):undefined;
 const alreadyEquipped=oldId===itemId&&(instanceId?instanceId===oldInstanceId:!oldInstanceId);
 const blocked=state.character&&state.character.level<(item.requiredLevel??1)
  ?gl('Requires level')+' '+String(item.requiredLevel??1)
  :undefined;
 const sets=comparison.sets;
 const stats=[
  {id:'attack',label:gl('Attack'),before:before.attack,after:after.attack},
  {id:'defense',label:gl('Defense'),before:before.defense,after:after.defense},
  {id:'health',label:gl('Max health'),before:before.hp,after:after.hp},
  {id:'combatPower',label:'CP',before:beforeCP,after:afterCP},
 ];
 async function submit(){
  if(!onEquip||alreadyEquipped||blocked||busy)return;
  setBusy(true);setBusyAction('equip');setError('');
  try{await onEquip()}catch(cause){
   setError(cause instanceof Error?cause.message:gl('Action failed. Please try again.'));
  }finally{setBusyAction(null);setBusy(false)}
 }
 async function storeInGear(){
  if(!onStoreInGear||!canStoreInGear||busy)return;
  setBusy(true);setBusyAction('gear');setError('');
  try{await onStoreInGear()}catch(cause){
   setError(cause instanceof Error?cause.message:gl('Action failed. Please try again.'));
  }finally{setBusyAction(null);setBusy(false)}
 }
 const shortScreen=height<690||fontScale>=1.3;
 const compactBonusRows=width<380||fontScale>=1.2||(language==='de'&&(width<=420||state.settings.textScale>=1.2));
 const scrollWithActions=width<355||shortScreen||fontScale>=1.25;
 // All available secondary actions remain directly accessible; only exceptionally narrow layouts may wrap.
 const hasStorageActions=Boolean(onStoreInGear||onMoveToInventory||onMoveToBank);
 const hasDisposalActions=Boolean(onSell||onSalvage);
 const disposalBlocked=Boolean((onSell&&!canSell)||(onSalvage&&!canSalvage));
 const bonusChangeCount=slot==='weapon'?weaponChanges.filter(row=>row.deltaBps!==0).length:bonusChanges.filter(row=>row.before!==row.after).length;
 const gearSize=width<355?54:shortScreen?56:66;
 // Slot ids are lowercase content keys; the sheet shows them as a label.
 const slotTitle=(value:string)=>{const text=gl(value);return text.charAt(0).toLocaleUpperCase(language)+text.slice(1)};
 const verdictColor=trade.grade==='improvement'?C.good:trade.grade==='downgrade'?C.bad:trade.grade==='tradeoff'?C.warning:C.muted;
 const STAT_ICONS={attack:'attack',defense:'defense',health:'health',combatPower:'power',critChance:'critChance',critMultiplier:'critDamage',accuracy:'accuracy',evasion:'evasion',haste:'haste',armor:'armor',ward:'ward',tenacity:'tenacity',potency:'potency',penetration:'penetration',combat_speed:'haste',boss_power:'power',damage_reduction:'resistance'} as const;
 const iconFor=(key:string):StatIconKind=>STAT_ICONS[key as keyof typeof STAT_ICONS]??'power';
 const signedPercent=(value:number)=>formatBonus((value>0?'+':value<0?'-':'')+percent(Math.abs(value)));
 const SECONDARY_STATS=[
  {key:'critChance',label:'Crit chance'},{key:'critMultiplier',label:'Crit damage multiplier'},{key:'accuracy',label:'Accuracy'},
  {key:'evasion',label:'Evasion'},{key:'haste',label:'Haste'},{key:'armor',label:'Armor bonus'},{key:'ward',label:'Ward'},
  {key:'tenacity',label:'Tenacity'},{key:'potency',label:'Potency'},{key:'penetration',label:'Penetration'},
 ] as const;
 const changedSecondary=new Set(comparison.secondary.map(row=>row.key));
 // One comparison language for every stat: the base loadout, the derived
 // percentage stats and the equipped effect-gem bonuses all become signed
 // rows on a shared magnitude scale, so the hero CP figure is the only number
 // a player must read before scrolling.
 const loadoutRows=[
  ...stats.map(row=>({key:row.id,label:row.label,icon:iconFor(row.id),before:row.before,after:row.after,
   delta:row.after-row.before,changed:displayStat(row.after)!==displayStat(row.before),
   format:(value:number)=>String(displayStat(value)),formatDelta:signed})).filter(row=>row.key!=='combatPower'),
  // Percentage stats the player keeps are worth seeing too, so the unchanged
  // list can say what survived the swap; equipmentComparison stays the only
  // authority on which of them actually moved.
  ...SECONDARY_STATS.filter(row=>changedSecondary.has(row.key)||Math.abs(before[row.key])>1e-9)
   .map(row=>({key:row.key,label:gl(row.label),icon:iconFor(row.key),before:before[row.key],after:after[row.key],
    delta:after[row.key]-before[row.key],changed:changedSecondary.has(row.key),
    format:(value:number)=>formatBonus(percent(value)),formatDelta:signedPercent})),
  ...comparison.effects.map(row=>({key:row.key,label:gl(row.label),icon:iconFor(row.key),before:row.before,after:row.after,
   delta:row.after-row.before,changed:Math.abs(row.after-row.before)>1e-9,
   format:(value:number)=>formatBonus(percent(value)),formatDelta:signedPercent})),
 ];
 const changedRows=loadoutRows.filter(row=>row.changed),unchangedRows=loadoutRows.filter(row=>!row.changed);
 const gainCount=changedRows.filter(row=>row.delta>0).length,lossCount=changedRows.filter(row=>row.delta<0).length;
 // Relative change, so a 4% Health swing and a 22% Defense swing stay comparable
 // instead of the raw Health numbers dwarfing every other bar.
 const relative=(row:{before:number;delta:number})=>Math.abs(row.delta)/Math.max(Math.abs(row.before),Math.abs(row.delta),1e-9);
 const widestChange=changedRows.reduce((widest,row)=>Math.max(widest,relative(row)),0);
 const barWidth=(row:{before:number;delta:number})=>widestChange<=0?0:Math.max(6,Math.round(relative(row)/widestChange*50));
 const setChangeCount=sets.filter(row=>row.before!==row.after).length;
 // A swap that costs Combat Power is still the player's call, but the primary
 // confirm should not look like an endorsement of it.
 const losesPower=!!old&&afterCP<beforeCP;
 // Roll strength is graded against each copy's own mint-time rule version, the
 // same exact-receipt rule the inspector uses. A historical roll is never
 // measured against today's ranges, and an unknown version stays ungraded.
 type GearReceipt=ReturnType<typeof craftedGearInstances>[number];
 const armorRollRange=(record:GearReceipt|undefined,id:string|undefined,stat:EquipmentBonusStat)=>{
  const version=record?.equipmentBonusRollVersion;
  if(!record||!id||version===undefined)return undefined;
  const config=equipmentBonusConfig(id,record.rarity,version);
  return config&&equipmentBonusRange(config.tier,stat,config.slot,record.rarity,version);
 };
 const weaponRollRange=(record:GearReceipt|undefined,id:string|undefined,stat:WeaponBonusStat)=>{
  const version=record?.weaponBonusRollVersion;
  if(!record||!id||version===undefined)return undefined;
  const config=weaponBonusConfig(id,record.rarity,version);
  return config&&weaponBonusRange(config.tier,stat,version,record.rarity);
 };
 const rollQualitySuffix=(basisPoints:number,range:readonly [number,number]|undefined)=>{
  const quality=bonusRollQualityRarity(basisPoints,range);
  return quality?', '+gl(rarityMeta(quality).label):'';
 };
 const rollMeter=(basisPoints:number,range:readonly [number,number]|undefined,side?:string)=>{
  const quality=bonusRollQualityRarity(basisPoints,range);
  if(!range||!quality)return null;
  const meta=rarityMeta(quality),span=range[1]-range[0];
  return <View accessible accessibilityLabel={(side?side+', ':'')+gl('Bonus range')+' '+formatBonus('+'+(range[0]/100).toFixed(1)+'% – +'+(range[1]/100).toFixed(1)+'%')+' · '+gl(meta.label)} style={s.rollMeter}>
   <View style={s.rollMeterTrack}><View style={[s.rollMeterFill,{width:Math.max(4,span<=0?100:(basisPoints-range[0])/span*100)+'%',backgroundColor:meta.color}]}/></View>
   <Text numberOfLines={1} style={s.rollMeterNote}>{side?side+' · ':''}{formatBonus((range[0]/100).toFixed(1)+'–'+(range[1]/100).toFixed(1)+'%')} · <Text style={{color:meta.color,fontWeight:'900'}}>{gl(meta.label)}</Text></Text>
  </View>;
 };
 // Only what actually moves between the two copies: an unenhanced replacement
 // and gems that drop out of their sockets are the surprises worth a warning.
 const gemName=(id:string|undefined)=>id?itemDef(id).name:gl('Empty');
 const carryRows=[
  {key:'enhance',icon:'enhance' as const,label:gl('Enhancement'),value:'+'+oldRank+' → +'+enhancement.rank,warn:oldRank>enhancement.rank,show:oldRank>0||enhancement.rank>0},
  {key:'statGem',icon:'gems' as const,label:gl('Stat gem'),value:gemName(oldSockets?.statGemId)+' → '+gemName(sockets.statGemId),warn:!!oldSockets?.statGemId&&!sockets.statGemId,show:!!oldSockets?.statGemId||!!sockets.statGemId},
  {key:'effectGem',icon:'gems' as const,label:gl('Effect gem'),value:gemName(oldSockets?.effectGemId)+' → '+gemName(sockets.effectGemId),warn:!!oldSockets?.effectGemId&&!sockets.effectGemId,show:!!oldSockets?.effectGemId||!!sockets.effectGemId},
 ].filter(row=>row.show);
 const footer=<View style={s.footer}>
   {!!error?<Text accessibilityRole="alert" style={s.error}>{gl(error)}</Text>:null}
   {!!blocked?<Text style={s.warning}>{blocked}</Text>:null}
   {onEquip&&!alreadyEquipped&&!blocked&&state.activity?.kind==='combat'?<Text style={s.note}>{gt('Equipment swaps keep your hunt running. Health is not restored.')}</Text>:null}
   {onEquip?<GameButton title={alreadyEquipped?gl('Currently equipped'):busy&&busyAction==='equip'?gl('Equipping…'):!old?gt('Equip {slot}',{slot:gl(slot)}):losesPower?gearText('Swap anyway'):gl('Swap Equipment')}
    tone={losesPower&&!alreadyEquipped?'secondary':'primary'}
    loading={busy&&busyAction==='equip'} disabled={alreadyEquipped||!!blocked||busy} onPress={()=>{setActionHint(null);return submit()}}/>:null}
   {(hasStorageActions||hasDisposalActions)?<View style={s.footerActionRow}>
    {onMoveToInventory?<GameButton compact style={s.footerActionCell} title={gearText('To Inventory')} icon={<EquipmentActionGlyph name="inventory" color={C.secondaryButtonText}/>} tone="secondary" loading={busy&&busyAction==='inventory'} disabled={busy} onLongPress={()=>showActionHint(gearText('To Inventory'))} onPress={()=>{setActionHint(null);return moveToInventory()}}/>:null}
    {onMoveToBank?<GameButton compact style={s.footerActionCell} title={gearText('To Bank')} icon={<EquipmentActionGlyph name="bank" color={C.secondaryButtonText}/>} tone="secondary" loading={busy&&busyAction==='bank'} disabled={busy} onLongPress={()=>showActionHint(gearText('To Bank'))} onPress={()=>{setActionHint(null);return moveToBank()}}/>:null}
    {onStoreInGear?<GameButton compact style={s.footerActionCell} title={canStoreInGear?gearText('Store in Gear'):gearText('Gear storage full')} icon={<EquipmentActionGlyph name="gear" color={C.secondaryButtonText}/>} tone="secondary" disabled={!canStoreInGear||busy} loading={busy&&busyAction==='gear'} onLongPress={()=>showActionHint(gearText('Store in Gear'))} onPress={()=>{setActionHint(null);return storeInGear()}}/>:null}
    {onSell?<GameButton compact style={s.footerActionCell} title={gl('Sell copy')} icon={<EquipmentActionGlyph name="sell" color={C.warning}/>} tone="secondary" disabled={busy||!canSell} onLongPress={()=>showActionHint(gl('Sell copy'))} onPress={()=>{setActionHint(null);onSell?.()}}/>:null}
    {onSalvage?<GameButton compact style={s.footerActionCell} title={gl('Salvage copy')} icon={<EquipmentActionGlyph name="salvage" color={C.dangerButtonText}/>} tone="danger" disabled={busy||!canSalvage} onLongPress={()=>showActionHint(gl('Salvage copy'))} onPress={()=>{setActionHint(null);onSalvage?.()}}/>:null}
   </View>:null}
   {actionHint?<Text accessibilityLiveRegion="polite" style={s.footerActionHint}>{actionHint.label}</Text>:null}
   {disposalBlocked?<EquipmentDisposalStatus compact sellAllowed={canSell} salvageAllowed={canSalvage} sellReason={sellBlockReason} salvageReason={salvageBlockReason}/>:null}
  </View>;
 return <GameModalSurface visible onClose={busy?()=>{}:onClose} dismissOnBackdrop={!busy} reduceMotion={state.settings.reduceMotion}
  backdropLabel={gl('Close equipment comparison')}
  surfaceStyle={[s.surface,{height:Math.min(height*.89,shortScreen?620:710)}]}>
  <View style={s.compactHeader}>
    <View style={s.headerCopy}>
     <Text style={s.headerEyebrow}>{gl('COMPARISON')}</Text>
     <Text numberOfLines={language==='de'?undefined:2} style={[s.headerTitle,(width<355||fontScale>=1.25||compactGermanNames)&&{fontSize:16,lineHeight:21}]}>{language==='de'?localizedItemName(language,item.id):item.name}</Text>
     <Text numberOfLines={1} style={s.headerSub}>{slotTitle(slot)}{old?' · '+gearText('Replacing {name}').replace('{name}',language==='de'?localizedItemName(language,old.id):old.name):' · '+gl('Empty slot')}</Text>
    </View>
    <InventoryItemHeaderControls favorite={favorite} locked={locked} onFavorite={onToggleFavorite} onLock={onToggleLock} onClose={onClose} disabled={busy} closeLabel={gl('Close equipment comparison')}/>
   </View>
  <ScrollView style={s.scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={[s.verdict,trade.grade==='improvement'?s.verdictGood:trade.grade==='downgrade'?s.verdictBad:trade.grade==='tradeoff'?s.verdictWarn:null]}>
    <View style={s.verdictTop}>
     <View style={s.verdictPowerCol}>
      <Text style={[s.verdictPower,{color:statColor(C,afterCP-beforeCP)},(width<355||fontScale>=1.25)&&{fontSize:27}]}>{signedCombatPower(afterCP-beforeCP,language)}</Text>
      <Text style={s.verdictPowerLabel}>{gl('COMBAT POWER')}</Text>
     </View>
     <View style={s.verdictChipCol}>
      <Text numberOfLines={language==='de'?undefined:2} style={[s.verdictChip,{color:verdictColor,borderColor:verdictColor}]}>{combatOnly?gl('Other combat bonuses changed'):gl(trade.title)}</Text>
      <Text style={s.verdictRange}>{beforeCP.toLocaleString(language)} → {afterCP.toLocaleString(language)}</Text>
     </View>
    </View>
    {changedRows.length===0?<Text style={s.verdictNote}>{gl('No visible Attack, Defense or Health change.')}</Text>:null}
    {oldSockets?.effectGemId!==sockets.effectGemId?<Text style={s.verdictNote}>{gl('Effect gem')}: {oldSockets?.effectGemId?itemDef(oldSockets.effectGemId).name:gl('Empty')} → {sockets.effectGemId?itemDef(sockets.effectGemId).name:gl('Empty')}</Text>:null}
    <View style={s.tallyRow}>
     {([[gainCount,gearText('Stats up'),C.good],[lossCount,gearText('Stats down'),C.bad],[bonusChangeCount,gearText('Roll changes'),C.info],[setChangeCount,gearText('Set changes'),C.warning]] as const)
      .filter(([count])=>count>0)
      .map(([count,label,tone])=><View key={label} style={s.tally}><Text style={[s.tallyCount,{color:tone}]}>{count}</Text><Text style={s.tallyLabel}>{label}</Text></View>)}
    </View>
   </View>

   <View style={s.pair}>
    <View style={s.gearCard}>
     <Text style={s.kicker}>{gl('CURRENTLY EQUIPPED')}</Text>
     {old?<EquipmentArtwork item={old} rarity={oldRarity?.id} size={gearSize} framed={false}/>:<View style={[s.emptyArt,{height:gearSize,width:gearSize}]}><Text style={s.emptyMark}>+</Text></View>}
     <Text numberOfLines={language==='de'?undefined:2} style={[s.gearName,compactGermanNames&&s.compactGermanName,oldRarity&&{color:rarityNameColor(oldRarity.id,C.dark,C.text)}]}>{old?(language==='de'?localizedItemName(language,old.id):old.name):gl('Empty slot')}{oldRank?' +'+oldRank:''}</Text>
     <Text style={s.meta}>{oldRarity?.label??slotTitle(slot)}</Text>
     {oldRecord?<View style={s.qualityBlock}>
      <View style={s.qualityHead}><Text style={s.qualityLabel}>{gl('Quality')}</Text><Text style={[s.qualityValue,{color:C.accent}]}>{craftedGearDisplayQuality(oldRecord)}</Text></View>
      <View style={s.qualityTrack}><View style={[s.qualityFill,{width:Math.max(2,Math.min(100,craftedGearDisplayQuality(oldRecord)))+'%',backgroundColor:C.accent}]}/></View>
      {oldRoll?<Text style={s.rollMultiplier}>{gearText('{multiplier} of base',{multiplier:oldRoll.multiplier})}</Text>:null}
     </View>:null}
    </View>
    <View style={s.vsColumn}><Text style={s.vsMark}>{gl('vs')}</Text></View>
    <View style={[s.gearCard,s.newGearCard]}>
     <Text style={[s.kicker,{color:E.goldSoft}]}>{gl('NEW EQUIPMENT')}</Text>
     <EquipmentArtwork item={item} rarity={rarity.id} size={gearSize} framed={false}/>
     <Text numberOfLines={language==='de'?undefined:2} style={[s.gearName,compactGermanNames&&s.compactGermanName,{color:rarityNameColor(rarity.id,C.dark,C.text)}]}>{language==='de'?localizedItemName(language,item.id):item.name}{enhancement.rank?' +'+enhancement.rank:''}</Text>
     <Text style={s.meta}>{rarity.label}</Text>
     {instance?<View style={s.qualityBlock}>
      <View style={s.qualityHead}><Text style={s.qualityLabel}>{gl('Quality')}</Text><Text style={[s.qualityValue,{color:E.goldSoft}]}>{craftedGearDisplayQuality(instance)}</Text></View>
      <View style={s.qualityTrack}><View style={[s.qualityFill,{width:Math.max(2,Math.min(100,craftedGearDisplayQuality(instance)))+'%',backgroundColor:E.goldSoft}]}/></View>
      {newRoll?<Text style={[s.rollMultiplier,{color:E.goldSoft}]}>{gearText('{multiplier} of base',{multiplier:newRoll.multiplier})}</Text>:null}
     </View>:null}
    </View>
   </View>
   {/* Once, full width: the percentile needs room to name the rarity it is measured
       against, and saying it per card would claim it twice. */}
   {newRoll?<Text style={s.rollNote}>{gearText('Better than {percent} of {rarity} crafts',{percent:newRoll.percent,rarity:gl(rarity.label)})}</Text>:null}

   <View style={s.statPanel}>
    <StatHelpDisclosure key={itemId+':'+instanceId+':'+source} label={gl('LOADOUT CHANGE')} entries={[...stats.filter(row=>row.id!=='combatPower').map(row=>({id:row.id as StatHelpId,label:row.label})),...([{id:'armor',stat:'armor'},{id:'critChance',stat:'critRate'},{id:'critDamage',stat:'critDamage'},{id:'accuracy',stat:'accuracy'},{id:'evasion',stat:'evasion'},{id:'haste',stat:'haste'}] as const).map(row=>({id:row.id,label:weaponBonusStatText(language,row.stat)}))]}/>
    {changedRows.map(row=><View key={row.key} style={s.deltaRow}>
     <View style={s.deltaHead}>
      <StatIcon kind={row.icon} size={17}/>
      <View style={s.deltaCopy}>
       <Text numberOfLines={language==='de'?undefined:1} style={s.deltaLabel}>{row.label}</Text>
       <Text style={s.deltaValues}>{row.format(row.before)} <Text style={s.deltaArrow}>→</Text> <Text style={s.deltaAfter}>{row.format(row.after)}</Text></Text>
      </View>
      <Text style={[s.deltaAmount,{color:statColor(C,row.delta)}]}>{row.formatDelta(row.delta)}</Text>
     </View>
     <View style={s.deltaTrack}>
      <View style={[s.deltaFill,{width:barWidth(row)+'%'},row.delta>0?{left:'50%',backgroundColor:C.good}:{right:'50%',backgroundColor:C.bad}]}/>
      <View style={[s.deltaCentre,{backgroundColor:C.lineStrong}]}/>
     </View>
    </View>)}
    {unchangedRows.length?<Pressable accessibilityRole="button" accessibilityState={{expanded:showUnchanged}}
      style={({pressed})=>[s.unchangedToggle,pressed&&{opacity:.7}]} onPress={()=>setShowUnchanged(value=>!value)}>
     <Text style={s.unchangedLabel}>{gearText('{count} unchanged').replace('{count}',String(unchangedRows.length))}</Text>
     <Text style={s.unchangedMark}>{showUnchanged?'−':'+'}</Text>
    </Pressable>:null}
    {showUnchanged?unchangedRows.map(row=><View key={row.key} style={s.deltaRow}>
     <View style={s.deltaHead}>
      <StatIcon kind={row.icon} size={17} muted/>
      <View style={s.deltaCopy}><Text numberOfLines={language==='de'?undefined:1} style={[s.deltaLabel,{color:C.muted}]}>{row.label}</Text></View>
      <Text style={[s.deltaAmount,{color:C.disabled}]}>{row.format(row.after)}</Text>
     </View>
    </View>):null}
   </View>

   {slot==='weapon'&&weaponChanges.length>0?<View style={s.weaponRollPanel}>
    <View style={s.rollCompareHead}>
     <Text style={s.sectionTitle}>{gl('BONUS STATS')}</Text>
     <Text style={s.rollLegend}>{weaponBonusUiText(language,'current')} → {weaponBonusUiText(language,'candidate')}</Text>
    </View>
    {weaponChanges.map(change=>{
     // A roll the new copy does not have is still worth grading: the meter then
     // shows what the equipped piece is giving up, and says so.
     const shown=change.afterBps>0?{basisPoints:change.afterBps,range:weaponRollRange(instance,itemId,change.stat),side:undefined}
      :{basisPoints:change.beforeBps,range:weaponRollRange(oldRecord,oldId,change.stat),side:weaponBonusUiText(language,'current')};
     return <View key={change.stat} accessible
      accessibilityLabel={weaponBonusStatText(language,change.stat)+': '+weaponBonusUiText(language,'current')+' '+formatBonus(weaponBonusDisplayPercent(change.beforeBps))+', '+weaponBonusUiText(language,'candidate')+' '+formatBonus(weaponBonusDisplayPercent(change.afterBps))+', '+formatBonus(weaponBonusDisplayDelta(change.deltaBps))+rollQualitySuffix(shown.basisPoints,shown.range)}
      style={[s.rollCompareRow,s.rollCompareRowStack]}>
      <View style={[s.rollCompareLine,compactBonusRows&&s.rollCompareRowStack]}>
       <Text numberOfLines={language==='de'?undefined:2} style={s.rollStatName}>{weaponBonusStatText(language,change.stat)}</Text>
       <View style={s.rollNumbers}>
        <Text style={s.rollBefore}>{formatBonus(weaponBonusDisplayPercent(change.beforeBps))}</Text>
        <Text style={s.rollArrow}>→</Text>
        <Text style={s.rollAfter}>{formatBonus(weaponBonusDisplayPercent(change.afterBps))}</Text>
        <Text style={[s.rollDelta,{color:statColor(C,change.deltaBps)}]}>{formatBonus(weaponBonusDisplayDelta(change.deltaBps))}</Text>
       </View>
      </View>
      {rollMeter(shown.basisPoints,shown.range,shown.side)}
     </View>;
    })}

   </View>:null}
   {slot!=='weapon'&&(currentRolls.length>0||newRolls.length>0)?<View style={s.weaponRollPanel}>
    <Text style={s.sectionTitle}>{gl('BONUS STATS')}</Text>
    <View style={[s.rollPair,compactBonusRows&&s.rollPairStack]}>
     <View style={s.rollSide}>
      <Text style={s.rollGroupLabel}>{gl('CURRENTLY EQUIPPED')}</Text>
      {currentRolls.length?currentRolls.map((roll,index)=><View key={index} style={s.rollEntry}>
       <Text style={s.rollValue}>{equipmentBonusDisplayText(language,roll.stat,roll.basisPoints,roll.short)}</Text>
       {rollMeter(roll.basisPoints,armorRollRange(oldRecord,oldId,roll.stat))}
      </View>):<Text style={s.note}>{gl('No bonus stats')}</Text>}
     </View>
     <View style={[s.rollSide,s.rollSideNew]}>
      <Text style={[s.rollGroupLabel,{color:E.goldSoft}]}>{gl('NEW EQUIPMENT')}</Text>
      {newRolls.length?newRolls.map((roll,index)=><View key={index} style={s.rollEntry}>
       <Text style={[s.rollValue,{color:C.good}]}>{equipmentBonusDisplayText(language,roll.stat,roll.basisPoints,roll.short)}</Text>
       {rollMeter(roll.basisPoints,armorRollRange(instance,itemId,roll.stat))}
      </View>):<Text style={s.note}>{gl('No bonus stats')}</Text>}
     </View>
    </View>
    {bonusChanges.filter(change=>change.before!==change.after).map(change=><View key={change.stat} style={[s.rollCompareRow,compactBonusRows&&s.rollCompareRowStack]}>
      <Text numberOfLines={language==='de'?undefined:2} style={s.rollStatName}>{language==='de'?weaponBonusStatText(language,change.stat):gl(WEAPON_BONUS_LABELS[change.stat])}</Text>
      <View style={s.rollNumbers}>
       <Text style={s.rollBefore}>{formatBonus(bonusPercent(change.before))}</Text>
       <Text style={s.rollArrow}>→</Text>
       <Text style={s.rollAfter}>{formatBonus(bonusPercent(change.after))}</Text>
       <Text style={[s.rollDelta,{color:statColor(C,change.after-change.before)}]}>{formatBonus(bonusDifference(change.after-change.before))}</Text>
      </View>
    </View>)}
   </View>:null}

   {sets.some(row=>row.after!==row.before)?<View style={s.setAlert}>
    <Text style={s.sectionTitle}>{gl('SET PROGRESS')}</Text>
    {sets.filter(row=>row.before!==row.after).map(row=>{
     const gained=row.after>row.before,tone=gained?C.good:C.warning;
     return <View key={row.id} style={s.setBlock}>
      <View style={s.setHead}>
       <Text style={s.setTier}>{row.tier}</Text>
       <Text numberOfLines={language==='de'?undefined:1} style={s.setName}>{row.name}</Text>
       <Text style={[s.setCount,{color:tone}]}>{row.before} → {row.after}/{row.total}</Text>
      </View>
      <EquipmentSetStripes count={Math.min(row.before,row.after)} total={row.total} next={Math.max(row.before,row.after)}
       accent={C.lineStrong} marker={tone} empty={C.line} label={row.name+': '+row.before+' → '+row.after+'/'+row.total}/>
      {row.milestones.map(milestone=><Text key={milestone.threshold} style={[s.setLine,{color:milestone.direction==='gained'?C.good:C.warning}]}>
       {milestone.threshold===6&&milestone.status==='pending'
        ?milestone.threshold+(language==='de'?' Teile · ':'pc · ')+gl('6-piece trigger not active')
        :milestone.threshold+(language==='de'?' Teile · ':'pc · ')+(milestone.direction==='gained'?gl('bonus active'):gl('bonus lost'))}</Text>)}
     </View>;
    })}
   </View>:null}

   {carryRows.length?<View style={s.carryPanel}>
    <Text style={s.sectionTitle}>{gearText('CARRIES OVER')}</Text>
    {carryRows.map(row=><View key={row.key} style={s.carryRow}>
     <StatIcon kind={row.icon} size={16} muted={!row.warn} color={row.warn?C.warning:undefined}/>
     <Text style={s.carryLabel}>{row.label}</Text>
     <Text numberOfLines={2} style={[s.carryValue,row.warn&&{color:C.warning}]}>{row.value}</Text>
    </View>)}
   </View>:null}

   <View style={s.closingPanel}>
    <Text style={s.note}>{gl('Includes upgrades, socketed gems and set bonuses. Equip to apply.')}</Text>
    {onInspect?<GameButton compact tone="secondary" title={gl('Sources & crafting uses')} onPress={onInspect}/>:null}
   </View>

   {scrollWithActions?footer:null}
  </ScrollView>
  {!scrollWithActions?footer:null}
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){
 const E=equipmentTheme(C);
 return StyleSheet.create({
  surface:{maxWidth:560,backgroundColor:E.panel,borderColor:C.lineStrong},
  compactHeader:{minHeight:62,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
  headerCopy:{flex:1,minWidth:0,gap:2},headerEyebrow:{...typography.caption,fontSize:11,color:E.goldSoft,fontWeight:'900'},headerTitle:{...typography.title,color:C.text,fontWeight:'800'},headerSub:{...typography.caption,fontSize:11,color:C.muted},
  scroll:{flex:1,minHeight:0},
  body:{paddingTop:spacing.sm,paddingBottom:spacing.md,gap:spacing.sm},
  pair:{flexDirection:'row',gap:8},
  gearCard:{flex:1,minWidth:0,alignItems:'center',gap:4,minHeight:144,padding:8,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
  newGearCard:{borderColor:E.selectedLine,backgroundColor:E.stage},
  qualityBlock:{width:'100%',gap:3,marginTop:2},
  qualityHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  qualityLabel:{...typography.caption,fontSize:10,color:C.muted,letterSpacing:.3},
  qualityValue:{...typography.caption,fontSize:11,fontWeight:'900',fontVariant:['tabular-nums']},
  rollMultiplier:{...typography.caption,fontSize:10,lineHeight:14,color:C.muted,fontWeight:'700',fontVariant:['tabular-nums'],textAlign:'center'},
  rollNote:{...typography.caption,color:C.muted,textAlign:'center',marginTop:2},
  qualityTrack:{height:4,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},
  qualityFill:{height:'100%',borderRadius:2},
  vsColumn:{width:26,alignItems:'center',justifyContent:'center'},
  vsMark:{...typography.caption,fontSize:10,fontWeight:'900',color:C.muted,letterSpacing:.6,textTransform:'uppercase'},
  verdict:{gap:8,padding:11,borderWidth:1,borderLeftWidth:3,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
  verdictGood:{borderColor:C.good,backgroundColor:C.goodSurface},
  verdictBad:{borderColor:C.bad,backgroundColor:C.badSurface},
  verdictWarn:{borderColor:C.warning,backgroundColor:C.warningSurface},
  verdictTop:{flexDirection:'row',alignItems:'flex-start',gap:10},
  verdictPowerCol:{flexShrink:0,gap:1},
  verdictPower:{...typography.hero,fontSize:33,lineHeight:36,fontWeight:'900',fontVariant:['tabular-nums']},
  verdictPowerLabel:{...typography.caption,fontSize:10,letterSpacing:1.1,fontWeight:'800',color:C.muted},
  verdictChipCol:{flex:1,minWidth:0,alignItems:'flex-end',gap:5},
  verdictChip:{...typography.caption,fontSize:11,fontWeight:'900',textAlign:'right',borderWidth:1,borderRadius:999,paddingHorizontal:9,paddingVertical:4},
  verdictRange:{...typography.caption,fontSize:11,color:C.muted,fontVariant:['tabular-nums']},
  verdictNote:{...typography.caption,color:C.text,lineHeight:17},
  tallyRow:{flexDirection:'row',flexWrap:'wrap',gap:6},
  tally:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:7,paddingVertical:3,borderWidth:1,borderColor:C.line,borderRadius:radii.sm},
  tallyCount:{...typography.caption,fontSize:11,fontWeight:'900',fontVariant:['tabular-nums']},
  tallyLabel:{...typography.caption,fontSize:11,color:C.muted},
  deltaRow:{paddingHorizontal:10,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,gap:5},
  deltaHead:{flexDirection:'row',alignItems:'center',gap:8},
  deltaCopy:{flex:1,minWidth:0,gap:1},
  deltaLabel:{...typography.bodyStrong,fontSize:13,color:C.text},
  deltaValues:{...typography.caption,fontSize:11,color:C.muted,fontVariant:['tabular-nums']},
  deltaArrow:{color:C.disabled},
  deltaAfter:{color:C.text,fontWeight:'700'},
  deltaAmount:{...typography.bodyStrong,fontSize:13,fontWeight:'900',minWidth:56,textAlign:'right',fontVariant:['tabular-nums']},
  deltaTrack:{height:5,borderRadius:3,backgroundColor:C.inputBg,overflow:'hidden',justifyContent:'center'},
  deltaFill:{position:'absolute',top:0,bottom:0,borderRadius:3},
  deltaCentre:{position:'absolute',left:'50%',top:0,bottom:0,width:1},
  unchangedToggle:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:10,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
  unchangedLabel:{...typography.caption,color:C.muted,fontWeight:'700'},
  unchangedMark:{...typography.bodyStrong,fontSize:16,color:E.goldSoft,fontWeight:'900'},
  rollPair:{flexDirection:'row',gap:8},
  rollPairStack:{flexDirection:'column'},
  rollEntry:{gap:4},
  rollMeter:{gap:3,marginTop:1},
  rollMeterTrack:{height:5,borderRadius:3,backgroundColor:C.inputBg,overflow:'hidden'},
  rollMeterFill:{height:'100%',borderRadius:3},
  rollMeterNote:{...typography.caption,fontSize:10,color:C.muted,fontVariant:['tabular-nums']},
  rollCompareLine:{flexDirection:'row',alignItems:'center',gap:8},
  rollSide:{flex:1,minWidth:0,gap:3,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm},
  rollSideNew:{borderColor:E.selectedLine},
  setBlock:{gap:5,paddingTop:4},
  setHead:{flexDirection:'row',alignItems:'center',gap:6},
  setTier:{...typography.caption,fontSize:10,fontWeight:'900',color:C.muted,borderWidth:1,borderColor:C.line,borderRadius:4,paddingHorizontal:5,paddingVertical:1},
  setName:{...typography.bodyStrong,fontSize:13,flex:1,minWidth:0,color:C.text},
  setCount:{...typography.caption,fontSize:11,fontWeight:'900',fontVariant:['tabular-nums']},
  closingPanel:{gap:8},
  carryPanel:{padding:10,gap:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
  carryRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:24},
  carryLabel:{...typography.caption,color:C.muted,minWidth:88},
  carryValue:{...typography.caption,flex:1,minWidth:0,color:C.text,fontWeight:'700',textAlign:'right'},
  kicker:{...typography.caption,fontSize:11,fontWeight:'900',color:C.muted,textAlign:'center'},
  gearName:{...typography.bodyStrong,color:C.text,textAlign:'center',minHeight:31},
  compactGermanName:{fontSize:13,lineHeight:19},
  meta:{...typography.caption,color:C.muted,textAlign:'center'},
  emptyArt:{borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,alignItems:'center',justifyContent:'center'},
  emptyMark:{fontSize:27,color:C.muted},
  statPanel:{borderWidth:1,borderColor:C.line,borderRadius:radii.sm,overflow:'hidden',backgroundColor:E.panel},
  sectionTitle:{...typography.caption,fontSize:11,fontWeight:'900',color:E.goldSoft},
  setAlert:{padding:10,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,gap:6},
  weaponRollPanel:{padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,gap:6,backgroundColor:C.panel2},
  rollGroupLabel:{...typography.caption,color:C.muted,fontSize:11,fontWeight:'800',marginTop:4},
  rollValue:{...typography.bodyStrong,color:C.text,fontWeight:'800',fontSize:12},
  rollCompareHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},
  rollLegend:{...typography.caption,color:C.muted,fontSize:11,fontWeight:'700'},
  rollCompareRow:{minHeight:31,flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingVertical:5},
  rollCompareRowStack:{alignItems:'stretch',flexDirection:'column',gap:3},
  rollStatName:{...typography.bodyStrong,color:C.text,fontSize:12,flex:1,minWidth:0},
  rollNumbers:{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:5},
  rollBefore:{...typography.caption,color:C.muted,fontSize:11,minWidth:40,textAlign:'right',fontVariant:['tabular-nums']},
  rollArrow:{...typography.caption,color:C.muted,fontSize:11},
  rollAfter:{...typography.bodyStrong,color:C.text,fontSize:11,minWidth:40,textAlign:'right',fontVariant:['tabular-nums']},
  rollDelta:{...typography.caption,fontWeight:'900',fontSize:11,minWidth:58,textAlign:'right',fontVariant:['tabular-nums']},
  setLine:{...typography.caption,fontWeight:'700'},
  note:{...typography.caption,color:C.muted,lineHeight:17},
  footer:{flexShrink:0,borderTopWidth:1,borderTopColor:C.lineStrong,paddingTop:8,paddingBottom:3,gap:7,backgroundColor:E.panel},
  footerActionRow:{flexDirection:'row',gap:6,flexWrap:'wrap'},footerActionCell:{flex:1,minWidth:44,minHeight:44,flexBasis:44,paddingHorizontal:4},
  footerActionHint:{...typography.caption,color:C.muted,textAlign:'center'},

  errorBox:{paddingVertical:12,gap:12},
  error:{...typography.caption,color:C.bad},
  warning:{...typography.caption,color:C.warning,textAlign:'center'},
 });
}
