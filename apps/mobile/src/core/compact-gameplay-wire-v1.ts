/** Opt-in transport only. Full, authenticated state remains the authority. */
export type WireRecordV1=Record<string,unknown>;
export type WireBaselineV1={accountId:string;version:number;token:string;stateJson:string};
export type WireSnapshotV1=WireRecordV1&{accountId:string;version:number;serverNow:number;state:WireRecordV1};
export const COMPACT_WIRE_MODE_V1='compact-v1';
export const COMPACT_WIRE_HEADER_V1='x-veldryn-snapshot-mode';
export const COMPACT_WIRE_TOKEN_HEADER_V1='x-veldryn-snapshot-token';
export const isWireTokenV1=(value:unknown):value is string=>typeof value==='string'&&/^v1:[a-f0-9]{64}$/.test(value);
const record=(v:unknown):v is WireRecordV1=>!!v&&typeof v==='object'&&!Array.isArray(v);
const own=(v:object,k:string)=>Object.prototype.hasOwnProperty.call(v,k);
const safeKey=(k:string)=>k!=='__proto__'&&k!=='constructor'&&k!=='prototype';
export function isWireSnapshotV1(value:unknown,accountId:string):value is WireSnapshotV1{
 return record(value)&&value.accountId===accountId&&Number.isSafeInteger(value.version)&&Number(value.version)>=0&&typeof value.serverNow==='number'&&Number.isFinite(value.serverNow)&&record(value.state);
}
/** Store an immutable wire baseline, not a mutable UI projection or persisted save. */
export function captureWireBaselineV1(snapshot:WireSnapshotV1,token:unknown):WireBaselineV1|null{
 if(!isWireTokenV1(token))return null;
 return {accountId:snapshot.accountId,version:snapshot.version,token,stateJson:JSON.stringify(snapshot.state)};
}
export function decodeWireSnapshotV1(payload:unknown,accountId:string,base:WireBaselineV1|null,command:boolean){
 if(!record(payload)||payload.accountId!==accountId||!Number.isSafeInteger(payload.version)||Number(payload.version)<0||typeof payload.serverNow!=='number'||!Number.isFinite(payload.serverNow))throw Error('snapshot_scope_invalid');
 const {snapshotTokenV1:token,snapshotDeltaV1:delta,...rest}=payload;
 let state:WireRecordV1;
 if(delta===undefined){
  if(!record(rest.state))throw Error('snapshot_state_missing');
  state=rest.state;
 }else{
  if(!base||base.accountId!==accountId||!record(delta)||delta.baseToken!==base.token||!isWireTokenV1(token)||own(rest,'state'))throw Error('snapshot_baseline_mismatch');
  const previous:unknown=JSON.parse(base.stateJson);
  if(!record(previous))throw Error('snapshot_baseline_invalid');
  if(delta.kind==='unchanged'){
   if(command||payload.version!==base.version||token!==base.token||Object.keys(delta).some(k=>k!=='kind'&&k!=='baseToken'))throw Error('snapshot_unchanged_invalid');
   state=previous;
  }else if(delta.kind==='delta'){
   if(!command||payload.version!==base.version+1||token===base.token||!record(delta.set)||!Array.isArray(delta.remove)||Object.keys(delta).some(k=>!['kind','baseToken','set','remove'].includes(k)))throw Error('snapshot_delta_invalid');
   const removed=new Set<string>();
   for(const k of delta.remove){if(typeof k!=='string'||!safeKey(k)||!own(previous,k)||removed.has(k)||own(delta.set,k))throw Error('snapshot_remove_invalid');removed.add(k);}
   if(Object.keys(delta.set).some(k=>!safeKey(k)))throw Error('snapshot_set_invalid');
   state=Object.fromEntries([...Object.entries(previous).filter(([k])=>!removed.has(k)&&!own(delta.set as WireRecordV1,k)),...Object.entries(delta.set)]);
  }else throw Error('snapshot_format_invalid');
 }
 const snapshot={...rest,state} as WireSnapshotV1;
 return {snapshot,baseline:captureWireBaselineV1(snapshot,token)};
}
