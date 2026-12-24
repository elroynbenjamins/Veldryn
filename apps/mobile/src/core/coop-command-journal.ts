export interface PendingCoopCommand {path:string;body:Record<string,unknown>;}
export class CoopRequestError extends Error{constructor(message:string,readonly definitive=false){super(message);}}
export interface CoopCommandStore {read():Promise<PendingCoopCommand|null>;write(value:PendingCoopCommand|null):Promise<void>;}
/** One durable uncertain mutation per account. Retrying uses its original key
 * and selection even after navigation, restart or a network timeout. */
export class CoopCommandJournal{
 private running=false;
 constructor(private store:CoopCommandStore,private send:(command:PendingCoopCommand)=>Promise<unknown>){}
 async execute(command?:PendingCoopCommand):Promise<unknown>{
  if(this.running)throw new Error('A co-op action is already being saved.');this.running=true;
  try{
   const pending=await this.store.read();
   if(pending&&command)throw new Error('Retry the pending co-op action before starting another one.');
   const next=pending??command;if(!next)throw new Error('No pending co-op action.');
   if(!pending)await this.store.write(next);
   try{const result=await this.send(next);await this.store.write(null);return result;}catch(error){if(error instanceof CoopRequestError&&error.definitive)await this.store.write(null);throw error;}
  }finally{this.running=false;}
 }
 /** For a screen without a retry button of its own. An unanswered command of the same feature is settled first,
  * with its own key. If the player asked for the very same thing again, its answer is the answer: once, not twice. */
 async executeSettled(prefix:string,command:PendingCoopCommand):Promise<unknown>{
  const pending=this.running?null:await this.store.read();
  if(pending?.path.startsWith(prefix)){
   const wish=(row:PendingCoopCommand)=>row.path+JSON.stringify(Object.entries(row.body).filter(([key])=>key!=='requestId').sort(([a],[b])=>a<b?-1:1));
   if(wish(pending)===wish(command))return this.execute();
   try{await this.execute();}catch(error){if(!(error instanceof CoopRequestError&&error.definitive))throw error;}
  }
  return this.execute(command);
 }
 async pending(){return Boolean(await this.store.read());}
 /** A pending command is retried only for its original dungeon, never another run. */
 async pendingForRun(runId:string){const command=await this.store.read();return Boolean(command&&command.path.startsWith(`/coop/runs/${runId}/`));}
}
