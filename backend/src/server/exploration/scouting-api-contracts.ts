import {SCOUTING_TRAINING_MINUTES,type ScoutingDispatchCommand,type ScoutingFoodSelection,type ScoutingTrainingMinutes} from './scouting-types';
const object=(input:unknown)=>{if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_REQUEST');return input as Record<string,unknown>};
const id=(value:unknown,name:string)=>{if(typeof value!=='string'||value.trim().length<1||value.trim().length>128||!/^[A-Za-z0-9:_-]+$/.test(value.trim()))throw Error('INVALID_'+name.toUpperCase());return value.trim()};
const requestId=(value:unknown)=>{if(typeof value!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(value))throw Error('INVALID_REQUEST_ID');return value};
const exact=(row:Record<string,unknown>,keys:readonly string[])=>{if(Object.keys(row).some(k=>!keys.includes(k)))throw Error('INVALID_REQUEST_FIELDS');};
const companions=(value:unknown,min=0)=>{if(!Array.isArray(value)||value.length<min||value.length>3)throw Error('INVALID_COMPANION_TEAM');const ids=value.map(v=>id(v,'companion_id'));if(new Set(ids).size!==ids.length)throw Error('INVALID_COMPANION_TEAM');return ids};
function food(value:unknown):ScoutingFoodSelection[]{if(!Array.isArray(value)||value.length>16)throw Error('INVALID_FOOD');const rows=value.map(row=>{const r=object(row);exact(r,['itemId','quantity']);const quantity=r.quantity;if(typeof quantity!=='number'||!Number.isSafeInteger(quantity)||quantity<=0||quantity>9999)throw Error('INVALID_FOOD');return{itemId:id(r.itemId,'item_id'),quantity}});if(new Set(rows.map(r=>r.itemId)).size!==rows.length)throw Error('INVALID_FOOD');return rows}
export function parseScoutingDispatchBody(input:unknown):{requestId:string;command:ScoutingDispatchCommand}{
 const row=object(input),kind=row.kind;
 if(kind==='route'){exact(row,['kind','requestId','routeId','companionIds']);return{requestId:requestId(row.requestId),command:{kind,routeId:id(row.routeId,'route_id'),companionIds:companions(row.companionIds)}};}
 if(kind==='practice'||kind==='survey'){exact(row,['kind','requestId','routeId','companionIds','trainingMinutes']);const minutes=row.trainingMinutes;if(typeof minutes!=='number'||!(SCOUTING_TRAINING_MINUTES as readonly number[]).includes(minutes))throw Error('INVALID_TRAINING_DURATION');return{requestId:requestId(row.requestId),command:{kind,routeId:id(row.routeId,'route_id'),companionIds:companions(row.companionIds,kind==='survey'?1:0),trainingMinutes:minutes as ScoutingTrainingMinutes}};}
 if(kind==='camp'){exact(row,['kind','requestId','missionId','offerId','companionIds','earnExplorationXp','food']);if(typeof row.earnExplorationXp!=='boolean')throw Error('INVALID_XP_MODE');return{requestId:requestId(row.requestId),command:{kind,missionId:id(row.missionId,'mission_id'),...(row.offerId===undefined?{}:{offerId:id(row.offerId,'offer_id')}),companionIds:companions(row.companionIds,1),earnExplorationXp:row.earnExplorationXp,food:food(row.food)}};}
 throw Error('INVALID_SCOUTING_KIND');
}
export function parseScoutingClaimBody(input:unknown){const row=object(input);exact(row,['requestId','assignmentId']);return{requestId:requestId(row.requestId),assignmentId:id(row.assignmentId,'assignment_id')}}

export function parseScoutingResolveBody(input:unknown):import('./scouting-types').ScoutingResolveCommand{
 const row=object(input);
 const origin=row.originCharacterId===undefined?{}:{originCharacterId:id(row.originCharacterId,'origin_character_id')};
 if(row.operation==='dispatch'){
  exact(row,['operation','requestId','command','originCharacterId']);
  const command=object(row.command);
  if(Object.hasOwn(command,'requestId'))throw Error('INVALID_REQUEST_FIELDS');
  const parsed=parseScoutingDispatchBody({...command,requestId:row.requestId});
  return {operation:'dispatch',...parsed,...origin};
 }
 if(row.operation==='claim'){
  exact(row,['operation','requestId','assignmentId','originCharacterId']);
  return {operation:'claim',...parseScoutingClaimBody({requestId:row.requestId,assignmentId:row.assignmentId}),...origin};
 }
 throw Error('INVALID_OPERATION');
}
