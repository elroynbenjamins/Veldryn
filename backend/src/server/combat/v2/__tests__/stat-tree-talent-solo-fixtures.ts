/** Shared synthetic fixtures; no live data or persisted authority. */
import type {AbilityDefinition,CombatInput,CombatantDefinition,CombatantState} from '../../types';
import type {ClassIdV2} from '../build-contract';
import {RESOURCE_BY_CLASS_V2} from '../class-resource-policy-v2';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
export const strike:AbilityDefinition={id:'strike',name:'Strike',cooldownMs:6000,castTimeMs:0,priority:10,target:'current_target',combatV2:{spend:'all',bonusPerStack:0},effects:[{kind:'damage',coeff:1,damageType:'physical'}]};
export const other:AbilityDefinition={...strike,id:'other',name:'Other',combatV2:undefined,cooldownMs:10000,priority:1};
export const nature:AbilityDefinition={...strike,id:'nature',name:'Nature',effects:[{kind:'damage',coeff:1,damageType:'nature'},{kind:'damage',coeff:1,damageType:'physical'}]};
export const heal:AbilityDefinition={...strike,id:'heal',name:'Heal',target:'self',effects:[{kind:'heal',flat:400}]};
export const debuff:AbilityDefinition={...strike,id:'debuff',name:'Debuff',combatV2:undefined,effects:[{kind:'debuff',tag:'damage_done',value:-.05,durationMs:5000}]};
export const barrier:AbilityDefinition={...strike,id:'barrier',name:'Barrier',target:'self',combatV2:undefined,effects:[{kind:'shield',flat:100}]};
export const dot:AbilityDefinition={...strike,id:'dot',name:'Dot',combatV2:undefined,cooldownMs:10000,effects:[{kind:'dot',coeff:.5,damageType:'shadow',tickMs:1000,durationMs:6000}]};
const stats={maxHp:5000,attackPower:100,healingPower:100,defense:0,accuracy:140000,evasion:0,critChance:.75,critMultiplier:1.5,haste:0};
export function fixture(cls:ClassIdV2,abilities:AbilityDefinition[]=[]):CombatInput{
 const player:CombatantDefinition={id:'hero',classId:cls,team:'players',role:'damage',name:'Review hero',level:60,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2[cls],specializationId:'review'},stats:{...stats},basicAttackMs:500,basicAttackCoeff:1,abilities:structuredClone(abilities)};
 const enemy:CombatantDefinition={id:'enemy',team:'enemies',role:'enemy',name:'Review enemy',level:60,
  stats:{...stats,maxHp:100000,attackPower:10,critChance:0,defense:300},basicAttackMs:1000,basicAttackCoeff:1,abilities:[]};
 return {seed:'talent-solo-qa',players:[player],enemies:[enemy],maxDurationMs:12000,tickMs:10};
}
export function allocation(input:CombatInput,id:string){
 const classId=input.players[0].classId as ClassIdV2;
 return {encounterId:'qa-run',actorId:'hero',accountId:'qa',characterId:'qa-char',classId,level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,
  selectedNodeIds:statTreeRouteV2(statTreeV2(classId),new Set<string>(),id)};
}
export function actor(definition:CombatantDefinition):CombatantState{
 return {definition,hp:definition.stats.maxHp,shield:0,alive:true,downed:false,threat:{},cooldownReadyAt:{},nextBasicAt:0,periodic:[],modifiers:[],damageDone:0,healingDone:0,damageTaken:0,interrupts:0,triggeredPhases:[]};
}
