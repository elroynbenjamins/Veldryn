import {attack,kits,crit,basicDelay,manaCost} from './public/kits.js'

export const maxHP=p=>([150,110,105,120][p.job])+(p.lvl-1)*12+(p.armor||0)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function ready(p,i,t){return p.focus>=manaCost[i]&&!(p.cds[i]>t)}
function pay(p,i,t){p.focus-=manaCost[i];p.cds[i]=t+kits[p.job][i][1]}
export function support(w,p,i,auto){
 const [, , ,coef,effect]=kits[p.job][i]
 if(!['heal','shield','hot'].includes(effect))return false
 if(!ready(p,i,w.time))return true
 const friends=[...w.players.values()].filter(a=>!a.defeat&&a.z===p.z&&dist(a,p)<360)
 const target=effect==='shield'?p:friends.sort((a,b)=>a.hp/maxHP(a)-b.hp/maxHP(b))[0]
 if(auto&&target.hp/maxHP(target)>.78)return true
 pay(p,i,w.time)
 const amount=Math.round(attack(p)*coef*(effect==='shield'?1:1.75))
 if(effect==='shield'){target.shield=amount;target.ward=w.time+60}
 else if(effect==='hot'){target.hot={amount,next:w.time+20,count:3}}
 else {
  if(w.instance&&p.id===w.run.owner)w.run.healed+=Math.min(amount,maxHP(target)-target.hp)
  target.hp=Math.min(maxHP(target),target.hp+amount)
 }
 p.casting=w.time+4
 for(const o of w.objects)if(o.type&&o.z===p.z&&o.hits.has(target.id))o.hits.add(p.id)
 w.send({effect,x:target.x,y:target.y,z:p.z,amount})
 return true
}
export function recover(w,p){
 if(w.time%10===0)p.focus=Math.min(100,p.focus+6)
 if(p.ward<=w.time)p.shield=0
 if(p.hot&&w.time>=p.hot.next){
  const {amount}=p.hot;p.hp=Math.min(maxHP(p),p.hp+amount)
  w.send({effect:'heal',x:p.x,y:p.y,z:p.z,amount})
  p.hot.next+=20;if(--p.hot.count===0)p.hot=null
 }
 if(p.defeat){
  if(w.time<p.defeat)return true
  p.defeat=null;p.hp=maxHP(p);w.travel(p,0);w.note(p,'Mira brought you back to town.')
  return true
 }
 if(!p.assist)return
 if(p.hp/maxHP(p)<p.threshold/100&&p.pots)w.act(p,{kind:'potion'})
 if(p.target==null&&w.time%5===0){
  const mob=w.objects.filter(o=>o.type&&o.z===p.z&&!o.hidden&&(w.instance||!p.prey||o.type===p.prey)&&dist(p,o)<660)
   .sort((a,b)=>Number(b.hits.has(p.id))-Number(a.hits.has(p.id))||dist(p,a)-dist(p,b))[0]
  if(mob)w.act(p,{kind:'attack',id:mob.id})
 }
}
export function combat(w,p,o){
 if(p.next>w.time)return
 if(!p.swing){
  let i=p.queued??-1
  if(p.assist&&i===-1){
   for(const j of [1,2,0])if(p.auto[j]&&ready(p,j,w.time)){
    if(!support(w,p,j,true)){i=j;break}
   }
  }
  if(!ready(p,i,w.time))i=-1
  p.swing={start:w.time,at:w.time+(p.job===0?2:3),target:o.id,slot:i,special:i!==-1}
  p.queued=null;return
 }
 if(p.swing.at>w.time)return
 const i=p.swing.slot
 p.next=p.swing.start+basicDelay[p.job];p.swing=null
 let factor=[1,.98,1.25,.84][p.job],effect='basic'
 if(i!==-1){
  const skill=kits[p.job][i];pay(p,i,w.time);effect=skill[4];factor=skill[3]*1.4
  if(effect==='taunt')for(const e of w.objects)if(e.type&&!e.hidden&&e.z===p.z&&dist(e,p)<270){e.aggro=p.id;e.taunt=w.time+65}
  if(effect==='stun'||effect==='interrupt'){
   o.swing=null;o.stun=w.time+(o.type===3?5:effect==='stun'?24:16)
  }
  if(effect==='dot'||effect==='double')o.dot={id:p.id,amount:Math.ceil(attack(p)*(effect==='dot'?.5:1)),count:effect==='dot'?3:1,next:w.time+(effect==='dot'?20:2)}
  if(effect==='smite')p.bless=w.time+45
 }
 const critical=Math.random()<crit[p.job]
 const amount=Math.round(attack(p)*factor*(critical?1.5:1)*(o.armored&&effect!=='pierce'?.67:1)*(p.bless>w.time?1.3:1))
 w.damage(p,o,amount,i!==-1,critical,effect)
}
export function hurt(w,p,o,n){
 if(p.defeat||p.evade>w.time)return
 const absorb=Math.min(n,p.shield||0);p.shield=(p.shield||0)-absorb
 const amount=n-absorb
 p.hp=Math.max(0,p.hp-amount)
 w.send({fx:p.id,from:o.id,amount,z:o.z})
 if(!p.hp){w.stop(p);p.assist=false;p.hot=null;p.defeat=w.time+10}
}
export function spawn(w,z,x,y,type,name,max,power,extra={}){
 const o={id:w.objects.length,x,y,z,baseX:x,baseY:y,type,name,max,hp:max,power,hits:new Set(),...extra}
 w.objects.push(o);return o
}
export function wilderness(w){
 spawn(w,2,862,480,2,'Dew wisp',42,4)
 spawn(w,2,566,733,1,'Briar pup',45,5)
 spawn(w,3,677,522,1,'Ironback',105,11,{armored:true,rage:147})
 spawn(w,3,994,470,2,'Quartz wisp',87,13,{rage:190})
 spawn(w,3,792,736,1,'Pit runner',83,10,{fast:true,rage:190})
 spawn(w,4,834,547,3,'Abbey sentinel',275,16,{armored:true,rage:220})
 spawn(w,4,1100,649,2,'Veil lantern',148,18,{rage:200})
 spawn(w,4,496,396,1,'Briar stalker',143,15,{fast:true,rage:175})
}
