import {assert} from './test-assert';
import {characterCombatXpScale} from '../src/core/combat-progression-pacing';
import {characterTotalXpAtLevel} from '../src/core/progression';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {activeCombatRuntimeProjection,claimActivity,combatSustainProjection,effectiveStats,previewActivityReward,startCombat} from '../src/core/game';
import {combatBaselineProjection} from '../src/core/balance-projection';
import {activityRate} from '../src/core/dashboard';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import {normalizeSave} from '../src/core/save-normalization';
import {MONSTERS} from '../src/content/monsters';
import {CLASSES} from '../src/content/classes';
import {characterPermanentMultipliers} from '../src/core/permanent-boosts';
import {environmentEffectForActivity} from '../src/core/world-weather';
import {huntMomentumBonus} from '../src/core/hunt-goals';
import {championBonus} from '../src/core/hunt-champions';
import {itemDef} from '../src/content/items';

assert.equal(characterCombatXpScale(1),1,'starter onboarding retains its XP');
assert.equal(characterCombatXpScale(3),1);
assert.equal(characterCombatXpScale(4),.52);
assert.equal(characterCombatXpScale(6),.52);
assert.equal(characterCombatXpScale(7),.46);
assert.equal(characterCombatXpScale(9),.46);
assert.equal(characterCombatXpScale(7,false,1),.75);
assert.equal(characterCombatXpScale(10),.37);
assert.equal(characterCombatXpScale(24),.37);
assert.equal(characterCombatXpScale(25),.48);
for(const later of [26,35,45,60,100])assert.equal(characterCombatXpScale(later),characterCombatXpScale(later,false,1),'later zones retain prior XP rate');
assert.equal(characterCombatXpScale(10,false,1),.6);
assert.equal(characterCombatXpScale(100),.6);
assert.equal(characterCombatXpScale(25,true),1,'boss payouts are separate from ordinary-hunt pacing');
assert.equal(characterTotalXpAtLevel(17),495224,'new XP curve must stay calibrated at combat level 17');
assert.equal(itemDef('COOKED_MEADOW_PERCH').heal,20,'food healing stays intact');
assert.equal(itemDef('ROASTED_ROOTSTREAM_TROUT').heal,34);

