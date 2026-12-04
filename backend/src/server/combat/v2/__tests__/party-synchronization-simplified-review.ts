import {strict as assert} from 'node:assert';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {planPartySynchronizationV2,partySynchronizationCapBpsV2,type SyncModeV2} from '../party-synchronization';
import {listSimplifiedPartySynchronizationsQA,planSimplifiedPartySynchronizationQA} from '../party-synchronization-simplified-review';
const ids=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const list=listSimplifiedPartySynchronizationsQA();
assert.equal(list.length,18);
assert.deepEqual(list.find(p=>p.id==='divine_pursuit')!.bonuses,[['speed_pct',300]]);
assert.deepEqual(list.find(p=>p.id==='phantom_curse')!.bonuses,[['dot_strength_pct',400],['speed_pct',300]]);
assert.deepEqual(list.find(p=>p.id==='steel_vanguard')!.bonuses,[['penetration_pct',400],['physical_damage_pct',300]]);
assert.deepEqual(list.find(p=>p.id==='shattering_force')!.bonuses,[['penetration_pct',500],['interrupt_recovery_pct',300]]);
const modes=['dungeon','party_contract','party_event','guild_pve'] as const;
let count=0,capped=0;
function visit(classes:ClassIdV2[],start:number){
 const roster=classes.map((classId,i)=>({classId,characterId:'QA_'+i}));
 for(const mode of modes){
  const legacy=planPartySynchronizationV2(mode,roster),next=planSimplifiedPartySynchronizationQA(mode,roster);
  assert.deepEqual(next.active.map(x=>x.id),legacy.active.map(x=>x.id));
  assert.deepEqual(next.recipientIds,legacy.recipientIds);
  assert.equal(next.scalePercent,legacy.scalePercent);
  assert.equal(next.releaseEnabled,false);assert.equal(next.canAuthorizeCombat,false);assert.equal(next.cpApproved,false);
  const old=legacy.totalsBps;
  assert.equal(next.totalsBps.speed_pct,old.haste_pct);
  for(const [stat,bps] of Object.entries(old)){
   if(['haste_pct','evasion_rating_pct','armor_penetration_pct','penetration_pct'].includes(stat))continue;
   assert.equal(next.totalsBps[stat as keyof typeof next.totalsBps],bps);
  }
  const pen=next.active.flatMap(x=>x.bonuses).filter(([stat])=>stat==='penetration_pct').reduce((n,[,bps])=>n+bps,0);
  assert.equal(next.totalsBps.penetration_pct??0,Math.min(partySynchronizationCapBpsV2('penetration_pct'),pen));
  if(pen>1000)capped++;
  assert.ok(!Object.keys(next.totalsBps).some(k=>['haste_pct','evasion_rating_pct','armor_penetration_pct'].includes(k)));
  assert.deepEqual(next,planSimplifiedPartySynchronizationQA(mode,roster));
  count++;
 }
 if(classes.length<4)for(let i=start;i<ids.length;i++)visit([...classes,ids[i]],i);
}
visit([],0); // multiset rosters; duplicate classes do not double a link
assert.equal(count,2860);
for(const mode of ['solo','individual_world_boss'] as const satisfies readonly SyncModeV2[]){
 const result=planSimplifiedPartySynchronizationQA(mode,[{classId:ids[0],characterId:'QA_SOLO'}]);
 assert.deepEqual(result.totalsBps,{});assert.deepEqual(result.recipientIds,[]);
 assert.throws(()=>planSimplifiedPartySynchronizationQA(mode,[{classId:ids[0],characterId:'QA_A'},{classId:ids[1],characterId:'QA_B'}]),/invalid_solo_roster/);
}
assert.throws(()=>planSimplifiedPartySynchronizationQA('dungeon',[{classId:ids[0],characterId:'QA_X'},{classId:ids[1],characterId:'QA_X'}]),/invalid_participant/);
console.log(JSON.stringify({cases:count,penetrationCapCases:capped,releaseEnabled:false,scope:'pure plan; no combat authority'}));
