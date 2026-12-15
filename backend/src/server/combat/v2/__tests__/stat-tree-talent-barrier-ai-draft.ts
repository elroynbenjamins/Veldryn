/** Candidate shield-aware targeting regressions. Real tactical helpers,
 * synthetic actors, no live engine, RNG or database. */
import assert from 'node:assert/strict';
import type {AbilityDefinition,CombatantDefinition,CombatantState} from '../../types';
import {initCombatResourceV2} from '../resource-runtime';
import {emergencySupportRankV2,incomingBossPressureV2,redundantPureShieldV2,type ShieldReadV2} from '../tactical-ai';
import {createTalentBarrierLedgerDraft} from '../stat-tree-talent-barrier-draft';
const stats={maxHp:1000,attackPower:300,healingPower:100,defense:0,accuracy:1000,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
const shield:AbilityDefinition={id:'review:v2:shield',name:'Review shield',target:'threatened_ally',cooldownMs:6000,castTimeMs:0,priority:100,effects:[{kind:'shield',flat:100}]};
const heal:AbilityDefinition={...shield,id:'review:v2:heal',name:'Review heal',effects:[{kind:'heal',flat:100}]};
const hit:AbilityDefinition={id:'enemy-hit',name:'Pressure',target:'current_target',cooldownMs:6000,castTimeMs:1000,priority:100,effects:[{kind:'damage',coeff:1,damageType:'physical'}]};
function actor(definition:CombatantDefinition,hp=1000,shield=0):CombatantState{
 return {definition,combatV2:initCombatResourceV2(definition),hp,shield,alive:true,downed:false,threat:{},cooldownReadyAt:{},nextBasicAt:0,
  periodic:[],modifiers:[],damageDone:0,healingDone:0,damageTaken:0,interrupts:0,triggeredPhases:[]};
}
const support=actor({id:'support',team:'players',role:'support',name:'Support',level:60,stats,abilities:[shield,heal],basicAttackMs:2000,basicAttackCoeff:1,
 combatV2:{version:2,resource:'radiance',specializationId:'review'}});
const tank=actor({id:'tank',team:'players',role:'tank',name:'Tank',level:60,stats,abilities:[],basicAttackMs:2000,basicAttackCoeff:1},250);
const enemy=actor({id:'enemy',team:'enemies',role:'enemy',boss:true,name:'Boss',level:60,stats,abilities:[hit],basicAttackMs:2000,basicAttackCoeff:1});
enemy.casting={abilityId:hit.id,targetId:'tank',completesAt:1000};
const allies=[support,tank],foes=[enemy];
const ledger=createTalentBarrierLedgerDraft(()=>{});
const now=0;
const read:ShieldReadV2=(a,through=now)=>a.shield+ledger.available(a.definition.id,now,through);
assert.equal(emergencySupportRankV2(shield,support,allies,foes),1,'native baseline offers emergency shield');
ledger.grant(now,'support','tank','V2_MASTERY:DAWNKEEPER:1:k',120,1500,120);
assert.equal(emergencySupportRankV2(shield,support,allies,foes,read),0,'existing talent protection is visible to emergency shield targeting');
assert.equal(emergencySupportRankV2(heal,support,allies,foes,read),2,'healing still treats actual missing HP');
assert.equal(tank.shield,0,'AI reads never alter native pool');
// Forecast a moderate hit crossing the 30% threshold. Talent shield lasts
// through the first forecast but not through the later cast completion.
tank.hp=450;enemy.definition.stats={...stats,attackPower:200};
assert.ok(incomingBossPressureV2(now,allies,foes,1200).includes(tank));
assert.ok(!incomingBossPressureV2(now,allies,foes,1200,read).includes(tank));
enemy.casting.completesAt=1500;
assert.ok(incomingBossPressureV2(now,allies,foes,1200,read).includes(tank),'do not count a barrier expiring at impact');
tank.hp=850;tank.shield=100;enemy.casting=undefined;
const noPressure=()=>[];
assert.equal(redundantPureShieldV2(support,shield,allies,foes,now,1200,noPressure),false);
assert.equal(redundantPureShieldV2(support,shield,allies,foes,now,1200,noPressure,read),true);
assert.equal(tank.shield,100);
console.log('PASS: shield-aware triage, true HP healing, predictive expiry and redundant shield decisions');
