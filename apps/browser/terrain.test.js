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
