import {LEGACY_V33_REWARD_CUTOVER_AT_MS,legacyRewardDecision,allowNewLegacyCombatRoll,isLegacyV33RewardIdentity} from '../src/core/legacy-equipment-reward-boundary';
function check(value:unknown,label:string){if(!value)throw new Error(label);}
const cut=1000,legacy='T5P_799',nonLegacy=['COPPER_INGOT','EQ2_FIELDBORN_GUARD_HELMET','T5_001','STARTER_SWORD'];
check(LEGACY_V33_REWARD_CUTOVER_AT_MS===null,'release disabled');
check(legacyRewardDecision(legacy,undefined)==='unchanged','disabled preserves old behavior');
check(isLegacyV33RewardIdentity('T5X_019'),'legacy accessory');
for(const id of nonLegacy){check(legacyRewardDecision(id,1000,cut)==='unchanged',id);check(allowNewLegacyCombatRoll(id,undefined,cut),id+' unchanged without time');}
check(legacyRewardDecision(legacy,999,cut)==='pre_cutover','before');
check(legacyRewardDecision(legacy,1000,cut)==='retired_new_reward','inclusive cutoff');
check(legacyRewardDecision(legacy,1001,cut)==='retired_new_reward','after');
for(const value of [undefined,NaN,Infinity,-1,999.5]){check(legacyRewardDecision(legacy,value,cut)==='unresolved_time','invalid time');let threw=false;try{allowNewLegacyCombatRoll(legacy,value,cut)}catch{threw=true;}check(threw,'missing proof cannot drop reward silently');}
check(legacyRewardDecision(legacy,999,NaN)==='unresolved_time','invalid cutoff');
const timestamps=[997,999,1000,1001,1002];
const kept=timestamps.map((atMs,index)=>({atMs,index})).filter(row=>allowNewLegacyCombatRoll(legacy,row.atMs,cut));
check(kept.map(row=>row.index).join(',')==='0,1','mixed offline window retains original RNG indexes');
check(timestamps.every(t=>allowNewLegacyCombatRoll(legacy,t,null)),'off mode preserves every roll');
console.log('PASS: legacy per-encounter reward boundary');
