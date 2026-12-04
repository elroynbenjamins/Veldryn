import {strict as assert} from 'node:assert';
import {advancedApplicabilityQA,observeAdvancedChannelQA,summarizeAdvancedChannelsQA,ADVANCED_CHANNELS_QA} from '../advanced-channel-calibration-review';
import type {CombatantDefinition,CombatV2EquipmentEffects} from '../../types';
const actor={role:'tank',abilities:[]} as unknown as CombatantDefinition;
const boss={boss:true} as unknown as CombatantDefinition;
const effects:CombatV2EquipmentEffects={accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:0,shieldStrengthPct:0,hexPotencyPct:0};
const before={victory:0,partyAlive:3,partyHp:.4,enemyHp:100,dps:10,healing:5,hpFraction:.4,absorbed:0};
const after={...before,partyHp:.5,enemyHp:90,dps:9,absorbed:20};
const input={classId:'BASTION' as const,spec:0,boss:'fixture',arm:'ward',before,after,actor,enemies:[boss],beforeEffects:effects,afterEffects:{...effects,wardPp:.05}};
const a=observeAdvancedChannelQA(input);
if(!a||a.kind!=='isolated')throw Error('missing isolated ward probe');assert.equal(a.units,5);assert.equal(a.responses.enemyHp,2);assert.equal(a.responses.dps,-.2);assert.equal(a.responses.absorbed,4);
const reverse=observeAdvancedChannelQA({...input,before:after,after:before,beforeEffects:input.afterEffects,afterEffects:effects});
if(!reverse||reverse.kind!=='isolated')throw Error('missing reversed ward probe');assert.equal(reverse.units,-5);assert.deepEqual(reverse.responses,a.responses);
assert.equal(advancedApplicabilityQA('shieldStrengthPct',actor,[boss]),'no_matching_selected_skill');
assert.equal(advancedApplicabilityQA('forgeHealingPowerPct',actor,[boss]),'no_matching_selected_skill');
assert.equal(advancedApplicabilityQA('tenacityPp',actor,[boss]),'boss_status_exempt');
assert.equal(advancedApplicabilityQA('tenacityPp',actor,[]),'excluded_legacy');
assert.equal(observeAdvancedChannelQA({...input,afterEffects:effects}),null);
const mixed=observeAdvancedChannelQA({...input,afterEffects:{...effects,wardPp:.05,accuracyPp:.05}});
if(!mixed||mixed.kind!=='mixed_channels')throw Error('missing mixed probe');
assert.throws(()=>observeAdvancedChannelQA({...input,afterEffects:{...effects,wardPp:5}}),/effect_range/);
const report=summarizeAdvancedChannelsQA([a,reverse,mixed]);
assert.equal(report.isolatedTrials,2);assert.equal(report.mixedTrialsExcluded,1);assert.equal(report.channels.length,ADVANCED_CHANNELS_QA.length);
assert.equal(report.cells[0].outcomes.find(x=>x.metric==='dps')!.negative,2);
assert.equal(report.cells[0].outcomes.find(x=>x.metric==='enemyHp')!.median,2);
assert.equal(report.cpApproved,false);assert.equal(report.canGateContent,false);
console.log('PASS: advanced channel units, reversal, separate outcomes and legacy exclusion');

const tagged=(kind:string)=>({...actor,tags:['combat-v2-core-unified-output-v1'],abilities:[{effects:[{kind}]}]}) as unknown as CombatantDefinition;
assert.equal(advancedApplicabilityQA('abilityDamagePct',tagged('dot'),[boss]),'potentially_applicable');
assert.equal(advancedApplicabilityQA('forgeHealingPowerPct',tagged('shield'),[boss]),'potentially_applicable');
assert.equal(advancedApplicabilityQA('shieldStrengthPct',tagged('shield'),[boss]),'excluded_legacy');
const unifiedWard=observeAdvancedChannelQA({...input,actor:tagged('shield')});
if(!unifiedWard||unifiedWard.kind!=='isolated')throw Error('missing unified ward probe');
const partition=summarizeAdvancedChannelsQA([a,unifiedWard]);
assert.equal(partition.cells.length,2);
assert.equal(partition.cells.filter(c=>c.launchEvidenceEligible).length,1);

 // Launch eligibility must describe observed evidence, not merely a supported channel.
assert.equal(report.channels.find(c=>c.channel==='wardPp')!.eligibleForLaunchValuation,false);
assert.equal(report.channels.find(c=>c.channel==='wardPp')!.historicalTrials,2);
assert.equal(report.channels.find(c=>c.channel==='wardPp')!.launchChannel,true);
assert.equal(partition.channels.find(c=>c.channel==='wardPp')!.launchEvidenceTrials,1);
assert.equal(partition.channels.find(c=>c.channel==='wardPp')!.eligibleForLaunchValuation,true);
assert.equal(partition.channels.find(c=>c.channel==='abilityDamagePct')!.eligibleForLaunchValuation,false);
for(const kind of ['damage','dot','shield','heal','hot']){
 for(const retired of ['hexPotencyPct','shieldStrengthPct'] as const){
  assert.equal(advancedApplicabilityQA(retired,tagged(kind),[boss]),'excluded_legacy');
 }
}
const unifiedDot=observeAdvancedChannelQA({...input,actor:tagged('dot'),afterEffects:{...effects,abilityDamagePct:.05}});
const unifiedShield=observeAdvancedChannelQA({...input,actor:tagged('shield'),afterEffects:{...effects,forgeHealingPowerPct:.05}});
const retiredShield=observeAdvancedChannelQA({...input,actor:tagged('shield'),afterEffects:{...effects,shieldStrengthPct:.05}});
assert.ok(unifiedDot&&unifiedShield&&retiredShield);
const outputs=summarizeAdvancedChannelsQA([unifiedDot,unifiedShield,retiredShield]);
assert.equal(outputs.cells.find(c=>c.channel==='abilityDamagePct')!.domain,'original_direct_and_periodic_class_damage');
assert.equal(outputs.cells.find(c=>c.channel==='forgeHealingPowerPct')!.domain,'original_class_heal_hot_and_shield');
assert.equal(outputs.cells.find(c=>c.channel==='shieldStrengthPct')!.domain,'retired_launch_channel');
assert.equal(outputs.channels.find(c=>c.channel==='shieldStrengthPct')!.unifiedTrials,1);
assert.equal(outputs.channels.find(c=>c.channel==='shieldStrengthPct')!.launchEvidenceTrials,0);
assert.equal(outputs.channels.find(c=>c.channel==='shieldStrengthPct')!.eligibleForLaunchValuation,false);
assert.equal(outputs.channels.find(c=>c.channel==='abilityDamagePct')!.historicalDomain,'original_direct_class_ability');
assert.equal(outputs.channels.find(c=>c.channel==='forgeHealingPowerPct')!.launchDomain,'original_class_heal_hot_and_shield');
console.log('PASS: observed launch evidence, versioned domains, and retired channel exclusion');
