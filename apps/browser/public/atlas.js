import {brook} from './terrain.js'
export const zones=['Asterfall','Ironwood Forest','Greenfields','Old Mines','Sunfall Abbey','Rootbound Vault']
export const maps=['town','forest','greenfields','mines','ruins','vault','heart']
export const bounds=[[60,195,1450,890],[60,235,1450,890],[95,165,1298,857],[164,250,1340,803],[156,276,1380,845],[206,300,1330,832]]
export const obstacles=[
 [[202,123,559,397],[957,87,1260,400],[198,610,580,844],[916,630,1308,825],[1340,0,1536,484],[1340,536,1536,1024],[0,0,180,450],[0,567,180,1024],[1240,544,1400,626]],
 [[225,246,495,403],[1048,630,1260,777],[0,0,145,477],[0,630,160,1024],[1270,810,1536,1024]],
 [[0,0,480,306],[0,0,218,373],[0,698,182,900],[1120,790,1536,1024],[1210,0,1536,206]],
 [[0,0,308,323],[0,323,236,472],[1275,0,1536,304],[0,726,205,1024]],
 [[0,0,304,358],[1190,0,1536,336],[0,755,286,1024],[1250,710,1536,1024]],[]]
export const gates=[
 [0,2,130,505],[0,3,723,292],[1,4,1370,500],[2,0,148,488],[2,1,782,190],[3,0,202,522],[3,4,808,267],[4,1,222,500],[4,0,768,821],[4,5,789,355],[1,2,655,863]]
export const doors=['West trail','North gate','Abbey road','Village road','Woodland pass','Cart track','Old stair','Forest path','Pilgrim gate','Seal of roots','Meadow trail']
export const arrival=[[758,530],[224,555],[320,505],[363,535],[567,653],[764,748]]
export function clear(z,x,y){
 const [l,t,r,b]=bounds[z]
 return x>=l&&x<=r&&y>=t&&y<=b&&!obstacles[z].some(([l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b)
}
export const prop=(c,s,n,x,y,size)=>{
 if(!s.naturalWidth)return
 c.drawImage(s,n%4*128,Math.floor(n/4)*128,128,128,Math.round(x-size/2),Math.round(y-size),size,size)
}
let flight=0
const lights=[[[569,285],[313,790],[426,369]],[[786,150],[266,376]],[[215,162]],[[195,388],[1048,138],[1452,300]],[[785,138]],[[82,368],[1450,364],[584,142],[967,142],[510,886],[930,904]],[[752,103],[311,678],[1250,668]]]
export function atmosphere(c,art,z,t,clock,p){
 const rain=z<3&&clock%2400>1940
 const dusk=z<3?.28*(1-Math.cos(clock/1100)):0
 c.fillStyle='rgba(15,24,85,'+(.02+dusk+(rain?.12:0))+')';c.fillRect(0,0,1536,1024)
 if(z===0||z===2){
  for(let i=0;z===0&&i<46;i++){
   const y=(i*41+t/24)%930
   if(z===0&&(y<165||y>442&&y<563))continue
   const x=(z===0?1449:1430)+Math.sin(i*32)*34+Math.sin(y/140)*13
   c.fillStyle='#beffff8a';c.fillRect(x,y,5+Math.sin(i)*4,2)
  }
  for(const [x,y] of z===0?[[260,626],[557,310]]:[[149,80]]){
   for(let i=0;i<6;i++){
    const u=(t/3100+i/6)%1
    c.fillStyle='rgba(245,233,200,'+(.34*(1-u))+')'
    c.fillRect(x+Math.sin(i+t/580)*9+u*30,y-u*82,10+u*13,8+u*14)
   }
  }
 }
 if(z<3||z===4){
  const u=t/1000
  const bunnyX=528+Math.cos(u*.4)*84
  const scatter=Math.hypot(p.x-bunnyX,p.y-560)<115?1:0
  flight+=(scatter-flight)*.055
  prop(c,art.props,14,bunnyX+flight*88,560-Math.max(0,Math.sin(u*9))*9-flight*67,35)
  for(let i=0;i<6;i++)prop(c,art.props,15,314+i*202+Math.sin(i+u)*42,370+i%3*166+Math.sin(u*2+i)*18,11+Math.sin(u*15)*5)
  for(let i=0;z!==2&&i<108;i++){
   const x=(i*269)%1240+155,y=273+i*173%546
   if(z===1&&brook(x,y)||z===0&&(Math.abs(y-515)<114||Math.abs(x-760)<120)||!clear(z,x,y))continue
   const wind=Math.sin(u*2+x*.02)+(Math.hypot(p.x-x,p.y-y)<48?3:0)
   c.fillStyle=z===4?'#e98e35aa':'#678832aa'
   for(let j=0;j<4;j++)c.fillRect(x+j*wind,y-j*2,8-j*2,2)
  }
 }
 for(const [x,y] of lights[z]){
  const g=c.createRadialGradient(x,y,0,x,y,80+Math.sin(t/163+x)*9)
  g.addColorStop(0,z===5||z===1?'#65faff80':'#ffb34192');g.addColorStop(1,'#ffb34100')
  c.fillStyle=g;c.fillRect(x-90,y-90,180,180)
 }
 if(rain){c.fillStyle='#d3eeff85';for(let i=0;i<230;i++)c.fillRect((i*379+t/12)%1536,(i*341+t*.68)%1024,1,12)}
 for(let i=0;i<50;i++){
  c.fillStyle=z===4?'#ff8b38bc':z===5?'#53ffe58a':'rgba(255,244,154,'+(.5+.45*Math.sin(i+t/420))+')'
  c.fillRect((i*379+t/55)%1536,(i*257+(z===4?t/18:t/89))%1024,z===4?8:3,3)
 }
}
export function minimap(c,art,z,entities,me){
 c.drawImage(art.region?.[z]||art[maps[z===5&&entities.some(o=>o.boss)?6:z]],0,0,192,128)
 c.fillStyle='#08132949';c.fillRect(0,0,192,128)
 for(const o of entities){
  c.fillStyle=o.id===me.id?'white':o.type?'#ff6557':o.node!=null?'#67f6ae':o.sprite===-1?'#6ad5ff':'#ffda82'
  const r=o.id===me.id?5:3
  c.beginPath();c.arc(o.x/8,o.y/8,r,0,Math.PI*2);c.fill();c.strokeStyle='#14172c';c.stroke()
 }
}
