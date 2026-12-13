import {material,grass,trail,bridge,water,shallows,bank,noise,wet,stream,crossing} from './terrain.js'
let tilemap
const reeds=[],waves=[]
const rect=(c,color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
const colors=['#8eb452','#ceaa6c','#749f49','#287e98','#46a9a7','#915d3f','#b38b51']
function build(base){
 const tile=document.createElement('canvas')
 tile.width=768;tile.height=512
 const c=tile.getContext('2d')
 c.drawImage(base,0,0,tile.width,tile.height)
 for(let y=0;y<512;y+=2)for(let x=0;x<768;x+=2){
  const u=x*2,v=y*2,m=material(u,v),n=noise(x,y)
  // Preserve the painted mill, hedgerows and distant woodland beyond the play space.
  const margin=Math.min(v-110,952-v,u-34,Math.hypot(u*.64,v)-383)
  if(u<915&&margin<Math.sin(x/16)*8+26*n&&m!==trail)continue
  let color=colors[m]
  const above=material(u,v-4),below=material(u,v+4)
  if(m===trail)color=above!==trail?'#947541':below!==trail?'#dfbc79':Math.sin(u/56)+Math.cos(v/27)>1.1?'#d7b575':color
  if(m===bank){
   const east=wet(material(u+4,v)),west=wet(material(u-4,v))
   color=wet(above)||west?'#f0d496':wet(below)||east?'#795534':n>.7?'#c29861':'#a97b49'
  }
  if(m===shallows&&(!wet(above)||!wet(below)))color='#92ddc3'
  if(m===shallows&&wet(above)&&wet(below))color=n>.85?'#70c8b3':'#459e9d'
  if(m===water&&Math.sin(v/27+u/53)>.5)color='#24718b'
  if(m===grass&&below!==grass)color='#618d43'
  if(m===0&&Math.cos(u/48+v/87)+Math.sin(v/45)>.89)color='#9aba56'
  rect(c,color,x,y,2,2)
  if(m===bridge)continue
  if(wet(m)){
   if(n<.016)waves.push([u,v])
   if(n>.965)rect(c,'#b4fff545',x,y,4,1)
  }else if(m===trail){
   if(n<.045){rect(c,'#ad824f',x,y,3,1);rect(c,'#ebc988',x,y-1,2,1)}
  }else if(m!==bank){
   if(n<.047)rect(c,'#354f253d',x,y,3,1)
   if(n>.93)rect(c,'#dded7b75',x,y,2,1)
  }
 }
 for(let y=144;y<935;y+=7)for(let x=60;x<1290;x+=8){
  const m=material(x,y),n=noise(y,x)
  if(x<900&&Math.hypot(x*.64,y)<415)continue
  if((m===grass&&n<.21)||(m===0&&n<.025)||(m===bank&&n<.1)){
   const h=m===bank?12:m===grass?7:4
   if(n<.059||m===bank)reeds.push([x,y,h])
   for(let j=0;j<3;j++){
    const a=x/2+j*2,b=y/2-(j===1?h:h*.6)
    rect(c,'#477940',a,b,1,y/2-b);rect(c,'#c4d866',a-1,b-1,1,2)
   }
   if(m===grass&&n>.175){
    rect(c,'#fff2b1',x/2,y/2-h,3,2);rect(c,'#eb9c39',x/2+1,y/2-h,1,1)
   }
  }
 }
 // Timber footbridge. Posts sit on the two banks.
 const a=Math.round(stream(380)/2)
 rect(c,'#193d42',a-47,176,96,34)
 for(let i=-46;i<47;i+=6){
  rect(c,'#674533',a+i,174,6,32);rect(c,i%4?'#b47949':'#c38953',a+i,174,5,30)
  rect(c,'#e1aa6d',a+i,174,1,29);rect(c,'#95603c',a+i+3,180+Math.sin(i)*6,1,11)
 }
 for(const y of [174,205]){
  rect(c,'#57392f',a-47,y-6,94,4);rect(c,'#e3ac68',a-47,y-6,94,1)
  for(const dx of [-46,-17,17,46]){
   rect(c,'#4e372b',a+dx-3,y-10,7,13);rect(c,'#986342',a+dx-2,y-9,4,11);rect(c,'#f2c07c',a+dx-2,y-10,5,3)
  }
 }
 return tile
}
export function ground(c,base,t,actors,ford,clock){
 tilemap??=build(base)
 c.drawImage(tilemap,0,0,1536,1024)
 for(const [x,y] of waves){
  const s=Math.sin(x+t/650)
  if(s>0)rect(c,'#bffcf99c',x+Math.sin(t/500+y)*4,y+4*s,Math.ceil(13*s),2)
 }
 for(const [x,y,h] of reeds){
  const p=actors.find(a=>Math.abs(a.x-x)<31&&Math.abs(a.y-y)<21)
  const lean=p?(x<p.x?-1:1)*9:Math.sin(t/480+x/60+y)*3
  for(let i=0;i<4;i++)rect(c,i===3?'#d1e97a':'#4c843d',x+lean*i/3,y-i*h*(p?.29:.65),7-i,4)
 }
 if(ford?.ready){
  c.save();c.translate(crossing.x,crossing.y)
  const age=Math.max(0,600-ford.ready+clock)
  c.rotate(-1.57*Math.max(0,1-age/5)**.6)
  rect(c,'#16465892',0,-8,158,38);rect(c,'#493522',0,-18,158,36)
  rect(c,'#85502e',1,-16,154,29);rect(c,'#c38948',0,-14,155,12)
  for(let j=0;j<26;j++)rect(c,j%2?'#663c28':'#daa255',noise(j,53)*135,noise(j,3)*24-13,12,2)
  rect(c,'#ecd18a',153,-14,6,26);c.restore()
 }
 return tilemap
}

// Each crown consists of independently shaded clusters, rasterised once at world pixel density.
const crowns=new Map()
function crown(seed,iron){
 if(iron)seed+=10
 if(crowns.has(seed))return crowns.get(seed)
 const canvas=document.createElement('canvas');canvas.width=80;canvas.height=68
 const c=canvas.getContext('2d')
 const palette=iron?['#102d34','#174341','#1d5948','#247052','#329064','#61a968','#9acc81']:seed%2?['#203f34','#295638','#3b753b','#57953c','#83b344','#acca59','#d7df73']:['#1b413b','#275b42','#367840','#519345','#79ab47','#9ec555','#cede71']
 for(const [cx,cy,r] of [[37,42,21],[20,42,17],[57,42,18],[26,29,18],[53,25,15],[40,18,16],[42,37,15],[16,47,10],[66,44,10],[32,48,10]]){
  for(let y=-r-3;y<=r+3;y++)for(let x=-r-3;x<=r+3;x++){
   const k=noise(Math.floor((x+cx)/3)+seed,Math.floor((y+cy)/2))
   const d=Math.hypot(x,y)+k*3+Math.sin(x*.73)*1.3+Math.sin(y*.9)
   if(d>r+2)continue
   const light=2.8-(y+x*.34)/r*2.2+1.6*k-(cy-30)*.045+noise(x,y)*.65
   rect(c,palette[d>r?0:Math.min(6,Math.max(1,Math.floor(light)))],cx+x,cy+y,1,1)
  }
 }
 crowns.set(seed,canvas);return canvas
}
export function oak(c,o,t,p,time,worker){
 const {x,y}=o,s=(o.size||165)/165,seed=(x+y)%7
 c.save();c.translate(x,y);c.scale(s,s)
 const growth=o.ready?o.crossing?0:Math.min(1,Math.max(0,1-(o.ready-time)/150)):1
 const h=14+growth*(53+seed)
 // Taper the trunk, splay the roots and let grass break up the contact edge.
 const dark=o.node===3?'#1e2b2a':'#362c25'
 for(let i=0;i<27;i++){
  const a=noise(i,seed)*6.28
  rect(c,i%2?'#44683096':'#36553373',Math.cos(a)*39-9,Math.sin(a)*11,14,5)
 }
 for(let i=0;i<h;i+=3){
  const u=i/h,dx=Math.sin(u*4+seed)*4*u,r=Math.round(12+4*u+9*(1-u)**7)
  rect(c,dark,dx-r,-i,2*r,4)
  rect(c,i>27?'#583c30':'#764932',dx-r+3,-i,r*2-7,3)
  rect(c,i>26?'#805237':'#b77a43',dx-r+4,-i,4,3)
  rect(c,'#4e352c',dx+Math.sin(i/6+seed)*2,-i,3,3)
  if(noise(i,seed)>.35)rect(c,'#96613b',dx-5,-i,3,3)
 }
 for(let i=-2;i<=2;i++){
  const len=7+Math.floor(noise(i,seed)*5)
  for(let j=0;j<len;j++){
   const x=i*(5+j*1.6)+Math.sin(seed+j*.6)*2,y=(j/len)*23-12-Math.abs(i)*2
   rect(c,dark,x-6,y,11-j*.45,5)
   rect(c,j>len-3?'#626334':i<0?'#ab7042':'#744732',x-4,y,6-j*.4,3)
  }
 }
 for(let i=0;i<18;i++){
  const dx=noise(i,seed)*84-42,dy=noise(seed,i)*10+7
  rect(c,'#436432',dx,dy-4,5,6)
  rect(c,'#8dac4a',dx-1,dy-6,2,5)
 }
 if(growth<.25)rect(c,'#eac182',-14,-h,28,5)
 if(growth>.24){
  c.translate(0,-h+23);c.scale(growth,growth)
  if(Math.abs(p.x-x)<78*s&&p.y<y+38&&p.y>y-136*s)c.globalAlpha=.28
  const u=worker?(time-worker.start)/(worker.end-worker.start)*3%1:0
  if(worker)for(let i=0;i<6;i++){
   const fall=(time*.085+i/6)%1
   rect(c,i%2?'#b8d83e':'#679437',Math.sin(i*54+fall*4)*63,-68+fall*115,7,4)
  }
  const kick=u>.32&&u<.6?Math.sin(u*41)*6:0
  c.drawImage(crown(seed,o.node===3),-80+Math.round(Math.sin(t/715+x)*2+kick),-116,160,136)
 }
 c.restore()
}
