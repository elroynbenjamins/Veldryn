import {landscape,waystone} from './landmarks.js'
import {cue,settings,ambience} from './audio.js'
import {party,summary,floor,intro} from './vault.js'
let hitStop=0
let runKey=''
import {ground,oak} from './meadow.js'
import {cover,canopy,shadow,contact,light,footsteps} from './depth.js'
import {workshop,nextStep,equipment} from './forge.js'
import {drawNode,harvestPose,professions,resources} from './trades.js'
import {jobs,kits,roles,icon,skillTitle,classPanel} from './kits.js'
import {trigger,camera,effects} from './effects.js'
import {zones,maps,atmosphere,minimap,prop} from './atlas.js'
let changedAt=0
import {actor,interpolate,sparks} from './motion.js'
import {dialogue,journal} from './dialogue.js'
let snapshotTime=0,lastDraw=0,talk=null
const $=s=>document.querySelector(s), canvas=$('canvas'),ctx=canvas.getContext('2d')
const powers=kits.map((k,i)=>roles[i]+' · '+k.map(x=>x[0]).join(' / '))
let job=1,token=localStorage.veldryn||'',id,me,state,zoom,cx,cy,mark,menu='',lastZone
const positions=new Map(),fx=[],keys=new Set(),art={}
for(const name of ['tool0','tool1','tool2','folk','dawn','props',...maps,'motion0','motion1','motion2','motion3','echo_bat','consumables-herb-v2']){
 const img=new Image();img.src='art/'+name+'.webp';art[name]=img
}
function pick(n){
 job=n;$('#spec').textContent=powers[n]
 $('#classes').innerHTML=jobs.map((j,i)=>'<button type="button" class="'+(n===i?'selected':'')+'"><i style="background-position:'+i*50+'% 0"></i>'+j+'</button>').join('')
 $('#classes').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>pick(i))
}
pick(job)
function note(text){
 const el=document.createElement('div');el.textContent=text;$('#notices').prepend(el);setTimeout(()=>el.remove(),3000)
}
function log(text){
 const e=document.createElement('div'),l=$('#log');e.textContent=text;l.append(e)
 if(l.children.length>45)l.firstChild.remove()
 l.scrollTop=l.scrollHeight
}
const post=(url,obj)=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:token}:{})},body:JSON.stringify(obj)})
function act(kind,data={}){if(me)post('/act',{kind,...data}).catch(()=>note('Connection interrupted'))}
async function join(){
 $('#create button.primary').disabled=true
 try{
  const res=await post('/join',{name:$('#name').value,job})
  if(!res.ok){
   if(res.status===401){localStorage.removeItem('veldryn');token=''}
   throw Error(await res.text())
  }
  let buf=''
  for await(const part of res.body.pipeThrough(new TextDecoderStream())){
   buf+=part;const lines=buf.split('\n');buf=lines.pop()
   for(const line of lines){
    const m=JSON.parse(line)
    if(m.token){token=localStorage.veldryn=m.token;id=m.id}
    if(m.talk!=null){talk=m.talk;menu='Talk'}
    if(m.chat)log(m.chat)
    if(m.msg)note(m.msg)
    if(m.effect||m.fx!=null)cue(m,me,state?.players)
    if(m.effect&&m.x!=null)trigger(m)
    if(m.critical&&m.z===me?.z){if(m.from===id)hitStop=performance.now()+55;const point=positions.get(m.fx);if(point)trigger({...point,effect:'crit',z:m.z})}
    if(m.fx!=null&&m.z===me?.z){
     const a=positions.get(m.from),b=positions.get(m.fx)
     if(a&&b)fx.push({...m,a:{...a},b:{...b},start:performance.now()})
    }
    if(m.players){
     snapshotTime=performance.now();state=m;me=m.players.find(p=>p.id===id)
     if($('#hud').hidden){$('#login').hidden=true;$('#hud').hidden=false;setup()}
     if(lastZone!==me.z){positions.clear();mark=null;fx.length=0;lastZone=me.z;changedAt=performance.now();menu='';panel()}
     update()
    }
   }
  }
  throw Error('Character disconnected. Rejoin to resume.')
 }catch(e){me=null;$('#login').hidden=false;$('#hud').hidden=true;$('#error').textContent=e.message;$('#create button.primary').textContent=token?'Rejoin':'Enter Asterfall'}
 finally{$('#create button.primary').disabled=false}
}
$('#create').onsubmit=e=>{e.preventDefault();join()}
if(token){$('#name').required=false;join()}
const img=n=>n.startsWith('consumables')?'<i class="item" style="background-image:url(art/'+n+'.webp)"></i>':'<img alt="" src="art/'+n+'.webp">'
function setup(){
 $('#name').required=false
 $('#face').className=me.job===3?'dawn':'';$('#face').style.backgroundPosition=me.job===3?'0 0':me.job*50+'% 0'
 const buttons=[['blade_flurry','Attack','Space','attack'],...kits[me.job].map(([n],i)=>[icon(n),skillTitle(me,i),['Q','1','2'][i],'cast'+i]),['beacon_of_hope','Dodge','F','dash'],['consumables-potion-v2','Potion','R','potion'],['companions','Interact','E','use'],['sanctuary','Recall to town','H','home'],['hunter_mark','Assisted combat','T','assist']]
 $('#skills').innerHTML=''
 for(const [icon,title,key,kind] of buttons){
  const b=document.createElement('button');b.innerHTML=img(icon)+'<em>'+key+'</em><span id="'+kind+'"></span>';b.title=title;b.setAttribute('aria-label',title)
  b.onclick=()=>execute(kind);$('#skills').append(b)
 }
 $('#menus').innerHTML=''
 for(const [name,icon] of [['Journal','quests'],['Market','gold-coins'],['Pack','inventory']]){
  const b=document.createElement('button');b.title=name;b.setAttribute('aria-label',name);b.innerHTML=img(icon);b.onclick=()=>toggle(name);$('#menus').append(b)
 }
 log('Welcome to Asterfall! Tap Rowan or use WASD and E. Tap the location for travel.')
}
function execute(kind){
 if(kind.startsWith('cast'))return act('skill',{slot:Number(kind.at(-1)),id:state.objects.find(o=>o.id===me.target&&o.type)?.id})
 const target=state.objects.find(o=>o.id===me.target&&o.type)
 act(kind,target&&['skill','attack'].includes(kind)?{id:target.id}:{})
}
function objective(){
 if(me.z===2||me.equip&&me.z>=3)return nextStep(me)
 if(!me.quest)return ['Forest patrol','Meet Captain Rowan in Asterfall',4]
 if(me.quest===1)return me.patrol>=3?['Claim your reward','Return to Captain Rowan',4]:['Forest patrol · '+me.patrol+'/3',me.z?'Defeat forest creatures':'Cross the eastern bridge',me.z?null:5]
 if(!me.equip||me.elderQuest===3)return nextStep(me)
 if(!me.elderQuest||me.elderQuest===2)return ['A restless root',me.elderQuest?'Report to Captain Rowan':'Meet Rowan for the Elder hunt',4]
 return ['The Starwell · '+state.charge+'/5',state.charge===5?'Defeat the Elder of Thorns':'Hunt together in Ironwood',me.z?7:5]
}
function stoneName(o){
 return o.z===0?me.attuned?'Travel to Ironwood':'Inspect waystone':me.attuned&&state.raised?'Return to Asterfall':'Light waystone'
}
function update(){
 party(state)
 const r=state.run
 const key=r?r.stage+r.mode:''
 if(key!==runKey){
  runKey=key
  if(r){
   menu=['intro','fight'].includes(r.mode)?'':'Vault'
   if(r.mode==='intro'){positions.clear();changedAt=performance.now()}
   panel()
  }
 }
 $('#who').textContent=me.name+' · Lv '+me.lvl
 $('#health b').style.width=100*me.hp/me.max+'%';$('#health span').textContent=me.hp+' / '+me.max
 $('#xp b').style.width=me.xp/me.lvl+'%'
 const set=(sel,h)=>{if($(sel).innerHTML!==h)$(sel).innerHTML=h}
 set('#zone',zones[me.z]+'<small>● '+state.players.length+' online　·　'+(me.z?'Wilds':'Safe zone')+'</small>')
 set('#coins',img('gold-coins')+' '+me.gold)
 const [title,desc]=r?[r.name,r.mode==='won'?'Complete • H to return':r.mode==='chest'?'Open the chest':r.hazard?'Evade the roots • F':r.phase===2?'Phase II • Heart shards':'T • Assist   /   Tap for party info']:objective()
 if(r)set('#zone','Vault　'+(r.stage+1)+' / 6<small>Solo • 3 AI companions</small>')
 set('#quest','<strong>✦ '+title+'</strong>'+desc)
 $('#potion').textContent=me.pots
 for(const [sel,time] of [['#dash',me.dash]])$(sel).textContent=time>state.time?Math.ceil((time-state.time)/10):''
 $('#focus b').style.width=me.focus+'%'
 $('#hunt').textContent=me.assist?'■ Stop hunt':'▷ Auto Hunt'
 $('#hunt').classList.toggle('on',!!me.assist)
 $('#assist').textContent=me.assist?'ON':''
 for(let i=0;i<3;i++){
  const el=$('#cast'+i),rem=Math.max(0,(me.cds[i]||0)-state.time)
  el.textContent=rem?Math.ceil(rem/10):''
  el.parentNode.style.setProperty('--cd',rem/kits[me.job][i][1]*100+'%')
 }
 const target=state.objects.find(o=>o.id===me.target&&o.type)
 $('#enemy').hidden=!target
 if(target)$('#enemy').textContent=target.name+'　'+target.hp+' / '+target.max+(target.dot?'　✧':'')+(target.stun>state.time?'　Stunned':'')
 const nearby=!r&&state.objects.find(o=>(o.id<5||o.waystone)&&o.z===me.z&&Math.hypot(me.x-o.x,me.y-o.y)<86)
 const prompt=$('#talk')
 prompt.hidden=!nearby||!!menu
 if(nearby){prompt.textContent=nearby.waystone?'E　'+stoneName(nearby):'E　Talk to '+nearby.name.split(' ·')[0];prompt.onclick=()=>act('use',{id:nearby.id})}
 if(menu==='Talk'&&me.talking!==talk){menu='';panel()}
 if(menu)panel()
}
function toggle(name){if(state.run&&['Journal','Travel','Market'].includes(name))name='Vault';menu=menu===name?'':name;panel()}
function panel(){
 $('#panel').hidden=!menu
 if(!menu)return
 let h='<h2>'+menu+'</h2>'
 const go=(i,t)=>'<button data-go="'+i+'">'+t+'　›</button>'
 if(menu==='Vault'&&state.run)h=summary(state.run)
 if(menu==='Mastery')h+=professions(me)
 if(menu==='Skills')h+='<button data-menu="Sound">Sound settings</button>'+classPanel(me)
 if(menu==='Sound'&&$('#content h2')?.textContent==='Sound')return
 if(menu==='Sound')h+=settings()
 if(menu==='Forge')h+=workshop(me)
 if(menu==='Pack')h+=equipment(me)+'<p>'+me.ingots+' ingots　·　'+me.dust+' wisp dust　·　'+me.marks+' marks</p>'+'<button data-menu="Mastery">Gathering mastery</button>'+resources.map((r,i)=>me.bag[i]?me.bag[i]+' '+r[0]+'<br>':'').join('')+'<button data-menu="Skills">Abilities & assist　K</button>'+jobs[me.job]+' · Level '+me.lvl+'<p>'+me.xp+' / '+100*me.lvl+' XP　•　Gear +'+me.gear+'</p>'+img('gold-coins')+' '+me.gold+' gold　'+img('consumables-herb-v2')+' '+me.herbs+' Starleaf<p>'+me.pots+' potions　•　'+me.bosses+' Elders defeated</p>'+powers[me.job]+'<p>'+(me.bosses?'Echo bat • Following':'Defeat the Elder to earn an echo bat.')+'</p>'
 if(menu==='Market')h+='Realm exchange · '+me.gold+' gold<p>'+me.herbs+' Starleaf in your pack. Offers last while online.</p><button data-action="list">'+(me.listed?'Withdraw listing':'List one Starleaf for 7 gold')+'</button>'+state.players.filter(p=>p.listed&&p.id!==id).map(p=>'<button data-buy="'+p.id+'">Buy from '+p.name+' · 7 gold</button>').join('')
 if(menu==='Talk')h=dialogue(state.objects.find(o=>o.id===talk),me)
 if(menu==='Travel'){
  h+='<small>ASTERFALL　/　'+zones[me.z].toUpperCase()+'</small><img class="map" src="'+(art.mapURL?.[me.z]||"art/"+maps[me.z]+".webp")+'"><div class="roads">'+state.objects.filter(o=>o.z===me.z&&o.to!=null).map(o=>go(o.id,zones[o.to])).join('')+'</div>'
  const stone=state.objects.find(o=>o.waystone)
  if(stone)h+=go(stone.id,stoneName(stone))
  if(me.z===1)h+=go(6,'West trail • Asterfall')+go(7,'North • Starwell')
  if(me.z===0)h+=[5,4,0,1,2,3].map((n,i)=>go(n,['Ironwood Forest','Rowan • Forest patrol','Mira • Free healing','Orin • Brew 2 potions for 1 herb','Bram • Upgrade for 2 herbs + '+15*(1+me.gear)+' gold','Nell • Buy potion for 5 gold'][i])).join('')
 }
 if(menu==='Journal')h+=journal(me,state.charge,go)
 if($('#content')._html!==h){$('#content')._html=h;$('#content').innerHTML=h}
}
$('#content').onclick=e=>{
 const d=e.target.closest('button')?.dataset||{}
 if('advance' in d&&state.run)return act('advance',{stage:state.run.stage,mode:state.run.mode,bonus:+d.advance})
 if('equip' in d)return act('equip',{tier:+d.equip})
 if('craft' in d)return act('craft',{recipe:+d.craft})
 if('guide' in d){
  const step=nextStep(me)[2]
  if(step==='Pack')return toggle('Pack')
  if(step==='forge')act('visit',{id:2})
  else if(step==='hunt')act(me.z?'attack':'route',{to:2})
  else if(typeof step==='number'&&me.z===2){
   const dist=o=>Math.hypot(me.x-o.x,me.y-o.y)
   const spot=state.objects.filter(o=>o.z===me.z&&o.node===step&&!o.ready).sort((a,b)=>dist(a)-dist(b))[0]
   if(spot)act('use',{id:spot.id});else note('Wait for a spot to replenish')
  }else if(typeof step==='number')act('route',{to:2})
  else if(me.z===3||me.z===4)act('use',{id:state.objects.find(o=>o.z===me.z&&o.to===me.z+1).id})
  else act('route',{to:3})
  toggle('');return
 }
 if('prey' in d)return act('prey',{value:(me.prey+1)%4})
 if('threshold' in d){const levels=[0,25,42,60];return act('threshold',{value:levels[(levels.indexOf(me.threshold)+1)%4]})}
 if('auto' in d){act('auto',{slot:Number(d.auto)});return}
 if('reply' in d){
  act('reply',{choice:d.reply})
  if(['accept','elder','botany'].includes(d.reply)){menu='';panel()}
  return
 }
 if('menu' in d){menu=d.menu;$('#panel').scrollTop=0;panel();return}
 if('herb' in d){
  const dist=o=>Math.hypot(o.x-me.x,o.y-me.y)
  const herb=state.objects.filter(o=>o.herb).sort((a,b)=>dist(a)-dist(b))[0]
  if(herb)act('use',{id:herb.id})
  else note('Starleaf is regrowing')
 }
 else if(d.go){const n=+d.go;act(n<5&&me.z?'visit':'use',{id:n})}
 else if(d.action)act(d.action)
 else if(d.buy)act('buy',{id:d.buy})
 else return
 menu='';panel()
}
for(const [el,n] of Object.entries({close:'',mini:'Travel',zone:'Travel',profile:'Pack',quest:'Journal',coins:'Market'}))$('#'+el).onclick=()=>toggle(n)
$('#hunt').onclick=()=>act('assist')
$('#config').onclick=()=>toggle('Skills')
$('#chat').onsubmit=e=>{e.preventDefault();const input=$('#chat input');act('chat',{text:input.value});input.value='';input.blur()}
function move(){
 const v=(a,b)=>Number(keys.has(a)||keys.has(b))
 act('move',{slow:keys.has('shift'),x:v('d','arrowright')-v('a','arrowleft'),y:v('s','arrowdown')-v('w','arrowup')})
}
const direction=k=>['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)
window.onkeydown=e=>{
 if(e.key==='Escape'&&menu){e.target.blur();toggle('');return}
 if(!me||e.target.tagName==='INPUT'||e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.key.toLowerCase()
 if(e.repeat)return
 if(k==="shift")keys.add(k)
 if(direction(k)){keys.add(k);move();mark=null}
 if(k==='enter'){e.preventDefault();$('#chat input').focus()}
 if(k==='escape')toggle('')
 if(k==='i')toggle('Pack')
 if(k==='k')toggle('Skills')
 if(k==='m')toggle('Travel')
 if(k==='j')toggle('Journal')
 const a={' ':'attack',q:'cast0','1':'cast1','2':'cast2',t:'assist',e:'use',r:'potion',h:'home',f:'dash'}[k]
 if(a){e.preventDefault();execute(a)}
}
window.onkeyup=e=>{if(keys.delete(e.key.toLowerCase()))move()}
window.onblur=()=>{keys.clear();stick=null;move()}
setInterval(()=>{if(keys.size)move()},220)
function tap(e){
 if(!me)return
 if(menu){toggle('');return}
 const x=e.clientX/zoom+cx,y=e.clientY/zoom+cy
 const hit=state.objects.find(o=>o.z===me.z&&!o.ready&&Math.abs(o.x-x)<(o.type===3?76:o.node%3===0?(o.size||165)*.4:49)&&y>=o.y-(o.size||(o.type===3||o.node%3===0?160:o.waystone?118:99))&&y<=o.y+22)
 if(hit)act('use',{id:hit.id})
 else {act('walk',{x,y});mark={x,y,at:performance.now()}}
}
let stick
canvas.onpointerdown=e=>{
 if(!me||stick)return
 if(e.pointerType==='mouse'||menu)return tap(e)
 canvas.setPointerCapture(e.pointerId)
 stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0}
}
canvas.onpointermove=e=>{
 if(stick?.id!==e.pointerId)return
 const x=e.clientX-stick.x,y=e.clientY-stick.y,d=Math.hypot(x,y)
 if(d<11&&!stick.active)return
 const dx=Math.abs(x)>Math.max(6,d*.38)?Math.sign(x):0
 const dy=Math.abs(y)>Math.max(6,d*.38)?Math.sign(y):0
 if(dx!==stick.dx||dy!==stick.dy)act('move',{x:dx,y:dy})
 Object.assign(stick,{dx,dy,active:true})
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 if(stick?.id!==e.pointerId)return
 if(stick.active)act('move',{x:0,y:0})
 else if(e.type==='pointerup')tap(e)
 stick=null
}
setInterval(()=>{if(stick?.active)act('move',{x:stick.dx,y:stick.dy})},200)
function label(t,x,y,color='#fff'){
 ctx.lineWidth=4;ctx.strokeStyle='#101827';ctx.strokeText(t,x,y);ctx.fillStyle=color;ctx.fillText(t,x,y)
}
function ring(x,y,r,c){
 ctx.beginPath();ctx.ellipse(x,y,r,r*.52,0,0,7);ctx.lineWidth=3;ctx.strokeStyle=c;ctx.stroke()
}
function draw(t){
 requestAnimationFrame(draw)
 if(!me||!art.folk.naturalWidth||!(art[maps[me.z]]).naturalWidth)return
 const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 zoom=Math.max(w/1536,h/1024,Math.min(1.35,Math.max(.82,w/1310)))
 const entities=[...state.objects,...state.players].filter(o=>o.z===me.z)
 const dt=Math.min(.09,(t-lastDraw)/1000);lastDraw=t
 for(const o of entities)if(t>=hitStop||!positions.has(o.id))positions.set(o.id,interpolate(o,positions.get(o.id),dt,t))
 const player=positions.get(id)
 ambience(t,me,player,state.time,state.run)
 const cx0=Math.max(0,Math.min(1536-w/zoom,player.x-w/zoom/2))
 const cy0=Math.max(0,Math.min(1024-h/zoom,(state.run&&h/zoom>670?Math.min(player.y,Math.max(505,player.y-h/zoom*.31+31)):player.y)-h/zoom/2))
 const ease=t-changedAt<120||cx==null?1:1-Math.exp(-dt*17)
 cx=Number.isFinite(cx)?cx+(cx0-cx)*ease:cx0;cy=cy==null?cy0:cy+(cy0-cy)*ease
 const s=dpr*zoom
 ctx.setTransform(s,0,0,s,Math.round(-cx*s),Math.round(-cy*s));ctx.imageSmoothingEnabled=false
 camera(ctx,t)
 const scene=state.run?.stage===5?6:me.z
 if(me.z<=2){
  const actors=entities.filter(o=>o.job!=null||o.type).map(o=>positions.get(o.id))
  const map=me.z===2?ground(ctx,art.greenfields,t,actors,entities.find(o=>o.crossing),state.time)
    :landscape(ctx,art[maps[scene]],me.z,state.raised,t,actors)
  art.region??=[];art.mapURL??=[]
  if(art.region[me.z]!==map){art.region[me.z]=map;art.mapURL[me.z]=map.toDataURL()}
 }else ctx.drawImage(art[maps[scene]],0,0,1536,1024)
 atmosphere(ctx,art,scene,t,state.time,player)
 if(state.run)floor(ctx,art,state.run,t,state.time)
 ctx.textAlign='center';ctx.lineJoin='round';ctx.font='bold 15px system-ui'
 if(mark&&t-mark.at<900)ring(mark.x,mark.y,16,'white')
 for(const {warning:a} of entities)if(a){ctx.beginPath();ctx.arc(a.x,a.y,105,0,7);ctx.lineWidth=4;ctx.strokeStyle='#ff5348';ctx.stroke();ctx.fillStyle='#ed250456';ctx.fill()}
 const layers=entities.concat(cover(me.z))
 for(const o of layers){
  const pos=o.decor?o:positions.get(o.id)
  if(o.decor||o.node!=null&&o.node%3!==2){
   const cell=o.cell??resources[o.node][5],size=o.size||(o.node%3?80:140)
   if(!o.ready)shadow(ctx,art.props,cell%4*128,Math.floor(cell/4)*128,128,128,pos.x,pos.y,size,size,state.time)
   contact(ctx,pos.x,pos.y,size*.38)
  }else if(o.sprite>=0)shadow(ctx,art.folk,o.sprite%3*210,Math.floor(o.sprite/3)*210,210,210,pos.x,pos.y,80,80,state.time)
 }
 footsteps(ctx,player,t,me.z,state.raised)
 for(const o of layers.sort((a,b)=>a.y-b.y)){
  if(o.waystone){
   contact(ctx,o.x,o.y,60)
   waystone(ctx,o,t,me.attuned||me.z===1&&state.raised)
   if(me.target===o.id||Math.hypot(me.x-o.x,me.y-o.y)<215)label(stoneName(o),o.x,o.y-124,'#bbfff1')
   continue
  }
  if(o.node===0||o.node===3){
   oak(ctx,o,t,player,state.time,state.players.find(a=>a.gather?.id===o.id)?.gather)
   if((!me.gather&&Math.hypot(me.x-o.x,me.y-o.y)<(o.grove?86:165)||o.crossing))label(o.ready?o.crossing?'Log crossing · '+Math.ceil((o.ready-state.time)/10)+'s':'Regrowing':o.name,o.x,o.y-(o.ready?38:168),'#fff3bd')
   continue
  }
  if(o.decor){canopy(ctx,art,o,t,player);continue}
  const {x,y}=positions.get(o.id),self=o.id===id,hero=o.job!=null
  const height=o.boss?202:o.type===3?142:o.herb?44:o.type===2?62:74
  const bob=Math.sin(t/360+x)*1.6
  if(me.target===o.id||self)ring(x,y,30,self?'#ffeb96':'#ff705a')
  if(o.gather){
   const u=Math.min(1,(state.time-o.gather.start)/(o.gather.end-o.gather.start))
   ctx.beginPath();ctx.ellipse(x,y,34,17,0,-1.57,-1.57+u*6.28);ctx.lineWidth=4;ctx.strokeStyle='#7affa3';ctx.stroke()
  }
  if(o.node!=null){
   ctx.save()
   if(o.node%3===0&&Math.abs(player.x-x)<82&&player.y<y&&player.y>y-142)ctx.globalAlpha=.48
   drawNode(ctx,art,o,t,state.time)
   ctx.restore()
   if(!me.gather&&(Math.hypot(me.x-x,me.y-y)<200||me.target===o.id))label(o.ready?'Regrowing':o.name,x,y-(o.node%3===0?142:o.node%3===1?82:36),'#f8f4cd')
   continue
  }
  if(o.sprite!==-1){
   contact(ctx,x,y,height*.42)
   if(hero||o.type){
    actor(ctx,art,o,positions.get(o.id),positions,t,state.time+Math.max(0,Math.min(.5,(t-snapshotTime)/100)),fx)
    const node=o.gather&&state.objects.find(n=>n.id===o.gather.id)
    if(node)harvestPose(ctx,art,positions.get(o.id),node,o.gather,state.time+Math.min(.5,(t-snapshotTime)/100))
    if(o.bosses)ctx.drawImage(art.echo_bat,x+27,y-70+Math.sin(t/160)*6,48,48)
   }else if(o.herb){
    const im=art['consumables-herb-v2']
    ctx.drawImage(im,0,0,im.width/3,im.height/3,x-22,y-42-bob,44,44)
   }else{
    const j=o.sprite
    if(o.id===2){
     const u=t/1450%1
     if(u<.36)for(let i=0;i<9;i++){
      ctx.fillStyle=i%2?'#ff8b3e':'#ffe6a5'
      ctx.fillRect(x-30+Math.cos(i*13)*u*97,y-11-u*(90+7*i),4,4)
     }
    }
    ctx.drawImage(art.folk,j%3*210,Math.floor(j/3)*210,210,210,x-40,y-76-bob+(o.id===2?5*Math.max(0,1-t%1450/240):0),80,80)
   }
  }
  if(o.secret)prop(ctx,art.props,11,x,y,52)
  if(!hero&&!o.type&&o.herb&&Math.hypot(me.x-x,me.y-y)>260)continue
  if(!hero&&o.sprite!==-1&&!o.type&&!o.herb&&o.id!==4&&o.id!==1&&Math.hypot(me.x-x,me.y-y)>390)continue
  if(o.type&&o.hp===o.max&&me.target!==o.id&&!o.hunting&&Math.hypot(me.x-x,me.y-y)>370)continue
  const ty=y-(o.sprite===-1?18:height+10)
  label(o.name,x,ty,hero?(self?'#fff5b0':'#aaf4ff'):o.type?'#fff0de':'#ffdf8a')
  if(o.hp!=null&&(hero||o.hunting||o.hp!==o.max||o.id===me.target)){
   ctx.fillStyle='#101625';ctx.fillRect(x-26,ty+3,52,7);ctx.fillStyle=o.type?'#ed5656':'#66eaba';ctx.fillRect(x-25,ty+4,50*o.hp/o.max,5)
  }
  if(!me.z&&(o.id===4&&me.elderQuest!==3||o.id===1&&me.herbal!==2)){
   const offer=o.id===4?!me.quest||me.quest===2&&!me.elderQuest:!me.herbal
   const ready=o.id===4?me.quest===1&&me.patrol>=3||me.elderQuest===2:me.herbs>=2
   label(offer?'!':'?',x,ty-22,offer||ready?'#ffdc45':'#bbc7ce')
  }
 }
 light(ctx,me.z,player,t,cx,cy,w/zoom,h/zoom)
 effects(ctx,art,t,me.z)
 for(let i=fx.length-1;i>=0;i--){
  const f=fx[i],u=(t-f.start)/640
  if(u>1){fx.splice(i,1);continue}
  const color=typeof f.fx==='string'?'#ff8b79':f.special?'#84f6ff':'#ffec8c'
  sparks(ctx,f,u,color)
  ctx.font=f.critical?'bold 30px Georgia':'bold 20px Georgia';label((f.critical?'✦ ':'−')+f.amount,f.b.x+40,f.b.y-14-u*48,color)
 }
 if(t-changedAt<480){ctx.fillStyle='rgba(6,13,22,'+Math.max(0,Math.min(1,1-(t-changedAt)/480))+')';ctx.fillRect(0,0,1536,1024)}
 if(t%120<dt*1000)minimap($('#mini').getContext('2d'),art,me.z,entities,me)
 if(state.run)intro(ctx,state.run,state.time,canvas.width,canvas.height)
 if(stick?.active){
  ctx.setTransform(dpr,0,0,dpr,0,0)
  const {x,y,dx,dy}=stick
  for(const [a,b,r] of [[x,y,42],[x+dx*19,y+dy*19,18]]){
   ctx.beginPath();ctx.arc(a,b,r,0,7);ctx.fillStyle='#10203988';ctx.fill()
   ctx.strokeStyle='#ffe2a1';ctx.lineWidth=2;ctx.stroke()
  }
 }
}
requestAnimationFrame(draw)
