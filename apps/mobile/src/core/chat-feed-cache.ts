/** One authoritative history request per channel, shared by the dock and log. */
export interface ChatFeedSnapshot<T>{value:T;error:string;}

export class ChatFeedCache<T>{
 private snapshot:ChatFeedSnapshot<T>;
 private listeners=new Set<()=>void>();
 private inFlight:Promise<void>|null=null;
 private refreshAgain=false;
 private disposed=false;
 private suspended=false;
 private catchUp=false;
 private localRevision=0;
 private loadedAt:number|null=null;
 private settledAt:number|null=null;

 constructor(private readonly read:()=>Promise<T>,initial:T,private readonly now:()=>number=Date.now){
  this.snapshot={value:initial,error:''};
 }

 getSnapshot=()=>this.snapshot;
 get hasSubscribers(){return this.listeners.size>0;}
 /** A watcher may start before a read finishes or share a newer socket read. */
 nextRefreshIn=(maxAgeMs=15000)=>this.settledAt===null?maxAgeMs:Math.max(0,maxAgeMs-(this.now()-this.settledAt));
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 private publish(next:ChatFeedSnapshot<T>){this.snapshot=next;for(const listener of this.listeners)listener();}
 setValue=(update:T|((previous:T)=>T))=>{
  if(this.disposed)return;
  const value=typeof update==='function'?(update as (previous:T)=>T)(this.snapshot.value):update;
  this.localRevision++;
  this.publish({...this.snapshot,value});
 };

 /** Stop queued network work while all consumers are hidden. An already sent read may settle. */
 suspend=()=>{if(this.disposed)return;this.suspended=true;if(this.inFlight||this.refreshAgain)this.catchUp=true;this.refreshAgain=false;};
 /** A suspended feed catches up once, even if its old result is still fresh. */
 resume=()=>{if(this.disposed)return false;this.suspended=false;const needed=this.catchUp;this.catchUp=false;return needed;};
 /** Invalidations during a read require one more read, never parallel requests. */
 refresh=(force=false,maxAgeMs=15000):Promise<void>=>{
  if(this.disposed)return Promise.resolve();
  if(this.suspended){if(force)this.catchUp=true;return this.inFlight??Promise.resolve();}
  if(this.inFlight){if(force)this.refreshAgain=true;return this.inFlight;}
  if(!force&&this.loadedAt!==null&&this.now()-this.loadedAt<maxAgeMs)return Promise.resolve();
  this.inFlight=(async()=>{
   do{
    this.refreshAgain=false;
    const localRevision=this.localRevision;
    try{
     const value=await this.read();
     if(this.disposed)return;
     // Blocking a player can filter the visible cache while an older read is
     // in flight. Re-read after the mutation instead of restoring those rows.
     if(localRevision!==this.localRevision){if(this.suspended)this.catchUp=true;else this.refreshAgain=true;continue;}
     this.loadedAt=this.now();
     this.publish({value,error:''});
    }catch(reason){
     if(this.disposed)return;
     // A temporary network error must not blank the conversation or turn an
     // acknowledged send into a failed send that the player sends again.
     const message=reason instanceof Error?reason.message:typeof (reason as {message?:unknown})?.message==='string'?String((reason as {message:string}).message):'Unable to load chat.';
     this.publish({...this.snapshot,error:message});
    }finally{
     // Failed requests also wait a full interval before the next scheduled
     // attempt. A stale successful value must never cause a tight retry loop.
     this.settledAt=this.now();
    }
   }while(this.refreshAgain&&!this.disposed&&!this.suspended);
  })().finally(()=>{this.inFlight=null;});
  return this.inFlight;
 };

 dispose(){this.disposed=true;this.refreshAgain=false;this.listeners.clear();}
}
