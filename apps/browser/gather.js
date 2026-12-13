import {resources,level,seconds} from './public/trades.js'
export function plant(w){
 for(const [z,x,y,node] of [[2,456,581,0],[2,689,395,0],[2,272,694,0],[2,628,556,1],[2,882,316,1],[2,1309,465,2],[2,1320,677,2],[1,588,450,3],[1,945,671,3],[2,1305,323,5],[3,525,343,1],[3,1028,700,4],[3,438,716,4],[4,1048,423,3]]){
  w.objects.push({id:w.objects.length,z,x,y,node,name:resources[node][0],stock:4})
 }
}
export function harvest(w,p,o){
 const [name,skill,,xp,required]=resources[o.node]
 if(o.ready||level(p.mastery[skill])<required){
  w.stop(p);return w.note(p,o.ready?'Regrowing • '+Math.ceil((o.ready-w.time)/10)+'s':'Requires '+['woodcutting','mining','fishing'][skill]+' level '+required)
 }
 if(!p.gather){
  p.gather={tool:skill,id:o.id,start:w.time,end:w.time+Math.round(seconds(o.node,p)*20)/2}
  return
 }
 if(p.gather.end>w.time)return
 const qty=1+Number(Math.random()<.42)
 p.bag[o.node]+=qty;p.mastery[skill]+=xp
 const rare=Math.random()<.1
 if(rare)p.dust++
 w.send({effect:'harvest',x:o.x,y:o.y,z:o.z,tool:skill,amount:qty})
 w.note(p,'+'+qty+' '+name+' • +'+xp+' XP'+(rare?' • Rare wisp dust':''))
 if(!--o.stock){
  o.ready=w.time+(o.crossing?600:150)
  if(o.crossing)w.send({msg:'The oak spans the brook • Cross for 60s'},p.id)
 }
 p.gather=null
 if(!p.repeat||o.ready)w.stop(p)
}
