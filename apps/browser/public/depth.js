import {prop} from './atlas.js'
// Project silhouettes onto the ground. Cache one monochrome mask per sheet.
const shadows=new WeakMap()
export function shadow(c,img,sx,sy,sw,sh,x,y,size,h,clock,alpha=.27){
 if(!img?.naturalWidth)return
 if(!shadows.has(img)){
  const tex=document.createElement('canvas');tex.width=img.width;tex.height=img.height
  const g=tex.getContext('2d');g.drawImage(img,0,0)
  g.globalCompositeOperation='source-in';g.fillStyle='#111631';g.fillRect(0,0,tex.width,tex.height)
  shadows.set(img,tex)
 }
 c.save();c.translate(x,y)
 c.transform(1,0,-.47*Math.cos(clock/2200),.32,0,0)
 c.globalAlpha=alpha
 c.drawImage(shadows.get(img),sx,sy,sw,sh,-size/2,-h,size,h);c.restore()
}
const plants=[
 [[183,440,0,144],[583,419,3,44],[1214,426,3,54],[1145,649,3,45],[587,826,0,172],[931,922,0,184],[1287,754,0,128],[924,700,3,50]],
 [[191,436,1,145],[374,261,1,183],[1001,355,1,148],[1280,575,1,162],[589,826,1,204],[485,827,1,169],[884,938,0,171],[1051,883,1,197],[967,743,3,64],[512,572,3,55]],
 [[350,744,0,140],[762,920,0,192],[878,929,0,144],[1007,414,3,54],[1168,784,3,70],[380,408,3,43],[204,587,3,60]],
 [[369,690,7,122],[1227,358,7,116],[675,870,7,132],[1122,860,6,78]],
 [[270,687,3,84],[738,561,3,52],[1132,808,3,66],[578,903,3,86]],[],[]]
export function cover(z){return plants[z].map(([x,y,cell,size],i)=>({x,y,cell,size,decor:true,id:'plant'+i}))}
export function canopy(c,art,o,t,p){
 const {x,y,size,cell}=o
 const near=Math.abs(x-p.x)<size*.49&&p.y<=y&&p.y>y-size-40
 c.save()
 if(near)c.globalAlpha=.38
 const wind=cell<4?Math.sin(t/570+x)*size*.012:0
 prop(c,art.props,cell,x+wind,y+5,size)
 c.restore()
}
export function contact(c,x,y,width){
 c.save();c.translate(x,y);c.scale(1,.32)
 const grad=c.createRadialGradient(0,0,0,0,0,width)
 grad.addColorStop(0,'#090d21b8');grad.addColorStop(.52,'#17202d7a');grad.addColorStop(1,'#11142400')
 c.fillStyle=grad;c.fillRect(-width,-width,width*2,width*2);c.restore()
}
const tracks=[]
export function footsteps(c,p,t,z){
 if(p.walk&&(!p.stepAt||t-p.stepAt>130)){
  p.stepAt=t;tracks.push({t,x:p.x,y:p.y,z,flip:tracks.length%2})
 }
 while(tracks[0]?.t<t-630)tracks.shift()
 for(const q of tracks){
  if(q.z!==z)continue
  const u=(t-q.t)/630
  c.save();c.globalAlpha=.62*(1-u)
  for(let i=0;i<5;i++){
   c.fillStyle=z===3?'#ac9991':z===1||z===2?i%2?'#9cc242':'#ffdf82':'#f6ddad'
   c.fillRect(q.x+Math.sin(i*17)*u*24,q.y-u*(6+i*5),4+i%3,3)
  }
  c.restore()
 }
}
export function light(c,z,p,t,cx,cy,w,h){
 c.save()
 if(z!==3&&z<5){
  const shift=Math.sin(t/5500)*31
  c.globalCompositeOperation='screen'
  for(const [x,width] of [[455,42],[518,12],[1065,124],[1208,23]]){
   const g=c.createLinearGradient(0,0,0,790)
   g.addColorStop(0,'#ffd99151');g.addColorStop(1,'#ffe79800');c.fillStyle=g
   c.beginPath();c.moveTo(x,0);c.lineTo(x+width,0);c.lineTo(x-355+width*2+shift,790);c.lineTo(x-380+shift,790);c.fill()
  }
 }
 c.globalCompositeOperation='source-over'
 const dark=z===3||z>=5
 const g=c.createRadialGradient(p.x,p.y,95,p.x,p.y,Math.max(410,Math.hypot(w,h)*.54))
 g.addColorStop(0,'#00132400');g.addColorStop(.58,dark?'#020a2144':'#0d162411');g.addColorStop(1,dark?'#01041eb8':'#05112877')
 c.fillStyle=g;c.fillRect(cx,cy,w,h)
 if(z<3){
  for(let i=0;i<12;i++){
   const x=(281*i+Math.sin(t/1400+i)*45-cx*0.1+1650)%1610,y=(i*513+t/15-cy*.12)%1030
   c.fillStyle=i%2?'#ffd478ba':'#b8cf53b0'
   c.fillRect(x,y,7,4);c.fillRect(x+5,y-3,5,4)
  }
 }
 c.restore()
}
