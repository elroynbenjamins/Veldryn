import {prop} from './atlas.js'
import {roles} from './kits.js'
export function party(state){
 const el=document.querySelector('#party')
 el.hidden=!state.run
 if(!state.run)return
 const html=state.players.filter(a=>a.ai).map(a=>'<div>'+a.name+'　'+roles[a.job]+'<meter max="'+a.max+'" value="'+a.hp+'"></meter></div>').join('')
 if(el.innerHTML!==html)el.innerHTML=html
}
export function summary(r){
 const next=(text,bonus=0)=>'<button data-advance="'+bonus+'">'+text+'　›</button>'
 const home='<button data-action="home">Return to Asterfall</button>'
 const title='<small>ROOTBOUND VAULT　/　'+(r.stage+1)+' OF 6</small><h2>'+r.name+'</h2>'
 if(r.mode==='lost')return title+'The roots reclaimed the vault.'+home
 if(r.mode==='clear')return title+(r.stage===1?'<p>Choose your path</p>'+next('Lantern hollow · Fight for an extra mark',1)+next('Hidden spring · Restore the party'):next('Continue deeper'))
 if(r.mode==='chest')return title+next('Open the heartwood chest')
 if(r.mode==='won')return title+'<article><strong class="tier3">Heartwood signet　·　Epic</strong><p>+15 attack　+45 maximum health<br>Duplicate signets yield 4 dust.</p>+'+r.marks+' marks　+90 gold　+225 XP</article><p>'+r.elapsed+' seconds　•　'+r.damage+' damage<br>'+r.healed+' direct healing　•　3 AI companions</p><button data-menu="Pack">Inspect equipment</button>'+home
 return title+'<p>Fight alongside three AI companions. Move out of the red ground or press F to evade. T toggles combat assistance.</p>'+home
}
export function floor(c,art,r,t,time){
 const h=r.hazard
 if(r.stage===2)for(let i=0;i<8;i++)prop(c,art.props,r.bonus?7:3,767+Math.cos(i*.785)*432,530+Math.sin(i*.785)*269,98)
 if(r.stage===3||r.stage===4)for(let i=0;i<6;i++)prop(c,art.props,r.stage===3?7:1,315+(i%2)*894,346+Math.floor(i/2)*216,135)
 for(const x of [342,1185])prop(c,art.props,13,x,544+Math.sin(t/110)*3,82)
 if(h){
  c.save();c.beginPath()
  if(h.band)c.rect(h.x-72,260,144,640)
  else c.arc(h.x,h.y,132,0,Math.PI*2)
  c.strokeStyle='#ffba73';c.lineWidth=4;c.stroke()
  c.clip();c.fillStyle='#ff283a';c.globalAlpha=.6-(h.at-time)/45;c.fill()
  c.strokeStyle='#ffb08d';c.lineWidth=2
  for(let i=-500;i<550;i+=26){c.beginPath();c.moveTo(h.x+i,250);c.lineTo(h.x+i-350,900);c.stroke()}
  c.restore()
 }
 if(r.mode==='won'||r.mode==='chest')prop(c,art.props,r.mode==='won'?12:11,764,508+Math.sin(t/250)*5,125)
}
export function intro(c,r,time,w,h){
 if(r.mode!=='intro')return
 c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=Math.min(1,(r.until-time)/5)
 c.fillStyle='#05091c99';c.fillRect(0,0,w,h)
 c.fillStyle='#030717';c.fillRect(0,0,w,h*.15);c.fillRect(0,h*.85,w,h*.15)
 c.fillStyle='#ffe2a0';c.font='bold '+Math.round(w*.041)+'px Georgia';c.fillText(r.name,w/2,h*.46)
 c.font='bold '+Math.max(14,Math.round(w*.016))+'px Georgia';c.fillText('ROOTBOUND VAULT   /   '+(r.stage+1)+'   •   3 AI COMPANIONS',w/2,h*.55)
 c.restore()
}
