// Phase 2: compare genuine server settlement with split offline claims for
// every playable class, on representative live regions and two gear bands.
// These checks do not retune enemies or create class-specific reward bonuses.
import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {combatSustainProjection,activeCombatHitProjection,claimActivity,effectiveStats,previewActivityReward} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {worldChapterForRegionId} from '../src/content/world-chapters';

// SUNSCAR and FROSTMARCH are chapters rather than regions now, and their fixtures sit on
// the promoted regions (Mirage Basin, Shiverlake). Pick each late chapter's representative
// by membership, so changing which region represents a chapter cannot silently drop its
// rows from the matrix and leave a smaller run still reporting a pass.
const chapterFixtures=(chapter:string)=>REGIONAL_COMBAT_FIXTURES.filter(row=>worldChapterForRegionId(row.regionId)?.id===chapter).map(row=>row.regionId);
const regions=new Set(['GREENFIELDS','KINGS_ROAD',...chapterFixtures('SUNSCAR'),...chapterFixtures('FROSTMARCH')]);
assert.equal(regions.size,4,'The matrix must cover four representative regions: two early, one per late chapter');
const preparations=['prepared','optimized'] as const;
const START=1_700_000_000_000;
let cases=0;
const summary:Array<{region:string;preparation:string;minKillsPerHour:number;maxKillsPerHour:number}>=[];
assert.equal(CLASSES.length,9,'All nine combat classes must participate in the regional replay matrix');

