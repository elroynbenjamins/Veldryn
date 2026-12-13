import {noise,brook,channel,bank,water,shallows,wading} from './terrain.js'

const cache=new Map(),ripples=[],fronds=[]
function block(c,color,x,y,w,h){
 c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)
}
function diamond(c,x,y,w,h,top,right){
 for(let j=-h;j<=h;j+=2){
  const r=Math.ceil(w*(1-Math.abs(j/h)))
  block(c,top,x-r,y+j,r,2);block(c,right,x,y+j,r,2)
 }
}
function plaza(c){
 // Laid in concentric courses, with spoke joints offset on alternate courses.
 for(let y=-61;y<=61;y++)for(let x=-93;x<=93;x++){
  const radius=Math.hypot(x,y*1.52),a=Math.atan2(y*1.52,x)
  const n=noise(x,y)
  if(radius>88+n*1.6)continue
  const course=Math.floor(radius/8)
  const u=(a/6.2832+.5)*(course*6+5)+course*.37
  const tone=noise(course,Math.floor(u))
  let color=tone>.65?'#b8a18a':tone>.32?'#c9b297':'#ad9986'
  if(radius%8<1.3||u%1<.08)color='#826e61'
  else if(radius%8>6.8)color='#dfc7a6'
  if(radius>81||radius<47&&radius>38)color=radius%2<.35?'#464d59':'#515d68'
  if(Math.abs(radius-84)<1.2||Math.abs(radius-40)<1||Math.abs(radius-46)<1)color='#d9ad63'
  if(radius<38)color=n>.8?'#43606a':'#395660'
  if(n<.055&&radius>48)color='#9a856f'
  block(c,color,380+x,254+y,1,1)
 }
 c.save();c.translate(380,254);c.scale(1,.66)
 for(let i=0;i<8;i++){
  c.rotate(Math.PI/4)
  const l=i%2?54:31
  for(let k=0;k<l;k++){
   const w=Math.ceil((l-k)/l*10)
   block(c,'#fce4a0',-w,-k,w,1);block(c,'#c38b44',0,-k,w,1)
  }
  diamond(c,0,-66,4,6,'#474e53','#293c4b')
  diamond(c,0,-66,2,4,'#a8fff1','#41a5a8')
 }
 diamond(c,0,0,11,12,'#275e69','#253d4a')
 diamond(c,0,0,7,8,'#94f5db','#2faaa3')
 c.restore()
}
function river(c,raised){
 for(let y=216;y<1024;y+=4)for(let x=612;x<1030;x+=4){
  const m=brook(x,y),n=noise(x,y)
  if(!m)continue
  let color
  if(m===bank){
   color=n<.2?'#62754b':n>.8?'#869451':'#48623e'
   if(brook(x-4,y)===shallows||brook(x+4,y)===shallows)color='#364536'
   if(n<.16){
    block(c,'#2c4240',x/2-3,y/2-2,7,4);block(c,'#819282',x/2-2,y/2-3,5,3)
   }
   if(!raised&&n>.8&&Math.abs(y-490)>36)fronds.push([x,y])
  }else if(m===shallows){
   color=n>.86?'#84cdb5':'#519e94'
   if(Math.abs(y-490)<56){
    color=n>.86?'#6db6ac':'#509a99'
    if(noise(Math.floor((x+y*.3)/14),Math.floor(y/9))>.63)color=n>.8?'#add3ac':'#8cb8a4'
   }
   if(brook(x+4,y)===bank||brook(x-4,y)===bank)color='#b4efce'
  }else if(m===water){
   color=Math.sin(y/29+x/32)+Math.cos(x/23)>.1?'#216578':'#1c566d'
   if(brook(x+8,y)===shallows||brook(x-8,y)===shallows)color='#2a7f86'
  }
  block(c,color,x/2,y/2,2,2)
  if(!raised&&m!==bank&&n<.034)ripples.push([x,y])
 }
 // Mossy shelf at the head of the brook.
 for(let i=0;i<18;i++){
  const x=436+Math.cos(i*.41)*33,y=119+Math.sin(i*.41)*10,r=6+Math.floor(noise(i,7)*9)
  block(c,'#182f39',x-r,y-r,2*r,r+7)
  block(c,'#3b5055',x-r+2,y-r+2,r*2-4,r+3)
  block(c,'#566862',x-r+3,y-r+2,r,Math.round(r*.7))
  block(c,'#578137',x-r+1,y-r,r*2-3,4)
  block(c,'#9fbd54',x-r+3,y-r,r,2)
 }
 for(let i=-3;i<=3;i++){
  const x=channel(704)/2+i*11,y=352+Math.sin(i*1.7)*2
  if(!raised){block(c,'#88f9dd77',x-4,y,8,2);continue}
  block(c,'#113c4f',x-6,y-8,12,22)
  block(c,'#576576',x-5,y-9,11,19)
  block(c,'#99a1a1',x-5,y-10,10,17)
  block(c,'#dcd8bb',x-5,y-10,10,1)
  diamond(c,x,y-2,3,4,'#d7ffec','#45ead3')
 }
}
export function landscape(c,base,z,raised,t,actors){
 const key=z===0?'plaza':raised?'span':'ford'
 if(!cache.has(key)){
  const tile=document.createElement('canvas')
  tile.width=768;tile.height=512
  const g=tile.getContext('2d')
  g.drawImage(base,0,0,768,512)
  if(z===0)plaza(g)
  else{
   if(raised&&!ripples.length)river(g,false)
   river(g,raised)
  }
  cache.set(key,tile)
 }
 const map=cache.get(key)
 c.drawImage(map,0,0,1536,1024)
 if(z===0)return map
 for(let j=0;j<14;j++){
  const x=851+j*4,drop=(t/18+j*17)%47
  block(c,j%3?'#3294a8':'#63c8c0',x,226,4,52)
  block(c,'#b3f3de',x,225+drop,3,7+Math.sin(j)*4)
  block(c,'#b4efe2',x,273+Math.sin(j*39+t/210)*3,6,6)
 }
 for(let i=0;i<14;i++){
  const u=(t/810+i/14)%1
  block(c,'#cbfbe6bb',875+Math.sin(i*17)*32,277+u*19,7,3)
 }
 for(const [x,y] of ripples){
  if(raised&&Math.abs(y-704)<30)continue
  const u=(t/1600+noise(x,y))%1
  block(c,'#c0f6ea86',x-4+Math.sin(u*6)*4,y+u*12,Math.ceil(Math.sin(u*3.14)*11),2)
 }
 for(const [x,y] of fronds){
  const lean=Math.sin(t/490+x/44)*3
  for(let i=0;i<5;i++)block(c,i<3?'#326841':'#89b751',x+lean*i/3,y-i*3,7-i,3)
 }
 for(const p of actors)if(wading(p.x,p.y,raised)){
  c.save()
  for(let i=0;i<2;i++){
   const u=(t/850+i/2)%1
   c.beginPath();c.ellipse(p.x,p.y,13+25*u,5+11*u,0,0,Math.PI*2)
   c.globalAlpha=1-u;c.strokeStyle='#c2fff5';c.lineWidth=2;c.stroke()
  }
  c.restore()
 }
 return map
}
export function waystone(c,o,t,active){
 const x=o.x,y=o.y,cyan=active?'#51ffdf':'#8bc9e4',u=t/610
 c.save();c.translate(x,y)
 for(const [w,h,base] of [[74,12,0],[62,12,-10],[43,31,-20],[52,7,-46]]){
  block(c,'#25323f',-w/2,base-h,w,h+3)
  block(c,'#647786',-w/2+3,base-h,w-8,h-1)
  block(c,'#424e60',5,base-h,w/2-10,h-1)
  block(c,'#b4b1a2',-w/2+3,base-h,w-8,3)
 }
 block(c,'#dca456',-23,-48,46,3)
 diamond(c,0,-32,7,10,'#ffc978','#a77743')
 diamond(c,0,-32,4,6,'#264255',cyan)
 const pulse=Math.sin(u)*4
 const glow=c.createRadialGradient(0,-78,2,0,-78,60+pulse)
 glow.addColorStop(0,active?'#53ffe999':'#73caff55');glow.addColorStop(1,'#23bfff00')
 c.fillStyle=glow;c.fillRect(-68,-146,136,136)
 diamond(c,0,-83+pulse,18,30,'#203748','#1e3344')
 diamond(c,0,-83+pulse,15,26,cyan,active?'#118695':'#477ba2')
 diamond(c,-4,-89+pulse,6,14,'#eaffff',cyan)
 for(let i=0;i<10;i++){
  const v=(t/2400+i*.1)%1
  block(c,cyan,Math.cos(u+i*5)*32,-44-v*65,3,3)
 }
 c.restore()
}
