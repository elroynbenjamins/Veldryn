// Browser projection of launch-combat.ts. Times use tenths of a second.
export const jobs=['Ironwarden','Wayfinder','Hexweaver','Dawnkeeper']
export const roles=['Tank','Damage','Damage','Support']
export const sets=['Oathbound Rampart','Falcon Mark','Briarhex Vestments','Morning Grace']
export const crit=[.05,.15,.13,.07]
export const basicDelay=[8,6.5,9,7.5]
export const kits=[
 [['Rune Bash',65,'Slam and interrupt',1.05,'interrupt'],['Oathwall',120,'Shield yourself for 6s',2.4,'shield'],['Rune Challenge',90,'Draw nearby threats',.55,'taunt']],
 [['Windshot',45,'Stun for 2.4s',1.1,'stun'],['Perfect Quarry',70,'Pierce armor',1.75,'pierce'],['Twin Arrows',55,'Two hits',1.1,'double']],
 [['Arcane Needle',48,'Pierce armor',1.65,'pierce'],['Black Thread',65,'Curse for 6s',.65,'dot'],['Null Script',70,'Interrupt and silence',1.25,'interrupt']],
 [['Sun Smite',55,'Sear and empower',.75,'smite'],['Dawn Mend',42,'Heal the weakest nearby ally',1.25,'heal'],['Sunthread',80,'Restore health every 2s',.34,'hot']]
]
export const icon=name=>name.toLowerCase().replaceAll(' ','_')
export const attack=p=>15+p.lvl*3+p.gear*6+(p.bonus||0)
export const pool=p=>100
export const manaCost=[15,25,30]
export const skillTitle=(p,i)=>{const [name,cd,desc]=kits[p.job][i];return name+' • '+desc+' • '+manaCost[i]+' focus • '+cd/10+'s'}
export const classPanel=p=>'<h2>'+jobs[p.job]+'</h2><small>'+roles[p.job].toUpperCase()+'　·　'+attack(p)+' ATK</small><p>Toggle individual abilities for assisted combat. Manual casts always remain available.</p>'+kits[p.job].map(([name],i)=>'<button data-auto="'+i+'"><img src="art/'+icon(name)+'.webp"> '+['Q','1','2'][i]+'　'+name+'　'+(p.auto[i]?'✓ Auto':'Manual')+'<br>'+skillTitle(p,i).split(' • ').slice(1).join(' • ')+'</button>').join('')+'<button data-prey="1">Targets　'+['Any nearby','Beasts','Wisps','Elites'][p.prey]+'　›</button><button data-threshold="1">Auto potion　'+(p.threshold?p.threshold+'% HP':'Off')+'　›</button><button data-action="assist">' +(p.assist?'Stop':'Start')+' Auto Hunt</button>'
