import {prop} from './atlas.js'
export const tools=['Greenwood Hatchet','Copper Pickaxe','Reedline Rod']
export const trades=['Woodcutting','Mining','Fishing']
// Resource, discipline, original base seconds, XP, level and atlas cell.
export const resources=[
 ['Greenwood log',0,14,8,1,0],['Copper ore',1,15,9,1,4],['Meadow perch',2,16,8,1,10],
 ['Ironwood log',0,24,17,7,1],['Aster-iron ore',1,24,18,8,5],['Rootstream trout',2,27,17,7,10]
]
export const level=xp=>1+Math.floor(xp/12)
export const seconds=(n,p)=>Math.max(1,resources[n][2]/6*(p.tools[resources[n][1]]?.90:1))
export function professions(p){
 return trades.map((name,i)=>'<article><img src="art/tool'+i+'.webp"> <strong>'+name+'　Lv '+level(p.mastery[i])+'</strong><div>'+p.mastery[i]+' XP　•　'+tools[i]+'</div><p>'+resources.filter(r=>r[1]===i).map(r=>r[0]+'　'+seconds(resources.indexOf(r),p).toFixed(1)+'s　Lv '+r[4]).join('<br>')+'</p></article>').join('')+'<button data-action="repeat">Repeat harvest　'+(p.repeat?'On':'Off')+'</button><p>Repeat works until a spot runs out. Move to stop. Find all three starter resources in Greenfields.</p>'
}
export function drawNode(c,art,o,t,time){
 const r=resources[o.node],fish=r[1]===2
 const growth=o.ready?Math.min(1,Math.max(0,1-(o.ready-time)/150)):1
 if(fish){
  for(let i=0;i<2;i++){
   const u=(t/1700+i*.5)%1
   c.beginPath();c.ellipse(o.x,o.y,12+u*30,5+u*12,0,0,7);c.strokeStyle='rgba(191,254,255,'+(1-u)+')';c.lineWidth=2;c.stroke()
  }
  if(!o.ready)prop(c,art.props,10,o.x,o.y+15+Math.sin(t/430)*4,36)
 }else{
  if(o.ready)prop(c,art.props,r[1]?6:2,o.x,o.y,42)
  if(r[1]===1){
   for(let j=0;j<20;j++){
    const dx=Math.sin(o.x+j*7.7)*44,dy=Math.cos(j*2.7)*11
    c.fillStyle=j%2?'#48423ac2':'#68523ecc';c.fillRect(o.x+dx,o.y+dy,8,5)
    c.fillStyle=j%2?'#968775':'#bc976c';c.fillRect(o.x+dx,o.y+dy,6,2)
   }
  }
  if(growth>.28){
   const size=(r[1]?83:140)*growth
   prop(c,art.props,r[5],o.x,o.y+4,size)
  }
 }
}
export function harvestPose(c,art,a,node,g,time){
 const tool=resources[node.node][1],fish=tool===2
 const progress=Math.max(0,Math.min(1,(time-g.start)/(g.end-g.start)))
 const swing=progress*(fish?1:3)%1
 const angle=fish?-.81+Math.min(swing*7,1)*.86-Math.max(0,swing-.86)*6:Math.cos(swing*6.28+Math.PI)*.99-.2
 const sign=node.x<a.x?-1:1
 c.save();c.translate(a.x+sign*11,a.y-25);c.scale(sign,1);c.rotate(angle)
 c.drawImage(art['tool'+tool],-10,-49,55,55)
 c.restore()
 if(fish){
  const u=Math.min(1,swing*6,Math.max(0,(1-swing)*6)),x=a.x+(node.x-a.x)*u,y=a.y+(node.y-a.y)*u-55*(1-u)
  c.beginPath();c.moveTo(a.x+sign*51,a.y-65);c.quadraticCurveTo(x,y-38,x,y);c.lineWidth=1;c.strokeStyle='#eee6c4';c.stroke()
  c.fillStyle='#ff5942';c.fillRect(x-4,y-8+Math.sin(time*2)*3,8,9)
  if(swing>.84)prop(c,art.props,10,x,y,39)
 }else if(swing>.32&&swing<.85){
  for(let i=0;i<10;i++){
   const u=(swing-.32)*2
   c.fillStyle=tool?(i%2?'#ffce61':'#fff4c2'):(i%2?'#dcaa4f':'#7add51')
   c.fillRect(node.x+Math.cos(i*13)*u*55,node.y-14-Math.sin(u*3.14)*(i*5+10),5,4)
  }
 }
}
