export const jobs=['Ironwarden','Wayfinder','Hexweaver']
const places=[
 ['Mira · Inn',430,429,3],['Orin · Sage',1060,429,4],['Bram · Forge',495,608,5],['Nell · Market',1080,620,6],['Captain Rowan',854,372,7],['Ironwood →',1400,511,-1],['← Asterfall',90,560,-1],['Starwell',777,256,-1]
]
const walls=[
 [[202,123,559,397],[957,87,1260,400],[198,610,580,844],[916,630,1308,825],[1340,0,1536,484],[1340,536,1536,1024],[0,0,180,450],[0,567,180,1024],[1240,544,1400,626]],
 [[225,246,495,403],[1048,630,1260,777],[0,0,145,477],[0,630,160,1024],[1270,810,1536,1024]]
]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function clear(z,x,y){
 return x>=60&&x<=1450&&y>=(z?235:195)&&y<=890&&!walls[z].some(([l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b)
}
// Breadth-first tile search keeps click-to-walk paths clear of buildings.
function path(p,x,y){
 const start=Math.round(p.y/16)*100+Math.round(p.x/16)
 const q=[start],prev=new Map([[start,null]])
 let best=start,d=Infinity
 for(let i=0;i<q.length;i++){
  const n=q[i],a=n%100*16,b=Math.floor(n/100)*16,s=(a-x)**2+(b-y)**2
  if(s<d){best=n;d=s}
  if(d<130)break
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
 return {name,job,id,x:748,y:535,z:0,lvl:1,xp:0,hp:job===0?150:110,gold:10,herbs:0,pots:3,gear:0,kills:0,bosses:0,quest:0}
}
export const maxHP=p=>(p.job===0?150:110)+(p.lvl-1)*12
export class World{
 players=new Map()
 time=0
 charge=0
 objects=places.map(([name,x,y,sprite],id)=>({name,x,y,sprite,id,z:+(id>=6)}))
 constructor(send){
  this.send=send
  for(const [x,y] of [[292,643],[570,300],[834,785],[1300,400],[670,637]])this.objects.push({id:this.objects.length,name:'Starleaf',x,y,z:1,herb:true})
  for(const [x,y,type] of [[404,515,1],[588,698,2],[720,445,1],[980,341,2],[1050,564,1],[1240,495,2],[440,810,1],[775,345,3]]){
   const max=[0,68,85,420][type]
   this.objects.push({id:this.objects.length,x,y,baseX:x,baseY:y,z:1,type,name:['','Ironwood wolf','Field wisp','Elder of Thorns'][type],max,hp:max,hidden:type===3,hits:new Set()})
  }
 }
 stop(p){p.route=[];p.target=null;p.dx=p.dy=0}
 act(p,a){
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
   const dx=p.dx||(!p.dy?1:0),dy=p.dy||0
   this.stop(p);p.dash=this.time+30
   for(let i=0;i<7;i++){
    const x=p.x+dx*21/Math.hypot(dx,dy),y=p.y+dy*21/Math.hypot(dx,dy)
    if(!clear(p.z,x,y))break
    p.x=x;p.y=y
   }
   return
  }
  if(a.kind==='chat'&&typeof a.text==='string'&&a.text.trim()&&!(p.chat>this.time)){
   p.chat=this.time+10;this.send({chat:p.name+': '+a.text.trim().slice(0,120)});return
  }
  if(a.kind==='move'&&Number.isFinite(a.x)&&Number.isFinite(a.y)){
   this.stop(p);p.dx=Math.sign(a.x);p.dy=Math.sign(a.y);p.until=this.time+6;return
  }
  if(a.kind==='walk'&&Number.isFinite(a.x)&&Number.isFinite(a.y)){
   this.stop(p);p.route=path(p,a.x,a.y);return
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
   this.stop(p);p.target=o.id;p.special=a.kind==='skill';p.route=path(p,o.x,o.y)
  }
 }
 note(p,msg){this.send({msg},p.id)}
 travel(p,z){this.stop(p);Object.assign(p,{z,x:z?190:766,y:z?555:515});this.note(p,z?'Ironwood Forest · Hunt to charge the Starwell':'Asterfall · Safe haven')}
 interact(p,o){
  const tell=m=>this.note(p,m)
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
   case 4:if(!p.quest){p.quest=1;return tell('Rowan • Defeat three creatures beyond the east bridge.')}
    if(p.quest===1&&p.kills>=3){p.quest=2;p.gold+=40;p.pots+=3;return tell('Forest patrol complete • +40 gold +3 potions')}
    return tell(p.quest===1?'Hunt three forest creatures • '+p.kills+'/3':'Rowan • Protect the Starwell. The Elder will return.')
   case 5:return this.travel(p,1)
   case 6:return this.travel(p,0)
   case 7:return tell(this.charge<5?'Fell five creatures together to awaken the Elder':'The Elder has awakened!')
  }
 }
 fight(p,o){
  if(p.next>this.time)return
  const special=p.special&&!(p.cool>this.time)
  if(special)p.cool=this.time+50
  p.special=false;p.next=this.time+8
  const amount=(15+p.lvl*3+p.gear*6)*(special?[2,2,3][p.job]:1)
  if(special&&p.job===0)p.hp=Math.min(maxHP(p),p.hp+35)
  if(special&&p.job===1)o.stun=this.time+24
  o.hp=Math.max(0,o.hp-amount);o.hits.add(p.id);o.lastHit=this.time
  this.send({fx:o.id,from:p.id,amount,special,z:1})
  if(o.hp)return
  const boss=o.type===3
  o.warning=null;o.hidden=true;o.returnAt=boss?Infinity:this.time+115
  for(const id of o.hits){
   const a=this.players.get(id)
   if(!a||!a.z)continue
   const xp=boss?140:35,gold=boss?60:9
   a.kills++;if(boss)a.bosses++
   a.gold+=gold;a.xp+=xp
   if(a.xp>=100*a.lvl){a.xp-=100*a.lvl;a.lvl++;a.hp=maxHP(a);this.note(a,'Level '+a.lvl+' • Health restored')}
   this.note(a,'+'+xp+' XP   +'+gold+' gold')
  }
  o.hits.clear()
  if(boss){this.charge=0;this.send({chat:'The Elder has fallen! The forest is quiet again.'})}
  else if(this.charge<5&&++this.charge===5){
   const elder=this.objects.at(-1);elder.hidden=false;elder.hp=elder.max
   this.send({chat:'The Starwell opens! The Elder awaits in northern Ironwood.'})
  }
 }
 tick(){
  this.time++
  for(const p of this.players.values()){
   const o=this.objects[p.target]
   if(o&&(o.hidden||o.z!==p.z)){this.stop(p);continue}
   if(o&&distance(p,o)<(o.type?[96,235,195][p.job]:85)){
    if(o.type)this.fight(p,o)
    else {this.stop(p);this.interact(p,o)}
    continue
   }
   if(o?.type&&!p.route?.length)p.route=path(p,o.x,o.y)
   if(p.route?.length){
    const t=p.route.at(-1),d=distance(p,t)
    if(d<=21){p.x=t.x;p.y=t.y;p.route.pop()}
    else {p.x+=(t.x-p.x)*21/d;p.y+=(t.y-p.y)*21/d}
   }else if(p.until>=this.time){
    const speed=22/Math.max(1,Math.hypot(p.dx,p.dy))
    if(clear(p.z,p.x+p.dx*speed,p.y))p.x+=p.dx*speed
    if(clear(p.z,p.x,p.y+p.dy*speed))p.y+=p.dy*speed
   }
  }
  for(const o of this.objects){
   if(o.hidden&&o.returnAt<=this.time){o.hidden=false;if(o.type)o.hp=o.max}
   if(o.type&&o.type!==3&&!o.hidden&&!o.hits.size&&!Array.from(this.players.values()).some(p=>p.target===o.id)){
    const x=o.baseX+Math.cos(this.time/31+o.id)*32,y=o.baseY+Math.sin(this.time/24+o.id)*22
    if(clear(1,x,y)){o.x=x;o.y=y}
   }
   if(o.warning&&o.warning.at<=this.time){
    for(const a of this.players.values())if(a.z&&distance(a,o.warning)<105){
     this.send({fx:a.id,from:o.id,amount:35,z:1})
     a.hp-=35
     if(a.hp<=0){a.hp=maxHP(a);this.travel(a,0)}
    }
    o.warning=null
   }
   if(o.type&&!o.hidden&&o.hp<o.max&&this.time-o.lastHit>100){
    o.hits.clear();o.hp=o.max
   }
   if(o.hidden||!o.type||o.next>this.time||o.stun>this.time)continue
   const p=[...this.players.values()].filter(p=>p.z&&o.hits.has(p.id)&&distance(o,p)<300).sort((a,b)=>distance(o,a)-distance(o,b))[0]
   if(!p)continue
   if(o.type===3&&!(o.burst>this.time)){
    o.warning={x:p.x,y:p.y,at:this.time+19};o.burst=this.time+55;o.next=this.time+23;continue
   }
   o.next=this.time+13
   const amount=o.type===3?19:8
   p.hp-=amount;this.send({fx:p.id,from:o.id,amount,z:1})
   if(p.hp<=0){p.hp=maxHP(p);this.travel(p,0);this.note(p,'Mira brought you back to town.')}
  }
 }
 snapshot(){
  return {time:this.time,charge:this.charge,players:[...this.players.values()].map(({route,dx,dy,until,chat,...p})=>({...p,max:maxHP(p)})),objects:this.objects.filter(o=>!o.hidden).map(({hits,returnAt,...o})=>o)}
 }
}
