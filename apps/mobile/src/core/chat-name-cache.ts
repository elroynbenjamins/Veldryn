/**
 * Current account names shown above chat messages, kept in memory only.
 * The server decides per viewer which names it returns, so entries belong to one
 * viewer and are dropped on account change, block, unblock and own rename.
 * `null` records that the server returned no name for that account.
 */
export const CHAT_NAME_TTL_MS=5*60_000,CHAT_NAME_MAX_ENTRIES=500;
export class ChatNameCache{
 private viewer='';
 private revision=0;
 private readonly names=new Map<string,{name:string|null;at:number}>();
 constructor(private readonly now:()=>number=Date.now,private readonly ttlMs=CHAT_NAME_TTL_MS,private readonly maxEntries=CHAT_NAME_MAX_ENTRIES){}
 clear(){this.revision++;this.names.clear();}
 /** Split the wanted accounts into known answers and accounts to ask for. */
 lookup(viewer:string,ids:readonly string[]){
  if(viewer!==this.viewer){this.viewer=viewer;this.clear();}
  const known=new Map<string,string|null>(),missing:string[]=[],now=this.now();
  for(const id of ids){
   const row=this.names.get(id),age=row?now-row.at:-1;
   if(viewer&&row&&age>=0&&age<this.ttlMs)known.set(id,row.name);else missing.push(id);
  }
  return {known,missing,revision:this.revision};
 }
 /** Keep an answer only if nothing was cleared since its lookup. */
 store(viewer:string,revision:number,names:ReadonlyMap<string,string|null>){
  if(!viewer||viewer!==this.viewer||revision!==this.revision)return;
  const at=this.now();
  for(const [id,name] of names){this.names.delete(id);this.names.set(id,{name,at});}
  while(this.names.size>this.maxEntries)this.names.delete(this.names.keys().next().value!);
 }
}
export const chatNameCache=new ChatNameCache();
