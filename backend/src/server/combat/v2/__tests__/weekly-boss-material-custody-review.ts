import {strict as assert} from 'node:assert';
import {weeklyBossMaterialRoute,weeklyBossSavedMaterialWritersQA,WEEKLY_BOSS_MATERIAL_CUSTODY_RELEASED} from '../weekly-boss-material-custody-review';
import type {CombatV2RewardWriters,CombatV2RewardSqlTransaction} from '../solo-reward-transactional-store';
import type {SoloRewardGrantV2} from '../solo-reward-settlement';
const scope={accountId:'A',characterId:'C',encounterId:'E'};
const tx:CombatV2RewardSqlTransaction={async query<Row>(){return {rows:[] as Row[]};}};
const grant=(resourceId:string,kind:SoloRewardGrantV2['kind']='material',amount=1):SoloRewardGrantV2=>({resourceId,kind,amount,grantSourceId:'combat-v2:solo:E:0'});
const saved:string[]=[],delegated:string[]=[];
const ordinary:CombatV2RewardWriters={
 async applyGrant(_tx,_scope,g){delegated.push(g.resourceId);return {...g};},
 async appendInbox(_tx,s,r){return {sourceKey:r.sourceKey,accountId:s.accountId,characterId:s.characterId};}
};
const sink:Parameters<typeof weeklyBossSavedMaterialWritersQA>[3]=async (_tx,s,g)=>{
 assert.deepEqual(s,scope);saved.push(g.resourceId);return {...g};
};
async function main(){
 assert.equal(WEEKLY_BOSS_MATERIAL_CUSTODY_RELEASED,false);
 assert.throws(()=>weeklyBossSavedMaterialWritersQA('FALLEN_KNIGHT',ordinary),/disabled/);
 const cases=[
 ['FALLEN_KNIGHT',['WOLF_PELT','IRONWOOD_FANG']],
 ['BOSS_002',['EQ2_GLASSBOUND_PLATE','EQ2_MIRAGE_ESSENCE','ASTRAL_SCRIPT']],
 ['BOSS_003',['EQ2_FROSTCLOTH','EQ2_RIMEWOLF_HIDE','EQ2_FROSTBOUND_INSIGNIA','EQ2_RIME_FANG']],
 ] as const;
 for(const [boss,ids] of cases){
  const writers=weeklyBossSavedMaterialWritersQA(boss,ordinary,true,sink);
  for(const id of ids){
   assert.equal(weeklyBossMaterialRoute(boss,id),'saved_eq2_only');
   assert.deepEqual(await writers.applyGrant(tx,scope,grant(id)),grant(id));
  }
  await assert.rejects(()=>writers.applyGrant(tx,scope,grant('GEM_DUST')),/wrong_boss/);
  await assert.rejects(()=>writers.applyGrant(tx,scope,grant(ids[0],'material',2)),/invalid_amount/);
 }
 const knight=weeklyBossSavedMaterialWritersQA('FALLEN_KNIGHT',ordinary,true,sink);
 assert.equal(weeklyBossMaterialRoute('FALLEN_KNIGHT','RUNEBOUND_CORE'),'blocked_unregistered');
 await assert.rejects(()=>knight.applyGrant(tx,scope,grant('RUNEBOUND_CORE')),/blocked_unregistered/);
 await assert.rejects(()=>knight.applyGrant(tx,scope,grant('EQ2_GLASSBOUND_PLATE')),/wrong_boss/);
 await assert.rejects(()=>knight.applyGrant(tx,scope,grant('essence','companion_essence')),/unsupported_grant/);
 await knight.applyGrant(tx,scope,grant('gold','gold',100));
 await knight.applyGrant(tx,scope,grant('class_combat','skill_xp',200));
 assert.equal(saved.length,9);assert.equal(saved.filter(x=>x==='WOLF_PELT').length,1);
 assert.deepEqual(delegated,['gold','class_combat']);
 console.log('PASS: nine boss material routes, one blocked rare material, no legacy fallback, cross-boss and quantity guards');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
