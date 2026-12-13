import {spawn,hurt,maxHP} from './combat.js'
import {createPlayer,World} from './world.js'
const stages=['The moss gate','Split roots','Lantern hollow','The scarred knight','Thorn gallery','Heart of Ironwood']
export function enter(w,p){
 if(!p.equip)return w.note(p,'Equip a wayseal from Bram to unlock this door.')
 w.travel(p,5)
 const room=new World((m,id)=>{if(!id||id===p.id)w.send(m,p.id)})
 room.instance=true;room.time=w.time
 room.players.set(p.id,p)
 for(let job=0;job<4;job++)if(job!==p.job){
  const ally=createPlayer(['Torren','Linn','Vey','Sol'][job]+' · AI',job,'ai'+job)
  Object.assign(ally,{z:5,ai:true,pots:1,bonus:3,armor:15})
  room.players.set(ally.id,ally)
 }
 room.run={stage:-1,damage:0,healed:0,start:w.time,bonus:false,owner:p.id}
 w.instances.set(p.id,room)
 begin(room)
}
function begin(room){
 const r=room.run
 const i=++r.stage
 Object.assign(r,{name:stages[i],mode:'intro',until:room.time+(i===5?29:16),hazard:null,phase:1,beat:0})
 room.objects=[]
 const add=(x,y,type,name,hp,power,extra)=>spawn(room,5,x,y,type,name,hp,power,{rage:1500,...extra})
 if(i===0||i===1||i===4){
  add(645,432,1,'Root hound',140,9,{fast:true})
  add(880,431,i?2:1,i?'Soul lamp':'Root hound',160,10)
  if(i)add(762,350,2,'Hollow flame',135,10)
  if(i===4)add(783,510,1,'Barkhide',220,13,{armored:true})
 }else if(i===2){
  if(r.bonus){
   add(655,422,2,'Gilded wisp',235,12)
   add(864,433,1,'Hoard keeper',255,12,{armored:true})
  }else{r.name='Spring of renewal';r.rest=true}
 }else if(i===3)add(760,421,3,'Knight of Thorns',657,15,{armored:true})
 else add(764,449,3,'The Rootbound Heart',1910,21,{boss:true})
 for(const a of room.players.values()){
  room.stop(a)
  Object.assign(a,{x:[763,577,951,766][a.job],y:[603,716,719,775][a.job],assist:!!a.ai||!!a.assist,
   hp:Math.min(maxHP(a),a.hp+Math.round(maxHP(a)*(r.rest?1:.28))),focus:100,defeat:null,cds:[],next:0,hot:null,shield:0})
 }
 r.rest=false
 room.send({effect:i===5?'boss':'enter',z:5})
}
export function runAction(w,p,a){
 const room=w.instances.get(p.id),r=room.run
 if(a.kind==='home'){
  w.instances.delete(p.id);p.hp=Math.max(1,p.hp);p.defeat=null
  w.travel(p,0);return
 }
 if(a.kind==='advance'&&a.stage===r.stage&&a.mode===r.mode){
  if(r.mode==='clear'){
   if(r.stage===1)r.bonus=!!a.bonus
   begin(room)
  }else if(r.mode==='chest'){
   r.mode='won';r.marks=r.bonus?3:2
   p.marks+=r.marks;p.clears++;p.gold+=90;p.xp+=225
   while(p.xp>=100*p.lvl){p.xp-=100*p.lvl;p.lvl++}
   if(!p.items.includes(3))p.items.push(3)
   else p.dust+=4
   p.hp=maxHP(p)
   room.send({effect:'chest',x:764,y:502,z:5})
  }
  return
 }
 if(r.mode==='fight'&&['attack','use','skill','dash','move','walk','potion','assist','threshold','auto'].includes(a.kind))room.act(p,a)
}
export function dungeonStep(w,p){
 const room=w.instances.get(p.id),r=room.run
 room.time=w.time
 if(r.mode==='intro'&&w.time>=r.until){
  r.mode='fight';r.next=w.time+25
 }
 if(r.mode!=='fight')return
 room.time-=.5;room.step()
 const boss=room.objects[0]
 if(boss?.boss&&!boss.hidden&&boss.hp<boss.max/2&&r.phase===1){
  r.phase=2;r.next=w.time+6
  room.send({effect:'boss',z:5})
  for(const x of [541,1010])spawn(room,5,x,470,2,'Heart shard',94,9,{rage:1300})
 }
 if(p.defeat){r.mode='lost';r.hazard=null;return}
 if(room.objects.every(o=>o.hidden)){
  r.elapsed=Math.round((w.time-r.start)/10)
  r.mode=r.stage===5?'chest':'clear';r.hazard=null
  for(const a of room.players.values())room.stop(a)
  return
 }
 if(r.stage<3)return
 if(!r.hazard&&w.time>=r.next){
  const band=r.beat++%2===0
  r.hazard={x:p.x,y:p.y,band,at:w.time+18}
  r.next=w.time+(r.phase===2?31:48)
 }
 const h=r.hazard
 if(h&&w.time>=h.at){
  for(const a of room.players.values())if(h.band?Math.abs(a.x-h.x)<72:Math.hypot(a.x-h.x,a.y-h.y)<132)
   hurt(room,a,boss,r.phase===2?32:21)
  r.hazard=null
  if(p.defeat)r.mode='lost'
 }
}
