import {resources} from './trades.js'
import {sets,attack} from './kits.js'
export const grades=['Worn','Fine','Rare','Epic','Mythic']
export const stats=[0,5,9,15,21]
export const titles=['Traveler’s cord','Copper wayseal','Aster-iron seal','Heartwood signet','Starwell crown']
export const recipes=[
 {name:'Smelt 2 copper ingots',needs:{1:4,0:1},out:'ingots'},
 {name:titles[1],needs:{ingots:2,0:1,2:1,dust:1},tier:1},
 {name:titles[2],needs:{3:2,4:2,5:1,dust:4},tier:2},
 {name:titles[4],needs:{marks:8,dust:12},tier:4},
 {name:'Cook 2 healing meals',needs:{2:1,0:1},out:'pots'}
]
const label={ingots:'Copper ingot',dust:'Wisp dust',marks:'Vault mark'}
export function quantity(p,k){return Number.isInteger(+k)?p.bag[k]:p[k]}
export function enough(p,r){
 return (!r.tier||!p.items.includes(r.tier))&&Object.entries(r.needs).every(([k,n])=>quantity(p,k)>=n)
}
export function equipment(p){
 return '<article><small>'+sets[p.job].toUpperCase()+'　•　'+attack(p)+' ATK</small><p>Wayseal slot　·　+'+p.bonus+' attack　+'+p.armor+' HP</p>'+p.items.map(t=>{
  const delta=stats[t]-p.bonus
  return '<button class="tier'+t+'" data-equip="'+t+'" title="Quality '+grades[t]+' • '+stats[t]+' attack, '+stats[t]*3+' HP">'+titles[t]+' • '+grades[t]+'<br>'+(p.equip===t?'Equipped':'Equip　'+(delta>0?'+':'')+delta+' ATK / '+(delta>0?'+':'')+delta*3+' HP')+'</button>'
 }).join('')+'</article>'
}
export function workshop(p){
 return '<p>Visit Bram in town to forge. Equipping a seal opens the Abbey vault.</p>'+recipes.map((r,i)=>{
  const costs=Object.entries(r.needs).map(([k,n])=>'<div class="'+(quantity(p,k)>=n?'met':'short')+'">'+(label[k]||resources[k][0])+'　'+quantity(p,k)+' / '+n+'</div>').join('')
  return '<article><strong>'+r.name+'</strong>'+costs+(r.tier?'<small>'+grades[r.tier]+'　+'+stats[r.tier]+' ATK　+'+stats[r.tier]*3+' HP</small>':'')+'<button data-craft="'+i+'" '+(enough(p,r)?'':'disabled')+'>'+(p.items.includes(r.tier)?'Owned':'Craft')+'</button></article>'
 }).join('')+'<button data-menu="Pack">View equipment</button>'
}
export function nextStep(p){
 if(p.equip)return ['The Rootbound Vault',p.z===4?'Enter the seal of roots in the north':'Follow the mine tracks to Sunfall Abbey',p.z===4?'Seal of roots':p.z===3?'Old stair':'North gate']
 if(p.items.includes(1))return ['Equip the wayseal','Open your pack and equip the seal','Pack']
 for(const [k,n] of [[0,p.ingots?1:2],[1,p.ingots?0:4],[2,1]]){
  if(p.bag[k]<n)return ['Bram’s wayseal',resources[k][0]+'　'+p.bag[k]+' / '+n+' • Greenfields',k]
 }
 if(!p.dust)return ['Bram’s wayseal','Defeat any beast for wisp dust','hunt']
 return ['Bram’s wayseal',p.ingots?'Forge a copper wayseal at Bram’s':'Smelt two ingots at Bram’s','forge']
}
