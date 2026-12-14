/** Snapshot only combat-relevant Faith and cosmetic collection bonuses. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {selectedFaithBlessing} from '../../apps/mobile/src/core/faith';
import {collectionBonusBreakdown} from '../../apps/mobile/src/core/collectibles';
import {companionOwned,assertCompanionIdle} from '../../apps/mobile/src/core/companion-runtime';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {assertWorldBossExtrasV118,type WorldBossExtrasV118} from '../src/server/combat/v2/world-boss-extras-v118';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export function projectWorldBossExtrasV118(state:GameState):WorldBossExtrasV118{
 const c=state.character;if(!c)return fail('character_not_owned');
 const faith=selectedFaithBlessing(state,'combat'),petId=c.selectedCosmeticPetId??null;
 if(petId&&!(state.account.unlockedCosmeticPetIds??[]).includes(petId))return fail('pet_not_owned');
 const collection=collectionBonusBreakdown(state);
 const bonus=(target:string)=>(collection.find(r=>r.target===target)?.appliedBps??0)/10000;
 const combatFaith=(family:string)=>faith?.family===family?faith.bonus:0;
 const companionId=c.equippedCombatCompanionId;
 const checked=validateCompanionLoadout({classId:c.classId,companionId,
  ownedCompanionIds:state.account.unlockedCombatCompanionIds??[],combatMode:'world_boss'});
 if(!checked.ok)return fail(checked.reason);
 let companion:WorldBossExtrasV118['companion']=null;
 if(companionId){
  // Completed but unclaimed expeditions still hold their companions.
  assertCompanionIdle(state,companionId);
  companion=companionOwned(state)[companionId]??fail('companion_progress_missing');
 }
 const e:WorldBossExtrasV118={policy:'wb_extras_v118',faithId:faith?.id??null,petId,
  attackMultiplier:(1+combatFaith('attack'))*(1+bonus('attack')),hpMultiplier:1+combatFaith('hp'),
  speedMultiplier:(1+combatFaith('combatSpeed'))*(1+bonus('actionSpeed')),
  incomingMultiplier:Math.max(.75,(1-combatFaith('defense'))*(1-bonus('defense'))*(1-bonus('hp'))),
  healingMultiplier:1+bonus('healingEffectiveness'),companion};
 assertWorldBossExtrasV118(e,c.classId);
 return JSON.parse(JSON.stringify(e)) as WorldBossExtrasV118;
}
