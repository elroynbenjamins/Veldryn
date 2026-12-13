// Original Web Audio cues. Start only after a gesture.
const groups=['Music','Effects','Ambience','Interface']
const levels=[18,42,22,32].map((v,i)=>Number(localStorage['mix'+i]??v))
let audio,buses,noise,beat=0,next=0,step=0,lastTool='',lastZone
export function settings(){
 return groups.map((name,i)=>'<label style="display:block;margin:16px 0">'+name+' <input type="range" min="0" max="100" data-mix="'+i+'" value="'+levels[i]+'"></label>').join('')+'<p>Set a channel to zero to mute it. Your browser saves these settings.</p>'
}
document.addEventListener('input',e=>{
 const i=e.target.dataset.mix
 if(i==null)return
 localStorage['mix'+i]=levels[i]=Number(e.target.value)
 buses?.[i].gain.setTargetAtTime(levels[i]/100,audio.currentTime,.025)
})
function unlock(){
 if(!window.AudioContext)return
 if(!audio){
  audio=new AudioContext()
  buses=levels.map(n=>{const b=audio.createGain();b.gain.value=n/100;b.connect(audio.destination);return b})
  noise=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate)
  const data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 }
 if(audio.state==='suspended')audio.resume()
}
window.addEventListener('keydown',unlock)
window.addEventListener('pointerdown',unlock)
function sound(bus,f,end,duration,volume,wave='sine',delay=0){
 if(!audio||!levels[bus]||document.hidden)return
 const g=audio.createGain(),t=audio.currentTime+delay
 const src=wave==='noise'?audio.createBufferSource():audio.createOscillator()
 if(wave==='noise'){
  src.buffer=noise
  const filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=f
  src.connect(filter);filter.connect(g)
 }else{
  src.type=wave;src.frequency.setValueAtTime(f,t);src.frequency.exponentialRampToValueAtTime(end,t+duration);src.connect(g)
 }
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(duration/5,.04))
 g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 g.connect(buses[bus]);src.start(t);src.stop(t+duration+.01)
}
document.addEventListener('click',e=>{if(e.target.closest('button'))sound(3,650,410,.1,.13,'triangle')})
export function cue(m,p,actors){
 if(!audio||!p||m.z!==p.z)return
 if(m.fx!=null){
  const job=actors?.find(a=>a.id===m.from)?.job
  if(job==null||job===0)sound(1,job===0?215:135,48,.23,.32,'triangle')
  else sound(1,[0,940,255,620][job],[0,280,790,925][job],.19,.13,'triangle')
  sound(1,job===1?6000:2250,1,.13,.24,'noise')
  if(m.critical)sound(1,1450,1110,.44,.17)
 }
 const notes={attune:[392,587,784,988,1175],enter:[146,110],boss:[110,73,55],harvest:[620,835],forge:[1320,880,1760],heal:[523,784],hot:[440,660],shield:[267,534],level:[392,494,587,784],chest:[294,440,587,740,880],fall:[165,98]}[m.effect]
 notes?.forEach((n,i)=>sound(1,n,n*.997,n<180?1.1:.51,.15,'triangle',i*.102))
}
export function ambience(t,p,pos,clock,run){
 if(!audio||audio.state!=='running')return
 if(lastZone!==p.z){lastZone=p.z;next=0;beat=0}
 const cave=p.z>=3
 if(run?.phase===2&&beat<16){beat=16;next=0;sound(1,182,52,1.3,.24,'triangle')}
 if(t>next){
  const i=beat++%8,n=[1,1.5,2,2.25,1.25,1.5,1.875,1.5][i]*[147,130.81,164.81,98,110,73.42][p.z]
  next=t+(run?.phase===2?310:run?.stage===5?420:870)
  sound(0,n,n,2.45,.115,'triangle')
  if(i%4===0)sound(0,n/2,n/2,3.8,.14)
  sound(2,p.z===2?Math.max(470,2500-Math.abs(p.x-1120)*3):cave?340:760,1,2.9,.13,'noise')
  if(!cave&&i===5)for(let k=0;k<3;k++)sound(2,1550+k*150,2400,.14,.045,'sine',k*.17)
 }
 if(pos.walk&&t>step){step=t+208;sound(1,cave?2150:1140,1,.12,.19,'noise')}
 const g=p.gather
 if(g){
  const key=g.start+':'+Math.floor((clock-g.start)/(g.end-g.start)*(g.tool===2?1:3))
  if(key!==lastTool){
   lastTool=key
   sound(1,[148,1450,460][g.tool],[79,1250,92][g.tool],.32,.19,'triangle')
   sound(1,g.tool===2?3300:1980,1,.2,.29,'noise')
  }
 }
}
