import {captureWireBaselineV1,isWireSnapshotV1,isWireTokenV1,type WireBaselineV1,type WireRecordV1,type WireSnapshotV1} from '../../apps/mobile/src/core/compact-gameplay-wire-v1';
type Hash=(value:string)=>Promise<string>;
/** JSON wire normalization precedes stable comparison; absent fields stay absent. */
function canonical(value:unknown):string{
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 const row=value as WireRecordV1;return '{'+Object.keys(row).sort().map(key=>JSON.stringify(key)+':'+canonical(row[key])).join(',')+'}';
}
async function fingerprint(snapshot:WireSnapshotV1,hash:Hash){
 const state:unknown=JSON.parse(JSON.stringify(snapshot.state));
 return 'v1:'+await hash(canonical([snapshot.accountId,snapshot.version,state]));
}
export async function matchingWireBaselineV1(value:unknown,accountId:string,known:string|null,hash:Hash):Promise<WireBaselineV1|null>{
 if(!isWireTokenV1(known)||!isWireSnapshotV1(value,accountId))return null;
 const token=await fingerprint(value,hash);
 return token===known?captureWireBaselineV1(value,token):null;
}
export async function encodeGameplayWireV1(value:unknown,accountId:string,known:string|null,base:WireBaselineV1|null,command:boolean,hash:Hash):Promise<unknown>{
 if(!isWireSnapshotV1(value,accountId))return value;
 const token=await fingerprint(value,hash),full={...value,snapshotTokenV1:token};
 const {state,...metadata}=value;
 let compact:WireRecordV1|undefined;
 if(!command&&known===token)compact={...metadata,snapshotTokenV1:token,snapshotDeltaV1:{kind:'unchanged',baseToken:token}};
 if(command&&base&&base.accountId===accountId&&base.token===known&&value.version===base.version+1){
  const before=JSON.parse(base.stateJson) as WireRecordV1,after=JSON.parse(JSON.stringify(state)) as WireRecordV1;
  const own=(row:WireRecordV1,key:string)=>Object.prototype.hasOwnProperty.call(row,key);
  const keys=Object.keys(after).filter(key=>!own(before,key)||canonical(before[key])!==canonical(after[key]));
  const remove=Object.keys(before).filter(key=>!own(after,key));
  const set=Object.fromEntries(keys.map(key=>[key,after[key]]));
  compact={...metadata,snapshotTokenV1:token,snapshotDeltaV1:{kind:'delta',baseToken:base.token,set,remove}};
 }
 // Compare actual UTF-8 bytes, not JS character count. Never send a larger patch.
 if(compact){const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v)).length;if(bytes(compact)<bytes(full))return compact;}
 return full;
}
