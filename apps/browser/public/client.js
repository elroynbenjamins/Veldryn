const $=s=>document.querySelector(s), canvas=$('canvas'),ctx=canvas.getContext('2d')
const jobs=['Ironwarden','Wayfinder','Hexweaver'],powers=['Citadel Slam · Restore 35 HP on impact','Windshot · Stun your target for 2.4s','Arcane Needle · Deal triple damage']
let job=1,token=localStorage.veldryn||'',id,me,state,zoom,cx,cy,mark,menu='',lastZone
const positions=new Map(),fx=[],keys=new Set(),art={}
for(const name of ['folk','town','forest','ironwood_wolf','field_wisp','ancient_treant','echo_bat','consumables-herb-v2']){
 const img=new Image();img.src='art/'+name+'.webp';art[name]=img
}
function pick(n){
 job=n;$('#spec').textContent=powers[n]
 $('#classes').innerHTML=jobs.map((j,i)=>'<button type="button" class="'+(n===i?'selected':'')+'"><i style="background-position:'+i*50+'% 0"></i>'+j+'</button>').join('')
 $('#classes').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>pick(i))
}
pick(job)
function note(text){
 const el=document.createElement('div');el.textContent=text;$('#notices').append(el);setTimeout(()=>el.remove(),3000)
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
    if(m.chat)log(m.chat)
    if(m.msg)note(m.msg)
    if(m.fx!=null&&m.z===me?.z){
     const a=positions.get(m.from),b=positions.get(m.fx)
     if(a&&b)fx.push({...m,a:{...a},b:{...b},start:performance.now()})
    }
    if(m.players){
     state=m;me=m.players.find(p=>p.id===id)
     if($('#hud').hidden){$('#login').hidden=true;$('#hud').hidden=false;setup()}
     if(lastZone!==me.z){positions.clear();mark=null;fx.length=0;lastZone=me.z;menu='';panel()}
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
 $('#face').style.backgroundPosition=me.job*50+'% 0'
 const buttons=[['blade_flurry','Attack','Space','attack'],[['citadel_slam','windshot','arcane_needle'][me.job],powers[me.job],'Q','skill'],['beacon_of_hope','Dodge','F','dash'],['consumables-potion-v2','Potion','R','potion'],['companions','Interact','E','use'],['sanctuary','Recall to town','H','home']]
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
 if(kind==='use'&&!me.z){
  const d=o=>Math.hypot(me.x-o.x,me.y-o.y)
  const npc=state.objects.filter(o=>!o.z).sort((a,b)=>d(a)-d(b))[0]
  if([1,2,3].includes(npc.id))return toggle(npc.name)
 }
 const target=state.objects.find(o=>o.id===me.target&&o.type)
 act(kind,target&&['skill','attack'].includes(kind)?{id:target.id}:{})
}
function objective(){
 if(!me.quest)return ['Forest patrol','Meet Captain Rowan in Asterfall',4]
 if(me.quest===1)return me.kills>=3?['Claim your reward','Return to Captain Rowan',4]:['Forest patrol · '+me.kills+'/3',me.z?'Defeat forest creatures':'Cross the eastern bridge',me.z?null:5]
 return ['The Starwell · '+state.charge+'/5',state.charge===5?'Defeat the Elder of Thorns':'Hunt together in Ironwood',me.z?7:5]
}
function update(){
 $('#who').textContent=me.name+' · Lv '+me.lvl
 $('#health b').style.width=100*me.hp/me.max+'%';$('#health span').textContent=me.hp+' / '+me.max
 $('#xp b').style.width=me.xp/me.lvl+'%'
 const set=(sel,h)=>{if($(sel).innerHTML!==h)$(sel).innerHTML=h}
 set('#zone',(me.z?'Ironwood Forest':'Asterfall')+'<small>● '+state.players.length+' online　·　'+(me.z?'Wilds':'Safe zone')+'</small>')
 set('#coins',img('gold-coins')+' '+me.gold)
 const [title,desc]=objective()
 set('#quest','<strong>✦ '+title+'</strong>'+desc)
 $('#potion').textContent=me.pots
 for(const [sel,time] of [['#skill',me.cool],['#dash',me.dash]])$(sel).textContent=time>state.time?Math.ceil((time-state.time)/10):''
 if(menu)panel()
}
function toggle(name){menu=menu===name?'':name;panel()}
function panel(){
 $('#panel').hidden=!menu
 if(!menu)return
 let h='<h2>'+menu+'</h2>'
 const go=(i,t)=>'<button data-go="'+i+'">'+t+'　›</button>'
 if(menu==='Pack')h+=jobs[me.job]+' · Level '+me.lvl+'<p>'+me.xp+' / '+100*me.lvl+' XP　•　Gear +'+me.gear+'</p>'+img('gold-coins')+' '+me.gold+' gold　'+img('consumables-herb-v2')+' '+me.herbs+' Starleaf<p>'+me.pots+' potions　•　'+me.bosses+' Elders defeated</p>'+powers[me.job]+'<p>'+(me.bosses?'Echo bat • Following':'Defeat the Elder to earn an echo bat.')+'</p>'
 if(menu==='Market')h+='Realm exchange · '+me.gold+' gold<p>'+me.herbs+' Starleaf in your pack. Offers last while online.</p><button data-action="list">'+(me.listed?'Withdraw listing':'List one Starleaf for 7 gold')+'</button>'+state.players.filter(p=>p.listed&&p.id!==id).map(p=>'<button data-buy="'+p.id+'">Buy from '+p.name+' · 7 gold</button>').join('')
 for(const o of state.objects)if(o.name===menu){
  const offer=['','Brew two potions for one Starleaf','Upgrade gear for two Starleaf and '+15*(me.gear+1)+' gold','Buy one potion for five gold'][o.id]
  h+='<p>You have '+me.herbs+' Starleaf and '+me.gold+' gold.</p>'+go(o.id,offer)
 }
 if(menu==='Travel')h+=me.z?go(6,'West trail • Asterfall')+go(7,'North • Starwell'):'<p>Choose a destination to walk there.</p>'+[5,4,0,1,2,3].map((n,i)=>go(n,['Ironwood Forest','Rowan • Forest patrol','Mira • Free healing','Orin • Brew 2 potions for 1 herb','Bram • Upgrade for 2 herbs + '+15*(1+me.gear)+' gold','Nell • Buy potion for 5 gold'][i])).join('')
 if(menu==='Journal'){
  const [title,desc,n]=objective()
  h+='<strong>'+title+'</strong><p>'+desc+'</p>'+(n===null?'<button data-action="attack">Hunt nearest</button>':go(n,'Track objective'))+'<p>Starwell · '+state.charge+'/5 creatures. At five, fight the Elder in northern Ironwood. Dodge red rings with F.</p><p>Click to move or use WASD. E interacts. Space attacks. Q casts your skill. R drinks a potion. H returns home.</p>'
 }
 if($('#content').innerHTML!==h)$('#content').innerHTML=h
}
$('#content').onclick=e=>{
 const d=e.target.dataset
 if(d.go){const n=+d.go;if(n===4&&me.z){act('home');note('Tap Rowan to continue')}else act('use',{id:n})}
 else if(d.action)act(d.action)
 else if(d.buy)act('buy',{id:d.buy})
 else return
 menu='';panel()
}
for(const [el,n] of Object.entries({close:'',zone:'Travel',profile:'Pack',quest:'Journal',coins:'Market'}))$('#'+el).onclick=()=>toggle(n)
$('#chat').onsubmit=e=>{e.preventDefault();const input=$('#chat input');act('chat',{text:input.value});input.value='';input.blur()}
function move(){
 const v=(a,b)=>Number(keys.has(a)||keys.has(b))
 act('move',{x:v('d','arrowright')-v('a','arrowleft'),y:v('s','arrowdown')-v('w','arrowup')})
}
const direction=k=>['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)
window.onkeydown=e=>{
 if(!me||e.target.tagName==='INPUT'||e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.key.toLowerCase()
 if(e.repeat)return
 if(direction(k)){keys.add(k);move();mark=null}
 if(k==='enter'){e.preventDefault();$('#chat input').focus()}
 if(k==='escape')toggle('')
 if(k==='i')toggle('Pack')
 const a={' ':'attack',q:'skill',e:'use',r:'potion',h:'home',f:'dash'}[k]
 if(a){e.preventDefault();execute(a)}
}
window.onkeyup=e=>{if(keys.delete(e.key.toLowerCase()))move()}
window.onblur=()=>{keys.clear();move()}
setInterval(()=>{if(keys.size)move()},220)
canvas.onpointerdown=e=>{
 if(!me)return
 if(menu){toggle('');return}
 const x=e.clientX/zoom+cx,y=e.clientY/zoom+cy
 const hit=state.objects.find(o=>o.z===me.z&&Math.abs(o.x-x)<(o.type===3?76:49)&&y>=o.y-(o.type===3?160:99)&&y<=o.y+22)
 if(hit&&[1,2,3].includes(hit.id))toggle(hit.name)
 else if(hit)act('use',{id:hit.id})
 else {act('walk',{x,y});mark={x,y,at:performance.now()}}
}
function label(t,x,y,color='#fff'){
 ctx.lineWidth=4;ctx.strokeStyle='#101827';ctx.strokeText(t,x,y);ctx.fillStyle=color;ctx.fillText(t,x,y)
}
function ring(x,y,r,c){
 ctx.beginPath();ctx.ellipse(x,y,r,r*.52,0,0,7);ctx.lineWidth=3;ctx.strokeStyle=c;ctx.stroke()
}
function draw(t){
 requestAnimationFrame(draw)
 if(!me||!art.folk.naturalWidth||!(me.z?art.forest:art.town).naturalWidth)return
 const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 zoom=Math.max(w/1536,h/1024,Math.min(1.35,Math.max(.82,w/1310)))
 const entities=[...state.objects,...state.players].filter(o=>o.z===me.z)
 for(const o of entities){
  const a=positions.get(o.id)||{x:o.x,y:o.y}
  a.walk=Math.hypot(o.x-a.x,o.y-a.y)>2;a.x+=(o.x-a.x)*.32;a.y+=(o.y-a.y)*.32;positions.set(o.id,a)
 }
 const player=positions.get(id)
 cx=Math.max(0,Math.min(1536-w/zoom,player.x-w/zoom/2))
 cy=Math.max(0,Math.min(1024-h/zoom,player.y-h/zoom/2))
 const s=dpr*zoom
 ctx.setTransform(s,0,0,s,-cx*s,-cy*s);ctx.imageSmoothingEnabled=false
 ctx.drawImage(me.z?art.forest:art.town,0,0,1536,1024)
 ctx.fillStyle='rgba(15,24,85,'+(.03+.24*(1-Math.cos(state.time/1100)))+')';ctx.fillRect(0,0,1536,1024)
 ctx.textAlign='center';ctx.lineJoin='round';ctx.font='bold 15px system-ui'
 for(let i=0;i<60;i++){
  ctx.fillStyle='rgba(255,244,154,'+(.5+.45*Math.sin(i+t/420))+')'
  ctx.fillRect((i*379+t/55)%1536,(i*257+t/89)%1024,3,3)
 }
 if(mark&&t-mark.at<900)ring(mark.x,mark.y,16,'white')
 for(const {warning:a} of entities)if(a){ctx.beginPath();ctx.arc(a.x,a.y,105,0,7);ctx.lineWidth=4;ctx.strokeStyle='#ff5348';ctx.stroke();ctx.fillStyle='#ed250456';ctx.fill()}
 for(const o of entities.sort((a,b)=>a.y-b.y)){
  const {x,y,walk}=positions.get(o.id),self=o.id===id,hero=o.job!=null
  const height=o.type===3?142:o.herb?44:74
  const strike=fx.find(f=>f.from===o.id&&t-f.start<220)
  const recoil=fx.find(f=>f.fx===o.id&&t-f.start<160)
  const kick=strike?Math.sin((t-strike.start)/220*Math.PI)*10:0
  const bob=walk?Math.abs(Math.sin(t/75))*7:Math.sin(t/360+x)*1.6
  if(me.target===o.id||self)ring(x,y,30,self?'#ffeb96':'#ff705a')
  if(o.sprite!==-1){
   ctx.fillStyle='#14172c65';ctx.beginPath();ctx.ellipse(x,y,height*.32,8,0,0,7);ctx.fill()
   ctx.save()
   if(strike)ctx.translate(Math.sign(strike.b.x-strike.a.x)*kick,-kick*.5)
   if(recoil)ctx.translate(Math.sign(recoil.b.x-recoil.a.x)*5,0)
   if(o.type||o.herb){
    const im=art[o.herb?'consumables-herb-v2':['','ironwood_wolf','field_wisp','ancient_treant'][o.type]]
    if(o.herb)ctx.drawImage(im,0,0,im.width/3,im.height/3,x-22,y-42-bob,44,44)
    else ctx.drawImage(im,0,im.height*.16,im.width,im.height*.69,x-height*.65,y-height-bob,height*1.3,height)
   }else{
    const j=o.job??o.sprite
    ctx.drawImage(art.folk,j%3*210,Math.floor(j/3)*210,210,210,x-40,y-76-bob,80,80)
    if(o.bosses)ctx.drawImage(art.echo_bat,x+27,y-70+Math.sin(t/160)*6,48,48)
   }
  }
  if(o.sprite!==-1)ctx.restore()
  const ty=y-(o.sprite===-1?18:height+10)
  label(o.name,x,ty,hero?(self?'#fff5b0':'#aaf4ff'):o.type?'#fff0de':'#ffdf8a')
  if(o.hp!=null){
   ctx.fillStyle='#101625';ctx.fillRect(x-26,ty+3,52,7);ctx.fillStyle=o.type?'#ed5656':'#66eaba';ctx.fillRect(x-25,ty+4,50*o.hp/o.max,5)
  }
  if(o.id===4&&me.quest<2)label(me.quest?'?':'!',x,ty-22,'#ffdc45')
 }
 for(let i=fx.length-1;i>=0;i--){
  const f=fx[i],u=(t-f.start)/640
  if(u>1){fx.splice(i,1);continue}
  const color=typeof f.fx==='string'?'#ff8b79':f.special?'#84f6ff':'#ffec8c'
  if(u<.36){
   ctx.strokeStyle=color;ctx.lineWidth=f.special?7:3;ctx.beginPath();ctx.moveTo(f.a.x,f.a.y-34);ctx.lineTo(f.b.x,f.b.y-34);ctx.stroke()
   ctx.beginPath();ctx.arc(f.b.x,f.b.y-34,6+u*85,0,Math.PI*2);ctx.stroke()
  }
  ctx.font='bold 25px Georgia';label('−'+f.amount,f.b.x+40,f.b.y-14-u*48,color)
 }
}
requestAnimationFrame(draw)
