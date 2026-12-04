/** Nonpaying economy review. The historical catalog is an explicit reference,
 * not a live reward read. Never use these outputs for grants or eligibility.
 * Preserve account-level milestones; roster size is not a payout multiplier. */
export const GUILD_BOSS_REWARD_REFERENCE_V2=[
 {percent:25,personalGold:250,eventCurrency:100,candy:1,bankGold:5000,bankXp:150,materials:{MOSS_FIBER:75,GREENWOOD_LOG:40}},
 {percent:50,personalGold:500,eventCurrency:200,candy:1,bankGold:10000,bankXp:300,materials:{IRONWOOD_LOG:75,ASTER_IRON_INGOT:20}},
 {percent:100,personalGold:1000,eventCurrency:400,candy:2,bankGold:20000,bankXp:600,materials:{IRONWOOD_LOG:150,ASTER_IRON_INGOT:40,OATHGLASS_SHARD:10}},
] as const;
export type RewardMilestoneReviewV2={percent:25|50|100;personalGold:number;eventCurrency:number;candy:number;bankGold:number;bankXp:number;materials:Readonly<Record<string,number>>};
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export function halveGuildEventRewardReviewV2(reference:RewardMilestoneReviewV2){
 if(!reference||![25,50,100].includes(reference.percent)||![reference.personalGold,reference.eventCurrency,reference.candy,reference.bankGold,reference.bankXp].every(count)||!reference.materials||Object.entries(reference.materials).some(([k,v])=>!(/^[A-Z0-9_]{1,80}$/).test(k)||!count(v)))throw Error('guild_reward_review_invalid');
 const half=(n:number)=>Math.floor(n/2);
 // Odd quantities are proposals with an explicit unresolved remainder, not
 // an automatic decision to drop the remaining item or award fractional loot.
 const rounding=Object.entries({personalGold:reference.personalGold,eventCurrency:reference.eventCurrency,candy:reference.candy,bankGold:reference.bankGold,bankXp:reference.bankXp,...reference.materials}).filter(([,n])=>n%2!==0).map(([field])=>field);
 return {percent:reference.percent,personalGold:half(reference.personalGold),eventCurrency:half(reference.eventCurrency),candy:half(reference.candy),bankGold:half(reference.bankGold),bankXp:half(reference.bankXp),materials:Object.fromEntries(Object.entries(reference.materials).map(([k,v])=>[k,half(v)])),rounding,approvedForPayout:false as const};
}
/** Compare a reference participation floor against measured per-attempt net
 * loss. This is diagnostic only: no guaranteed clear or reward entitlement. */
export function participationCoverageReviewV2(samples:readonly number[],referenceFloor=1000){
 if(!Array.isArray(samples)||!samples.length||samples.length>10000||!count(referenceFloor)||referenceFloor===0||samples.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>Number.MAX_SAFE_INTEGER/3))throw Error('guild_reward_coverage_invalid');
 const covered=(attempts:number)=>samples.filter(n=>Math.floor(n)*attempts>=referenceFloor).length;
 return {samples:samples.length,referenceFloor,oneAttempt:covered(1),threeIdenticalAttempts:covered(3),zeroDamage:samples.filter(n=>Math.floor(n)===0).length,diagnosticOnly:true as const};
}

/** Sensitivity table using measured net loss, not an actual claim rule.
 * A boss personal-cap or remaining HP can only reduce available credit.
 * No assumed entitlement for heals, tanking, character count or voids. */
export function participationSensitivityV2(samples:readonly number[],floors:readonly number[]=[250,500,1000,1500]){
 if(!Array.isArray(floors)||floors.length<1||floors.length>12||new Set(floors).size!==floors.length||floors.some(f=>!count(f)||f===0))throw Error('guild_reward_floor_review_invalid');
 return [...floors].sort((a,b)=>a-b).map(f=>participationCoverageReviewV2(samples,f));
}
/** Candidate milestone display from authoritative credited damage only.
 * Never a reward receipt; the actual claim ledger remains separate. */
export function guildBossMilestoneReviewV2(input:{bossMaxHp:number;bossRemainingHp:number;personalCredit:number;participationFloor:number;claimed:readonly number[]}){
 if(!input||![input.bossMaxHp,input.bossRemainingHp,input.personalCredit,input.participationFloor].every(count)||input.bossMaxHp===0||input.participationFloor===0||input.bossRemainingHp>input.bossMaxHp||input.personalCredit>input.bossMaxHp-input.bossRemainingHp||!Array.isArray(input.claimed)||input.claimed.length>3||new Set(input.claimed).size!==input.claimed.length||input.claimed.some(p=>![25,50,100].includes(p)))throw Error('guild_reward_milestone_review_invalid');
 const sharedLoss=input.bossMaxHp-input.bossRemainingHp;
 return [25,50,100].map(percent=>({percent,reached:BigInt(sharedLoss)*BigInt(100)>=BigInt(input.bossMaxHp)*BigInt(percent),claimed:input.claimed.includes(percent),participationMet:input.personalCredit>=input.participationFloor,claimable:false as const}));
}
