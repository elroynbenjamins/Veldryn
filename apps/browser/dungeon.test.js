import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World,createPlayer} from './world.js'
function party(job){
 const w=new World(()=>{}),p=createPlayer('Linn',job,'owner')
 w.players.set(p.id,p)
 Object.assign(p,{z:4,x:789,y:363})
 const use=()=>{w.act(p,{kind:'use',id:w.objects.find(o=>o.to===5).id});w.tick()}
 use();assert.equal(p.z,4)
 Object.assign(p,{equip:1,bonus:5,armor:15,items:[0,1]});use()
 const room=w.instances.get(p.id)
 assert.equal(room.players.size,4)
 assert.equal(w.snapshot().players.length,0)
 return {p,w,room,r:room.run}
}
for(let job=0;job<4;job++)test('private party, both boss phases, single chest, class '+job,()=>{
 const {p,w,r,room}=party(job)
 for(let i=0;i<1200;i++){
  if(r.mode==='fight'&&!p.assist)w.act(p,{kind:'assist'})
  if(r.mode==='clear')w.act(p,{kind:'advance',stage:r.stage,mode:r.mode,bonus:job%2===0})
  if(r.mode==='lost'||r.mode==='chest')break
  w.tick()
 }
 assert.equal(r.mode,'chest',JSON.stringify(r))
 assert.equal(r.phase,2)
 const claim={kind:'advance',stage:r.stage,mode:r.mode}
 w.act(p,claim);w.act(p,claim)
 assert.equal(p.clears,1);assert.equal(p.marks,job%2===0?3:2)
 assert.ok(p.items.includes(3))
 w.act(p,{kind:'home'});assert.equal(p.z,0);assert.equal(w.instances.size,0)
})
test('death and abandoning the vault do not pay out',()=>{
 const {p,w,r}=party(1)
 for(let i=0;i<21;i++)w.tick()
 p.hp=0;p.defeat=w.time+10;w.tick()
 assert.equal(r.mode,'lost')
 w.act(p,{kind:'advance',mode:'chest',stage:5})
 w.act(p,{kind:'home'});assert.equal(p.marks,0);assert.equal(p.z,0)
})
