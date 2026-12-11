import {createCharacter,newGame} from '../src/core/game';
import {monsterMasteryKillsForRank} from '../src/core/monster-mastery';
import {COMBAT_COMPANIONS,combatCompanionDef} from '../src/content/combat-companions';
import {companionUnlockRequirementMet,reconcileCombatCompanionUnlocks} from '../src/core/combat-companions';
import {companionRequirementProgress} from '../src/core/companion-presentation';

function fail(message:string):never{throw new Error(message)}
function ok(value:unknown,message:string){if(!value)fail(message)}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)fail(`${message}: expected ${String(expected)}, got ${String(actual)}`)}

const regional=COMBAT_COMPANIONS.filter(def=>/^UNIT_0(1[3-9]|2[0-4])$/.test(def.id));
equal(regional.length,12,'regional permanent companion count');
ok(regional.every(def=>def.unlockRequirements.every(req=>req.target!==def.id)),'regional unlocks never target their own companion id');

const masteryTargets=[
  ['UNIT_013','SUNSCAR_SCORPION'],
  ['UNIT_015','SANDPLATE_JUGGERNAUT'],
  ['UNIT_023','CINDER_TITAN'],
  ['UNIT_017','FROSTWOLF'],
  ['UNIT_021','BLACKGLASS_MIRELING'],
] as const;
for(const [id,target] of masteryTargets){
  const req=combatCompanionDef(id)!.unlockRequirements[0]!;
  equal(req.type,'monster_mastery',`${id} uses signature monster mastery`);
  equal(req.target,target,`${id} uses live signature monster`);
  equal(req.amount,20,`${id} requires mastery 20`);
}

const assignmentTargets=[
  ['UNIT_014','COMPANION_MISSIONS:REG_SUNSCAR',4],
  ['UNIT_019','COMPANION_MISSIONS:REG_FROSTMARCH',5],
] as const;
for(const [id,target,amount] of assignmentTargets){
  const req=combatCompanionDef(id)!.unlockRequirements[0]!;
  equal(req.type,'achievement',`${id} uses Sanctuary achievement progression`);
  equal(req.target,target,`${id} Sanctuary target`);
  equal(req.amount,amount,`${id} Sanctuary threshold`);
}

const bondTargets=[
  ['UNIT_018','COMPANION_BOND:UNIT_017',5],
  ['UNIT_022','COMPANION_BOND:UNIT_021',6],
] as const;
for(const [id,target,amount] of bondTargets){
  const req=combatCompanionDef(id)!.unlockRequirements[0]!;
  equal(req.type,'meta',`${id} uses companion Bond progression`);
  equal(req.target,target,`${id} Bond target`);
  equal(req.amount,amount,`${id} Bond threshold`);
}

ok(new Set(bondTargets.map(([,target])=>target)).size===bondTargets.length,'No shared Bond source should unlock multiple companions');
const actualBondTargets=regional.flatMap(d=>d.unlockRequirements.filter(r=>r.type==='meta'&&r.target?.startsWith('COMPANION_BOND:')).map(r=>r.target));
ok(new Set(actualBondTargets).size===actualBondTargets.length,'Regional recruitment must not repeat a Bond source');

const prestigeTargets=[
  ['UNIT_016','CHALLENGE_TYRANTS_HEIR'],
  ['UNIT_020','CHALLENGE_WYRM_ECHO'],
  ['UNIT_024','CHALLENGE_REGENT_SHADE'],
] as const;
for(const [id,target] of prestigeTargets){
  const requirement=combatCompanionDef(id)!.unlockRequirements[0]!;
  equal(requirement.type,'event_challenge',`${id} uses deterministic special challenge`);
  equal(requirement.target,target,`${id} challenge target`);
}

let all=createCharacter(newGame(1),'IRONWARDEN','Regional Tester');
all={...all,
  account:{...all.account,monsterMasteryPoints:{SUNSCAR_SCORPION:monsterMasteryKillsForRank(20),FROSTWOLF:monsterMasteryKillsForRank(20),BLACKGLASS_MIRELING:monsterMasteryKillsForRank(20)},
    unlockedCombatCompanionIds:['UNIT_017','UNIT_021'],
    combatCompanionProgress:{
      UNIT_017:{level:10,xp:0,ascensionTier:0,bondLevel:5,bondXp:580,bondTraitUnlocked:false,obtainedAtMs:1},
      UNIT_021:{level:10,xp:0,ascensionTier:0,bondLevel:6,bondXp:840,bondTraitUnlocked:false,obtainedAtMs:1},
    },
    companionUnlockProgress:{
      'COMPANION_MISSIONS:REG_SUNSCAR':4,
      'COMPANION_S_GRADE:REG_SUNSCAR':2,
      'COMPANION_MISSIONS:REG_FROSTMARCH':5,
      'COMPANION_S_GRADE:REG_ASHLANDS':2,
    },
  },
};
for(const [id] of assignmentTargets)ok(companionUnlockRequirementMet(all,combatCompanionDef(id)!.unlockRequirements[0]!),`${id} Sanctuary requirement is reachable`);
for(const [id] of bondTargets)ok(companionUnlockRequirementMet(all,combatCompanionDef(id)!.unlockRequirements[0]!),`${id} Bond requirement is reachable`);
for(const [id,monster,region] of [['UNIT_015','SANDPLATE_JUGGERNAUT','REG_SUNSCAR'],['UNIT_023','CINDER_TITAN','REG_ASHLANDS']] as const){
 const req=combatCompanionDef(id)!.unlockRequirements[0]!;
 const fresh=(rank:number,scouting=0):typeof all=>({...all,account:{...all.account,unlockedCombatCompanionIds:[],combatCompanionProgress:{},monsterMasteryPoints:{[monster]:monsterMasteryKillsForRank(rank)},companionUnlockProgress:{['COMPANION_S_GRADE:'+region]:scouting}}});
 ok(!companionUnlockRequirementMet(fresh(19),req),id+' must not recruit below mastery target');
 ok(companionUnlockRequirementMet(fresh(20),req),id+' must recruit through monster mastery without Bond or scouting');
 ok(companionRequirementProgress(fresh(20),req).complete,id+' mastery progress must match eligibility');
 ok(reconcileCombatCompanionUnlocks(fresh(20),1000).account.unlockedCombatCompanionIds?.includes(id),id+' should automatically recruit');
 ok(!companionUnlockRequirementMet(fresh(1,1),req),id+' must not recruit from one S grade');
 ok(companionUnlockRequirementMet(fresh(1,2),req),id+' should retain scouting route');
 ok(companionRequirementProgress(fresh(1,2),req).complete,id+' scouting progress must match eligibility');
}
all=reconcileCombatCompanionUnlocks(all,1000);
for(const id of ['UNIT_013','UNIT_014','UNIT_015','UNIT_017','UNIT_018','UNIT_019','UNIT_021','UNIT_022','UNIT_023'])ok(all.account.unlockedCombatCompanionIds?.includes(id),`${id} unlocks through its authored regional route`);
for(const [id] of prestigeTargets)ok(!all.account.unlockedCombatCompanionIds?.includes(id),`${id} remains reserved for its special challenge`);

console.log('PASS: varied regional companion acquisition and Prestige challenge chains validate');
