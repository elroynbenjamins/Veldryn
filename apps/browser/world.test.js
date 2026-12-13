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
 const reply=choice=>players.forEach(p=>w.act(p,{kind:'reply',choice}))
 all(4);tick(24)
 for(const p of players){assert.equal(p.quest,0);assert.equal(p.talking,4)}
 reply('accept');all(5);tick(75)
 for(const p of players){assert.equal(p.quest,1);assert.equal(p.z,1)}
 for(const o of w.objects.filter(o=>o.type===1||o.type===2).slice(0,5)){
  all(o.id);tick(90)
 }
 assert.equal(w.charge,5)
 const elder=w.objects[20]
 assert.equal(elder.hidden,false)
 all(elder.id);tick(160)
 assert.equal(w.charge,0)
 for(const p of players){
  assert.equal(p.bosses,1);assert.ok(p.lvl>1)
  w.act(p,{kind:'home'})
 }
 all(4);tick(30);reply('claim')
 for(const p of players)assert.equal(p.quest,2)
 const gold=players[0].gold
 all(4);tick(30);reply('claim');assert.equal(players[0].gold,gold)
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
 w.act(b,{kind:'use',id:2});tick(60);assert.equal(b.gold,15);w.act(b,{kind:'reply',choice:'service'})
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

test('talk requires proximity and herbal delivery cannot pay twice',()=>{
 const {w,tick,players:[p]}=fixture()
 const reply=choice=>w.act(p,{kind:'reply',choice})
 reply('botany');assert.equal(p.herbal,0)
 w.act(p,{kind:'use',id:1});tick(42);reply('botany')
 assert.equal(p.herbal,1);reply('deliver');assert.equal(p.herbal,1)
 p.herbs=2;reply('deliver');reply('deliver')
 assert.equal(p.gold,35);assert.equal(p.herbs,0);assert.equal(p.pots,8)
 w.act(p,{kind:'walk',x:725,y:512});tick(45);p.herbs=1;reply('service')
 assert.equal(p.herbs,1)
})
test('windups precede damage, movement cancels a swing, dash evades a bite',()=>{
 const {w,tick,players:[p]}=fixture()
 const mob=w.objects.find(o=>o.type===1)
 Object.assign(p,{z:1,x:mob.x-70,y:mob.y})
 w.act(p,{kind:'attack',id:mob.id});tick()
 assert.ok(p.swing);assert.equal(mob.hp,mob.max)
 w.act(p,{kind:'move',x:-1,y:0});tick()
 assert.equal(p.swing,null);assert.equal(mob.hp,mob.max)
 w.act(p,{kind:'attack',id:mob.id})
 for(let t=0;t<14&&!mob.swing;t++)w.step()
 assert.ok(mob.hp<mob.max);assert.ok(mob.swing)
 w.act(p,{kind:'dash'});tick(4);assert.equal(p.hp,150)
})

test('elder contract can be turned in only once and merchant never auto-buys',()=>{
 const {w,tick,players:[p]}=fixture()
 const reply=choice=>w.act(p,{kind:'reply',choice})
 w.act(p,{kind:'use',id:3});tick(50)
 assert.equal(p.gold,10);reply('service');assert.equal(p.gold,5)
 p.quest=2;w.act(p,{kind:'use',id:4});tick(50);reply('elder')
 assert.equal(p.elderQuest,1)
 const elder=w.objects[20];elder.hidden=false;elder.hp=1
 Object.assign(p,{z:1,x:elder.x-80,y:elder.y})
 w.act(p,{kind:'attack',id:elder.id});tick(8)
 assert.equal(p.elderQuest,2)
 w.act(p,{kind:'visit',id:4});tick(40);reply('bounty');reply('bounty')
 assert.equal(p.elderQuest,3);assert.equal(p.gear,1);assert.equal(p.gold,145)
})

test('four classes can use all three slots and the Dawnkeeper heals nearby allies',()=>{
 for(let job=0;job<4;job++)for(let slot=0;slot<3;slot++){
  const {w,tick,players:[ally]}=fixture(),p=createPlayer('hero',job,'hero')
  w.players.set(p.id,p)
  const wolf=w.objects[13];Object.assign(p,{z:1,x:360,y:496});Object.assign(ally,{z:1,x:361,y:498,hp:30})
  w.act(p,{kind:'skill',slot,id:wolf.id});tick(5)
  assert.ok(p.cds[slot]>0,job+' / '+slot)
  if(job===3&&slot===1)assert.ok(ally.hp>30)
  if(job===0&&slot===1)assert.ok(p.shield>0)
  if(job===2&&slot===1)assert.ok(wolf.dot)
 }
})
test('assist yields to steering and respects disabled auto skills',()=>{
 const {w,players:[p],tick}=fixture()
 w.travel(p,1);p.auto=[false,false,false];w.act(p,{kind:'assist'});tick(12)
 assert.ok(p.target);assert.equal(p.focus,100)
 w.act(p,{kind:'move',x:1,y:0});assert.equal(p.assist,false);assert.equal(p.target,null)
})

test('gathering timing, cancellation, depletion, regrowth and level gates',()=>{
 const {w,tick,players:[p]}=fixture()
 w.travel(p,2)
 const node=w.objects.find(o=>o.node===0)
 p.x=node.x-51;p.y=node.y
 const start=()=>w.act(p,{kind:'use',id:node.id})
 start();tick(10);assert.ok(p.gather)
 w.act(p,{kind:'move',x:0,y:0.1});tick();assert.equal(p.bag[0],0);assert.equal(p.gather,null)
 w.act(p,{kind:'repeat'});start();tick(92)
 assert.ok(p.bag[0]>=4);assert.equal(p.mastery[0],32);assert.ok(node.ready);assert.equal(p.gather,null)
 tick(150);assert.equal(node.stock,4)
 for(const i of [1,2,5]){
  const n=w.objects.find(o=>o.node===i)
  w.act(p,{kind:'use',id:n.id});tick(142)
  assert.equal(p.bag[i]>0,i!==5)
 }
})

test('guide to ore and forest, forge atomically, equip once',()=>{
 const {w,tick,players:[p]}=fixture()
 w.act(p,{kind:'route',to:2});tick(60);assert.equal(p.z,2)
 p.bag=[2,4,1,0,0,0];p.dust=1
 const make=recipe=>w.act(p,{kind:'craft',recipe})
 make(0);assert.equal(p.ingots,0)
 w.act(p,{kind:'visit',id:2});tick(40);make(0);make(0)
 assert.equal(p.ingots,2);make(1);make(1)
 assert.equal(p.items.length,2);assert.equal(p.ingots,0)
 w.act(p,{kind:'equip',tier:4});assert.equal(p.bonus,0)
 w.act(p,{kind:'equip',tier:1});assert.equal(p.bonus,5)
 w.act(p,{kind:'route',to:3});tick(60);assert.equal(p.z,3)
})
