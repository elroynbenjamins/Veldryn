import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World,createPlayer} from './world.js'
import {material,wet} from './public/terrain.js'
test('two players can change a route, walk on the log and defer regrowth by standing on it',()=>{
 const w=new World(()=>{})
 const a=createPlayer('Wood',0,'a'),b=createPlayer('Fish',2,'b')
 for(const p of [a,b]){w.players.set(p.id,p);w.travel(p,2)}
 const tree=w.objects.find(o=>o.crossing)
 const tick=n=>{while(n--)w.tick()}
 assert.ok(wet(material(1030,636)))
 assert.equal(w.valid(a,960,636),false)
 assert.equal(w.valid(b,1030,636),false)
 Object.assign(b,{x:945,y:670})
 w.act(b,{kind:'walk',x:1160,y:636})
 assert.ok(b.route.some(t=>t.y<=410))
 w.stop(b)
 w.act(a,{kind:'repeat'});w.act(a,{kind:'use',id:tree.id})
 tick(148)
 assert.equal(tree.stock,0)
 assert.equal(w.valid(b,1030,636),true)
 w.act(b,{kind:'walk',x:1030,y:636})
 assert.ok(b.route.every(t=>t.y>600))
 tick(610);assert.ok(tree.ready)
 w.act(b,{kind:'walk',x:1190,y:635});tick(40)
 assert.equal(tree.stock,4)
 assert.ok(b.x>1170)
 assert.equal(w.valid(b,1030,636),false)
})
test('keyboard and dodge stop at water, an ordinary depleted trunk opens and regrows',()=>{
 const w=new World(()=>{}),p=createPlayer('Linn',1,'a')
 w.players.set(p.id,p);Object.assign(p,{z:2,x:965,y:595})
 w.act(p,{kind:'move',x:1,y:0});w.act(p,{kind:'dash'})
 assert.ok(p.x<1000)
 const o=w.objects.find(o=>o.node===0)
 assert.equal(w.valid(p,o.x,o.y),false)
 o.stock=0;o.ready=10
 assert.ok(w.valid(p,o.x,o.y))
 for(let i=0;i<11;i++)w.tick()
 assert.equal(w.valid(p,o.x,o.y),false)
})

test('woodland footprints, slower steps and zone snapshot boundaries',()=>{
 const w=new World(()=>{}),p=createPlayer('Scout',0,'p')
 w.players.set(p.id,p)
 w.act(p,{kind:'move',x:1,y:0,slow:true});w.tick()
 assert.equal(p.x,758)
 w.act(p,{kind:'move',x:1,y:0});w.tick();assert.equal(p.x,780)
 for(const z of [0,1,2]){
  const area=w.snapshot(z).objects
  assert.ok(area.every(o=>o.z===z))
  const tree=area.find(o=>o.grove)
  assert.ok(tree)
  w.travel(p,z)
  assert.ok(!w.valid(p,tree.x,tree.y))
  w.act(p,{kind:'use',id:tree.id})
  p.mastery[0]=100
  for(let i=0;i<100;i++)w.tick()
  assert.equal(p.bag[tree.node]>0,true)
 }
})
test('melee creatures walk around a standing trunk',()=>{
 const w=new World(()=>{}),p=createPlayer('Scout',0,'p')
 w.players.set(p.id,p)
 Object.assign(p,{z:2,x:542,y:581})
 const pup=w.objects.find(o=>o.name==='Briar pup')
 Object.assign(pup,{x:386,y:581,rage:260})
 for(let i=0;i<32;i++){
  w.tick()
  assert.ok(w.valid(pup,pup.x,pup.y))
 }
 assert.ok(p.hp<150)
})
