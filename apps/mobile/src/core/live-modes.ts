/**
 * Hidden game modes the server has opened for the signed-in account (testers first, later everyone).
 * The answer arrives with the normal game load, so an ordinary player's app never asks for it separately.
 * Party Events are not listed: they live on the Party screen, whose own status answer follows the same list.
 * It only decides whether a menu entry is shown; every mode's own server function checks access again.
 */
export type LiveMode='world_boss'|'player_market';
const KNOWN:readonly LiveMode[]=['world_boss','player_market'];
const NONE:readonly LiveMode[]=Object.freeze([]) as readonly LiveMode[];
let current:{accountId:string;modes:readonly LiveMode[]}={accountId:'',modes:NONE};
const listeners=new Set<()=>void>();

/** Call with every full game load (GET). A load without the field means: nothing is open for this account.
 * Unknown (the server could not read the list) keeps the last answer for the same account. */
export function rememberLiveModes(accountId:string,payload:unknown):void{
 if(current.accountId===accountId&&(payload as {liveModesUnknown?:unknown}|null)?.liveModesUnknown===true)return;
 const raw=payload&&typeof payload==='object'?(payload as {liveModes?:unknown}).liveModes:undefined;
 const modes=Array.isArray(raw)?KNOWN.filter(mode=>raw.includes(mode)):NONE;
 if(current.accountId===accountId&&current.modes.length===modes.length&&modes.every((mode,index)=>mode===current.modes[index]))return;
 current={accountId,modes:modes.length?modes:NONE};
 listeners.forEach(listener=>listener());
}
export function liveModesFor(accountId:string|undefined):readonly LiveMode[]{return accountId&&current.accountId===accountId?current.modes:NONE;}
export function subscribeLiveModes(listener:()=>void):()=>void{listeners.add(listener);return()=>{listeners.delete(listener);};}
