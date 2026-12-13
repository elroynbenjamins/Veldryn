import assert from 'node:assert/strict';
import {availableRooms,createVault,enterRoom,gifts,takeGift,vaultClasses,vaultMap} from '../src/core/vault-practice';
import type {ClassId} from '../src/core/types';

let wins=0,losses=0;
const visited=new Set<string>();
for(const hero of Object.keys(vaultClasses) as ClassId[]){
 for(let i=0;i<8;i++){
  const seed=317+i;
  const nodes=vaultMap(seed);
  assert.deepEqual(nodes,vaultMap(seed));
  let run=createVault(hero,seed);
  assert.equal(new Set(run.party.map(p=>p.id)).size,4);
  assert.deepEqual(run.party.map(p=>p.role).sort(),['damage','damage','support','tank']);
  assert.equal(enterRoom(run,'5-0'),run);
  for(let j=0;j<6&&run.phase==='route';j++){
   const choices=availableRooms(run);
   assert.ok(choices.length);
   const room=choices[i%choices.length];
   visited.add(room.kind);
   const prior=JSON.stringify(run);
   const next=enterRoom(run,room.id);
   assert.equal(JSON.stringify(run),prior);
   assert.deepEqual(next,enterRoom(run,room.id));
   assert.equal(next.path.length,j+1);
   assert.equal(enterRoom(next,room.id),next);
   if(next.last)assert.ok(next.last.events.length&&next.last.time>0);
   if(room.kind==='camp')for(const [id,p] of Object.entries(run.actors))assert.ok(next.actors[id].hp>=p.hp);
   if(next.phase==='draft'){
    assert.equal(takeGift(next,'ART_001'),next);
    assert.deepEqual(availableRooms(next),[]);
    run=takeGift(next,gifts[i%3].id);
    assert.equal(run.gifts.length,next.gifts.length+1);
   }else run=next;
  }
  assert.ok(run.phase==='won'||run.phase==='lost');
  assert.deepEqual(availableRooms(run),[]);
  if(run.phase==='won'){assert.equal(run.path.length,6);wins++}else losses++;
 }
}
assert.equal(visited.size,6);
assert.ok(wins&&losses);
console.log('PASS vault practice', {wins,losses,rooms:[...visited]});
