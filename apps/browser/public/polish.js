// Presentation layer: banners, bar trails, cooldown cues, tooltips and screen feedback.
// Reads the snapshots the client already has. It never sends actions or changes game state.
import {zones} from './atlas.js'
import {manaCost} from './kits.js'
const $=s=>document.querySelector(s)
let last=null,bannerTimer=0

// Title screen: drifting motes over the town painting.
const motes=$('#motes')
if(motes)for(let i=0;i<26;i++){
 const m=document.createElement('span'),r=n=>((i*9301+n*49297)%233280)/233280
 m.style.cssText='left:'+(r(1)*100).toFixed(1)+'%;--size:'+(2+Math.round(r(2)*3))+'px;--sway:'+Math.round(r(3)*90-45)+'px;--time:'+(13+r(4)*15).toFixed(1)+'s;animation-delay:-'+(r(5)*28).toFixed(1)+'s'
 motes.append(m)
}

function replay(el,name){
 el.classList.remove(name);void el.offsetWidth;el.classList.add(name)
}
export function banner(title,sub,tone=''){
 const el=$('#banner')
 el.innerHTML='<span class="sub"></span><span class="title"></span><span class="rule"></span>'
 el.children[0].textContent=sub;el.children[1].textContent=title
 el.className=tone;replay(el,'show')
 clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>el.classList.remove('show'),3400)
}

// Target nameplate with a trailing damage bar.
export function nameplate(o,time){
 const el=$('#enemy')
 if(el._target!==o.id||!el.firstChild?.className){
  el._target=o.id
  el.innerHTML='<span class="name"></span><span class="bar"><u></u><span class="fill"></span><span class="count"></span></span><span class="status"></span>'
 }
 const [name,bar,status]=el.children,pct=100*o.hp/o.max+'%'
 el.classList.toggle('elite',!!o.boss||o.type===3)
 if(name.textContent!==o.name)name.textContent=o.name
 bar.children[0].style.width=pct;bar.children[1].style.width=pct
 bar.children[2].textContent=o.hp+' / '+o.max
 const text=(o.dot?'✧　':'')+(o.stun>time?'Stunned':'')
 if(status.textContent!==text)status.textContent=text
}

export function hud(me,state){
 const grade=$('#grade'),health=$('#health'),run=state.run
 if(!health.querySelector('u'))health.prepend(document.createElement('u'))
 health.firstChild.style.width=100*me.hp/me.max+'%'
 const low=me.hp>0&&me.hp<me.max*.3
 health.classList.toggle('low',low);grade.classList.toggle('low',low)
 const cds=[0,1,2].map(i=>Math.max(0,(me.cds[i]||0)-state.time))
 for(let i=0;i<3;i++){
  const b=$('#cast'+i)?.parentNode
  if(!b)continue
  b.classList.toggle('starved',me.focus<manaCost[i])
  if(last&&last.id===me.id&&last.cds[i]>0&&!cds[i])replay(b,'ready')
 }
 const quest=$('#quest').textContent
 if(last&&last.id===me.id){
  if(me.hp<last.hp){
   grade.style.setProperty('--hit',Math.min(1,.35+(last.hp-me.hp)/me.max*4).toFixed(2))
   replay(grade,'hurt');replay($('#profile'),'struck')
  }
  if(me.lvl>last.lvl){banner('Level '+me.lvl,'LEVEL UP','gold');replay(grade,'glory')}
  else if(me.xp!==last.xp)replay($('#xp'),'gain')
  if(me.gold!==last.gold)replay($('#coins'),'bump')
  if(quest!==last.quest)replay($('#quest'),'fresh')
 }
 if(!run&&(!last||last.id!==me.id||last.z!==me.z||last.run))banner(zones[me.z],me.z?'THE WILDS':'SANCTUARY')
 last={id:me.id,hp:me.hp,lvl:me.lvl,xp:me.xp,gold:me.gold,z:me.z,run:!!run,cds,quest}
}

// Rich tooltips replace native title bubbles on the HUD.
const tip=$('#tip')
function describe(el){
 if(el.title){el.dataset.tip=el.title;el.removeAttribute('title')}
 const [name,...rest]=el.dataset.tip.split(' • '),key=el.querySelector('em')?.textContent
 tip.innerHTML=(key?'<kbd></kbd>':'')+'<span class="name"></span>'+rest.map(()=>'<span class="line"></span>').join('')
 tip.querySelector('.name').textContent=name
 if(key)tip.querySelector('kbd').textContent=key
 tip.querySelectorAll('.line').forEach((line,i)=>line.textContent=rest[i])
 tip.hidden=false
 const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight
 const above=r.top>h+18
 tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px'
 tip.style.top=(above?r.top-h-10:r.bottom+10)+'px'
}
const tipped=e=>e.target.closest?.('#hud [title],#hud [data-tip]')
document.addEventListener('pointerover',e=>{
 const el=e.pointerType==='mouse'&&tipped(e)
 if(el)describe(el);else tip.hidden=true
})
document.addEventListener('focusin',e=>{
 const el=tipped(e)
 if(el?.matches(':focus-visible'))describe(el)
})
for(const type of ['focusout','pointerdown','keydown'])document.addEventListener(type,()=>{tip.hidden=true})
