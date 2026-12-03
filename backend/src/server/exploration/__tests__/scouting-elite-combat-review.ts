import {strict as assert} from 'node:assert';
import {SCOUTING_ELITES} from '../scouting-elite-review';
import {prepareScoutingEliteCombatReview} from '../scouting-elite-combat-review';
import {verifyPersistedEnemyKitsV2} from '../../combat/v2/enemy-kit-composer';
import {simulateCombat} from '../../combat/engine-v2-review';
import type {CombatantDefinition} from '../../combat/types';
const stats={maxHp:1000,attackPower:80,healingPower:0,defense:40,accuracy:900,evasion:50,critChance:.05,critMultiplier:1.5,haste:0};
for(const e of SCOUTING_ELITES){
 const base:CombatantDefinition={id:e.baseEnemyId,name:'fixture',level:e.combatLevel,team:'enemies',role:'enemy',stats:{...stats},basicAttackMs:2400,basicAttackCoeff:.8,abilities:[],tags:['pve:archetype:bruiser']};
 const evidence=[{accountId:'a',characterId:'alt',eliteId:e.id,routeId:e.routeId,completionId:'survey_001',settled:true,discovered:true,kind:'survey' as const,explorationLevelAtDispatch:e.explorationLevel,companionCount:1}];
 const access={accountId:'a',characterId:'c',combatLevel:e.combatLevel,zoneIds:[e.zoneId],areaIds:e.areaId?[e.areaId]:[]};
 const args={eliteId:e.id,accountId:'a',characterId:'c',evidence,access,loadCanonicalBase:()=>base,encounterId:'qa_'+e.id,serverSeed:'private-fixture-seed-123456'};
 const first=prepareScoutingEliteCombatReview(args);
 assert.deepEqual(first,prepareScoutingEliteCombatReview(args));
 assert.equal(first.baseEnemy.id,e.id);assert.equal(first.baseEnemy.level,e.combatLevel);assert.equal(first.mayEnter,false);
 assert.equal(first.kit.preview[0].kind,'elite');assert.equal(first.baseEnemy.abilities.filter(a=>a.id===e.id+'_SIGNATURE').length,1);
 assert.ok(first.baseEnemy.stats.maxHp>base.stats.maxHp);assert.deepEqual(base.stats,stats);
 assert.equal(base.abilities.length,0);assert.ok(!JSON.stringify(first.preview).includes(args.serverSeed));
 const verified=verifyPersistedEnemyKitsV2([first.baseEnemy],{...first.kit,source:'server-persisted-v2',revision:1});
 assert.deepEqual(verified.enemies,first.kit.preparedEnemies);
 const player:CombatantDefinition={id:'hero',name:'QA hero',level:e.combatLevel,team:'players',role:'damage',stats:{...stats,maxHp:20000,attackPower:100,defense:100},basicAttackMs:1500,basicAttackCoeff:1,abilities:[]};
 const fight={seed:'qa-combat-123',players:[player],enemies:[...verified.enemies],maxDurationMs:120000};
 const one=simulateCombat(fight),two=simulateCombat(fight);
 assert.deepEqual(one,two);assert.ok(one.events.some(x=>x.abilityId===e.id+'_SIGNATURE'&&x.type==='cast_start'));
 assert.throws(()=>prepareScoutingEliteCombatReview({...args,evidence:[]}),/access_denied/);
 assert.throws(()=>prepareScoutingEliteCombatReview({...args,loadCanonicalBase:()=>({...base,id:'wrong'})}),/invalid_base/);
 assert.throws(()=>prepareScoutingEliteCombatReview({...args,loadCanonicalBase:()=>first.kit.preparedEnemies[0]}),/invalid_base/);
}
console.log('PASS six hidden elite candidates, deterministic kit and engine review, discovery gates');
