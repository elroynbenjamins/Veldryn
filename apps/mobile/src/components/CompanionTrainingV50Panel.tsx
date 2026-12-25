import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {companionContent,companionMessage,companionTranslator,companionLabel,companionError} from '../i18n/companions';
import {companionCombatAbilityName,companionCombatBondName,companionTechniqueName} from '../i18n/companion-combat-names-de';
import {useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameCommand} from '../core/game-commands';
import type {GameState} from '../core/types';
import {visibleCombatCompanions,COMPANION_BOND_ESSENCE_REWARDS,COMPANION_RARITY_CONFIG} from '../content/combat-companions';
import {MONSTERS} from '../content/monsters';
import {assertCompanionIdle,companionAvailability,companionCanBeEquipped,companionEconomy,companionView} from '../core/companion-runtime';
import {combatCompanionUiModel,companionCurrentLevelCap,companionXpToNextLevel,sanitizeCombatCompanionState} from '../core/combat-companions';
import {companionHousingBonuses,companionHousingTier,companionHousingUpgradeAffordability,COMPANION_HOUSING_VISUALS} from '../core/companion-housing';
import {companionAscensionReadiness} from '../core/companion-ascension-readiness';
import {selectTrainingRoster,type TrainingRosterScope,type TrainingRosterRole,type TrainingRosterRarity} from '../core/companion-training-roster';
import {companionHousingMaterialSource,companionMaterialName,companionMaterialSourceTargets,companionProgressionRoadmap,companionRequirementProgress} from '../core/companion-presentation';
import type {CompanionMaterialSourceTarget} from '../core/companion-presentation';
import {companionSignatureTechnique} from '../../../../backend/src/server/companions/content';
import {activeCompanionTechnique} from '../../../../backend/src/server/companions/progression-v2';
import {companionTeamPower} from '../../../../backend/src/server/companions/team';
import {buildOwnedCompanionCombatant} from '../../../../backend/src/server/companions/combat-adapter';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {UiIcon} from './UiIcon';
import {GameButton} from './GameButton';
import {EquipmentActionGlyph} from './EquipmentActionGlyph';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {companionArtSource} from '../theme/companion-art';
import {CompanionProgressMoment,isCompanionProgressMoment} from './CompanionProgressMoment';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {CompanionHero,CompanionDisclosure,companionRarityBorder,companionRoleTone,companionFeatureTone} from './CompanionPresentation';
import {CompanionCostBreakdown} from './CompanionUpgradePresentation';
import {ResourceIcon} from './ResourceIcon';
import {CompanionBondProgressPanel} from './CompanionBondProgressPanel';

type DetailTab='Roster'|'Bond'|'Skills'|'Materials'|null;

const roleGlyph={damage:'⚔',tank:'◆',support:'✦'};
const portraitIds=['IRONWOOD_WOLF','OATHBOUND_SQUIRE','FIELD_WISP','VENOM_WEAVER','FOREST_TROLL','ECHO_BAT','MIRE_HERON','THORNLING','CAVE_SKITTER','LANTERN_WRETCH'];


