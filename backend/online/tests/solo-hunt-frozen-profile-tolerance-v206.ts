import {activeCombatHitProjection,createCharacter,newGame,previewActivityReward,soloHuntEffectiveStats,startCombat,effectiveStats} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';

const START=1797885666077,accountId='tolerant-fixture',LEVEL=55;

function frozenHunt(){
 let base=createCharacter(newGame(START),'WAYFINDER','Tolerant');
 base={...base,account:{...base.account,longTermAccountScopeId:accountId},character:{...base.character!,level:LEVEL,xp:characterTotalXpAtLevel(LEVEL)}};
 base.character!.currentHp=effectiveStats(base).hp;
 const compactSkills=compileGameplayCompactSkillsV2('WAYFINDER',LEVEL,{
  specializationId:'v2:spec:wayfinder:deadeye',capstoneId:'v2:capstone:wayfinder:perfect_aim',
  activeSkills:[
   {skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'},
   {skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'},
   {skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'},
  ],
  talentRanks:{'v2:passive:wayfinder:quick_nock':3},signaturePassiveIds:[],
 });
 return startCombat(base,'MOSS_RAT',START,'balanced','open',{activeFromMs:1,
  projection:{accountId,characterId:base.character!.id,gameRevision:1,buildRevision:1,effects:{},effectFamilies:[],compactSkills}});
}

let failures=0;
// Each case corrupts the ALREADY-FROZEN profile, which is what version skew looks like:
// the hunt was started by a client whose rules differ from the one now reading it.
function check(label:string,poison:(profile:any)=>void){
 const state=frozenHunt();
 poison((state.activity as any).soloHuntTreeV2.compactSkills);
 try{
  soloHuntEffectiveStats(state);
  previewActivityReward(state,START+30000);
  if(!activeCombatHitProjection(state,START+30000))throw new Error('no projection returned');
  console.log('OK   '+label);
 }catch(error){
  failures++;console.log('FAIL '+label+' -> '+(error instanceof Error?error.message:String(error)));
 }
}

check('intact frozen profile (control)',()=>{});
check('schema version the reader no longer accepts',p=>{p.version=99;});
check('class no longer matching the character',p=>{p.classId='RAVAGER';});
check('talent shape a newer validator rejects',p=>{p.guardTauntTimeline=true;});
check('stat bonus outside current bounds',p=>{p.statBonus={hp:9,attack:9,defense:9,healing:9,accuracy:9,speed:9,critChance:9,critMultiplier:9};});
check('unresolved list longer than the cap',p=>{p.unresolved=Array(99).fill('x');});
check('selectedIds beyond the current limit',p=>{p.selectedIds=['a','b','c','d','e'];});
check('direct skill with an out-of-range cooldown',p=>{if(p.direct[0])p.direct[0].cooldownMs=1;});
// Runtime support is a second, stricter gate than assertCompactSkillsV2, and
// regionalHuntPlan runs it on every preview. A profile an older client reduced
// can still carry a cause this one rejects, so the read path has to reduce it
// again rather than throw: a one-entry unresolved list passes the schema check
// and fails support.
check('effect an older client left unresolved',p=>{p.unresolved=['effect2_unknown_cause'];});

if(failures)throw new Error(failures+' frozen profile(s) made the hunt unplayable; a stored profile the current validator rejects must degrade, not throw');
console.log('PASS every unreadable frozen profile stays playable');
