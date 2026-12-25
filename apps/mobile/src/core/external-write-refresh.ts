/**
 * After a mode's own server function changed the save (chest, sale, reward), the app must reload the game.
 * That reload is refused while a gameplay command is running, so it is retried for a short while.
 * It never throws: the server already holds the result, and the next normal load shows it.
 */
export async function refreshAfterModeWrite(refresh:()=>Promise<unknown>,wait:(ms:number)=>Promise<void>=ms=>new Promise(done=>setTimeout(done,ms)),delays:readonly number[]=[400,1200,2500,5000]):Promise<boolean>{
 for(let attempt=0;;attempt++){
  try{await refresh();return true;}
  catch{if(attempt>=delays.length)return false;await wait(delays[attempt]);}
 }
}
