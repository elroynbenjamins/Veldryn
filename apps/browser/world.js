import {enter,runAction,dungeonStep} from './dungeon.js'
import {stones,wading,crossing,woodland,openGround,solids,onLog,material,grass} from './public/terrain.js'
import {craft} from './craft.js'
import {plant,harvest} from './gather.js'
import {maxHP,combat,hurt,recover,support,wilderness} from './combat.js'
export {maxHP}
import {clear,zones,gates,arrival} from './public/atlas.js'
export const jobs=['Ironwarden','Wayfinder','Hexweaver']
const places=[
 ['Mira · Inn',430,429,3],['Orin · Sage',1060,429,4],['Bram · Forge',495,608,5],['Nell · Market',1080,620,6],['Captain Rowan',854,372,7],['Ironwood →',1400,511,-1],['← Asterfall',90,560,-1],['Starwell',777,256,-1]
]
const distFromHome=(o,p)=>Math.hypot(p.x-o.baseX,p.y-o.baseY)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// Breadth-first tile search keeps click-to-walk paths clear of buildings.
function path(w,p,x,y){
 const clear=w.passable(p.z)
 const start=Math.round(p.y/16)*100+Math.round(p.x/16)
 const q=[start],prev=new Map([[start,null]])
 let best=start,d=Infinity
 for(let i=0;i<q.length;i++){
  const n=q[i],a=n%100*16,b=Math.floor(n/100)*16,s=(a-x)**2+(b-y)**2
  if(s<d){best=n;d=s}
  if(d<130||d<1100&&!clear(p.z,x,y))break
  for(const k of [1,-1,100,-100,101,-101,99,-99]){
   const m=n+k,u=m%100*16,v=Math.floor(m/100)*16
   if(!prev.has(m)&&clear(p.z,u,v)&&clear(p.z,a,v)&&clear(p.z,u,b)){q.push(m);prev.set(m,n)}
  }
 }
 const route=[]
 for(let n=best;n!==start;n=prev.get(n))route.push({x:n%100*16,y:Math.floor(n/100)*16})
 return route
}
export function createPlayer(name,job,id){
 return {name,job,id,attuned:false,bonus:0,armor:0,equip:0,items:[0],marks:0,ingots:0,smithXP:0,clears:0,mastery:[0,0,0],bag:[0,0,0,0,0,0],tools:[true,true,true],dust:0,repeat:false,prey:0,threshold:42,focus:100,auto:[true,true,true],cds:[],x:748,y:535,z:0,lvl:1,xp:0,hp:[150,110,105,120][job],gold:10,herbs:0,pots:3,gear:0,kills:0,bosses:0,seen:1,quest:0,patrol:0,herbal:0,elderQuest:0}
}
export class World{
 instances=new Map()
 players=new Map()
 time=0
 raised=false
 charge=0
 objects=places.map(([name,x,y,sprite],id)=>({name,x,y,sprite,id,z:+(id>=6)}))
 constructor(send){
  this.send=send
  for(const [x,y] of [[292,643],[570,300],[834,785],[1300,400],[670,637]])this.objects.push({id:this.objects.length,name:'Starleaf',x,y,z:1,herb:true})
  for(const [x,y,type] of [[404,515,1],[588,698,2],[720,445,1],[1075,316,2],[1050,564,1],[1240,495,2],[440,810,1],[775,345,3]]){
   const max=[0,68,85,420][type]
   this.objects.push({id:this.objects.length,x,y,baseX:x,baseY:y,z:1,type,name:['','Ironwood wolf','Field wisp','Elder of Thorns'][type],max,hp:max,hidden:type===3,hits:new Set()})
  }
  wilderness(this);plant(this)
  for(const [z,to,x,y] of gates)this.objects.push({id:this.objects.length,z,x,y,to,sprite:-1,name:zones[to]+' ›'})
  for(const [z,x,y,name] of [[2,435,340,'The mill ledger'],[3,1230,752,'Lost cart'],[4,341,422,'Votive stone']])
   this.objects.push({id:this.objects.length,z,x,y,name,sprite:-1,secret:true})
  this.objects.push({...crossing,id:this.objects.length,z:2,node:0,name:'Ford oak · Fell to cross',stock:4,crossing:true})
  for(const stone of stones)this.objects.push({...stone,id:this.objects.length,sprite:-1,waystone:true,name:'Waystone'})
  for(const [z,trees] of woodland.entries())for(const [x,y,size] of trees){
   this.objects.push({id:this.objects.length,x,y,size,z,node:z===1?3:0,name:z===1?'Ironwood log':'Greenwood log',stock:4,grove:true})
  }
 }
 passable(z){
  const blocks=solids(z,this.objects)
  const log=this.objects.some(o=>o.crossing&&o.ready)
  return (_,x,y)=>clear(z,x,y)&&openGround(z,x,y,blocks,log,this.raised)
 }
 pace(p){return p.z===1&&wading(p.x,p.y,this.raised)?6:p.z===2&&material(p.x,p.y)===grass?9:11}
 valid(o,x,y){return this.passable(o.z)(o.z,x,y)}
 stop(p){p.gather=null;p.queued=null;p.route=[];p.swing=null;p.talking=null;p.target=null;p.dx=p.dy=0}
 act(p,a){
  if(this.instances.has(p.id)&&a.kind!=="chat")return runAction(this,p,a)
  if(p.defeat)return
  if(a.kind==='craft'||a.kind==='equip')return craft(this,p,a)
  if(a.kind==='route'&&[2,3].includes(a.to)){
   if(p.z!==0)this.travel(p,0)
   return this.act(p,{kind:'use',id:this.objects.find(o=>o.z===0&&o.to===a.to).id})
  }
  if(a.kind==='repeat'){p.repeat=!p.repeat;return}
  if(a.kind==='prey'&&[0,1,2,3].includes(a.value)){p.prey=a.value;this.stop(p);return}
  if(a.kind==='threshold'&&[0,25,42,60].includes(a.value)){p.threshold=a.value;return}
  if(a.kind==='auto'&&[0,1,2].includes(a.slot)){p.auto[a.slot]=!p.auto[a.slot];return}
  if(a.kind==='assist'){
   this.stop(p);p.assist=!p.assist&&!!p.z
   return this.note(p,p.assist?'Hunt assist on • move to stop':p.z?'Hunt assist off':'Hunting starts outside town')
  }
  if(['move','walk','dash','home','use','visit'].includes(a.kind))p.assist=false
  if(a.kind==='skill'){
   if(![0,1,2].includes(a.slot))a.slot=0
   if(support(this,p,a.slot,false))return
  }
  if(a.kind==='visit'&&Number.isInteger(a.id)&&a.id>=0&&a.id<5){
   this.travel(p,0)
   return this.act(p,{kind:'use',id:a.id})
  }
  if(a.kind==='reply'){
   const npc=this.objects[p.talking]
   if(!npc||npc.z!==p.z||distance(p,npc)>86)return
   const tell=msg=>this.note(p,msg)
   if(a.choice==='service'&&npc.id<4)this.interact(p,npc)
   if(npc.id===4){
    if(a.choice==='accept'&&!p.quest){p.quest=1;p.patrol=0;tell('Forest patrol accepted')}
    if(a.choice==='claim'&&p.quest===1&&p.patrol>=3){
     p.quest=2;p.gold+=40;p.pots+=3;tell('Forest patrol complete • +40 gold +3 potions')
    }
    if(a.choice==='elder'&&p.quest===2&&!p.elderQuest){p.elderQuest=1;tell('A restless root accepted')}
    if(a.choice==='bounty'&&p.elderQuest===2){p.elderQuest=3;p.gold+=80;p.gear++;tell('A restless root complete • +80 gold +1 gear')}
   }
   if(npc.id===1){
    if(a.choice==='botany'&&!p.herbal){p.herbal=1;tell('A remedy for Mira accepted')}
    if(a.choice==='deliver'&&p.herbal===1&&p.herbs>=2){
     p.listed=false;p.herbs-=2;p.herbal=2;p.gold+=25;p.pots+=5;tell('Remedy delivered • +25 gold +5 potions')
    }
   }
   return
  }
  if(a.kind==='list'){
   if(!p.herbs)return this.note(p,'Gather Starleaf in Ironwood first')
   p.listed=!p.listed;return this.note(p,p.listed?'Selling one Starleaf for 7 gold':'Listing withdrawn')
  }
  if(a.kind==='buy'){
   const seller=this.players.get(a.id)
   if(!seller?.listed||!seller.herbs||seller===p||p.gold<7)return this.note(p,'Unavailable or insufficient gold')
   seller.listed=false;seller.herbs--;seller.gold+=7;p.gold-=7;p.herbs++
   this.note(seller,'Starleaf sold • +7 gold');return this.note(p,'Purchased Starleaf')
  }
  if(a.kind==='dash'&&!(p.dash>this.time)){
   const target=this.objects[p.target]
   let dx=p.dx||0,dy=p.dy||0
   if(!dx&&!dy&&target?.type){dx=p.x-target.x;dy=p.y-target.y}
   if(!dx&&!dy){dx=p.faceX||0;dy=p.faceY||0}
   if(!dx&&!dy)dx=1
   this.stop(p);p.dash=this.time+30;p.evade=this.time+2
   for(let i=0;i<7;i++){
    const x=p.x+dx*21/Math.hypot(dx,dy),y=p.y+dy*21/Math.hypot(dx,dy)
    if(!this.valid(p,x,y))break
    p.x=x;p.y=y
   }
   return
  }
  if(a.kind==='chat'&&typeof a.text==='string'&&a.text.trim()&&!(p.chat>this.time)){
   p.chat=this.time+10;this.send({chat:p.name+': '+a.text.trim().slice(0,120)});return
  }
  if(a.kind==='move'&&Number.isFinite(a.x)&&Number.isFinite(a.y)){
   if(!a.x&&!a.y&&!p.dx&&!p.dy)return
   this.stop(p);p.slow=a.slow===true;p.dx=Math.sign(a.x);p.dy=Math.sign(a.y);p.until=this.time+6;return
  }
  if(a.kind==='walk'&&Number.isFinite(a.x)&&Number.isFinite(a.y)){
   this.stop(p);p.route=path(this,p,Math.max(0,Math.min(1536,a.x)),Math.max(0,Math.min(1024,a.y)));return
  }
  if(a.kind==='home'){this.travel(p,0);return}
  if(a.kind==='potion'){
   if(!p.pots||p.hp>=maxHP(p))return this.note(p,p.pots?'Already healthy':'Visit Nell for potions')
   p.pots--;p.hp=Math.min(maxHP(p),p.hp+75);return this.note(p,'Restored health')
  }
  if(a.kind==='skill'||a.kind==='attack'||a.kind==='use'){
   const near=this.objects.filter(o=>!o.hidden&&o.z===p.z&&(!a.kind.match(/skill|attack/)||o.type)).sort((a,b)=>distance(a,p)-distance(b,p))
   const o=a.id==null?near[0]:near.find(o=>o.id===a.id)
   if(!o)return this.note(p,'Cross the east bridge to hunt')
   if(p.target===o.id&&o.type){if(a.kind==='skill')p.queued=a.slot;return}
   this.stop(p);p.target=o.id;p.queued=a.kind==='skill'?a.slot:null;p.route=path(this,p,o.x,o.y)
  }
 }
 note(p,msg){this.send({msg},p.id)}
 travel(p,z){this.stop(p);p.assist=false;const [x,y]=arrival[z];Object.assign(p,{z,x,y,seen:(p.seen||1)|(1<<z)});this.note(p,zones[z])}
 interact(p,o){
  const tell=m=>this.note(p,m)
  if(o.waystone){
   if(p.z===1&&(!p.attuned||!this.raised)){
    p.attuned=true
    if(!this.raised)this.send({chat:p.name+' raised the stepping stones in southern Ironwood.'})
    this.raised=true
    this.send({effect:'attune',x:o.x,y:o.y,z:1})
    return tell('Waystone lit • Southern crossing open • Town shortcut unlocked')
   }
   if(!p.attuned)return tell('Find the matching stone beyond the Ironwood ford.')
   const dest=stones[1-p.z]
   this.travel(p,dest.z);p.x=dest.x-42;p.y=dest.y+44
   this.raised=true
   this.send({effect:'shield',x:p.x,y:p.y,z:p.z})
   return
  }
  if(o.to===5)return enter(this,p)
  if(o.to!=null)return this.travel(p,o.to)
  if(o.secret){
   const story=['','','The mill supplied the last expedition.','A tally of copper from a vanished crew.','The roots have sealed the abbey.'][p.z]
   if((p.seen||0)&(1<<(8+p.z)))return tell(story)
   p.seen|=1<<(8+p.z);p.gold+=12;return tell(story+' +12 gold')
  }
  if(o.herb){o.hidden=true;o.returnAt=this.time+180;p.herbs++;return tell('+1 Starleaf · Bring to Bram or Orin')}
  switch(o.id){
   case 0:p.hp=maxHP(p);return tell('Mira • Rest here anytime. Health restored.')
   case 1:if(!p.herbs)return tell('Orin • Bring one Starleaf for two potions.')
    p.listed=false;p.herbs--;p.pots+=2;return tell('Brewed two potions')
   case 2:{
    const price=15*(p.gear+1)
    if(p.herbs<2||p.gold<price)return tell('Bram • Upgrade for 2 Starleaf and '+price+' gold.')
    p.listed=false;p.herbs-=2;p.gold-=price;p.gear++;return tell('Gear +'+p.gear+' • Attack increased')
   }
   case 3:if(p.gold<5)return tell('Nell • A potion costs 5 gold.')
    p.gold-=5;p.pots++;return tell('Bought a potion for 5 gold')
   case 5:return this.travel(p,1)
   case 6:return this.travel(p,0)
   case 7:return tell(this.charge<5?'Fell five creatures together to awaken the Elder':'The Elder has awakened!')
  }
 }
 damage(p,o,amount,charged=false,critical=false,effect='basic'){
  if(this.instance&&p.id===this.run.owner)this.run.damage+=Math.min(o.hp,amount)
  o.hp=Math.max(0,o.hp-amount);o.hits.add(p.id);o.lastHit=this.time
  this.send({fx:o.id,from:p.id,amount,special:charged,critical,effectName:effect,z:o.z})
  if(o.hp)return
  this.send({effect:"fall",x:o.x,y:o.y,type:o.type,z:o.z})
  o.dot=null;const boss=o.id===20&&o.z===1
  o.swing=null;o.warning=null;o.hidden=true;o.returnAt=boss?Infinity:this.time+115
  if(this.instance){o.returnAt=Infinity;o.hits.clear();return}
  for(const id of o.hits){
   const a=this.players.get(id)
   if(!a||a.z!==o.z)continue
   const xp=boss?140:o.z>=3?52:35,gold=boss?60:o.z>=3?16:9
   a.kills++;a.dust++
   if(a.quest===1&&o.z===1)a.patrol=Math.min(3,(a.patrol||0)+1)
   if(boss){a.bosses++;if(a.elderQuest===1)a.elderQuest=2}
   a.gold+=gold;a.xp+=xp
   if(a.xp>=100*a.lvl){a.xp-=100*a.lvl;a.lvl++;this.send({effect:"level",x:a.x,y:a.y,z:a.z});a.hp=maxHP(a);this.note(a,'Level '+a.lvl+' • Health restored')}
   this.note(a,'+'+xp+' XP   +'+gold+' gold')
  }
  o.hits.clear()
  if(boss){this.charge=0;this.send({chat:'The Elder has fallen! The forest is quiet again.'})}
  else if(o.z===1&&this.charge<5&&++this.charge===5){
   const elder=this.objects[20];elder.x=elder.baseX;elder.y=elder.baseY;elder.hidden=false;elder.hp=elder.max
   this.send({chat:'The Starwell opens! The Elder awaits in northern Ironwood.'})
  }
 }
 tick(){this.step();this.step()}
 step(){
  this.time+=.5
  for(const p of this.players.values()){
   if(this.instances.has(p.id)){dungeonStep(this,p);continue}
   if(this.instance&&p.defeat)continue
   if(recover(this,p))continue
   const o=this.objects[p.target]
   if(o&&(o.hidden||o.z!==p.z)){this.stop(p);continue}
   if(o&&distance(p,o)<(o.type?[96,235,195,210][p.job]:o.node!=null?72:85)){
    if(o.type)combat(this,p,o)
    else if(o.node!=null)harvest(this,p,o)
    else {
     this.stop(p)
     if(o.id<5){p.talking=o.id;this.send({talk:o.id},p.id)}
     else this.interact(p,o)
    }
    continue
   }
   if(o?.type)p.swing=null
   if(o?.type&&!p.route?.length)p.route=path(this,p,o.x,o.y)
   const px=p.x,py=p.y
   if(p.route?.length){
    let budget=this.pace(p)
    while(p.route.length&&budget>0){
     const t=p.route.at(-1),d=distance(p,t)
     if(d<=budget){p.x=t.x;p.y=t.y;p.route.pop();budget-=d}
     else{p.x+=(t.x-p.x)*budget/d;p.y+=(t.y-p.y)*budget/d;break}
    }
   }else if(p.until>=this.time){
    const speed=(p.slow?5:this.pace(p))/Math.max(1,Math.hypot(p.dx,p.dy))
    if(this.valid(p,p.x+p.dx*speed,p.y))p.x+=p.dx*speed
    if(this.valid(p,p.x,p.y+p.dy*speed))p.y+=p.dy*speed
   }
   if(px!==p.x||py!==p.y){p.faceX=Math.sign(p.x-px);p.faceY=Math.sign(p.y-py)}
  }
  for(const o of this.objects){
   if(o.ready<=this.time){
    const occupied=a=>a.z===o.z&&((a.x-o.x)**2+2*(a.y-o.y)**2<40**2||o.crossing&&onLog(a.x,a.y))
    if(o.node%3!==2&&([...this.players.values()].some(occupied)||this.objects.some(a=>a.type&&!a.hidden&&occupied(a)))){o.ready=this.time+10;continue}
    o.stock=4;delete o.ready
    for(const p of this.players.values())if(p.z===o.z&&p.route?.length){
     const goal=p.route[0];p.route=path(this,p,goal.x,goal.y)
    }
   }
   if(o.hidden&&o.returnAt<=this.time){o.hidden=false;if(o.type){o.x=o.baseX;o.y=o.baseY;o.hp=o.max}}
   if(o.type&&!o.hidden&&!o.hits.size&&!o.swing&&!o.hunting&&!Array.from(this.players.values()).some(p=>p.target===o.id)){
    const x=o.baseX+Math.cos(this.time/10+o.id)*38,y=o.baseY+Math.sin(this.time/13+o.id)*26
    const d=Math.hypot(x-o.x,y-o.y)
    const stride=Math.min(1,4/Math.max(.01,d))
    const nx=o.x+(x-o.x)*stride,ny=o.y+(y-o.y)*stride
    if(this.valid(o,nx,ny)){o.x=nx;o.y=ny}
    else if(d>10){
     const t=path(this,o,o.baseX,o.baseY).at(-1)
     if(t){o.x+=(t.x-o.x)*.2;o.y+=(t.y-o.y)*.2}
    }
   }
   if(o.dot&&o.dot.next<=this.time){
    const dot=o.dot,owner=this.players.get(dot.id)
    if(--dot.count<=0)o.dot=null;dot.next+=20
    if(owner?.z===o.z)this.damage(owner,o,dot.amount,false,false,'tick')
   }
   if(o.warning&&o.warning.at<=this.time){
    for(const a of this.players.values())if(a.z===o.z&&!(a.evade>this.time)&&distance(a,o.warning)<105){
     hurt(this,a,o,35)
    }
    o.warning=null
   }
   if(o.type&&!o.hidden&&o.hp<o.max&&this.time-o.lastHit>100){
    o.hits.clear();o.hp=o.max
   }
   if(o.hidden||!o.type)continue
   if(o.stun>this.time){o.swing=null;continue}
   if(o.swing){
    if(o.swing.at>this.time)continue
    const a=this.players.get(o.swing.target)
    o.swing=null
    if(a?.z!==o.z||a.evade>this.time||distance(o,a)>[0,117,305,204][o.type])continue
    hurt(this,a,o,o.power||(o.type===3?19:8))
    continue
   }
   const p=[...this.players.values()].filter(p=>!p.defeat&&p.z===o.z&&(this.instance||distFromHome(o,p)<425)&&
    (o.hits.has(p.id)||o.taunt>this.time&&o.aggro===p.id||distance(o,p)<(o.rage||0)))
    .sort((a,b)=>o.taunt>this.time&&a.id===o.aggro?-1:o.taunt>this.time&&b.id===o.aggro?1:distance(o,a)-distance(o,b))[0]
   if(!p){o.detour=null;o.hunting=false;continue}
   o.hunting=true
   if(!o.warning&&distance(o,p)>[0,78,250,146][o.type]){
    const speed=o.type===3?3:o.fast?11:7
    let goal=p
    if(o.detour?.length){
     if(distance(o,o.detour.at(-1))<=speed)o.detour.pop()
     goal=o.detour.at(-1)||p
    }
    const ratio=Math.min(1,speed/Math.max(.1,distance(o,goal)))
    const x=o.x+(goal.x-o.x)*ratio,y=o.y+(goal.y-o.y)*ratio
    if(this.valid(o,x,y)){o.x=x;o.y=y}
    else if(!(o.repath>this.time)){o.detour=path(this,o,p.x,p.y);o.repath=this.time+6}
    continue
   }
   if(o.next>this.time)continue
   if(o.type===3&&!(o.burst>this.time)){
    o.warning={x:p.x,y:p.y,at:this.time+19};o.burst=this.time+55;o.next=this.time+23;continue
   }
   o.next=this.time+(o.fast?9:13)
   o.swing={start:this.time,at:this.time+(o.type===3?6:4),target:p.id}
  }
 }
 snapshot(zone){
  return {raised:this.raised,run:this.run,time:this.time,charge:this.charge,players:[...this.players.values()].filter(p=>this.instance||p.z!==5).map(({route,dx,dy,until,chat,...p})=>({...p,max:maxHP(p)})),objects:this.objects.filter(o=>!o.hidden&&(zone==null||o.z===zone)).map(({hits,returnAt,detour,repath,...o})=>o)}
 }
}
