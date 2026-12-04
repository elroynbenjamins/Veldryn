/** Matched normal/elite sensitivity matrix. Synthetic gear and normal enemy
 * stats; actual authored class skills, specialization and enemy kit compiler.
 * This is not a canonical hunt calibration or a release authorization. */
import {strict as assert} from 'node:assert';
import {SCOUTING_ELITES} from '../scouting-elite-review';
import {prepareScoutingEliteCombatReview} from '../scouting-elite-combat-review';
import {simulateCombat} from '../../combat/engine-v2-review';
import {launchPlayer} from '../../combat/content/launch-combat';
import {CLASS_NAMES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../../combat/v2/skill-catalog';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type GearSlotV2} from '../../combat/v2/build-contract';
import {compileServerSkillBuildV2} from '../../combat/v2/skill-effects';
import {choiceClassStatsAtLevelV2} from '../../combat/v2/choice-progression-class-curve';
import {ENEMY_V2_RULESET,type EnemyV2Tier,type EnemyV2Region} from '../../combat/enemy-v2-prototype';
import {prepareSoloEnemyKitsV2,verifyPersistedEnemyKitsV2,type EnemyKitCandidateV2} from '../../combat/v2/enemy-kit-composer';
import {ENEMY_V2_ENGINE_RULESET,issueEnemyV2EngineAuthority} from '../../combat/v2/enemy-engine-authority';
import type {CombatInput,CombatStats,CombatantDefinition} from '../../combat/types';
const seedIndices=[0,1,2] as const;
const tierByElite:Readonly<Record<string,EnemyV2Tier>>={
 SCOUT_ELITE_IRONWOOD:1,SCOUT_ELITE_MINES:2,SCOUT_ELITE_SUNSPINE:3,SCOUT_ELITE_MIRAGE:4,SCOUT_ELITE_WHITEPINE:5,SCOUT_ELITE_WYRMSPINE:5,
};
const scales=[1,1.8,2.7,3.8,5.2] as const;
const roleStats=(role:string):CombatStats=>({
 maxHp:role==='tank'?180:role==='support'?135:115,
 attackPower:role==='damage'?28:role==='tank'?20:18,
 healingPower:role==='support'?29:role==='tank'?12:8,
 defense:role==='tank'?24:role==='support'?15:11,
 accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0,
});
// Same synthetic gear-budget model as choice-progression-tier-matrix,
// at a fixed 75 quality (1.125 multiplier). No random affixes or potions.
const item=(slot:GearSlotV2,role:string,m:number):Partial<CombatStats>=>{
 if(slot==='weapon')return {attackPower:(role==='damage'?28:20)*m,healingPower:(role==='support'?20:5)*m};
 if(slot==='offhand')return {attackPower:8*m,defense:10*m};
 if(slot==='amulet'||slot==='ring')return {attackPower:5*m,healingPower:6*m};
 if(slot==='chest'||slot==='legs')return {maxHp:(role==='tank'?48:32)*m,defense:(role==='tank'?20:12)*m};
 return {maxHp:18*m,defense:7*m};
};
const round=(n:number)=>Math.round(n*100)/100;
function fight(player:CombatantDefinition,base:CombatantDefinition,kit:EnemyKitCandidateV2,seed:string,signature?:string){
 const frozen={...kit,source:'server-persisted-v2' as const,revision:1};
 const verified=verifyPersistedEnemyKitsV2([base],frozen);
 const input:CombatInput={seed,players:[player],enemies:[...verified.enemies],maxDurationMs:90000};
 // Test-only persisted evidence. The real storage verifier is not mounted.
 const token=issueEnemyV2EngineAuthority({source:'server-persisted-v2',version:2,ruleset:ENEMY_V2_ENGINE_RULESET,mode:'solo',encounterId:kit.encounterId,revision:1,seed,playerIds:[player.id],enemyIds:kit.enemyIds},input,()=>true);
 const result=simulateCombat(input,token);
 const hero=result.players[0],foe=result.enemies[0];
 const hpPct=(hp:number,max:number)=>round(Math.max(0,Math.min(100,hp/max*100)));
 const row={victory:result.victory,reason:result.reason,durationMs:result.durationMs,heroHpPct:hpPct(hero.hp,hero.definition.stats.maxHp),enemyHpPct:hpPct(foe.hp,foe.definition.stats.maxHp),damage:round(hero.damageDone),healing:round(hero.healingDone),damageTaken:round(hero.damageTaken),signatureCasts:signature?result.events.filter(x=>x.type==='cast_start'&&x.abilityId===signature).length:0};
 assert(Object.values(row).every(v=>typeof v!=='number'||Number.isFinite(v)&&v>=0));
 return row;
}
type Outcome=ReturnType<typeof fight>;
type Row={eliteId:string;classId:string;specId:string;role:string;level:number;tier:number;seedIndex:number;normal:Outcome;elite:Outcome};
const rows:Row[]=[];
assert.equal(SCOUTING_ELITES.length,6);assert.equal(SPECIALIZATIONS_V2.length,18);
for(const e of SCOUTING_ELITES){
 const tier=tierByElite[e.id];assert(tier);const scale=scales[tier-1],level=e.combatLevel,region=e.region.toLowerCase() as EnemyV2Region;
 const base:CombatantDefinition={id:e.baseEnemyId,name:'Synthetic normal benchmark',level,team:'enemies',role:'enemy',stats:{maxHp:450*scale,attackPower:18*scale,defense:35*scale,healingPower:0,accuracy:450,evasion:200,critChance:0,critMultiplier:1.5,haste:0},basicAttackMs:2500,basicAttackCoeff:.65,abilities:[{id:'QA_REGIONAL_STRIKE',name:'Benchmark strike',cooldownMs:6000,castTimeMs:800,priority:55,interruptible:true,target:'current_target',effects:[{kind:'damage',coeff:1.15,damageType:'physical'}]}],tags:['pve:archetype:bruiser']};
 for(const spec of SPECIALIZATIONS_V2){
  const classId=spec.classId,role=CLASS_ROLES_V2[classId];
  const stats=choiceClassStatsAtLevelV2(roleStats(role),level);
  for(const slot of GEAR_SLOTS_V2){const delta=item(slot,role,scale*1.125);for(const key of ['maxHp','attackPower','healingPower','defense'] as const)stats[key]+=delta[key]??0;}
  const actor={...launchPlayer(CLASS_NAMES_V2[classId],level),id:'QA_SCOUT_'+classId,stats};
  const unlocked=SKILLS_V2.filter(s=>s.classId===classId&&s.unlockLevel<=level).slice(0,3);
  assert(unlocked.length>=2);
  const player=compileServerSkillBuildV2(true,{actor,verified:{classId,level,ownedInstanceIds:new Set<string>()},selected:{specializationId:spec.id,equipment:{},activeSkills:unlocked.map(s=>({skillId:s.id,variantId:s.defaultVariantId})),talentRanks:{},signaturePassiveIds:[],capstoneId:level>=50?spec.capstoneId:null},ownedItemsById:{},setsById:{}});
  for(const seedIndex of seedIndices){
   // Every specialization faces the same three seeds/kit configurations.
   // Action-specific RNG can still diverge as the combat paths diverge.
   const seed='scout-balance-v1:'+e.id+':'+seedIndex;
   const serverSeed='qa-private-kit:'+seed;
   const normalKit=prepareSoloEnemyKitsV2([base],{ruleset:ENEMY_V2_RULESET,serverSeed,encounterId:'qa_normal_'+e.id+'_'+seedIndex,region,equipmentTier:tier,eliteEnemyIds:[]});
   const evidence=[{accountId:'qa_account',characterId:'qa_discovery',eliteId:e.id,routeId:e.routeId,completionId:'qa_survey_'+e.id,settled:true,discovered:true,kind:'survey' as const,explorationLevelAtDispatch:e.explorationLevel,companionCount:1}];
   const access={accountId:'qa_account',characterId:'qa_character',combatLevel:level,zoneIds:[e.zoneId],areaIds:e.areaId?[e.areaId]:[]};
   const elite=prepareScoutingEliteCombatReview({eliteId:e.id,accountId:'qa_account',characterId:'qa_character',evidence,access,loadCanonicalBase:id=>id===base.id?base:undefined,encounterId:'qa_elite_'+e.id+'_'+seedIndex,serverSeed});
   assert.equal(elite.mayEnter,false);assert.equal(elite.kit.preview[0].kind,'elite');assert.equal(normalKit.preview[0].kind,'normal');
   const normal=fight(player,base,normalKit,seed),enhanced=fight(player,elite.baseEnemy,elite.kit,seed,e.id+'_SIGNATURE');
   if(seedIndex===0)assert.deepEqual(enhanced,fight(player,elite.baseEnemy,elite.kit,seed,e.id+'_SIGNATURE'));
   rows.push({eliteId:e.id,classId,specId:spec.id,role,level,tier,seedIndex,normal,elite:enhanced});
  }
 }
}
assert.equal(rows.length,324);
assert.equal(new Set(rows.map(r=>[r.eliteId,r.classId,r.specId,r.seedIndex].join('|'))).size,324);
function summarize(group:readonly Row[]){
 const wins=group.filter(r=>r.elite.victory),normalWins=group.filter(r=>r.normal.victory);
 const median=(values:number[])=>{if(!values.length)return null;const xs=values.sort((a,b)=>a-b),mid=Math.floor(xs.length/2);return xs.length%2?xs[mid]:round((xs[mid-1]+xs[mid])/2);};
 return {matched:group.length,normalWins:normalWins.length,eliteWins:wins.length,
  eliteDefeats:group.filter(r=>r.elite.reason==='wipe').length,eliteTimeouts:group.filter(r=>r.elite.reason==='timeout').length,
  bothWin:group.filter(r=>r.normal.victory&&r.elite.victory).length,normalOnly:group.filter(r=>r.normal.victory&&!r.elite.victory).length,eliteOnly:group.filter(r=>!r.normal.victory&&r.elite.victory).length,neitherWins:group.filter(r=>!r.normal.victory&&!r.elite.victory).length,
  medianNormalWinMs:median(normalWins.map(r=>r.normal.durationMs)),medianEliteWinMs:median(wins.map(r=>r.elite.durationMs)),
  medianEliteVictoryHpPct:median(wins.map(r=>r.elite.heroHpPct)),signatureCasts:group.reduce((n,r)=>n+r.elite.signatureCasts,0)};
}
const summaries=SCOUTING_ELITES.map(e=>{
 const matched=rows.filter(r=>r.eliteId===e.id);
 assert.equal(matched.length,54);
 const bySpec=SPECIALIZATIONS_V2.map(s=>({classId:s.classId,specId:s.id,...summarize(matched.filter(r=>r.specId===s.id))}));
 assert(bySpec.every(s=>s.matched===3&&s.bothWin+s.normalOnly+s.eliteOnly+s.neitherWins===3));
 return {eliteId:e.id,name:e.name,level:e.combatLevel,...summarize(matched),roles:['tank','damage','support'].map(role=>({role,...summarize(matched.filter(r=>r.role===role))})),specializations:bySpec};
});
console.log(JSON.stringify({version:'scouting-elite-sensitivity-v1',releaseEnabled:false,syntheticGear:true,syntheticEnemyBase:true,potions:0,talentAllocation:false,matchedPairs:rows.length,combatRuns:rows.length*2+108,summaries,rows},null,2));
