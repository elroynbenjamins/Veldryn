/** Secondary offense is opt-in: untagged actors keep the legacy role rule,
 * tagged 2.0 tanks/supports gain bounded attack from Defense/HP/healing. */
import {strict as assert} from 'node:assert';
import {roleAdjustedAttackPower} from '../../calculations';
import type {CombatantDefinition} from '../../types';
import {SECONDARY_OFFENSE_TAG_V2,secondaryOffenseAttackPowerV2,secondaryOffenseConvertedV2,secondaryOffenseScaleV2} from '../secondary-offense';
import {SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2} from '../secondary-offense-tag';
import {HUNT_BALANCE_CANDIDATE_V2,candidateClassStatsAtLevelV2,candidateHuntEnemyStatsV2} from '../hunt-balance-candidate';
const actor=(classId:string,role:'tank'|'damage'|'support',tagged:boolean,stats:Partial<CombatantDefinition['stats']>={}):CombatantDefinition=>({
 id:'P',name:'P',classId,team:'players',role,level:40,basicAttackMs:2000,basicAttackCoeff:1,abilities:[],
 stats:{maxHp:800,attackPower:100,healingPower:60,defense:300,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,...stats},
 tags:tagged?['combat-v2',SECONDARY_OFFENSE_TAG_V2]:['combat-v2'],
 combatV2:{version:2} as CombatantDefinition['combatV2'],
});
const legacy=(a:CombatantDefinition)=>roleAdjustedAttackPower({team:a.team,role:a.role,attackPower:a.stats.attackPower,defense:a.stats.defense,maxHp:a.stats.maxHp,healingPower:a.stats.healingPower});
for(const [id,role] of [['BASTION','tank'],['IRONWARDEN','tank'],['DREADGUARD','tank'],['DAWNKEEPER','support'],['STONECALLER','support']] as const){
 const off=actor(id,role,false),on=actor(id,role,true);
 assert.equal(secondaryOffenseAttackPowerV2(off),legacy(off),id+' untagged must equal legacy');
 const value=secondaryOffenseAttackPowerV2(on);
 assert.ok(value>legacy(on),id+' tagged must gain offense');
 assert.ok(value<=on.stats.attackPower*2,id+' must stay within +100% attack');
 // More of the secondary stats never lowers offense and never passes the cap.
 const huge=secondaryOffenseAttackPowerV2(actor(id,role,true,{defense:1e9,maxHp:1e9,healingPower:1e9}));
 assert.ok(huge>=value&&huge<=on.stats.attackPower*2+1e-9);
}
// Optional scale tag multiplies the converted offense; malformed or out-of-range scales are ignored.
{const base=actor('BASTION','tank',true),scaled={...base,tags:[...base.tags!,SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2+'15000']};
 assert.equal(secondaryOffenseScaleV2(scaled),1.5);
 assert.ok(Math.abs(secondaryOffenseAttackPowerV2(scaled)-secondaryOffenseAttackPowerV2(base)*1.5)<1e-9);
 for(const bad of ['abc','99999999','-1','1.5'])assert.equal(secondaryOffenseScaleV2({...base,tags:[...base.tags!,SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2+bad]}),1);
 const untagged={...actor('BASTION','tank',false)};untagged.tags=[...untagged.tags!,SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2+'15000'];
 assert.equal(secondaryOffenseAttackPowerV2(untagged),legacy(untagged),'scale without the opt-in tag does nothing');}
// Damage classes, enemies and uncompiled actors are unaffected.
const ravager=actor('RAVAGER','damage',true);
assert.equal(secondaryOffenseAttackPowerV2(ravager),ravager.stats.attackPower);
const enemy={...actor('BASTION','tank',true),team:'enemies' as const};
assert.equal(secondaryOffenseAttackPowerV2(enemy),legacy(enemy));
const uncompiled={...actor('BASTION','tank',true),combatV2:undefined};
assert.equal(secondaryOffenseAttackPowerV2(uncompiled),legacy(uncompiled));
assert.equal(secondaryOffenseConvertedV2(100,40),40);
assert.ok(secondaryOffenseConvertedV2(100,1e9)<=100);
// Balance candidate: stays disabled, grows monotonically, keeps monster identity.
assert.equal(HUNT_BALANCE_CANDIDATE_V2.releaseEnabled,false);
for(const role of ['tank','damage','support'] as const){
 let prev=candidateClassStatsAtLevelV2(role,1);
 for(let level=2;level<=60;level++){const next=candidateClassStatsAtLevelV2(role,level);
  for(const k of ['maxHp','attackPower','healingPower','defense'] as const)assert.ok(next[k]>=prev[k]);prev=next;}
}
const light=candidateHuntEnemyStatsV2({level:35,elite:false,hp:1000,attack:90,defense:50}),heavy=candidateHuntEnemyStatsV2({level:35,elite:false,hp:1000,attack:90,defense:80});
assert.ok(heavy.defense>light.defense&&heavy.maxHp===light.maxHp);
assert.throws(()=>candidateHuntEnemyStatsV2({level:61,elite:false,hp:1,attack:1,defense:1}),/hunt_balance_invalid_enemy/);
console.log('PASS: secondary offense opt-in and hunt balance candidate invariants.');