const T=1_000_000,H=3_600_000,monster=MONSTERS.find(row=>row.id==='ANCIENT_TREANT')!;
const rows=[];
for(const cls of CLASSES){
 let state=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='IRONWOOD')!,'prepared',cls.id);
 state={...state,character:{...state.character!,level:17,xp:characterTotalXpAtLevel(17),equippedCombatCompanionId:undefined},inventory:{...state.inventory,stacks:[{itemId:'ROASTED_ROOTSTREAM_TROUT',quantity:200}]}};
 state.character!.currentHp=effectiveStats(state).hp;
 state=startCombat(state,monster.id,T);
 const reward=previewActivityReward(state,T+4*H),pace=activeCombatRuntimeProjection(state)!,effect=environmentEffectForActivity(state.activity!).effect,multiplier=characterPermanentMultipliers(state).characterXpMultiplier;
 const unpacedXp=monster.xp*effect.xpMultiplier*multiplier;
 const oldXpForSameKills=Math.floor(reward.kills*unpacedXp)+huntMomentumBonus(unpacedXp,0,reward.kills)+championBonus(Math.floor(unpacedXp),0,reward.championEncounters?.count??0).xp;
 assert.ok(reward.xp/oldXpForSameKills>.35&&reward.xp/oldXpForSameKills<.39,cls.id+' ordinary combat should award about 37% of unpaced character XP for equal kills');
 assert.ok((reward.foodConsumed??0)>=12,cls.id+' four-hour unattended hunts must make a meaningful dent in cooked food');
 assert.ok((reward.foodConsumed??0)<50,cls.id+' food demand must remain practical for an offline session');
 assert.ok(pace.xpPerHour>0&&activityRate(state).xpPerHour>0);
 assert.ok(Math.abs(pace.xpPerHour/pace.killsPerHour-unpacedXp*.37)<1e-6,'live combat ETA uses the same pace as settlement');
 // Persisted unversioned hunts keep their full previously earned interval.
 const old=structuredClone(state);delete old.activity!.characterCombatXpPaceVersion;
 const oldPreview=previewActivityReward(old,T+4*H);
 assert.equal(oldPreview.kills,reward.kills);
 assert.deepEqual(oldPreview.classSkillXp,reward.classSkillXp,'character XP pacing does not touch class skill XP');
 assert.equal(oldPreview.gold,reward.gold);assert.equal(oldPreview.foodConsumed,reward.foodConsumed);
 assert.ok(oldPreview.xp/reward.xp>1.59&&oldPreview.xp/reward.xp<1.65);
 assert.equal(normalizeSave(old).activity!.characterCombatXpPaceVersion,undefined);
 assert.equal(normalizeSave(state).activity!.characterCombatXpPaceVersion,2);
 const historicalRate=activeCombatRuntimeProjection(old,T)!;
 assert.ok(Math.abs(historicalRate.xpPerHour/pace.xpPerHour-.60/.37)<1e-6,'active forecast follows persisted rate');
 const zero=claimActivity(old,T);assert.equal(zero.state.activity!.characterCombatXpPaceVersion,undefined);
 const historicalClaim=claimActivity(old,T+4*H);
 assert.equal(historicalClaim.reward.xp,oldPreview.xp);
 assert.equal(historicalClaim.state.activity!.characterCombatXpPaceVersion,2);
 assert.equal(historicalClaim.state.activity!.lastClaimAtMs,T+4*H);
 assert.equal(historicalClaim.state.activity!.startedAtMs,old.activity!.startedAtMs);
 assert.equal(historicalClaim.state.activity!.sessionKills,oldPreview.kills);
 assert.equal(historicalClaim.state.rewardRemainders?.['combat:base-xp-fraction'],oldPreview.nextRewardRemainders?.['combat:base-xp-fraction']);
 const authoritative=executeGameCommand(old,{type:'claim'},T+4*H);
 assert.equal(authoritative.reward?.xp,historicalClaim.reward.xp,'server command uses the same old interval');
 assert.equal(authoritative.state.activity?.characterCombatXpPaceVersion,2);
 assert.equal(claimActivity(historicalClaim.state,T+4*H).reward.xp,0,'retry gives no XP');
 const later=previewActivityReward(historicalClaim.state,T+5*H);
 assert.equal(executeGameCommand(historicalClaim.state,{type:'claim'},T+5*H).reward?.xp,later.xp,'future interval server/client parity');
 const settled=claimActivity(state,T+4*H);
 assert.ok(settled.state.character!.level>=17,'balance changes preserve earned levels');
 assert.equal(settled.state.inventory.stacks.find(row=>row.itemId==='ROASTED_ROOTSTREAM_TROUT')!.quantity,200-(settled.reward.foodConsumed??0));
 rows.push({classId:cls.id,foodPerHour:Number(combatSustainProjection(state,monster.id)!.foodPerHour.toFixed(2)),foodUsed4h:reward.foodConsumed,xp4h:reward.xp,priorXpSameKills:oldXpForSameKills});
}
const sunscar=MONSTERS.find(row=>row.id==='SUNSCAR_SCORPION')!;
const sunscarBaseline=combatBaselineProjection(sunscar);
assert.ok(Math.abs(sunscarBaseline.xpPerHour/sunscarBaseline.killsPerHour-sunscar.xp*.6)<1e-6,'Sunscar encounter XP estimates must reflect actual settled character XP');
const baseline=combatBaselineProjection(monster);
assert.ok(Math.abs(baseline.xpPerHour/baseline.killsPerHour-monster.xp*.37)<1e-6,'base target estimates include the character-XP pace');
// A timed meal splits an external claim internally. Compare against an explicit
// legacy oracle that holds version 1 across the same two segments. The first
// external claim must not apply the new rate halfway through an earned batch.
const splitFixture=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='IRONWOOD')!,'prepared','WAYFINDER');
splitFixture.inventory.stacks=[{itemId:'ROASTED_ROOTSTREAM_TROUT',quantity:200}];
let split=startCombat(splitFixture,monster.id,T);
split.character!.activeMealBuff={itemId:'SUNSCAR_SPICED_PLATTER',remainingSeconds:1800};
delete split.activity!.characterCombatXpPaceVersion;
const wholeOld=claimActivity(split,T+H),firstOld=claimActivity(split,T+H/2);
assert.ok(firstOld.state.activity&&wholeOld.state.activity,'prepared hunt stays active');
assert.equal(firstOld.state.activity!.characterCombatXpPaceVersion,2);
const oracleOld=structuredClone(firstOld.state);delete oracleOld.activity!.characterCombatXpPaceVersion;
const secondOld=claimActivity(oracleOld,T+H);
assert.equal(wholeOld.state.character!.xp,secondOld.state.character!.xp,'legacy rate applies throughout an internally split meal interval');
assert.equal(wholeOld.reward.xp,firstOld.reward.xp+secondOld.reward.xp);
assert.equal(wholeOld.state.rewardRemainders?.['combat:base-xp-fraction'],secondOld.state.rewardRemainders?.['combat:base-xp-fraction']);
assert.equal(wholeOld.state.activity!.characterCombatXpPaceVersion,2);
assert.equal(wholeOld.state.character!.activeMealBuff,undefined);

