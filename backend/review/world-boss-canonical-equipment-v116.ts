/** Server-side projection of actual equipped items, using the same functions
 * as the character sheet. No synthetic rolls, items or persistent writes. */
import type {GameState,CharacterState} from '../../apps/mobile/src/core/types';
import {itemDef} from '../../apps/mobile/src/content/items';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {enhancedGearStatsAtRank,gearEnhancement,equippedGemBonuses,MAX_UPGRADE_RANK} from '../../apps/mobile/src/core/equipment-enhancement';
import {activeEquipmentBuildStats,activeEquipmentSetRuntime} from '../../apps/mobile/src/core/equipment-set-runtime';
import {normalizeCraftedGearInstances,isValidCraftedGearQuality} from '../../apps/mobile/src/core/crafted-gear-instances';
import {GEAR_SLOTS_V2,type GearSlotV2} from '../src/server/combat/v2/build-contract';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {sealWorldBossCanonicalEquipmentV116,WORLD_BOSS_CANONICAL_EQUIPMENT_POLICY_V116,type WorldBossCanonicalEquipmentV116} from '../src/server/combat/v2/world-boss-canonical-equipment-v116';

import {projectWorldBossExtrasV118} from './world-boss-extras-v118';

const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export function projectWorldBossCanonicalEquipmentV116(state:GameState,character:CharacterState,revision:number):WorldBossCanonicalEquipmentV116{
 // Parked heroes retain their actual equipment and enhancement state. The
 // audit runs on the original account before selecting a temporary view.
 const audit=auditCraftedGearOwnership(state);
 if(audit.problems.length)return fail('gear_ownership_conflict');
 if(!character||!character.equipment)return fail('gear_selection');
 const active=state.character?.id===character.id;
 const parked=state.otherCharacters?.find(x=>x.character.id===character.id);
 if(!active&&!parked)return fail('character_not_owned');
 const view:GameState=active?state:{...state,character,
  inventory:parked!.inventory,overflow:parked!.overflow,activity:parked!.activity,
  skills:parked!.skills,quests:parked!.quests,currentRegionId:parked!.currentRegionId,
  otherCharacters:state.otherCharacters?.filter(x=>x.character.id!==character.id)};
 const pieces:WorldBossCanonicalEquipmentV116['pieces'][number][]=[];
 for(const [key,itemId] of Object.entries(character.equipment)){
  if(!itemId)continue;
  const slot=key as GearSlotV2,instanceId=character.equipmentInstanceIds?.[slot];
  if(!GEAR_SLOTS_V2.includes(slot)||!instanceId)return fail('exact_gear_required');
  const def=itemDef(itemId);
  if(def.type!=='gear'||def.slot!==slot||(def.requiredLevel??1)>character.level||
   def.classRestriction&&def.classRestriction!==character.classId||
   def.classRestrictions&&!def.classRestrictions.includes(character.classId))return fail('illegal_equipment');
  const raw=(state.account.craftedGearInstances??[]).filter(c=>c.id===instanceId&&c.itemId===itemId);
  const links=audit.linked.filter(c=>c.instanceId===instanceId);
  if(raw.length!==1||links.length!==1||links[0].place!=='equipped'||links[0].holderCharacterId!==character.id||
   links[0].itemId!==itemId||links[0].slot!==slot)return fail('exact_gear_required');
  const copy=normalizeCraftedGearInstances(raw)[0];
  if(!copy||raw[0].quality!==undefined&&!isValidCraftedGearQuality(raw[0].quality)||
   !Number.isInteger(copy.enhancement.rank)||copy.enhancement.rank<0||copy.enhancement.rank>MAX_UPGRADE_RANK)
   return fail('invalid_gear_receipt');
  // If normalization rejected a stored roll, require repair instead of silently
  // treating the character as weaker than their equipped receipt.
  if((raw[0].weaponBonuses?.length??0)!==(copy.weaponBonuses?.length??0)||
   (raw[0].equipmentBonuses?.length??0)!==(copy.equipmentBonuses?.length??0))return fail('invalid_gear_rolls');
  const socket=gearEnhancement(view,itemId);
  const rawRoll=raw[0].enhancement?.effectGemRollPercent;
  if(socket.effectGemId&&rawRoll!==undefined&&socket.effectGemRollPercent!==rawRoll)return fail('invalid_effect_gem_roll');
  pieces.push({slot,itemId,instanceId,receiptDigest:enemyV2SnapshotDigest(JSON.parse(JSON.stringify(raw[0]))),
   rank:socket.rank,primary:enhancedGearStatsAtRank(view,itemId,socket.rank,instanceId),
   statGemId:socket.statGemId??null,effectGemId:socket.effectGemId??null,
   ...(socket.effectGemId&&socket.effectGemRollPercent!==undefined?{effectGemRollPercent:socket.effectGemRollPercent}:{})});
 }
 if(Object.entries(character.equipmentInstanceIds??{}).some(([slot,id])=>!pieces.some(p=>p.slot===slot&&p.instanceId===id)))return fail('gear_marker_mismatch');
 const setRuntime=activeEquipmentSetRuntime(view);
 return sealWorldBossCanonicalEquipmentV116({policy:WORLD_BOSS_CANONICAL_EQUIPMENT_POLICY_V116,
  characterId:character.id,gameRevision:revision,pieces,secondary:activeEquipmentBuildStats(view),
  legacyStatGemRatios:equippedGemBonuses(view),extras:projectWorldBossExtrasV118(view),pendingSetHooks:setRuntime.activeSets.filter(s=>s.sixPieceStatus==='trigger-hook-pending').map(s=>s.setId)});
}
