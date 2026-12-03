/** Presentation of a verified actor-state snapshot at a server replay cursor.
 * Never reconstruct shields from damage events or assume an application survives
 * a cleanse, refresh, capstone extension or absorb. The host supplies current
 * authoritative state, not a list of historical status events.
 */
export interface StatusSnapshotV2{
 readonly encounterId:string;readonly actorId:string;readonly atMs:number;
 readonly alive:boolean;readonly downed:boolean;readonly shield:number;
 readonly periodic:readonly {kind:'dot'|'hot';tag?:string;damageType?:string;expiresAt:number}[];
 readonly modifiers:readonly {kind?:'buff'|'debuff'|'gem';tag:string;expiresAt:number}[];
}
export type PersistentVisualV2='barrier'|'burn'|'frost'|'poison'|'bleed'|'healing'|'haste'|'ward'|'hex'|'buff'|'debuff'|'dot';
export const PERSISTENT_VISUAL_ORDER_V2:readonly PersistentVisualV2[]=['barrier','ward','healing','haste','buff','burn','frost','poison','bleed','hex','dot','debuff'];
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const validTag=(s:unknown)=>typeof s==='string'&&s.length>0&&s.length<=128;
function dotVisual(tag?:string,damageType?:string):PersistentVisualV2{
 if(tag==='bleed')return 'bleed';
 if(tag==='poison')return 'poison';
 if(tag==='burn'||damageType==='fire')return 'burn';
 if(tag==='frost'||damageType==='ice')return 'frost';
 if(tag==='hex'||damageType==='shadow')return 'hex';
 return 'dot';
}
export function projectPersistentVisualsV2(snapshot:StatusSnapshotV2|null,scope:{encounterId:string;actorId:string;serverCursorMs:number}):readonly PersistentVisualV2[]{
 if(!snapshot||!scope.encounterId||!scope.actorId||snapshot.encounterId!==scope.encounterId||snapshot.actorId!==scope.actorId||
  !int(scope.serverCursorMs)||snapshot.atMs!==scope.serverCursorMs||snapshot.alive!==true||snapshot.downed!==false||
  !Number.isFinite(snapshot.shield)||snapshot.shield<0||!Array.isArray(snapshot.periodic)||!Array.isArray(snapshot.modifiers)||
  snapshot.periodic.length>128||snapshot.modifiers.length>128)return [];
 const found=new Set<PersistentVisualV2>();
 if(snapshot.shield>0)found.add('barrier');
 for(const p of snapshot.periodic){
  if(!p||!int(p.expiresAt)||(p.kind!=='dot'&&p.kind!=='hot')||(p.tag!==undefined&&!validTag(p.tag))||(p.damageType!==undefined&&!validTag(p.damageType)))return [];
  if(p.expiresAt<=scope.serverCursorMs)continue;
  found.add(p.kind==='hot'?'healing':dotVisual(p.tag,p.damageType));
 }
 for(const m of snapshot.modifiers){
  if(!m||!int(m.expiresAt)||!validTag(m.tag)||m.kind!==undefined&&!['buff','debuff','gem'].includes(m.kind))return [];
  if(m.expiresAt<=scope.serverCursorMs)continue;
  if(m.kind==='buff')found.add(m.tag==='haste'?'haste':m.tag==='elemental_ward'?'ward':'buff');
  if(m.kind==='debuff')found.add(m.tag==='hex'?'hex':'debuff');
 }
 return PERSISTENT_VISUAL_ORDER_V2.filter(id=>found.has(id));
}
