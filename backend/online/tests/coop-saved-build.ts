import {strict as assert} from 'node:assert';
import {CLASSES} from '../../../apps/mobile/src/content/classes';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {compileGameplayTreeV2} from '../gameplay-tree-authority-v2';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {awardClassSkillXp,combinedClassCombatSkillProgress} from '../../../apps/mobile/src/core/class-skills';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {statTreeV2,CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {deriveOnlineCoopSavedLoadout,deriveOnlineCoopLoadout,onlineCoopLoadoutHash} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {combatantFromVerifiedSnapshot} from '../../src/server/combat/snapshot-adapter';
import {simulateCombat} from '../../src/server/combat/engine';
import {rootboundHeartBoss} from '../../src/server/combat/content/launch-combat';

async function main(){
 const accountId='saved-coop-owner',characterId='saved-coop-character',version=7;
 const state=createCharacter(newGame(0),'WAYFINDER','Saved Coop');
 state.account.longTermAccountScopeId=accountId;
 state.character={...awardClassSkillXp(state.character!,10000).character,id:characterId,level:25,xp:characterTotalXpAtLevel(25),
  equipment:Object.fromEntries(noviceSetFor('WAYFINDER').slots.map(slot=>[slot,noviceItemId('WAYFINDER',slot)]))};
 const root=statTreeV2('WAYFINDER').nodes.find(node=>node.root&&node.stat==='accuracyFlat')!;
 assert.ok(combinedClassCombatSkillProgress(state.character!).level>=2);
 const skills={specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,
  activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[]};
 let nodes=[root.id],buildRevision=1,reads=0;
 const services={statTreeAuthorityFromMs:1,coopSkillTreeAuthorityFromMs:1,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   assert.equal(name,'read_gameplay_tree_server_v2');reads++;
   assert.deepEqual(args,{p_account_id:accountId,p_character_id:characterId,p_expected_version:version});
   return {accountId,characterId,gameRevision:version,buildRevision,classId:'WAYFINDER',characterLevel:25,
    policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes,skills} as T;
  }};
 const base=deriveOnlineCoopLoadout(accountId,state,version);
 const saved=await deriveOnlineCoopSavedLoadout(services,accountId,state,version,1000);
 assert.equal(reads,1);
 assert.equal(saved.combatPower,combatPowerRating(state,compileGameplayTreeV2('WAYFINDER',25,nodes)).total,'Server saved allocation and character sheet CP must agree');
 assert.ok(saved.stats.accuracy>base.stats.accuracy,'saved root changes co-op base accuracy');
 assert.ok(saved.stats.critChance>base.stats.critChance,'saved specialization changes actual crit chance');
 assert.equal(saved.stats.combatV2?.resource,'focus');
 assert.deepEqual(saved.abilities.map(ability=>ability.id),['WF_SHOT:v2:0']);
 const freeze=(record:typeof saved)=>resolveAndFreezeLoadout({accountId,characterId,loadoutId:'current',expectedRevision:version,minLevel:1,syncLevel:25,repository:{getOwnedLoadout:()=>record}});
 const frozen=freeze(saved),reloaded=JSON.parse(JSON.stringify(frozen)) as typeof frozen;
 assert.equal(JSON.stringify(reloaded),JSON.stringify(frozen),'JSON receipt reload preserves full skill metadata');
 assert.equal(onlineCoopLoadoutHash(saved),onlineCoopLoadoutHash(JSON.parse(JSON.stringify(saved))),'JSONB publication hash survives reload');
 const actor=combatantFromVerifiedSnapshot(reloaded.normalized.snapshot,reloaded.normalized.abilities);
 assert.equal(actor.combatV2?.specializationId,skills.specializationId);
 assert.ok(actor.tags?.includes('combat-v2'));
 const result=simulateCombat({seed:'saved-coop-build',players:[actor],enemies:[rootboundHeartBoss()],maxDurationMs:12000});
 assert.ok(result.events.some(event=>event.abilityId==='WF_SHOT:v2:0'),'frozen authored skill reaches combat');
 assert.ok(result.events.some(event=>event.type==='resource_gain'||event.type==='resource_spend'),'frozen resource metadata reaches the canonical engine');
 nodes=[];buildRevision++;
 const later=await deriveOnlineCoopSavedLoadout(services,accountId,state,version,1000);
 assert.ok(later.stats.accuracy<saved.stats.accuracy,'later allocation affects only new freezes');
 assert.deepEqual(freeze(saved),frozen,'old receipt remains immutable after later build edit');
 const stale={...services,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>({...await services.rpc<T>(name,args),gameRevision:version+1} as T)};
 await assert.rejects(deriveOnlineCoopSavedLoadout(stale,accountId,state,version,1000),/choice_stats_read_scope/);
 for(const def of CLASSES){
  const hero=createCharacter(newGame(0),def.id,'CP parity');
  hero.account.longTermAccountScopeId=accountId;
  hero.character={...hero.character!,level:25,xp:characterTotalXpAtLevel(25),equipment:Object.fromEntries(noviceSetFor(def.id).slots.map(slot=>[slot,noviceItemId(def.id,slot)]))};
  const tree=statTreeV2(def.id),root=tree.nodes.find(node=>node.root);
  assert.ok(root,def.id+' has an authored root');
  const effects=compileGameplayTreeV2(def.id,25,[root.id]);
  const projection=deriveOnlineCoopLoadout(accountId,hero,version,effects);
  assert.equal(projection.combatPower,combatPowerRating(hero,effects).total,def.id+' confirmed tree CP parity');
  assert.equal(deriveOnlineCoopLoadout(accountId,hero,version).combatPower,combatPowerRating(hero).total,def.id+' base CP parity');
 }
 console.log('PASS all-class dungeon/character CP parity with confirmed trees and novice equipment');
 console.log('PASS saved co-op tree and skill freeze, combat execution, JSON replay and stale revision rejection');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
