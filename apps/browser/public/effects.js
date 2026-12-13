import {prop} from './atlas.js'
const events=[]
let shake=0
export function trigger(m){
 events.push({...m,start:performance.now()})
 if(m.effect==='crit')shake=performance.now()+96
}
export function camera(c,t){
 if(t<shake)c.translate(Math.round(3*Math.sin(t)),Math.round(2*Math.cos(t)))
}
export function effects(c,art,t,z){
 for(let i=events.length-1;i>=0;i--){
  const m=events[i],u=(t-m.start)/920
  if(u>=1||m.z!==z){events.splice(i,1);continue}
  const dead=m.effect==='fall',glow=m.effect==='heal'||m.effect==='hot',level=m.effect==='level'||m.effect==='attune'
  const color=glow?'#86ffab':m.effect==='shield'?'#65eaff':m.effect==='curse'?'#dd9aff':'#ffe180'
  c.save();c.translate(m.x,m.y);c.globalAlpha=Math.min(1,2*(1-u))
  if(dead){
   const f=[0,7,10,15][m.type],size=m.type===3?126:74
   c.save();c.globalAlpha=Math.max(0,1-u*2.7);c.rotate(-u*1.6)
   c.drawImage(art.motion3,f%4*128,Math.floor(f/4)*128,128,128,-size/2,-size,size,size)
   c.restore()
   c.fillStyle='#ffdc70'
   for(let j=0;j<4;j++)c.fillRect((j-2)*9,-Math.sin(Math.PI*u)*(28+j*9),8,7)
  }
  c.fillStyle=color
  for(let j=0;j<13;j++){
   const a=j*6.28/13+u,r=(level?72:38)*Math.sin(u*2.8)
   c.fillRect(Math.cos(a)*r,-18+Math.sin(a)*r*.6-u*(level?94:51),4,4)
  }
  if(m.effect==='chest')prop(c,art.props,12,0,-12,90)
  if(level||glow||m.amount){
   c.font='bold 20px Georgia';c.shadowColor='#080a15';c.shadowBlur=4
   c.fillText(m.effect==='attune'?'ATTUNED':level?'LEVEL UP':m.amount?'+'+m.amount:'✦',0,-70-u*45)
  }
  c.restore()
 }
}
