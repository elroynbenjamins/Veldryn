import {shadow} from './depth.js'
// Distances are world pixels. A simulation tick is 100 ms, split into two snapshots.
export function interpolate(o,prev,dt,now){
 const a=prev||{x:o.x,y:o.y,dir:0,sign:1,stride:0}
 const dx=o.x-a.x,dy=o.y-a.y,d=Math.hypot(dx,dy)
 const speed=o.type?(o.type===3?66:152):232
 const step=Math.min(d,d>190?d:dt*(d>60?850:speed))
 if(step>.001){
  a.x+=dx*step/d;a.y+=dy*step/d
  if(d>.15){
   a.stride+=step;a.until=now+68
   if(Math.abs(dx)>.01)a.sign=Math.sign(dx)
   a.dir=Math.abs(dx)>Math.abs(dy)*.8?1:dy<0?2:0
  }
 }
 a.walk=now<a.until
 if(!a.walk)a.stride=0
 return a
}
function projectile(c,a,b,u,bow,color){
 const angle=Math.atan2(b.y-a.y,b.x-a.x)
 const x=a.x+(b.x-a.x)*u,y=a.y+(b.y-a.y)*u
 c.save();c.translate(x,y-38);c.rotate(angle)
 c.fillStyle=color;c.shadowColor=color;c.shadowBlur=9
 c.fillRect(-28,-2,28,4)
 if(bow){
  c.fillStyle='#ffedbb';c.fillRect(-38,-1,38,2)
  for(let i=0;i<5;i++)c.fillRect(-i*2,-i,2,2*i+1)
 }else{
  c.fillRect(-8,-7,14,14);c.fillStyle='#fff';c.fillRect(-4,-4,8,8)
 }
 c.restore()
}
export function actor(c,art,o,a,positions,t,time,fx){
 const hero=o.job!=null,wolf=o.type===1,wisp=o.type===2,elder=o.type===3
 const image=hero&&o.job===3?art.dawn:art['motion'+(hero?o.job:3)]
 if(!image?.naturalWidth)return
 const hit=fx.find(f=>f.fx===o.id&&t-f.start<160)
 const follow=fx.find(f=>f.from===o.id&&t-f.start<225)
 const attack=o.swing||o.warning
 const target=attack?(o.warning||positions.get(attack.target)):follow?.b
 const phase=attack?Math.min(1,Math.max(0,1-(attack.at-time)/(attack.at-(attack.start??attack.at-19)))):1
 const recovery=follow?(t-follow.start)/225:0
 const active=!!target
 const ranged=wisp||o.job>0
 let flip=a.sign,frame=0,lift=0
 const step=Math.floor(a.stride/(hero?22:9))%4
 if(active){
  if(Math.abs(target.x-a.x)>1)a.sign=flip=Math.sign(target.x-a.x)
  a.dir=1
 }
 if(hero){
  frame=a.dir*4+(a.walk?(step===3?1:step):3)
  if(a.dir!==1)flip=step===2?-1:1
  if(active)frame=12+(follow?(recovery<.48?2:3):phase<.26?0:phase<(ranged?.54:.83)?1:phase<.75?2:ranged?3:2)
  else if(o.gather){flip=(positions.get(o.gather.id)?.x??a.x)<a.x?-1:1;frame=(Math.floor(time/3)%2)?5:7}
  else if(o.casting>time)frame=13
  else if(o.evade>time)frame=4
  else if(!a.walk&&o.target!=null&&a.dir===1)frame=12
  else if(a.walk)lift=step%2===0?2:0
 }else if(wolf){
  frame=active?(follow?(recovery<.4?6:7):phase<.36?4:phase<.77?5:6):a.walk?[1,2,3,2][step]:0
 }else if(wisp){
  frame=active?(phase<.6?10:11):8+Math.floor(t/135)%2
  lift=7+Math.sin(t/220)*5
 }else{
  frame=active?(phase<.92?14:15):a.walk?12+step%2:12
  if(!active&&step>=2)flip*=-1
 }
 if(active&&ranged&&!follow&&phase>=.56){
  projectile(c,a,target,(phase-.56)/.44,o.job===1,wisp?'#b8ff6d':o.job===1?'#81ffe3':o.job===3?'#fff59d':'#d396ff')
 }
 const lunge=active&&!ranged?(follow?1-recovery:Math.max(-.18,(phase-.66)*3)):0
 const angle=target?Math.atan2(target.y-a.y,target.x-a.x):0
 const thrust=lunge*(elder?32:wolf?30:20)
 const x=a.x+Math.cos(angle)*thrust+(hit?Math.sign(a.x-hit.a.x)*5:0)
 const y=a.y+(!active&&!a.walk?Math.sin(t/460+x)*1.3:0)+Math.sin(angle)*thrust-lift-(wolf?Math.max(0,lunge)*9:0)
 const row=frame>>2,col=frame%4
 const top=hero?(o.job===0?[0,122,242,369]:[0,129,255,385]):[0,115,253,366]
 const bottom=hero?(o.job===0?[116,235,359,493]:[125,248,378,506]):[101,241,358,501]
 const scale=hero?(o.job===0?.633:.602):wolf?.82:wisp?.61:o.boss?1.52:1.04
 const h=(bottom[row]-top[row])*scale
 shadow(c,image,col*128,top[row],128,bottom[row]-top[row],a.x,a.y,128*scale,h,time)
 c.save();c.translate(Math.round(x),Math.round(y));c.scale(flip,1)
 if(o.defeat){c.rotate(-1.3*Math.min(1,(10-o.defeat+time)/6));c.globalAlpha=Math.max(.2,(o.defeat-time)/10)}
 if(o.shield>0){c.beginPath();c.arc(0,-34,44,0,7);c.strokeStyle='#92efff';c.lineWidth=3;c.stroke()}
 if(o.armored)c.filter='hue-rotate(134deg)'
 if(o.boss)c.filter=o.hp<o.max/2?'hue-rotate(260deg) saturate(2)':'hue-rotate(129deg)'
 if(o.fast)c.filter='hue-rotate(304deg)'
 if(hit&&t-hit.start<90)c.filter='brightness(1.9)'
 if(o.evade>time){
  c.globalAlpha=.35
  c.drawImage(image,col*128,top[row],128,bottom[row]-top[row],-64*scale-17,-h,128*scale,h)
  c.globalAlpha=1
 }
 c.drawImage(image,col*128,top[row],128,bottom[row]-top[row],-64*scale,-h,128*scale,h)
 c.restore()
 if(o.boss){
  c.save();c.translate(x,y-80);c.rotate(t/1000)
  c.fillStyle=o.hp<o.max/2?'#ff533c':'#69ffe7'
  c.shadowBlur=18;c.shadowColor=c.fillStyle
  const r=9+Math.sin(t/125)*3
  c.fillRect(-r,-r,r*2,r*2);c.fillStyle='#fffdcd';c.fillRect(-4,-4,8,8)
  c.restore()
 }
 if(o.stun>time){
  c.fillStyle='#ffe481'
  for(let i=0;i<3;i++)c.fillRect(x+Math.cos(t/140+i*2.1)*18,y-72+Math.sin(t/140+i*2.1)*4,5,5)
 }
 if(active&&!ranged&&follow&&recovery<.7){
  c.save();c.translate(x,y-39);c.rotate(angle)
  c.strokeStyle=hero?'#fff5ba':'#ffa481';c.globalAlpha=1-recovery
  c.lineWidth=5;c.beginPath();c.arc(0,0,elder?88:52,-1.2,1.3);c.stroke();c.restore()
 }
}
export function sparks(c,f,u,color){
 if(u>.39)return
 c.save();c.translate(f.b.x,f.b.y-32)
 c.globalAlpha=1-u*2.5
 for(let i=0;i<9;i++){
  c.rotate(2*Math.PI/9);c.fillStyle=i%2?color:'#fff'
  c.fillRect(6+u*(i%2?88:130),-2,f.special?19:10,4)
 }
 c.restore()
}
