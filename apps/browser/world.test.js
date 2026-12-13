import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World,createPlayer} from './world.js'
function fixture(){
 const w=new World(()=>{})
 const players=[0,1,2].map(i=>createPlayer('hero'+i,i,'id'+i))
 for(const p of players)w.players.set(p.id,p)
 const tick=(n=1)=>{while(n--)w.tick()}
 return {w,tick,players}
}
test('paths across town, quest, teamwork, elder, turn in',()=>{
 const {w,tick,players}=fixture()
 const all=id=>players.forEach(p=>w.act(p,{kind:'use',id}))
 all(4);tick(24);all(5);tick(75)
 for(const p of players){assert.equal(p.quest,1);assert.equal(p.z,1)}
 for(const o of w.objects.filter(o=>o.type===1||o.type===2).slice(0,5)){
  all(o.id);tick(90)
 }
 assert.equal(w.charge,5)
 const elder=w.objects.at(-1)
 assert.equal(elder.hidden,false)
 all(elder.id);tick(160)
 assert.equal(w.charge,0)
 for(const p of players){
  assert.equal(p.bosses,1);assert.ok(p.lvl>1)
  w.act(p,{kind:'home'})
 }
 all(4);tick(30)
 for(const p of players)assert.equal(p.quest,2)
 const gold=players[0].gold
 all(4);tick(30);assert.equal(players[0].gold,gold)
})
test('harvest and trade are exclusive, upgrade consumes materials',()=>{
 const {w,tick,players:[a,b,c]}=fixture()
 for(const p of [a,b]){w.travel(p,1);w.act(p,{kind:'use',id:8})}
 tick(30);assert.equal(a.herbs+b.herbs,1)
 w.act(a,{kind:'list'})
 for(const p of [b,c])w.act(p,{kind:'buy',id:a.id})
 assert.equal(b.herbs,1);assert.equal(c.herbs,0)
 assert.equal(a.gold+b.gold+c.gold,30)
 w.travel(b,0);b.herbs++;b.gold=15
 w.act(b,{kind:'use',id:2});tick(60)
 assert.equal(b.gear,1);assert.equal(b.gold+b.herbs,0)
})
test('cooldowns, movement boundaries and safe defeat',()=>{
 const {w,tick,players:[p]}=fixture()
 w.act(p,{kind:'move',x:0,y:-1});tick(1)
 w.act(p,{kind:'dash'});const y=p.y;w.act(p,{kind:'dash'});assert.equal(p.y,y)
 w.act(p,{kind:'walk',x:420,y:300});tick(100);assert.ok(p.y>=397)
 w.travel(p,1);p.hp=1;w.act(p,{kind:'attack'});tick(35)
 assert.equal(p.z,0);assert.equal(p.hp,150)
})
