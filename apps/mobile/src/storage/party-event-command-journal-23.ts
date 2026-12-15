/** Private 2.3 command journal. Only pending action identity is stored;
 * no JWT, entitlement, reward state, or credentials. AsyncStorage is
 * already the app's local pending-operation persistence mechanism.
 * This is a client retry aid, never the canonical server receipt. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {parsePartyEventCommand23,type PartyEventCommand23} from '../core/party-event-command-23';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const prefix='veldryn.party-event.review.pending.23.';
const queues=new Map<string,Promise<void>>();
function fail(reason:string):never{throw Error('party_event_pending_23_'+reason);}
const same=(a:PartyEventCommand23,b:PartyEventCommand23)=>JSON.stringify(a)===JSON.stringify(b);
/** Serialize storage operations across all mounted instances in this
 * JavaScript process. A server receipt still owns network deduplication. */
async function serial<T>(key:string,work:()=>Promise<T>):Promise<T>{
 const prior=queues.get(key)??Promise.resolve();
 let release!:()=>void;
 const held=new Promise<void>(resolve=>{release=resolve});
 const tail=prior.catch(()=>{}).then(()=>held);
 queues.set(key,tail);
 await prior.catch(()=>{});
 try{return await work();}
 finally{release();if(queues.get(key)===tail)queues.delete(key);}
}
export function createPartyEventCommandJournal23(accountId:string){
 if(!uuid.test(accountId))fail('invalid_account');
 const key=prefix+accountId;
 async function read():Promise<PartyEventCommand23|null>{
  const raw=await AsyncStorage.getItem(key);
  if(raw===null)return null;
  let row:unknown;
  try{row=JSON.parse(raw);}catch{fail('corrupt_journal');}
  if(!row||typeof row!=='object'||Array.isArray(row))fail('corrupt_journal');
  const r=row as Record<string,unknown>,cmd=parsePartyEventCommand23(r.command);
  if(r.version!==23||r.accountId!==accountId||!cmd)fail('foreign_or_corrupt_journal');
  return cmd;
 }
 return {
  readPendingCommand:()=>serial(key,read),
  reservePendingCommand(command:PartyEventCommand23){
   return serial(key,async()=>{
    const checked=parsePartyEventCommand23(command);
    if(!checked)fail('invalid_command');
    const old=await read();
    if(old&&!same(old,checked))fail('different_request_pending');
    if(!old)await AsyncStorage.setItem(key,JSON.stringify({version:23,accountId,command:checked}));
    const saved=await read();
    if(!saved||!same(saved,checked))fail('reservation_readback_failed');
   });
  },
  clearPendingCommand(command:PartyEventCommand23){
   return serial(key,async()=>{
    const checked=parsePartyEventCommand23(command);
    if(!checked)fail('invalid_command');
    const old=await read();
    if(!old)return; // another successful exact replay cleared it
    if(!same(old,checked))fail('different_request_pending');
    await AsyncStorage.removeItem(key);
    if(await read()!==null)fail('clear_readback_failed');
   });
  },
 };
}