export function CompanionTrainingV50Panel({state,now,onCommand,onNavigateSource,initialSelection,onSelectionChange,showPicker=true,initialTab=null}:{state:GameState;now:number;onCommand:(command:GameCommand)=>Promise<void>;initialSelection?:string;onSelectionChange?:(id:string)=>void;showPicker?:boolean;initialTab?:'Bond'|null;onNavigateSource?:(source:CompanionMaterialSourceTarget)=>void}){
 const roster=visibleCombatCompanions(state.account,now);
 const language=useGameLanguage(),t=companionTranslator(language),label=(value:string)=>companionLabel(language,value);
 const amount=(value:number)=>value.toLocaleString(language);

 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [selection,setLocalSelection]=useState(initialSelection??state.character?.equippedCombatCompanionId??'UNIT_001'),[tab,setTab]=useState<DetailTab>(initialTab),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[messageError,setMessageError]=useState(false);
 const [rosterOwnership,setRosterOwnership]=useState<'Owned'|'All'|'Locked'>('Owned'),[rosterRarity,setRosterRarity]=useState<'All'|'standard'|'rare'|'elite'|'prestige'>('All'),[rosterRole,setRosterRole]=useState<'All'|'tank'|'damage'|'support'>('All');
 const {height:windowHeight}=useWindowDimensions();
 const setSelection=(id:string)=>{setTab(null);setMessage('');setMessageError(false);setLocalSelection(id);onSelectionChange?.(id);};
 const lock=useRef(false),view=companionView(state,now),model=roster.some(def=>def.id===selection)?combatCompanionUiModel(state,selection):undefined,economy=companionEconomy(state),progress=model?.progress;
 const equipped=state.character?.equippedCombatCompanionId;
 const selectedCooldownSeconds=tab==='Skills'&&model&&progress
  ?Math.round(buildOwnedCompanionCombatant({...progress,companionId:model.def.id},{mode:'character_assist'}).abilities[0].cooldownMs/100)/10
  :model?.def.activeAbility.cooldownSeconds??0;
 const housingState=useMemo(()=>sanitizeCombatCompanionState(state),[state]);
 const quartersTier=companionHousingTier(selection,housingState.account.companionHousingTiers);
 const quarters=COMPANION_HOUSING_VISUALS[quartersTier],quartersBonus=companionHousingBonuses(quartersTier);
 const nextQuarters=COMPANION_HOUSING_VISUALS[quartersTier+1];
 const quartersUpgrade=model?.owned?companionHousingUpgradeAffordability(housingState,selection):undefined;
 const ascentCap=model?.progress?companionCurrentLevelCap(model.def,model.progress):0;
 
 const ascentBlocked=!!progress&&progress.level>=ascentCap&&progress.level<(model?.maxLevel??35);
 const successMessage=(type:string,args?:Record<string,unknown>)=>{
  const target=combatCompanionUiModel(state,typeof args?.id==='string'?args.id:selection),name=target?.def.name??'Companion';
  if(type==='companion_housing_upgrade')return 'QUARTERS UPGRADED · '+name+' gains stronger training, stats and Essence bonuses.';
  if(type==='companion_level'&&target?.progress)return 'TRAINING COMPLETE · '+name+' reached Level '+Math.min(target.maxLevel,target.progress.level+1)+'.';
  if(type==='companion_ascend'&&target?.nextAscensionTier)return 'ASCENSION COMPLETE · '+name+' reached Tier '+target.nextAscensionTier+'.';
  if(type==='companion_master')return 'PRESTIGE MASTERY COMPLETE · '+name+' reached its final mastery milestone.';
  if(type==='companion_bond_reward'){const level=Number(args?.level??0),essence=COMPANION_BOND_ESSENCE_REWARDS[level as keyof typeof COMPANION_BOND_ESSENCE_REWARDS];return 'BOND REWARD CLAIMED · '+name+' · Bond '+level+' · '+(essence===undefined?'Bond reward':essence+' Essence')+'.';}
  if(type==='companion_technique')return 'TECHNIQUE READY · '+name+' signature technique is active.';
  return 'Companion progress saved.';
 };
 const act=async(type:string,args?:Record<string,unknown>)=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');setMessageError(false);try{const success=successMessage(type,args);await onCommand({type,args});setMessage(success);}catch(error){setMessageError(true);setMessage(gameErrorText(language,error,'Unable to complete action.'));}finally{lock.current=false;setBusy(false)}};
 const idle=(id:string)=>{try{assertCompanionIdle(state,id);return true}catch{return false}};
 const affordable=(cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number}|undefined)=>!!cost&&economy.gold>=cost.gold&&economy.companionEssence>=cost.companionEssence&&economy.bondstones>=(cost.bondstones??0)&&(!cost.materialId||(economy.materials[cost.materialId]??0)>=(cost.materialQuantity??0));
 const material=(id?:string)=>id?contentText(language,companionMaterialName(id)):contentText(language,'None');
 const costBreakdown=(cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number})=>cost?<CompanionCostBreakdown rows={[{resourceId:"gold",label:t("Gold"),owned:economy.gold,required:cost.gold},{resourceId:"essence",label:t("Essence"),owned:economy.companionEssence,required:cost.companionEssence},{resourceId:"bondstones",label:t("Bondstones"),owned:economy.bondstones,required:cost.bondstones??0},...(cost.materialId?[{resourceId:cost.materialId,label:material(cost.materialId),owned:economy.materials[cost.materialId]??0,required:cost.materialQuantity??0}]:[])]}/>:null;
 const selectedDef=model?.def,rarity=selectedDef?COMPANION_RARITY_CONFIG[selectedDef.rarity]:undefined;
 const xpTarget=progress&&selectedDef&&progress.level<model!.maxLevel?companionXpToNextLevel(selectedDef.rarity,progress.level):0;
 const xpPct=ascentBlocked?100:progress&&xpTarget?Math.min(100,progress.xp/xpTarget*100):progress?100:0;
 const ascension=companionAscensionReadiness(state,selection);
 const ascensionResourceId=model?.nextAscensionCost?.materialId??selectedDef?.ascensionMaterialId;
 const sources=ascensionResourceId?companionMaterialSourceTargets(ascensionResourceId):[],roadmap=selectedDef?companionProgressionRoadmap(state,selectedDef.id):undefined;
 const ascensionBlocker=ascension.blocker==='expedition'||ascension.blocker==='scouting'||ascension.blocker==='trial'
  ?t('Companion is busy. Finish or abandon its activity first.')
  :ascension.blocker==='mastery-chamber'?t('Mastery Chamber is required for Ascension III.')
  :ascension.blocker&&ascension.blocker!=='unavailable'?t('Materials Required')+' · '+(ascension.blocker==='material'?material(ascension.resource):ascension.blocker==='gold'?t('Gold'):ascension.blocker==='essence'?t('Essence'):t('Bondstones'))+' '+amount(ascension.owned??0)+' / '+amount(ascension.required??0):undefined;
 const openSource=(source:CompanionMaterialSourceTarget)=>{if(source.kind!=='info'){setTab(null);onNavigateSource?.(source)}};
 const ownedCount=Object.keys(view.owned).length;
 const rosterCompanions=roster.filter(def=>view.codex.entries.find(entry=>entry.companionId===def.id)?.state!=='unknown')
   .filter(def=>(rosterOwnership==='All'||(rosterOwnership==='Owned' ? !!view.owned[def.id] : !view.owned[def.id]))&&(rosterRarity==='All'||def.rarity===rosterRarity)&&(rosterRole==='All'||def.role===rosterRole))
   .sort((a,b)=>Number(!!view.owned[b.id])-Number(!!view.owned[a.id])||Number(b.id===selection)-Number(a.id===selection)||Number(b.id===equipped)-Number(a.id===equipped)||contentText(language,a.name).localeCompare(contentText(language,b.name),language));
 return <View style={s.root}>
  {showPicker?<View><Text style={s.heading}>{t('Training Grounds')}</Text><Text style={s.copy}>{t('Spend Gold and Essence to level up.')}</Text></View>:null}
  {model?<View style={[s.hero,{borderColor:companionRarityBorder(model.def.rarity,C.dark)}]}><View style={s.heroHead}>{companionArtSource(model.def.id)?<Image accessibilityLabel={contentText(language,model.def.name)} source={companionArtSource(model.def.id)} resizeMode="contain" style={{width:76,height:76}}/>:null}<View style={s.flex}><Text style={s.eyebrow}>{t('COMPANION TRAINING')}</Text><Text style={s.heroName}>{contentText(language,model.def.name)}</Text><Text style={s.copy}>{companionContent(language,rarity?.label??model.def.rarity)} · <Text style={{color:companionRoleTone(model.def.role,C),fontWeight:'700'}}>{label(model.def.role)}</Text></Text></View></View>
    {progress?<><View style={s.progressHeading}><Text style={s.progressText}>{ascentBlocked?t("Ascension required"):t("Companion XP {value0}{value1}",{value0:progress.xp.toLocaleString(),value1:xpTarget?' / '+xpTarget.toLocaleString():''})}</Text><Text style={s.progressText}>{t("Lv. {value0}",{value0:progress.level})} / {ascentCap}</Text></View><View style={s.track}><View style={[s.fill,{width:(Math.max(0,xpPct)+'%') as any}]}/></View>{(progress.bankedXp??0)>0?<Text style={s.ready}>{t('Stored XP: {value0}',{value0:amount(progress.bankedXp??0)})}{ascentBlocked?' · '+t('Applied automatically after ascension'):''}</Text>:null}</>:<Text style={s.lockBadge}>{t("LOCKED")}</Text>}
  </View>:null}
  {showPicker?<GameButton compact tone="secondary" title={t('Change companion')} icon={<EquipmentActionGlyph name="swap" color={C.secondaryButtonText}/>} style={{width:44,minWidth:44,minHeight:44,paddingHorizontal:4}} disabled={busy} onPress={()=>setTab('Roster')}/>:null}
  {model?.owned&&progress?<CompanionBondProgressPanel
   progress={progress} companionId={selection} claims={state.account.companionBondRewardClaims??[]}
   traitName={companionCombatBondName(language,model.def.id,model.def.bondTrait.name)}
   traitDescription={companionContent(language,model.def.bondTrait.description)}
   bondHallLevel={state.account.companionSanctuary?.bondHallLevel??0}
   onOpen={()=>{setMessage('');setTab('Bond')}}
  />:null}

  {model?.owned&&progress?<View style={[s.quartersCard,{borderColor:quarters.borderColor}]}>
    <View style={s.between}>
      <View style={s.flex}>
        <Text style={s.subheading}>{t('COMPANION QUARTERS')}</Text>
        <Text style={s.sectionTitle}>{companionContent(language,quarters.label)}</Text>
      </View>
      <Text style={s.quartersCap}>{t('Tier {value0}/3',{value0:quartersTier})}</Text>
    </View>
    <Text style={s.copy}>{t('Housing improves training and companion stats. Only Ascension and rarity limit levels.')}</Text>
     <Text style={s.done}>{t('Training XP +{value0}% · Stats +{value1}% · Essence cost -{value2}%',{value0:quartersBonus.trainingXpPct,value1:quartersBonus.statPct,value2:quartersBonus.essenceDiscountPct})}</Text>
    {quartersUpgrade?.cost&&nextQuarters?<View style={s.quartersNext}>
      <View style={s.between}>
        <Text style={s.sectionTitle}>{t('Next: {value0}',{value0:companionContent(language,nextQuarters.label)})}</Text>
      </View>
      <Text style={s.done}>{t('Training XP +{value0}% · Stats +{value1}% · Essence cost -{value2}%',{value0:companionHousingBonuses(quartersTier+1).trainingXpPct,value1:companionHousingBonuses(quartersTier+1).statPct,value2:companionHousingBonuses(quartersTier+1).essenceDiscountPct})}</Text>
      <View style={s.quartersMaterial}>
        <ResourceIcon resourceId="gold" size={24}/>
        <Text style={[s.quartersResource,economy.gold>=quartersUpgrade.cost.gold?s.done:s.ready]}>{economy.gold>=quartersUpgrade.cost.gold?'✓ ':'○ '}{t('Gold')} · {amount(economy.gold)}/{amount(quartersUpgrade.cost.gold)}</Text>
      </View>
      {quartersUpgrade.materials.map(item=>{const source=companionHousingMaterialSource(item.itemId);return <View key={item.itemId} style={s.quartersMaterial}>
        <ResourceIcon resourceId={item.itemId} size={24}/>
        <Text style={[s.quartersResource,item.owned>=item.quantity?s.done:s.ready]}>{item.owned>=item.quantity?'✓ ':'○ '}{contentText(language,companionMaterialName(item.itemId))} · {amount(item.owned)}/{amount(item.quantity)}</Text>
        {item.owned<item.quantity&&source&&source.kind!=='info'?<GameButton compact tone="secondary" title={t('Go')} icon={<EquipmentActionGlyph name="next" color={C.secondaryButtonText}/>} style={{width:44,minWidth:44,minHeight:44,paddingHorizontal:4}} onPress={()=>openSource(source)}/>:null}
      </View>})}
      <GameButton title={quartersUpgrade.ready?t('Upgrade Quarters'):t('Materials Required')} disabled={busy||!quartersUpgrade.ready} onPress={()=>act('companion_housing_upgrade',{id:selection})}/>
    </View>:<Text style={s.done}>{t('Housing fully upgraded.')}</Text>}
  </View>:null}

  {!model?<Text style={s.copy}>{t("No companion selected.")}</Text>:!model.owned?<View style={s.section}><Text style={s.sectionTitle}>{t("Unlock Requirements")}</Text>{model.def.unlockRequirements.map((req,index)=>{const p=companionRequirementProgress(state,req);return <View key={index} style={s.requirement}><Text style={p.complete?s.done:s.copy}>{p.complete ? '✓' : '○'}{companionContent(language,req.description)}</Text><Text style={p.complete?s.done:s.copy}>{p.current}/{p.total}</Text></View>})}<Text style={s.help}>{t("Unavailable requirements remain locked.")}</Text></View>:progress&&<>
   <View style={s.section}>
    <View style={s.between}><Text style={s.subheading}>{t('NEXT LEVEL')}</Text><Text style={s.ready}>{!idle(selection)?companionContent(language,companionAvailability(state,selection).label):progress.level>=model.maxLevel?t('Maximum level'):ascentBlocked?t('Ascension required'):model.nextLevelCost&&!affordable(model.nextLevelCost)?t('Materials Required'):model.nextLevelCost?t('Ready to train'):t('Training unavailable')}</Text></View>
    {model.nextLevelCost?<><View style={s.upgradeCard}>
      <Text style={s.levelValue}>{t('Level {value0}',{value0:progress.level})} → {progress.level+1}</Text>
      <Text style={s.copy}>{t('Companion Power {value0}',{value0:amount(companionTeamPower([selection],view.owned))})} → {amount(companionTeamPower([selection],{...view.owned,[selection]:{...view.owned[selection],level:progress.level+1}}))}</Text>
      {costBreakdown(model.nextLevelCost)}
    </View>
    <GameButton title={busy?t('Training…'):t('Train to Level {value0}',{value0:progress.level+1})} disabled={busy||!idle(selection)||!affordable(model.nextLevelCost)} onPress={()=>act('companion_level',{id:selection})}/></>:<View style={s.cost}><Text style={s.done}>{progress.level>=model.maxLevel?t('Maximum companion level reached.'):ascentBlocked?t('Ascend your companion to resume training.'):t('Training unavailable.')}</Text><Text style={s.copy}>{roadmap?companionContent(language,roadmap.nextStep):''}</Text></View>}
    {model.equipped?<GameButton title={t("Unequip Companion")} disabled={busy} tone="secondary" onPress={()=>act('companion_unequip')}/>:<GameButton title={model.compatible ? t("Equip Companion") : t("Same role as your character")} disabled={busy||!model.compatible||!companionCanBeEquipped(state,selection)} onPress={()=>act('companion_equip',{id:selection})}/>}</View>



  </>}

  {model?.owned&&progress?<View style={s.section}>
    <Text style={s.subheading}>{t('Other ways to grow')}</Text>
    <View style={s.growthPair}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Abilities & Techniques')} onPress={()=>{setMessage('');setTab('Skills')}} style={({pressed})=>[s.growthTile,s.growthHalfTile,{borderColor:companionFeatureTone('Skills',C),backgroundColor:C.specialSurface},pressed&&s.growthPressed]}>
        <View style={s.growthTileHead}><UiIcon name="skills" size={21}/><Text style={s.growthValue}>›</Text></View>
        <Text style={s.growthTitle}>{t('Abilities & Techniques')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Materials & Ascension')} onPress={()=>{setMessage('');setTab('Materials')}} style={({pressed})=>[s.growthTile,s.growthHalfTile,{borderColor:companionFeatureTone('Materials',C),backgroundColor:C.warningSurface},pressed&&s.growthPressed]}>
        <View style={s.growthTileHead}><UiIcon name="inventory" size={21}/><Text style={s.growthValue}>{progress.ascensionTier} ›</Text></View>
        <Text style={s.growthTitle}>{t('Materials & Ascension')}</Text>
      </Pressable>
    </View>
  </View>:null}
  <GameModalSurface visible={tab!==null} onClose={()=>{if(!busy)setTab(null)}} dismissOnBackdrop={!busy} reduceMotion={state.settings.reduceMotion} surfaceStyle={{maxHeight:windowHeight*.9}}>
   <GameModalHeader domain="companions" title={tab==='Roster'?t('Change companion'):tab==='Bond'?t('Bond'):tab==='Skills'?t('Abilities & Techniques'):t('Materials & Ascension')} onClose={()=>{if(!busy)setTab(null)}} closeDisabled={busy}/>
   <ScrollView key={tab} style={{flexShrink:1}} showsVerticalScrollIndicator={false} contentContainerStyle={{paddingVertical:16,gap:14,paddingBottom:28}} showsHorizontalScrollIndicator={false}>
    {tab==='Roster'?<>
      <View style={s.filterGroup}>
        <Text style={s.filterCaption}>{t('Ownership')}</Text>
        <ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterLine}>
          {(['Owned','All','Locked'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:rosterOwnership===value}} onPress={()=>setRosterOwnership(value)} style={[s.filterChip,rosterOwnership===value&&s.filterActive]}><Text style={s.filterLabel}>{t(value)}</Text></Pressable>)}
        </ScrollView>
        <Text style={s.filterCaption}>{t('Rarity')}</Text>
        <ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterLine}>
          {(['All','standard','rare','elite','prestige'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:rosterRarity===value}} onPress={()=>setRosterRarity(value)} style={[s.filterChip,rosterRarity===value&&s.filterActive]}><Text style={s.filterLabel}>{value==='All'?t('All'):companionContent(language,COMPANION_RARITY_CONFIG[value].label)}</Text></Pressable>)}
        </ScrollView>
        <Text style={s.filterCaption}>{t('Role')}</Text>
        <ScrollView horizontal showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterLine}>
          {(['All','tank','damage','support'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:rosterRole===value}} onPress={()=>setRosterRole(value)} style={[s.filterChip,rosterRole===value&&s.filterActive]}><Text style={s.filterLabel}>{value==='All'?t('All'):label(value)}</Text></Pressable>)}
        </ScrollView>
      </View>
      <View style={s.roster}>
        {rosterCompanions.map(def=>{const owned=!!view.owned[def.id],selected=selection===def.id,originalIndex=roster.findIndex(row=>row.id===def.id),portrait=MONSTERS.find(monster=>monster.id===portraitIds[originalIndex%portraitIds.length]),art=companionArtSource(def.id);return <Pressable key={def.id} accessibilityRole="button" accessibilityState={{selected}} onPress={()=>setSelection(def.id)} style={[s.companionCard,{borderColor:companionRarityBorder(def.rarity,C.dark)},selected&&s.selected,!owned&&s.locked]}>{art?<Image source={art} resizeMode="contain" style={s.rosterArt}/>:portrait?<MonsterPortraitFrame monster={portrait} size={54} framed={false}/>:<Text style={s.glyph}>{roleGlyph[def.role]}</Text>}<Text numberOfLines={1} style={s.cardName}>{contentText(language,def.name)}</Text><Text style={s.cardMeta}>{owned?t("Lv {value0}",{value0:view.owned[def.id].level}):t('Locked')} · {label(def.role)}</Text></Pressable>})}
        {!rosterCompanions.length?<Text style={s.help}>{t('No companions match these filters.')}</Text>:null}
      </View>
      <Text style={s.rosterCount}>{t("{value0}/{value1} companions owned",{value0:ownedCount,value1:roster.length})}</Text>
    </>:null}
    {model?.owned&&progress?<>   {tab==='Bond'?<CompanionBondProgressPanel
  mode="full" progress={progress} companionId={selection} claims={state.account.companionBondRewardClaims??[]}
  traitName={companionCombatBondName(language,model.def.id,model.def.bondTrait.name)}
  traitDescription={companionContent(language,model.def.bondTrait.description)}
  bondHallLevel={state.account.companionSanctuary?.bondHallLevel??0}
  busy={busy} onClaim={level=>void act('companion_bond_reward',{id:selection,level})}
 />:null}
   {tab==='Skills'?(()=>{const signatureTechnique=companionSignatureTechnique(selection),techniqueActive=!!activeCompanionTechnique(view.owned[selection]);return <View style={s.section}><Text style={s.sectionTitle}>{t("Abilities & Techniques")}</Text><View style={[s.ability,{borderColor:C.special}]}><Text style={[s.abilityType,{color:C.special}]}>{t("ACTIVE · {value0}s", {value0: selectedCooldownSeconds})}</Text><Text style={s.sectionTitle}>{companionCombatAbilityName(language,model.def.id,model.def.activeAbility.name)}</Text><Text style={s.copy}>{companionContent(language,model.def.activeAbility.description)}</Text></View><View style={[s.ability,{borderColor:C.good}]}><Text style={[s.abilityType,{color:C.good}]}>{t("PASSIVE")}</Text><Text style={s.sectionTitle}>{t("Passive Effect")}</Text><Text style={s.copy}>{companionContent(language,model.def.passiveAbility.description)}</Text></View><Text style={s.subheading}>{t("SIGNATURE TECHNIQUE")}</Text>{signatureTechnique?<View style={[s.technique,techniqueActive&&s.techniqueActive]}><View style={s.flex}><Text style={s.sectionTitle}>{companionTechniqueName(language,signatureTechnique.id,signatureTechnique.name)}</Text><Text style={s.copy}>{companionContent(language,signatureTechnique.description)}</Text></View><Text style={[s.abilityType,{color:techniqueActive?C.good:C.muted}]}>{techniqueActive?t("ACTIVE"):t("LOCKED")}</Text></View>:null}<Text style={s.help}>{t("Each companion has one technique. It applies on its own at Ascension II or Bond 7 — there is nothing to choose and nothing to pay.")}</Text></View>;})():null}
   {tab==='Materials'?<View style={s.section}>
    <Text style={s.sectionTitle}>{t("Materials & Ascension")}</Text>
    {model.nextAscensionCost?<View style={s.cost}>
      <Text style={s.costLabel}>{t("ASCEND TO TIER {value0}",{value0:model.nextAscensionTier??0})}</Text>
      {costBreakdown(model.nextAscensionCost)}
      {ascensionBlocker?<Text accessibilityRole="alert" style={[s.copy,{color:C.bad}]}>{ascensionBlocker}</Text>:null}
      <GameButton title={busy?t('Ascending…'):t("Ascend to Tier {value0}",{value0:model.nextAscensionTier??0})}
       loading={busy} tone={ascension.ready?'primary':'secondary'} disabled={busy||!ascension.ready}
       onPress={()=>act('companion_ascend',{id:selection})}/>
    </View>:<Text style={s.copy}>{roadmap?companionContent(language,roadmap.power.find(step=>step.status!=='complete')?.detail??t("No further ascension is currently available.")):t("No further ascension is currently available.")}</Text>}
    {message?<Text accessibilityLiveRegion={messageError?'assertive':'polite'} style={[s.message,messageError&&{color:C.bad}]}>{messageError?message:companionMessage(language,message)}</Text>:null}
    {ascensionResourceId?<View style={s.materialCard}>
      <View style={s.topLine}><ResourceIcon resourceId={ascensionResourceId} size={26}/><View style={s.flex}>
       <Text style={s.materialName}>{material(ascensionResourceId)}</Text>
       <Text style={s.materialOwned}>{t("{value0} owned",{value0:amount(economy.materials[ascensionResourceId]??0)})}</Text>
      </View></View>
      {sources.slice(0,4).map(source=><View key={source.id} style={s.sourceRow}><View style={s.flex}><Text style={s.sourceName}>{companionContent(language,source.label)}</Text><Text style={s.copy}>{companionContent(language,source.detail)}</Text></View>{source.kind!=='info'?<Pressable accessibilityRole="button" onPress={()=>openSource(source)} style={s.sourceButton}><Text style={s.sourceButtonText}>{t("GO →")}</Text></Pressable>:null}</View>)}
    </View>:null}
    {model.def.rarity==='prestige'&&progress.level===35&&!progress.mastered?<GameButton title={t("Complete Prestige Mastery")} disabled={busy||!idle(selection)} onPress={()=>act('companion_master',{id:selection})}/>:null}
   </View>:null}</>:null}
    {tab==='Materials'&&roadmap?.owned?<View style={s.roadmap}><Text style={s.sectionTitle}>{t('Progression Roadmap')}</Text>{roadmap.power.map(step=><View key={step.id} style={s.roadmapRow}><Text style={s.copy}>{companionContent(language,step.label)}</Text><Text style={s.roadmapReward}>{companionContent(language,step.reward)}</Text></View>)}</View>:null}
    {message&&tab!=='Materials'?<Text accessibilityLiveRegion={messageError?'assertive':'polite'} style={[s.message,messageError&&{color:C.bad}]}>{messageError?message:companionMessage(language,message)}</Text>:null}
   </ScrollView>
  </GameModalSurface>
  {message?(isCompanionProgressMoment(message)?<CompanionProgressMoment message={message} reduceMotion={state.settings.reduceMotion}/>:<Text accessibilityLiveRegion="polite" style={s.message}>{messageError?message:companionMessage(language,message)}</Text>):null}
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({quartersCard:{padding:12,gap:8,borderWidth:1,borderRadius:radii.md,backgroundColor:C.panel2},quartersCap:{fontSize:10,fontWeight:'900',color:C.accent},quartersNext:{gap:7,paddingTop:7,borderTopWidth:1,borderTopColor:C.line},quartersMaterial:{flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between',minHeight:34},quartersResource:{flex:1,minWidth:0,fontSize:12,fontWeight:'700'},growthGrid:{gap:8},growthPair:{flexDirection:'row',alignItems:'stretch',gap:8},growthTile:{minHeight:76,justifyContent:'space-between',gap:7,paddingHorizontal:12,paddingVertical:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},growthHalfTile:{flex:1,minWidth:0},growthTileHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},growthTileWide:{width:'100%',minHeight:56,flexDirection:'row',alignItems:'center',justifyContent:'flex-start',gap:10},growthTitle:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text,flexShrink:1},growthWideTitle:{flex:1,minWidth:0},growthValue:{fontSize:11,fontWeight:'900',color:C.warning,textAlign:'right'},growthPressed:{opacity:.82},filterGroup:{gap:6},filterLine:{flexDirection:'row',gap:6,paddingVertical:3,paddingRight:10},filterCaption:{fontSize:10,fontWeight:'800',color:C.muted},filterChip:{minHeight:44,paddingHorizontal:12,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:18,backgroundColor:C.panel2},filterActive:{borderColor:C.accent,backgroundColor:C.selection},filterLabel:{fontSize:10,color:C.text,fontWeight:'700'},upgradeCard:{padding:16,gap:14,borderWidth:1,borderTopWidth:3,borderColor:C.line,borderTopColor:C.accent,borderRadius:14,backgroundColor:C.panel2},comparison:{flexDirection:"row",alignItems:"center",gap:10},levelValue:{fontSize:23,lineHeight:30,fontWeight:"800",color:C.text},arrow:{fontSize:24,color:C.accent},growthRoute:{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:16,borderTopWidth:1,borderTopColor:C.line,minHeight:72},root:{gap:spacing.md},topLine:{flexDirection:'row',alignItems:'center',gap:8},flex:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:1},heading:{...typography.title,color:C.text},resource:{color:C.accent,fontSize:10,fontWeight:'900',textAlign:'right'},copy:{...typography.body,color:C.muted,lineHeight:19},roster:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingVertical:3},companionCard:{width:'48%',flexGrow:1,maxWidth:'49%',minHeight:112,padding:8,gap:4,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},selected:{backgroundColor:C.selection},locked:{opacity:.5},glyph:{fontSize:26,color:C.accent},cardName:{color:C.text,fontSize:11,fontWeight:'900'},cardMeta:{color:C.muted,fontSize:11,textTransform:'capitalize'},rosterCount:{color:C.muted,fontSize:9,textAlign:'right'},rosterArt:{width:72,height:72,alignSelf:'center'},hero:{padding:12,gap:7,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel2},heroHead:{flexDirection:'row',alignItems:'center',gap:9},roleBadge:{width:42,height:42,borderRadius:21,borderWidth:1,borderColor:C.accent,alignItems:'center',justifyContent:'center'},roleGlyph:{fontSize:19,color:C.accent},heroName:{...typography.title,color:C.text},heroMeta:{...typography.caption,color:C.muted,textTransform:'capitalize'},levelBadge:{color:C.good,fontWeight:'900'},lockBadge:{color:C.warning,fontWeight:'900'},progressHeading:{flexDirection:'row',justifyContent:'space-between',gap:8},progressText:{color:C.info,fontSize:10,fontWeight:'800'},track:{height:7,backgroundColor:C.bg,borderRadius:4,overflow:'hidden'},fill:{height:'100%',backgroundColor:C.good},tabs:{flexDirection:'row',gap:4,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.bg},tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:radii.sm},tabActive:{backgroundColor:C.selection},tabText:{fontSize:10,color:C.muted,fontWeight:'800'},tabTextActive:{color:C.text},section:{gap:10},sectionTitle:{...typography.bodyStrong,color:C.text},subheading:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},requirement:{flexDirection:'row',justifyContent:'space-between',gap:8,paddingVertical:5,borderTopWidth:1,borderTopColor:C.line},done:{color:C.good,fontWeight:'800'},help:{...typography.caption,color:C.info,lineHeight:17},statGrid:{flexDirection:'row',gap:7},stat:{flex:1,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,alignItems:'center'},statValue:{fontSize:16,color:C.text,fontWeight:'900'},statLabel:{fontSize:10,color:C.muted,fontWeight:'900'},cost:{padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},costLabel:{fontSize:9,color:C.muted,fontWeight:'900'},costText:{color:C.text,fontSize:11,fontWeight:'800',marginTop:2},bondRow:{flexDirection:'row',alignItems:'center',gap:10},bondBig:{fontSize:34,color:C.accent,fontWeight:'900'},trait:{padding:10,borderLeftWidth:3,borderLeftColor:C.accent,backgroundColor:C.panel2},ability:{padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},abilityType:{fontSize:9,color:C.info,fontWeight:'900',letterSpacing:.7},technique:{flexDirection:'row',alignItems:'center',gap:8,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.md},techniqueActive:{borderColor:C.good,backgroundColor:C.goodSurface},materialCard:{padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},materialName:{color:C.text,fontWeight:'900'},materialOwned:{color:C.accent,fontSize:11,fontWeight:'900'},between:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:8},roadmap:{gap:6,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},roadmapRow:{minHeight:34,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,borderTopWidth:1,borderTopColor:C.line,paddingTop:5},roadmapReward:{flex:1,color:C.info,fontSize:9,fontWeight:'800',textAlign:'right'},nextBadge:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.7},ready:{color:C.warning,fontWeight:'900'},sourceRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:1,borderTopColor:C.line,paddingTop:7},sourceName:{color:C.text,fontSize:11,fontWeight:'900'},sourceButton:{minWidth:56,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8,borderWidth:1,borderColor:C.info,borderRadius:radii.sm,backgroundColor:C.infoSurface},sourceButtonText:{color:C.info,fontSize:10,fontWeight:'900'},message:{color:C.info,textAlign:'center',fontWeight:'800'}});}
