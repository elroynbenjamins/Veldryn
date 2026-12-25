import {AppState} from 'react-native';

// Run once when the app is visible, then optionally repeat until it leaves the foreground.
// An asynchronous result can use isCurrent() to discard work from an earlier visit.
export function runWhileForeground(task:(isCurrent:()=>boolean)=>void,intervalMs?:number){
  let generation=0,visible=false;
  let timer:ReturnType<typeof setInterval>|undefined;
  function stop(){
    visible=false;
    generation++;
    if(timer!==undefined){clearInterval(timer);timer=undefined;}
  }
  function start(){
    if(visible)return;
    visible=true;
    const visit=generation;
    const run=()=>{if(visible&&generation===visit&&(AppState.currentState==='active'||AppState.currentState==null))task(()=>visible&&generation===visit&&(AppState.currentState==='active'||AppState.currentState==null));};
    if(intervalMs!==undefined)timer=setInterval(run,intervalMs);
    run();
  }
  const listener=AppState.addEventListener('change',status=>{
    if(status==='active')start();else stop();
  });
  if(AppState.currentState==='active'||AppState.currentState==null)start();
  return ()=>{stop();listener.remove();};
}

// Run at each known time, only while the app is visible. nextAtMs is asked again after every
// run and foreground return; a time that passes in the background is left to the caller's own
// foreground refresh. The random extra delay keeps every phone from asking in the same second.
export function runAtWhileForeground(task:(isCurrent:()=>boolean)=>void,nextAtMs:()=>number|undefined,spreadMs=0){
  let timer:ReturnType<typeof setTimeout>|undefined,generation=0;
  const visible=()=>AppState.currentState==='active'||AppState.currentState==null;
  function stop(){
    generation++;
    if(timer!==undefined){clearTimeout(timer);timer=undefined;}
  }
  function waitUntil(dueMs:number){
    const visit=generation;
    // A single timer cannot wait longer than 2^31-1 ms, so long waits continue here.
    timer=setTimeout(()=>{
      timer=undefined;
      if(!visible())return;
      if(Date.now()<dueMs){waitUntil(dueMs);return;}
      task(()=>generation===visit&&visible());
      start();
    },Math.min(Math.max(0,dueMs-Date.now()),2_147_483_647));
  }
  function start(){
    if(timer!==undefined||!visible())return;
    const at=nextAtMs();
    if(at!==undefined)waitUntil(at+Math.ceil(Math.random()*spreadMs));
  }
  const listener=AppState.addEventListener('change',status=>{if(status==='active')start();else stop();});
  start();
  return ()=>{stop();listener.remove();};
}
