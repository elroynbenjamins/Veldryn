import type {TutorialPreferenceStorage} from './tutorial-preferences';
/** Account-wide presentation preference only. Never marks a quest or companion grant complete. */
export function createStarterHandoffPreferenceStore(storage:TutorialPreferenceStorage){
 const prefix='veldryn.starter-companion-handoff.v2:';
 const acknowledged=new Set<string>();
 const reads=new Map<string,Promise<boolean>>();
 const writes=new Map<string,Promise<void>>();
 async function load(accountId:string):Promise<boolean>{
  if(!accountId)return false;
  if(acknowledged.has(accountId))return true;
  let task=reads.get(accountId);
  if(!task){
   task=(async()=>{
    try{if(await storage.getItem(prefix+accountId)==='1')acknowledged.add(accountId);}catch{/* preference only */}
    return acknowledged.has(accountId);
   })();
   reads.set(accountId,task);
  }
  try{return (await task)||acknowledged.has(accountId);}finally{if(reads.get(accountId)===task)reads.delete(accountId);}
 }
 async function acknowledge(accountId:string):Promise<void>{
  if(!accountId)return;
  acknowledged.add(accountId);
  const task=(writes.get(accountId)??Promise.resolve()).then(async()=>{try{await storage.setItem(prefix+accountId,'1');}catch{/* current session still remembers */}});
  writes.set(accountId,task);
  try{await task;}finally{if(writes.get(accountId)===task)writes.delete(accountId);}
 }
 return {load,acknowledge};
}
