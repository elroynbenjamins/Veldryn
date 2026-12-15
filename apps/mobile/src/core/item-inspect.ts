import {itemDef} from '../content/items';
import {gemPouch,isGemPouchItemId} from './gem-pouch';
import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS,monsterRewardDisplayV2} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {equipmentSetDef,equippedSetPieceCount} from '../content/equipment-sets';
import {isLiveSixPieceBonus,equippedPartySetPieces23} from './equipment-set-runtime';
import {partyEquipmentDefinition23,partyEquipmentSetDefinition23} from '../content/party-event-equipment-catalog-23';
import {GameState,SkillId} from './types';
import {workingTowardDestinationAvailability,workingTowardItemSourceEntries,type WorkingTowardDestination,type WorkingTowardDestinationAvailability} from './working-toward';
import {enhancedGearStats,enhancedGearStatsAtRank,equippedCraftedInstance,gearEnhancement,normalizeEnhancementGemSlots,gemEffectDescription,gemSocketCapacity,gemSocketKind,gemSocketState,legacyGemBonusValue,MAX_UPGRADE_RANK,upgradeQuote} from './equipment-enhancement';
import {canonicalGemMetaV1,formatGemValueV1} from './gem-progression-v1';
import {gemRolledValueV1,mobileGemFamilyV1} from '../content/gems-v1';
import {gemPouchBonusDisplayV1} from './gem-pouch-bonus-display';
import {effectiveStats} from './game';
import {combatPowerRating} from './combat-power';
import {previewEquipment} from './equipment-preview';
import {rarityMeta} from './item-rarity';
import {craftedGearDisplayQuality,craftedGearInstances,craftedInstancesForItem,effectiveOwnedGearRarity} from './crafted-gear-instances';
import {acquisitionEstimateLabel,acquisitionProjectionForDestination} from './balance-projection';
import {displayStat} from './stat-display';
import {materialAcquisitionPlanForDestination,materialAcquisitionPlanSummary} from './material-acquisition-plan';
import {equipmentBonusLine} from './equipment-bonus-rolls';
import {weaponBonusLine} from './weapon-bonus-rolls';
import {validateGatheringToolRoll,gatheringToolBonusLabel} from './gathering-tool-rolls';

export type ItemInspectSourceKind='gathering'|'crafting'|'combat'|'dungeon'|'dismantling'|'starting';
export interface ItemInspectSource{kind:ItemInspectSourceKind;typeLabel?:string;title:string;detail:string;navigation?:WorkingTowardDestination;availability?:WorkingTowardDestinationAvailability;estimatedSeconds?:number;estimateLabel?:string;chainLabel?:string;chainBlockedReason?:string;}
export interface ItemRecipeUse{recipeId:string;name:string;outputItemId:string;outputName:string;skill:string;level:number;quantity:number;isRecipeUnlock:boolean;navigation:WorkingTowardDestination;availability:WorkingTowardDestinationAvailability;}
export interface ItemGearDecision{
 compatible:boolean;previewAvailable:boolean;alreadyEquipped:boolean;replaces?:{itemId:string;name:string;rank:number};
 loadoutBefore:{attack:number;defense:number;hp:number;power:number};loadoutAfter:{attack:number;defense:number;hp:number;power:number};loadoutDelta:{attack:number;defense:number;hp:number;power:number};
 combatPower:{before:number;after:number;delta:number;maxGain:number};
 maxRank:number;maxItemStats:{attack:number;defense:number;hp:number};maxLoadoutGain:{attack:number;defense:number;hp:number;power:number};
 gems:Array<{id:string;name:string;kind:'stat'|'effect';detail:string;stat?:string;percent?:number}>;
 set?:{name:string;tier:string;currentPieces:number;previewPieces:number;required:number;reached?:{pieces:number;bonus:string};next?:{pieces:number;bonus:string};active:readonly {pieces:number;bonus:string;runtime:'live'|'trigger-hook-pending'}[]};
}
const title=(value:string)=>value.toLowerCase().split('_').map(part=>part?part[0].toUpperCase()+part.slice(1):part).join(' ');
const pct=(value:number)=>value>=.1?`${Math.round(value*100)}%`:`${(value*100).toFixed(value<.01?2:1)}%`;