for(const def of REGIONAL_COMBAT_FIXTURES.filter(row=>regions.has(row.regionId))){
 for(const preparation of preparations){
  const rates:number[]=[];
  for(const cls of CLASSES){
   const state=regionalCombatFixture(def,preparation,cls.id);
   const forecast=combatSustainProjection(state,def.monsterId)!;
   assert.ok(forecast&&Number.isFinite(forecast.killsPerHour)&&forecast.killsPerHour>0,cls.id+' must have a finite kill rate in '+def.regionName);
   assert.ok(Number.isFinite(forecast.netDamagePerKill)&&Number.isFinite(forecast.foodPerHour),cls.id+' survival and food forecast must be finite in '+def.regionName);
   assert.ok(Number.isFinite(forecast.xpPerHour)&&forecast.xpPerHour>0&&Number.isFinite(forecast.goldPerHour),cls.id+' must have finite rewards in '+def.regionName);
   rates.push(forecast.killsPerHour);
   // This manually prepared session bypasses startCombat because the matrix
   // includes synthetic gear/region bands. Freeze its current XP generation
   // exactly as a real new hunt does. Absent means a pre-cutover reservation,
   // whose first external claim intentionally changes the *future* rate.
   // One original session clock; claiming at the encounter boundary or
   // partway through the next encounter may not duplicate casts or rewards.
   state.activity={kind:'combat',characterCombatXpPaceVersion:2,targetId:def.monsterId,combatTacticId:'balanced',startedAtMs:START,lastClaimAtMs:START};
   const cycleMs=Math.ceil(forecast.killCycleSeconds*1000);
   const halfway=START+Math.max(1000,cycleMs+137);
   const end=START+Math.max(3000,cycleMs*3+251);
   const single=claimActivity(state,end);
   // A split before the first kill cannot level up class skills, so this
   // must preserve exactly the same combat damage and ability schedule.
   const preKillAt=START+Math.max(1,Math.floor(cycleMs*.25));
   const beforeKill=claimActivity(state,preKillAt);
   const preKillFinish=claimActivity(beforeKill.state,end);
   const early=claimActivity(state,halfway);
   const late=claimActivity(early.state,end);
   const context=def.regionName+'/'+preparation+'/'+cls.id;
   assert.equal(early.state.activity?.startedAtMs,START,'A partial claim must not reset the original combat skill session clock: '+context);
   assert.equal(late.state.activity?.startedAtMs,START,'A subsequent claim must preserve the original combat session clock: '+context);
   assert.equal(early.reward.kills+late.reward.kills,single.reward.kills,'Split hunting cannot multiply kills: '+context);
   assert.equal(early.reward.xp+late.reward.xp,single.reward.xp,'Split hunting cannot multiply XP: '+context);
   assert.equal(early.reward.gold+late.reward.gold,single.reward.gold,'Split hunting cannot multiply Gold: '+context);
   assert.equal(single.state.activity?.characterCombatXpPaceVersion,2,'One-shot new hunt keeps frozen pace: '+context);
   assert.equal(early.state.activity?.characterCombatXpPaceVersion,2,'First split keeps frozen pace: '+context);
   assert.equal(late.state.activity?.characterCombatXpPaceVersion,2,'Later split keeps frozen pace: '+context);
   // A real historical reservation earns its entire first external interval
   // at the old rate, then switches *future* time only. Prove the old-rate
   // calculation is itself split-invariant with an explicitly frozen oracle.
   const legacy=structuredClone(state);delete legacy.activity!.characterCombatXpPaceVersion;
   const legacyForecast=previewActivityReward(legacy,end),legacyWhole=claimActivity(legacy,end);
   assert.equal(legacyWhole.reward.xp,legacyForecast.xp,'Legacy first interval retains earned XP: '+context);
   assert.equal(legacyWhole.reward.kills,single.reward.kills,'Pace change does not change kills: '+context);
   assert.equal(legacyWhole.reward.gold,single.reward.gold,'Pace change does not change Gold: '+context);
   assert.deepEqual(legacyWhole.reward.classSkillXp,single.reward.classSkillXp,'Pace change does not change class skill XP: '+context);
   assert.equal(legacyWhole.state.activity?.characterCombatXpPaceVersion,2,'First external legacy settlement installs next generation: '+context);
   const legacyClockReplay=claimActivity(legacyWhole.state,end);
   assert.equal(legacyClockReplay.reward.xp,0,'Historical claim replay earns no XP: '+context);
   assert.equal(legacyClockReplay.state.activity?.characterCombatXpPaceVersion,2,'Historical replay cannot roll back generation: '+context);
   const legacyEarly=claimActivity(legacy,halfway);
   assert.equal(legacyEarly.state.activity?.characterCombatXpPaceVersion,2,'Legacy boundary advances after first split: '+context);
   const oracle=structuredClone(legacyEarly.state);delete oracle.activity!.characterCombatXpPaceVersion;
   const oracleLate=claimActivity(oracle,end);
   assert.equal(legacyEarly.reward.kills+oracleLate.reward.kills,legacyWhole.reward.kills,'Frozen old-rate oracle split kills: '+context);
   assert.equal(legacyEarly.reward.xp+oracleLate.reward.xp,legacyWhole.reward.xp,'Frozen old-rate oracle split XP: '+context);
   assert.equal(legacyEarly.reward.gold+oracleLate.reward.gold,legacyWhole.reward.gold,'Frozen old-rate oracle split Gold: '+context);
   // Unlike the oracle, production resumes at v2 after the first claim.
   const actualNext=claimActivity(legacyEarly.state,end);
   assert.equal(actualNext.reward.xp,previewActivityReward(legacyEarly.state,end).xp,'Future legacy interval follows the current-rate preview: '+context);
   assert.ok(legacyEarly.reward.xp+actualNext.reward.xp<=legacyWhole.reward.xp,'Cutover cannot inflate earned character XP: '+context);
   for(const fractionKey of ['combat:base-xp-fraction','combat:base-gold-fraction']){
    const fraction=late.state.rewardRemainders?.[fractionKey];
    assert.ok(typeof fraction==='number'&&fraction>=0&&fraction<1,'Fractional combat rewards must remain bounded after split claims: '+context+'/'+fractionKey);
   }
   assert.equal(beforeKill.reward.kills,0,'The early no-progression split must occur before the first kill: '+context);
   assert.ok(Math.abs(preKillFinish.state.character!.currentHp-single.state.character!.currentHp)<1e-4,
    'Claiming before the first kill cannot alter later survival or class skill pulses: '+context);
   assert.ok(Math.abs((preKillFinish.state.activity?.combatEnemyHp??0)-(single.state.activity?.combatEnemyHp??0))<1e-4,
    'Claiming before the first kill must preserve monster hit replay: '+context);
   assert.equal(beforeKill.reward.xp+preKillFinish.reward.xp,single.reward.xp,'Prekill claim cannot change earned XP: '+context);
   assert.equal(beforeKill.reward.gold+preKillFinish.reward.gold,single.reward.gold,'Prekill claim cannot change earned Gold: '+context);
   // A *completed* early claim legitimately awards class skill XP and can
   // change defense/HP before the next encounter. Comparing its final HP to a
   // single 3-kill snapshot as an invariant would reject real progression.
   const evolved=JSON.stringify(effectiveStats(state))!==JSON.stringify(effectiveStats(early.state))||
    state.character!.level!==early.state.character!.level||
    JSON.stringify(state.character!.classSkills)!==JSON.stringify(early.state.character!.classSkills);
   if(!evolved){
    assert.ok(Math.abs(late.state.character!.currentHp-single.state.character!.currentHp)<1e-4,
     'Split hunt with unchanged character stats must preserve HP: '+context);
   }else{
    assert.ok(Number.isFinite(late.state.character!.currentHp)&&late.state.character!.currentHp>=1&&
     late.state.character!.currentHp<=effectiveStats(late.state).hp,
     'Claim-triggered class progression cannot create invalid HP: '+context);
   }
   if(!evolved){
    const splitEnemyHp=late.state.activity?.combatEnemyHp??0;
    const singleEnemyHp=single.state.activity?.combatEnemyHp??0;
    if(Math.abs(splitEnemyHp-singleEnemyHp)>=1e-4){
     console.error('COMBAT_SPLIT_DIAGNOSTIC '+JSON.stringify({
      context,splitEnemyHp,singleEnemyHp,
      early:{kills:early.reward.kills,elapsed:early.reward.elapsedSeconds,progress:early.state.activity?.progressFraction,enemyHp:early.state.activity?.combatEnemyHp,started:early.state.activity?.startedAtMs,lastClaimAt:early.state.activity?.lastClaimAtMs,preparation:early.state.character?.preparation,monsterMastery:early.state.account.monsterMasteryPoints?.[def.monsterId]},
      late:{kills:late.reward.kills,progress:late.state.activity?.progressFraction,enemyHp:late.state.activity?.combatEnemyHp,remaining:late.state.character?.preparation},
      single:{kills:single.reward.kills,progress:single.state.activity?.progressFraction,enemyHp:single.state.activity?.combatEnemyHp,remaining:single.state.character?.preparation},
      preKill:{kills:beforeKill.reward.kills,enemyHp:beforeKill.state.activity?.combatEnemyHp},
     }));
    }
    assert.ok(Math.abs(splitEnemyHp-singleEnemyHp)<1e-4,
     'With unchanged class stats, split claims must preserve exact enemy HP: '+context);
   }else{
    // Skill XP earned at the first claim may change the next real damage
    // distribution (e.g. Windshot), even though total kill damage is fixed.
    // Remaining enemy HP is therefore bounded, not necessarily identical.
    const remaining=late.state.activity?.combatEnemyHp;
    assert.ok(typeof remaining==='number'&&Number.isFinite(remaining)&&remaining>=0&&
     remaining<=activeCombatHitProjection(state,end)!.enemyMaxHp,
     'Earned class progression cannot produce invalid partial enemy HP: '+context);
   }
   const live=activeCombatHitProjection(state,end)!;
   assert.ok(live.playerHp>=1&&live.playerHp<=live.playerMaxHp,'Combat replay must bound HP: '+context);
   assert.ok(live.enemyHp>=0&&live.enemyHp<=live.enemyMaxHp,'Combat replay must bound enemy HP: '+context);
   assert.ok((live.lastSkillEffects??[]).every(effect=>(effect.amount??0)>0),'Only positive real combat skill effects may appear: '+context);
   cases++;
  }
  summary.push({region:def.regionName,preparation,minKillsPerHour:Math.min(...rates),maxKillsPerHour:Math.max(...rates)});
 }
}
assert.equal(cases,72,'Expected nine classes across four regions and two gear bands');
console.log('COMBAT_SKILL_REGIONAL_MATRIX '+JSON.stringify({cases,summary}));
console.log('PASS: phase 2 combat skills preserve HP/reward parity across 72 regional hunt scenarios');
