/** V118 — bounded permanent combat bonuses and one saved companion assist. */
import type {CombatantDefinition} from '../types';
import type {OwnedCompanionSnapshot} from '../../companions/domain';
import {validateCompanionLoadout,validateProgressionSnapshot} from '../../companions/policy';
import {techniqueUnlocked} from '../../companions/progression-v2';
import {applyCharacterCompanionAssist} from '../../companions/character-assist';
import type {ClassIdV2} from './build-contract';
export interface WorldBossExtrasV118{
 readonly policy:'wb_extras_v118';
 readonly faithId:string|null;readonly petId:string|null;
 readonly attackMultiplier:number;readonly hpMultiplier:number;readonly speedMultiplier:number;
 readonly incomingMultiplier:number;readonly healingMultiplier:number;
 readonly companion:OwnedCompanionSnapshot|null;
}
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const id=(s:unknown)=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/.test(s);
const bounded=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export function assertWorldBossExtrasV118(e:WorldBossExtrasV118,classId?:ClassIdV2){
 if(!e||e.policy!=='wb_extras_v118'||!(e.faithId===null||id(e.faithId))||!(e.petId===null||id(e.petId))||
  !bounded(e.attackMultiplier,1,1.2)||!bounded(e.hpMultiplier,1,1.12)||!bounded(e.speedMultiplier,1,1.25)||
  !bounded(e.incomingMultiplier,.75,1)||!bounded(e.healingMultiplier,1,1.15))return fail('extras_invalid');
 const p=e.companion;if(p===null)return;
 if(!p||!id(p.companionId)||![p.level,p.xp,p.ascensionTier,p.bondLevel,p.bondXp].every(n=>Number.isSafeInteger(n)&&n>=0)||
  p.bondTraitUnlocked!==(p.bondLevel>=10)||
  (p.masteryStatMultiplier!==undefined&&!bounded(p.masteryStatMultiplier,1,1.05))||
  (p.housingStatMultiplier!==undefined&&!bounded(p.housingStatMultiplier,1,1.03)))return fail('companion_progress_invalid');
 const checked=validateProgressionSnapshot(p.companionId,p);
 if(checked.level!==p.level||checked.ascensionTier!==p.ascensionTier||checked.bondLevel!==p.bondLevel||
  p.selectedTechniqueId&&!techniqueUnlocked(p,p.selectedTechniqueId))return fail('companion_progress_invalid');
 if(classId&&!validateCompanionLoadout({classId,companionId:p.companionId,ownedCompanionIds:[p.companionId],combatMode:'world_boss'}).ok)
  return fail('companion_loadout_invalid');
}
export function applyWorldBossPermanentExtrasV118(actor:CombatantDefinition,e:WorldBossExtrasV118):CombatantDefinition{
 assertWorldBossExtrasV118(e);
 if(!actor.combatV2||actor.combatV2.worldBossPermanentV118)return fail('extras_actor');
 const s=actor.stats;
 return {...actor,stats:{...s,maxHp:Math.ceil(s.maxHp*e.hpMultiplier),
  attackPower:s.attackPower*e.attackMultiplier,haste:Math.min(.75,(1+s.haste)*e.speedMultiplier-1)},
  combatV2:{...actor.combatV2,worldBossPermanentV118:{incoming:e.incomingMultiplier,healing:e.healingMultiplier}}};
}
/** Compile against final owner HP; one assist, not an extra roster slot. */
export function applyWorldBossCompanionV118(actor:CombatantDefinition,classId:ClassIdV2,e:WorldBossExtrasV118):CombatantDefinition{
 assertWorldBossExtrasV118(e,classId);
 if(!e.companion)return actor;
 if(actor.abilities.some(a=>a.tags?.includes('combat_companion')))return fail('duplicate_companion_assist');
 return {...applyCharacterCompanionAssist({...actor,classId},e.companion),classId:actor.classId};
}
