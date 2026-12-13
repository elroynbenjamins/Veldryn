import {nextStep} from './forge.js'
const choice=(key,label,available=true)=>'<button data-reply="'+key+'" '+(available?'':'disabled')+'>'+label+'</button>'
const entry=(name,body,progress,loot,action)=>'<article><strong>'+name+'</strong><p>'+body+'</p><div>'+progress+'</div><div class="loot">'+loot+'</div>'+action+'</article>'
const lore=[
 'The hearth is warm. Take a seat and I’ll patch you up.',
 'Starleaf grows along the forest paths. I can steep it into medicine for you.',
 'I work with Starleaf and gold. Each upgrade adds six damage to every basic attack.',
 'Heading east? A potion restores 75 health. Keep one handy for the Elder.',
 'The beasts are creeping closer to our bridge. Will you take the eastern patrol?'
]
export function dialogue(o,p){
 const n=o.id
 const intro=n===4&&p.quest?(p.quest===1?'How goes the patrol?':'The Starwell stirs again. The town needs you.') : lore[n]
 let h='<header><i style="background-position:'+o.sprite%3*50+'% '+Math.floor(o.sprite/3)*50+'%"></i><div><h2>'+o.name+'</h2>'+intro+'</div></header>'
 if(n<4)h+='<div class="purse">'+p.gold+' gold　·　'+p.herbs+' Starleaf　·　'+p.pots+' potions</div>'
 if(n===0)h+=choice('service','Rest for free　·　'+p.hp+' / '+p.max+' HP',p.hp<p.max)
 if(n===1){
  h+=choice('service','Brew 2 potions　·　1 Starleaf',p.herbs>0)
  h+=entry('A remedy for Mira','Bring Orin two Starleaf for the inn’s medicine chest.',p.herbal===2?'Delivered':Math.min(2,p.herbs)+' / 2 Starleaf','25 gold • 5 potions',
   !p.herbal?choice('botany','Accept quest'):p.herbal===1?choice('deliver','Hand over 2 Starleaf',p.herbs>=2):'')
 }
 if(n===2){
  h+='<button data-menu="Forge">Refine & craft　›</button>'
  const price=15*(p.gear+1)
  h+=choice('service','Gear +'+p.gear+' → +'+(p.gear+1)+'　·　'+price+' gold + 2 Starleaf',p.gold>=price&&p.herbs>=2)
 }
 if(n===3)h+=choice('service','Buy a potion　·　5 gold',p.gold>=5)+'<button data-menu="Market">Player market　›</button>'
 if(n===4){
  if(p.quest!==2)h+=entry('Forest patrol','Defeat three creatures in Ironwood Forest, then report back here.',p.patrol+' / 3 defeated','40 gold • 3 potions',p.quest?choice('claim','Collect reward',p.patrol>=3):choice('accept','Accept quest'))
  else h+=entry('A restless root','Help bring down the Elder after accepting this hunt.',p.elderQuest>=2?'Elder defeated':'North of Ironwood Forest','80 gold • Gear +1',!p.elderQuest?choice('elder','Accept hunt'):p.elderQuest===3?'Completed':choice('bounty','Collect reward',p.elderQuest===2))
 }
 return h+'<button data-menu="Journal">Open journal　›</button><button data-menu="">Leave</button>'
}
export function journal(p,charge,go){
 const nav=(n,t)=>go(n,p.z&&n<5?'Recall and visit '+t:t)
 const hunt='<button data-action="attack">Hunt nearest</button>'
 const east=go(5,'Cross the east bridge')
 let h=entry('Forest patrol','Captain Rowan • Asterfall',!p.quest?'Available':p.quest===2?'Complete':p.patrol+' / 3 creatures','40 gold • 3 potions',
  !p.quest||p.quest===1&&p.patrol>=3?nav(4,'Captain Rowan'):p.quest===2?'':p.z===1?hunt:p.z?go(4,'Recall to Rowan'):east)
 h+=entry('A remedy for Mira','Orin • Asterfall',!p.herbal?'Available':p.herbal===2?'Complete':Math.min(2,p.herbs)+' / 2 Starleaf','25 gold • 5 potions',
  p.herbal===2?'':!p.herbal||p.herbs>=2?nav(1,'Orin'):p.z===1?'<button data-herb>Find Starleaf</button>':p.z?go(1,'Recall to Orin'):east)
 h+=entry('A restless root','Five realm kills awaken the Elder at the Starwell. Dodge the red circles.',p.elderQuest===3?'Complete':p.elderQuest===2?'Report to Rowan':p.quest!==2?'Finish Forest patrol first':'Starwell '+charge+' / 5','80 gold • Gear +1',
  p.quest!==2||p.elderQuest===3?'':p.elderQuest!==1?nav(4,'Captain Rowan'):!p.z?east:charge===5?go(20,'Challenge the Elder'):hunt)
 const [name,desc]=nextStep(p)
 h=entry(name,desc,'Greenfields → Bram → Old Mines → Abbey',p.equip?'Solo run with three AI allies. Choose a spring or bonus encounter.':'Gather 2 logs, 4 copper ore, a perch and 1 wisp dust. Pack → Gathering mastery enables repeat harvest.','<button data-guide>Follow objective　›</button>')+h
 return h+'<p>Move with WASD or tap the ground. E interacts. Space attacks. Q, 1 and 2 use abilities. T starts Auto Hunt. K opens combat and audio settings. F dodges. R drinks a potion. H returns home.</p>'
}
