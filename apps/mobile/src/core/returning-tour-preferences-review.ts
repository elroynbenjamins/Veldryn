/** Local presentation-only storage. One store per authenticated host lifetime;
 * keys remain separate from legacy tutorial completion and player state.
 */
import type {TutorialPreferenceStorage} from './tutorial-preferences';
import {normalizeReturningTourPreference,acknowledgeReturningTourTopic,dismissReturningTourOffer,type ReturningTourPreference,type ReturningTourScope,type ReturningTourEvidence} from './returning-tour-review';
const prefix='veldryn.returning-tour.v2:';
const copy=(p:ReturningTourPreference|null)=>p?{...p,read:[...p.read]}:null;
export function createReturningTourPreferenceStore(storage:TutorialPreferenceStorage){
 const memory=new Map<string,ReturningTourPreference>();
 const pending=new Map<string,Promise<ReturningTourPreference|null>>();
 const reads=new Map<string,Promise<ReturningTourPreference|null>>();
 async function load(accountId:string){
  const empty=normalizeReturningTourPreference(accountId,undefined);
  if(!empty)return null;
  const cached=memory.get(accountId);if(cached)return copy(cached);
  let task=reads.get(accountId);
  if(!task){
   task=(async()=>{
    let p=empty;
    try{const raw=await storage.getItem(prefix+encodeURIComponent(accountId));p=normalizeReturningTourPreference(accountId,raw?JSON.parse(raw):null)??empty}catch{return null; /* do not overwrite unread persisted preferences */}
    memory.set(accountId,p);return p;
   })();reads.set(accountId,task);
  }
  try{return copy(await task)}finally{if(reads.get(accountId)===task)reads.delete(accountId)}
 }
 async function update(scope:ReturningTourScope,evidence:ReturningTourEvidence|undefined,action:{kind:'read';topic:unknown}|{kind:'dismiss'}){
  const accountId=scope.accountId;
  if(!normalizeReturningTourPreference(accountId,undefined))return null;
  const prior=pending.get(accountId)??Promise.resolve(null);
  const task=prior.catch(()=>null).then(async()=>{
   const p=await load(accountId);
   if(!p)return null;
   const next=action.kind==='read'?acknowledgeReturningTourTopic(scope,evidence,p,action.topic):dismissReturningTourOffer(scope,evidence,p);
   if(!next)return null;
   memory.set(accountId,next);
   try{await storage.setItem(prefix+encodeURIComponent(accountId),JSON.stringify(next))}catch{/* next valid acknowledgement retries the full set */}
   return copy(next);
  });pending.set(accountId,task);
  try{return await task}finally{if(pending.get(accountId)===task)pending.delete(accountId)}
 }
 return {load,update};
}
