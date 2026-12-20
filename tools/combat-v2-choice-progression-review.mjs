// Hidden choice-progression diagnostic, not a combat runtime.
//
// This module used to carry its own copy of the 216-node lattice compiler. That
// lattice is retired: the one Stat Tree is the constellation, compiled by
// backend/src/server/combat/v2/stat-tree-constellation-authority.ts, and its
// suites live beside it. What remains here is the elemental-damage diagnostic.
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const MAGIC_CHANNELS=freeze(['fire','ice','shadow','arcane','nature']);
const deny=reason=>({reason,releaseEnabled:false,mayAllocate:false,mayAffectCombat:false,balanceApproved:false});
// Only a diagnostic for explicit authored nonphysical damage. The caller must
// already have applied existing generic hit/crit/defense/ward exactly once.
// No new type conversion, procs, extra hits, true-damage boosts or physical hooks.
export function reviewElementalDamage({channel,postMitigationDamage,outgoingBps=0,resistanceBps=0}={}){
 if(!['physical','true',...MAGIC_CHANNELS].includes(channel)||!Number.isFinite(postMitigationDamage)||postMitigationDamage<0||postMitigationDamage>1e9||!Number.isSafeInteger(outgoingBps)||outgoingBps<0||outgoingBps>1500||!Number.isSafeInteger(resistanceBps)||resistanceBps< -2000||resistanceBps>3000)return deny('invalid_damage_inputs');
 if(!MAGIC_CHANNELS.includes(channel))return {...deny('review_only'),candidateDamage:postMitigationDamage,channel,modifierApplied:false};
 return {...deny('review_only'),candidateDamage:postMitigationDamage*(10000+outgoingBps)*(10000-resistanceBps)/100000000,channel,modifierApplied:true};
}
