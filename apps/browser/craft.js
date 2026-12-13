import {recipes,enough,stats,titles} from './public/forge.js'
import {maxHP} from './combat.js'
export function craft(w,p,a){
 if(a.kind==='equip'){
  if(!p.items.includes(a.tier)||p.equip===a.tier)return
  p.equip=a.tier;p.bonus=stats[a.tier];p.armor=p.bonus*3
  p.hp=Math.min(p.hp,maxHP(p))
  return w.note(p,titles[p.equip]+' equipped • +'+p.bonus+' ATK')
 }
 const r=recipes[a.recipe]
 if(!Number.isInteger(a.recipe)||!r||p.talking!==2||p.z!==0||Math.hypot(p.x-495,p.y-608)>86||!enough(p,r))return
 for(const [k,n] of Object.entries(r.needs)){
  if(Number.isInteger(+k))p.bag[k]-=n
  else p[k]-=n
 }
 if(r.tier)p.items.push(r.tier)
 else p[r.out]+=2
 p.smithXP+=20
 w.send({effect:'forge',x:p.x,y:p.y,z:p.z})
 w.note(p,r.name+' • +20 craft XP')
}
