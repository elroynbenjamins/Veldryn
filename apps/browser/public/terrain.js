// Coordinates are in world pixels. Material and collision use the same 4px cells.
export const cell=4, width=384, height=256
export const meadow=0, trail=1, grass=2, water=3, bridge=4, shallows=5, bank=6
export const crossing={x:960,y:636}
export const stream=y=>1032+Math.sin((y-636)/102)*44+Math.sin((y-636)/45)*13
export const shore=y=>1270+Math.cos(y/44)*12+Math.sin(y/81)*10
export const noise=(x,y)=>{
 let v=Math.imul(x,1597334677)^Math.imul(y,3812015801)
 v=Math.imul(v^(v>>>16),73244475)
 return ((v^(v>>>16))>>>0)/4294967296
}
const trails=[
 [[0,472],[242,512],[445,419],[570,395],[682,285],[798,103]],
 [[548,400],[744,494],[944,380],[1090,380],[1212,446],[1272,468]],
 [[250,509],[389,615],[547,675],[800,628],[979,637]],
 [[1209,444],[1154,570],[1208,679],[1288,679]],
 [[793,627],[752,528],[756,494]]]
function road(x,y){
 for(const path of trails)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],dx=u-a,dy=v-b
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
  if((x-a-t*dx)**2+(y-b-t*dy)**2<(32+Math.sin(x/37+y/42)*6+noise(x,y)*7)**2)return true
 }
 return false
}
function generate(x,y){
 const bend=Math.abs(x-stream(y)),edge=Math.min(bend-48,shore(y)-x)+noise(x,y)*6
 if(Math.abs(y-380)<32&&bend<85)return bridge
 if(edge<-17)return water
 if(edge<2)return shallows
 if(edge<10)return bank
 if(road(x,y))return trail
 const field=Math.sin(x/54+y/75)+Math.cos(y/39-x/67)+Math.sin(y/17+x/27)*.35+noise(x,y)*.28
 return field>1.07?grass:meadow
}
const ground=new Uint8Array(width*height)
for(let i=0;i<ground.length;i++)ground[i]=generate(i%width*cell,Math.floor(i/width)*cell)
export const material=(x,y)=>ground[Math.floor(y/cell)*width+Math.floor(x/cell)]
export const onLog=(x,y)=>Math.abs(y-crossing.y)<=19&&x>=957&&x<=1116
export const wet=m=>m===water||m===shallows
export const groves=[[310,390,144],[238,410,178],[178,432,136],[355,728,164],[396,804,179],[255,810,169],[161,686,182],[529,314,165],[580,244,181],[876,194,163],[930,247,133],[840,815,192],[910,770,165],[704,866,203],[1137,226,164],[1224,283,150],[1152,817,159]]
export const woodland=[
 [[199,437,144],[600,817,167],[1317,745,138]],
 [[191,436,145],[374,261,183],[1001,355,148],[1280,575,162],[589,826,204],[485,827,169],[1051,852,176]],
 groves]
// Ironwood. The upper ford is always passable. The lower span wakes with the shrine.
export const stones=[{z:0,x:925,y:565},{z:1,x:1152,y:553}]
export const channel=y=>886+Math.sin((y-280)/69)*32-140*Math.max(0,Math.min(1,(y-490)/230))
export const span=(x,y)=>Math.abs(y-704)<=24&&Math.abs(x-channel(y))<97
const forest=new Uint8Array(width*height)
for(let i=0;i<forest.length;i++){
 const x=i%width*cell,y=Math.floor(i/width)*cell
 const depth=47+Math.sin(y/22)*7+Math.cos(y/67)*8-Math.hypot(x-channel(y),Math.max(0,281-y))+noise(x,y)*6
 forest[i]=depth<-15?meadow:depth<=0?bank:Math.abs(y-490+Math.sin(x/29)*7)<33+noise(y,x)*10||depth<11?shallows:water
}
export const brook=(x,y)=>forest[Math.floor(y/cell)*width+Math.floor(x/cell)]
export function wading(x,y,raised){return brook(x,y)===shallows&&!(raised&&span(x,y))}
export const solids=(z,objects)=>objects.filter(o=>o.z===z&&o.node!=null&&o.node%3!==2&&!o.ready)
export function openGround(z,x,y,rocks,log,raised=false){
 if(z===1&&brook(x,y)===water&&!(raised&&span(x,y)))return false
 const stone=stones[z]
 if(stone&&((stone.x-x)**2+2*(stone.y-y)**2<32**2))return false
 if(z===2&&wet(material(x,y))&&!(log&&onLog(x,y)))return false
 for(const o of rocks)if((o.x-x)**2+2*(o.y-y)**2<(o.node%3?34:25)**2)return false
 return true
}