export function itemInspectModel(state:GameState,itemId:string,instanceId?:string|null,source:'inventory'|'bank'|'equipment_pouch'='inventory'){
  const item=itemDef(itemId);
  // Tool receipts and equipment receipts are separate immutable collections.
  // A tool must never be validated as a crafted gear instance on inspection.
  const selectedCopy=item.type==='gear'&&instanceId?craftedGearInstances(state).find(copy=>copy.id===instanceId&&copy.itemId===itemId):undefined;
  const selectedToolCopy=item.type==='tool'&&instanceId
    ?validateGatheringToolRoll(state.account.craftedGatheringToolInstances?.find(copy=>copy.id===instanceId),itemId):undefined;
  if(instanceId&&!selectedCopy&&item.type==='gear')throw new Error('Unknown selected equipment copy');
  const rarityId=selectedToolCopy?.rarity??selectedCopy?.rarity??(item.type==='gear'?effectiveOwnedGearRarity(state,itemId):item.rarity??'common'),rarity=rarityMeta(rarityId);
  const sources:ItemInspectSource[]=[];

  for(const node of [...GATHERING,...HERB_NODES]){
    if(node.itemId!==itemId)continue;
    sources.push({kind:'gathering',title:node.name,detail:`${title(node.skillId)} Lv ${node.unlockLevel} · ${title(node.zoneId)}`,navigation:{kind:'skills',skillId:node.skillId as SkillId,mode:'gathering',actionId:node.id,regionId:node.zoneId,button:'Open source',detail:`Open ${node.name} in ${title(node.zoneId)}.`}});
  }
  for(const recipe of RECIPES){
    if(recipe.output.itemId!==itemId)continue;
    sources.push({kind:'crafting',title:recipe.name,detail:`${title(recipe.skillId)} Lv ${recipe.level} · ${recipe.gold} gold`,navigation:{kind:'skills',skillId:recipe.skillId,mode:'crafting',recipeId:recipe.id,button:'Open recipe',detail:`Open ${recipe.name}.`}});
  }
  for(const monster of MONSTERS){
    for(const drop of monsterRewardDisplayV2(monster)){
      if(drop.itemId!==itemId)continue;
      const regionId=WORLD_ZONES.find(zone=>zone.name===monster.zone)?.id;
      sources.push({kind:'combat',title:monster.name,detail:`${monster.zone} · Lv ${monster.level} · ${pct(drop.chance)} drop`,navigation:{kind:'combat',monsterId:monster.id,zoneName:monster.zone,regionId,button:'Open hunt',detail:`Open ${monster.name} in ${monster.zone}.`}});
    }
  }
  if(item.id.startsWith('START_')||item.id.startsWith('basic_'))sources.unshift({kind:'starting',title:'Starting equipment',detail:'Granted by a matching class loadout.'});
  if(item.type==='material'){
    const materialSources=workingTowardItemSourceEntries(state,itemId).map(source=>{
      const projection=acquisitionProjectionForDestination(state,itemId,1,source.destination);
      const plan=projection||source.type!=='crafting'?undefined:materialAcquisitionPlanForDestination(state,itemId,1,source.destination);
      const summary=plan?materialAcquisitionPlanSummary(plan):undefined;
      return {
        kind:(source.type==='monster_drop'?'combat':source.type) as ItemInspectSourceKind,
        typeLabel:source.typeLabel,
        title:source.title,
        detail:source.destination.detail,
        navigation:source.destination,
        availability:source.availability,
        ...(projection?{estimatedSeconds:projection.etaSeconds,estimateLabel:acquisitionEstimateLabel(projection)}:{}),
        ...(plan?.etaSeconds!==undefined?{estimatedSeconds:plan.etaSeconds}:{}),
        ...(summary?.estimate?{estimateLabel:summary.estimate}:{}),
        ...(summary?.chain?{chainLabel:summary.chain}:{}),
        ...(!summary?.complete&&summary?.blockedReasons[0]?{chainBlockedReason:summary.blockedReasons[0]}:{}),
      };
    });
    sources.splice(0,sources.length,...materialSources);
  }

  const usedIn:Omit<ItemRecipeUse,'availability'>[]=RECIPES.flatMap(recipe=>{
    // Ordinary ingredients retain their existing uses. A learned recipe/blueprint
    // is a knowledge unlock, not an input consumed by each crafting attempt.
    const amounts=recipe.inputs.filter(input=>input.itemId===itemId).map(input=>input.quantity);
    const isRecipeBlueprint=!!item.knowledgeUnlockId
      &&recipe.knowledgeItemId===itemId&&recipe.requiredKnowledgeId===item.knowledgeUnlockId;
    if(isRecipeBlueprint)amounts.push(0);
    return amounts.map(quantity=>({
      recipeId:recipe.id,name:recipe.name,outputItemId:recipe.output.itemId,outputName:itemDef(recipe.output.itemId).name,
      skill:title(recipe.skillId),level:recipe.level,quantity,isRecipeUnlock:isRecipeBlueprint&&quantity===0,
      navigation:{kind:'skills',skillId:recipe.skillId,mode:'crafting',recipeId:recipe.id,button:'View recipe',detail:`Open ${recipe.name}.`} as WorkingTowardDestination,
    }));
  });

  // Individual rolled copies each occupy their own stack. Sum all copies so
  // the inspector never reports '1 owned' when multiple tools are present.
  const inventoryQuantity=state.inventory.stacks.reduce((total,stack)=>total+(stack.itemId===itemId?stack.quantity:0),0);
  const bankQuantity=state.bank.stacks.reduce((total,stack)=>total+(stack.itemId===itemId?stack.quantity:0),0);
  const pouchQuantity=isGemPouchItemId(itemId)?gemPouch(state).stacks.find(stack=>stack.itemId===itemId)?.quantity??0:0;
  const effectLines:string[]=[];
  const eventDefinition=partyEquipmentDefinition23(itemId);
  if(eventDefinition){
    effectLines.push('Party Event chest equipment · Tier '+eventDefinition.tier);
    effectLines.push('Same-tier equipped copies are required for set bonuses. Bonuses are pending release.');
  }
  if(itemId==='ASTERFALL_MINERAL_ESSENCE')effectLines.push('Rare Mining find · improves T1/T2 equipment (+1 to +4). Verdant Binding Resin remains a Forge material.');
  let upgrade:undefined|{rank:number;nextRank:number;successChance:number;dust:number;cores:number;gold:number;materials:{itemId:string;name:string;quantity:number}[];maxed:boolean;failures:number;equipped:boolean};
  let sockets:undefined|{filled:number;capacity:number;statGemName?:string;effectGemName?:string};
  let stats:undefined|{attack:number;defense:number;hp:number};
  let gearDecision:ItemGearDecision|undefined;

  if(item.type==='gear'){
    const compatible=!!state.character&&!!item.slot
      &&(!item.classRestriction||item.classRestriction===state.character.classId)
      &&state.character.level>=(item.requiredLevel??1);
    const equippedSame=!!state.character&&!!item.slot&&state.character.equipment[item.slot]===itemId
      &&(!selectedCopy||state.character.equipmentInstanceIds?.[item.slot]===selectedCopy.id);
    let previewState=state,previewAvailable=false;
    // Bank copies can be inspected but cannot be equipped directly. A selected
    // Inventory/Pouch receipt must pass the same reducer as Compare & Swap.
    if(compatible&&source!=='bank'){
      try{
        previewState=equippedSame?state:previewEquipment(state,itemId,selectedCopy?.id,source);
        previewAvailable=true;
      }catch{
        // A missing/stale exact copy is never replaced by a speculative preview.
      }
    }
    const enhancement=selectedCopy
      ?{...normalizeEnhancementGemSlots(selectedCopy.enhancement),rank:selectedCopy.enhancement.rank,failures:selectedCopy.enhancement.failures}
      :gearEnhancement(previewState,itemId);
    const quote=upgradeQuote(previewState,itemId,selectedCopy?.id);
    stats=selectedCopy
      ?enhancedGearStatsAtRank(state,itemId,enhancement.rank,selectedCopy.id)
      :enhancedGearStats(previewState,itemId);
    upgrade={rank:enhancement.rank,nextRank:quote.targetRank,successChance:quote.successChance,dust:quote.dust,cores:quote.cores,gold:quote.gold,materials:quote.materials.map(material=>({itemId:material.itemId,name:itemDef(material.itemId).name,quantity:material.quantity})),maxed:quote.maxed,failures:enhancement.failures,equipped:equippedSame};
    const capacity=gemSocketCapacity(itemId),slotState=selectedCopy?normalizeEnhancementGemSlots(selectedCopy.enhancement):gemSocketState(previewState,itemId);
    sockets={filled:Number(Boolean(slotState.statGemId))+Number(Boolean(slotState.effectGemId)),capacity,statGemName:slotState.statGemId?itemDef(slotState.statGemId).name:undefined,effectGemName:slotState.effectGemId?itemDef(slotState.effectGemId).name:undefined};
    if(state.character&&item.slot){
      const before=effectiveStats(state),currentId=state.character.equipment[item.slot],currentItem=currentId?itemDef(currentId):undefined,currentRank=currentId?gearEnhancement(state,currentId).rank:0;
      const gems=enhancement.gemIds.map(id=>{
         const gem=itemDef(id),kind=gemSocketKind(id),meta=canonicalGemMetaV1(id);
         const family=meta?mobileGemFamilyV1(meta.familyId):undefined;
         const rollPercent=kind==='stat'?enhancement.statGemRollPercent:enhancement.effectGemRollPercent;
         const value=meta&&family?gemRolledValueV1(meta.familyId,meta.grade,rollPercent):legacyGemBonusValue(id,rollPercent);
         const detail=kind==='stat'
           ?meta?formatGemValueV1(meta.familyId,meta.grade,rollPercent):`+${Number((value*100).toFixed(3))}% ${title(gem.gemStat??'stat')}`
           :meta?`${Number((value*100).toFixed(3))}% · ${gemEffectDescription(id)}`:gemEffectDescription(id,rollPercent);
         return {id,name:gem.name,kind,detail,stat:kind==='stat'?family?.name??title(gem.gemStat??'stat'):'Effect',percent:value};
       });
      let after=before,maxAfter=before;
      const beforeCP=combatPowerRating(state).total;let afterCP=beforeCP,maxCP=beforeCP;
      let maxItemStats=enhancedGearStatsAtRank(previewState,itemId,MAX_UPGRADE_RANK,selectedCopy?.id);
      if(previewAvailable){
        try{
          after=effectiveStats(previewState);afterCP=combatPowerRating(previewState).total;maxCP=afterCP;
          // Project the real selected Forge copy, rather than a legacy itemId
          // enhancement which has no effect on that instance.
          const instance=equippedCraftedInstance(previewState,itemId);
          const maxState:GameState=instance
            ?{...previewState,account:{...previewState.account,craftedGearInstances:craftedGearInstances(previewState).map(copy=>copy.id===instance.id?{...copy,enhancement:{...copy.enhancement,rank:MAX_UPGRADE_RANK}}:copy)}}
            :{...previewState,character:{...previewState.character!,gearEnhancements:{...(previewState.character!.gearEnhancements??{}),[itemId]:{...gearEnhancement(previewState,itemId),rank:MAX_UPGRADE_RANK}}}};
          maxAfter=effectiveStats(maxState);maxCP=combatPowerRating(maxState).total;
          maxItemStats=enhancedGearStatsAtRank(previewState,itemId,MAX_UPGRADE_RANK);
        }catch{
          // An item-ID-only inspector must not pretend an unspecified unique
          // Forge copy can be safely or accurately equipped.
        }
      }
      const set=equipmentSetDef(item.equipmentSetId);
      let setDecision:ItemGearDecision['set'];
      const eventSet=partyEquipmentSetDefinition23(item.equipmentSetId);
      if(eventSet){
        const currentPieces=equippedPartySetPieces23(state,eventSet.id);
        const previewPieces=compatible&&previewAvailable?equippedPartySetPieces23(previewState,eventSet.id):currentPieces;
        const milestones=[{pieces:2,bonus:eventSet.twoPiece},...(eventSet.threePiece?[{pieces:3,bonus:eventSet.threePiece}]:[])];
        // Do not display either review bonus as live in an ordinary combat
        // preview. In particular, never report a proc as a static stat gain.
        setDecision={name:eventSet.name,tier:'T'+eventSet.tier,currentPieces,previewPieces,
          required:eventSet.itemIds.length,reached:[...milestones].reverse().find(row=>row.pieces<=previewPieces),
          next:milestones.find(row=>row.pieces>previewPieces),
          active:milestones.filter(row=>row.pieces<=previewPieces).map(row=>({...row,runtime:'trigger-hook-pending' as const}))};
      }else if(set){
        const currentPieces=equippedSetPieceCount(state.character.equipment,set),previewPieces=compatible?equippedSetPieceCount(previewState.character!.equipment,set):currentPieces;
        const milestones=[{pieces:2,bonus:set.twoPiece},{pieces:4,bonus:set.fourPiece},{pieces:6,bonus:set.sixPiece},{pieces:8,bonus:set.eightPiece},{pieces:10,bonus:set.tenPiece}].filter(row=>row.bonus);
        setDecision={name:set.name,tier:set.tier,currentPieces,previewPieces,required:set.itemIds.length||10,reached:[...milestones].reverse().find(row=>row.pieces<=previewPieces),next:milestones.find(row=>row.pieces>previewPieces),active:milestones.filter(row=>row.pieces<=previewPieces).map(row=>({...row,runtime:row.pieces===6&&!isLiveSixPieceBonus(set)?'trigger-hook-pending':'live'} as const))};
      }
      gearDecision={compatible,previewAvailable,alreadyEquipped:equippedSame&&previewAvailable,replaces:currentItem?{itemId:currentItem.id,name:currentItem.name,rank:currentRank}:undefined,
        combatPower:{before:beforeCP,after:afterCP,delta:afterCP-beforeCP,maxGain:maxCP-afterCP},
        loadoutBefore:{attack:before.attack,defense:before.defense,hp:before.hp,power:before.power},loadoutAfter:{attack:after.attack,defense:after.defense,hp:after.hp,power:after.power},
        loadoutDelta:{attack:after.attack-before.attack,defense:after.defense-before.defense,hp:after.hp-before.hp,power:after.power-before.power},maxRank:MAX_UPGRADE_RANK,maxItemStats,
        maxLoadoutGain:{attack:maxAfter.attack-after.attack,defense:maxAfter.defense-after.defense,hp:maxAfter.hp-after.hp,power:maxAfter.power-after.power},gems,set:setDecision};
    }
    if(item.requiredLevel&&item.requiredLevel>1)effectLines.push(`Requires character Lv ${item.requiredLevel}`);
    if(item.readiness)effectLines.push(`Readiness +${item.readiness}`);
    if(selectedCopy?.equipmentBonuses?.length){
      for(const bonus of selectedCopy.equipmentBonuses)effectLines.push(`Equipment roll · ${equipmentBonusLine(itemId,selectedCopy.rarity,bonus,selectedCopy.equipmentBonusRollVersion)}`);
    }
    if(selectedCopy?.weaponBonuses?.length){
      for(const bonus of selectedCopy.weaponBonuses)effectLines.push(`Weapon roll · ${weaponBonusLine(itemId,selectedCopy.rarity,bonus,selectedCopy.weaponBonusRollVersion)}`);
    }
    if(item.passive)effectLines.push(item.passive);
  }else if(item.type==='food'){
    effectLines.push(`Restores ${displayStat(item.heal??0)} HP`);
    if(item.readiness)effectLines.push(`Readiness +${item.readiness}`);
  }else if(item.type==='tool'){
    effectLines.push(`${title(item.toolSkillId??'gathering')} tool · Tier ${item.toolTier??1}`);
    const speed=Math.round((1-(item.actionTimeMultiplier??1))*100);
    effectLines.push(speed>0?`${speed}% shorter base action time`:'Baseline action time');
    if(selectedToolCopy)effectLines.push(`${selectedToolCopy.rarity} · Q${selectedToolCopy.quality} · ${gatheringToolBonusLabel(selectedToolCopy)}`);
    else if(instanceId)effectLines.push('Tool roll record unavailable · baseline stats only');
  }else if(item.type==='gem'){
    const kind=gemSocketKind(item.id),bonus=gemPouchBonusDisplayV1(item.id);
    effectLines.push((kind==='stat'?'Stat Gem · ':'Effect Gem · ')+bonus.bonus);
    if(bonus.detail)effectLines.push(bonus.detail);
  }else if(item.passive){
    effectLines.push(item.passive);
  }
  if(item.salvage)effectLines.push(`Salvage: ${item.salvage.quantity}× ${itemDef(item.salvage.itemId).name}`);

  const actionableSources=sources.map(source=>source.navigation?{...source,availability:workingTowardDestinationAvailability(state,source.navigation)}:source);
  const actionableUses=usedIn.map(recipe=>{
    const definition=RECIPES.find(row=>row.id===recipe.recipeId)!;
    // Recipes for another class remain informative, but cannot deep-link to a hidden crafting card.
    const otherClass=!!definition.classId&&definition.classId!==state.character?.classId;
    return {...recipe,availability:otherClass
      ?{status:'locked' as const,label:'OTHER CLASS',detail:'This recipe belongs to a different class.',canNavigate:false}
      :workingTowardDestinationAvailability(state,recipe.navigation)};
  });
  const craftedInstances=item.type==='gear'?craftedInstancesForItem(state,itemId):[];
  return {item,rarityId,rarity,selectedQuality:selectedToolCopy?.quality??(selectedCopy?craftedGearDisplayQuality(selectedCopy):undefined),inventoryQuantity,bankQuantity,pouchQuantity,totalQuantity:inventoryQuantity+bankQuantity+pouchQuantity,craftedCopies:craftedInstances.length,craftedRarities:[...new Set(craftedInstances.map(row=>row.rarity))],effectLines,stats,upgrade,sockets,gearDecision,sources:actionableSources,usedIn:actionableUses};
}
