/** Canonical JSON digest for persisted account saves, not combat input.
 * Identical sorted-key SHA-256 representation for previously accepted
 * JSON values; distinct size limits for inventories and character maps.
 * Keep the original combat digest unchanged for small proof/roll receipts.
 * Review-only: callers must obtain state from the locked online save. */
import {createHash} from 'node:crypto';
const MAX_BYTES=16*1024*1024;
const MAX_NODES=1_000_000;
function invalid():never{throw Error('party_event_save_digest_23_invalid');}
export function partyEventSaveDigest23(value:unknown):string{
 const seen=new WeakSet<object>();let nodes=0;
 function canonical(entry:unknown,depth:number):unknown{
  if(++nodes>MAX_NODES||depth>80)invalid();
  if(entry===null||typeof entry==='boolean'||typeof entry==='string')return entry;
  if(typeof entry==='number'){if(!Number.isFinite(entry))invalid();return entry;}
  if(typeof entry!=='object'||!entry||seen.has(entry))invalid();
  seen.add(entry);
  try{
   if(Array.isArray(entry)){
    if(entry.length>100000)invalid();
    return entry.map(child=>canonical(child,depth+1));
   }
   if(Object.getPrototypeOf(entry)!==Object.prototype&&Object.getPrototypeOf(entry)!==null)invalid();
   const keys=Object.keys(entry).sort();
   if(keys.length>100000)invalid();
   const output:Record<string,unknown>={};
   for(const key of keys){
    if(key==='__proto__'||key==='prototype'||key==='constructor')invalid();
    const child=(entry as Record<string,unknown>)[key];
    if(child!==undefined)output[key]=canonical(child,depth+1);
   }
   return output;
  }finally{seen.delete(entry);}
 }
 // Callers compare exactly the JSON persisted by the online save writer.
 // Its serialization intentionally drops optional undefined object fields.
 const serialized=JSON.stringify(canonical(value,0));
 if(typeof serialized!=='string'||Buffer.byteLength(serialized,'utf8')>MAX_BYTES)invalid();
 return createHash('sha256').update(serialized,'utf8').digest('hex');
}