// Fresh rate is independent of claim granularity. Meal expiry and remainder
// carry use the identical new policy in both one-shot and split claims.
const fresh=structuredClone(split);fresh.activity!.characterCombatXpPaceVersion=2;
const freshWhole=claimActivity(fresh,T+H),freshHalf=claimActivity(fresh,T+H/2),freshEnd=claimActivity(freshHalf.state,T+H);
assert.equal(freshWhole.state.character!.xp,freshEnd.state.character!.xp);
assert.equal(freshWhole.reward.xp,freshHalf.reward.xp+freshEnd.reward.xp);
assert.equal(freshWhole.state.rewardRemainders?.['combat:base-xp-fraction'],freshEnd.state.rewardRemainders?.['combat:base-xp-fraction']);
assert.ok(wholeOld.reward.xp>freshWhole.reward.xp);

// A queued handoff reserves the new rate only at its actual start. The
// existing hunt's earned reward is retained, even within that outer claim.
const oldQueued=structuredClone(split);delete oldQueued.character!.activeMealBuff;
oldQueued.character!.activityQueue=[{kind:'combat',targetId:monster.id}];
oldQueued.activity={...oldQueued.activity!,queueManaged:true,queueGoal:{kind:'session_kills',value:1}};
const queued=claimActivity(oldQueued,T+180000),parts=queued.reward.activityResults??[];
assert.ok(parts.length>=2&&parts[0].reward.kills>0,'actual handoff occurs');
assert.equal(parts[0].activity.characterCombatXpPaceVersion,undefined);
assert.ok(parts.slice(1).some(part=>part.activity.characterCombatXpPaceVersion===2&&part.reward.kills>0),'new queued activity uses current policy');
assert.equal(queued.state.activity!.characterCombatXpPaceVersion,2);

// Later routes use the unchanged .60 multiplier in real settlement and ETA.
for(const def of [
 {regionId:'SAFFRON_GATE',regionName:'Saffron Gate',monsterId:'SUNSCAR_SCORPION',level:26,tier:'T3',foodId:'GRILLED_OASIS_CARP'},
 {regionId:'MIRAGE_BASIN',regionName:'Mirage Basin',monsterId:'GLASSBOUND_SENTINEL',level:45,tier:'T3',foodId:'GRILLED_OASIS_CARP'},
 {regionId:'WHITEPINE_REACH',regionName:'Whitepine Reach',monsterId:'BELLWRAITH',level:60,tier:'T5',foodId:'FROSTED_ICEFIN'},
]){
 const prepared=regionalCombatFixture(def,'prepared','IRONWARDEN');prepared.inventory.stacks=[{itemId:def.foodId,quantity:200}];
 const current=startCombat(prepared,def.monsterId,T),prior=structuredClone(current);delete prior.activity!.characterCombatXpPaceVersion;
 const currentReward=previewActivityReward(current,T+H),priorReward=previewActivityReward(prior,T+H);
 assert.ok(currentReward.kills>0,def.monsterId+' has a real completed kill');
 assert.deepEqual(currentReward,priorReward,def.monsterId+' later rewards unchanged');
 assert.equal(activeCombatRuntimeProjection(current,T)!.xpPerHour,activeCombatRuntimeProjection(prior,T)!.xpPerHour);
}
let rejected=false;try{validateGameCommand({type:'claim',args:{characterCombatXpPaceVersion:1}});}catch{rejected=true;}
assert.ok(rejected,'client cannot choose an older XP generation');
console.log(JSON.stringify({status:'PASS',rows},null,2));
